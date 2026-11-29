// physics.js — the scrapyard's own physics engine, written from scratch.
// A verlet point-mass engine: particles carry position and previous position,
// constraints hold them together, and everything collides as circles against
// the ground segments and each other. No library, no canvas dependency here.

export const GRAVITY_DEFAULT = 980; // px / s^2, earth-like at this scale

// One simulated point. `fixed` pins it in place (anchors, welds to the sky).
export function makeParticle(x, y, mass, radius, fixed) {
  return {
    x, y,
    px: x, py: y, // previous position: velocity is (pos - prev) each step
    mass: mass || 1,
    invMass: fixed ? 0 : 1 / (mass || 1),
    radius: radius || 6,
    fixed: !!fixed,
    // tag lets parts and effects know what this point belongs to
    tag: 'scrap',
    // squash factor, eased toward 1, used by the renderer on hard landings
    squash: 1,
    // how hard this point last hit something (0 = gentle), read by audio/fx
    impact: 0,
  };
}

// A distance link between two particles. `stiffness` 1 = rigid, lower = springy.
// `breakAt` is a stretch ratio (1.25 = snaps at 25% over rest length); 0 = unbreakable.
export function makeConstraint(a, b, stiffness, breakAt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: Math.hypot(dx, dy),
    stiffness: stiffness === undefined ? 1 : stiffness,
    breakAt: breakAt || 0,
    broken: false,
    // strain 0..1, how close the link is to snapping, read by the renderer
    strain: 0,
  };
}

// The world the engine steps: particles, constraints, static line segments
// (ground, walls, ramps) and circular bumpers the player can bounce off.
export function makeEngine() {
  return {
    particles: [],
    constraints: [],
    segments: [],   // {x1,y1,x2,y2,friction,restitution}
    circles: [],    // static {x,y,r,restitution}
    gravity: GRAVITY_DEFAULT,
    wind: 0,        // px/s^2 sideways push, 0 = still air
    timeScale: 1,
    forces: null,   // optional (dt) => void, extra accelerations per substep
    onBreak: null,  // called with a constraint when it snaps
    onImpact: null, // called with (particle, strength) on hard hits
  };
}

export function addParticle(engine, p) {
  engine.particles.push(p);
  return p;
}

export function addConstraint(engine, c) {
  engine.constraints.push(c);
  return c;
}

// A static ground segment. Friction 0..1, restitution 0..1 (bounciness).
export function addSegment(engine, x1, y1, x2, y2, friction, restitution) {
  const seg = {
    x1, y1, x2, y2,
    friction: friction === undefined ? 0.6 : friction,
    restitution: restitution === undefined ? 0.15 : restitution,
  };
  engine.segments.push(seg);
  return seg;
}

export function addStaticCircle(engine, x, y, r, restitution) {
  const c = { x, y, r, restitution: restitution === undefined ? 0.6 : restitution };
  engine.circles.push(c);
  return c;
}

// ---- the step ------------------------------------------------------------

// Verlet integration: velocity is implied by (pos - prev). Damping keeps
// chaotic piles from jittering forever; wind and gravity are accelerations.
function integrate(engine, dt) {
  const g = engine.gravity * dt * dt;
  const w = engine.wind * dt * dt;
  const damp = 0.999;
  for (const p of engine.particles) {
    if (p.fixed) continue;
    const vx = (p.x - p.px) * damp;
    const vy = (p.y - p.py) * damp;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + w * p.mass * 0.15;
    p.y += vy + g;
    // slow the squash spring back to round
    p.squash += (1 - p.squash) * 0.18;
    p.impact *= 0.85;
  }
}

// Relax every constraint a few times. Stiff links converge fast; springy
// ones keep a little give, which is what makes rope and springs feel alive.
function solveConstraints(engine, iterations) {
  for (let i = 0; i < iterations; i++) {
    for (const c of engine.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      c.strain = Math.min(1, Math.abs(diff) / 0.25);
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const k = c.stiffness;
      const ox = dx * diff * k;
      const oy = dy * diff * k;
      // split the correction by inverse mass so heavy points barely move
      a.x += ox * (a.invMass / wSum);
      a.y += oy * (a.invMass / wSum);
      b.x -= ox * (b.invMass / wSum);
      b.y -= oy * (b.invMass / wSum);
    }
  }
}

// Break links stretched past their limit. Returns the snapped constraints.
function breakOverstressed(engine) {
  const snapped = [];
  for (const c of engine.constraints) {
    if (c.broken || !c.breakAt) continue;
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist > c.rest * c.breakAt) {
      c.broken = true;
      snapped.push(c);
      if (engine.onBreak) engine.onBreak(c);
    }
  }
  return snapped;
}

// Push a particle out of a line segment, with friction along it and a bounce
// off it. `restitution` is the segment's; heavy hits report back as impacts.
function collideSegment(p, seg, engine) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = seg.x1 + dx * t;
  const cy = seg.y1 + dy * t;
  let nx = p.x - cx;
  let ny = p.y - cy;
  const dist = Math.hypot(nx, ny);
  if (dist >= p.radius || dist === 0) return;
  nx /= dist; ny /= dist;
  const depth = p.radius - dist;
  p.x += nx * depth;
  p.y += ny * depth;
  // velocity along the normal, from the verlet delta
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    const bounce = -vn * seg.restitution;
    const tx = -ny, ty = nx;
    let vt = vx * tx + vy * ty;
    // friction as a gentle per-contact decay, not a per-substep wall:
    // a kicked crate should slide a good way before it stops
    vt *= Math.max(0, 1 - seg.friction * 0.02);
    if (Math.abs(vt) < 10) vt = 0; // static friction: rest, don't creep
    const nvx = nx * bounce + tx * vt;
    const nvy = ny * bounce + ty * vt;
    p.px = p.x - nvx;
    p.py = p.y - nvy;
    const hit = -vn;
    if (hit > 3) {
      p.impact = Math.min(1, hit / 14);
      p.squash = Math.max(0.72, 1 - hit / 60);
      if (engine.onImpact) engine.onImpact(p, hit);
    }
  }
}

function collideStaticCircle(p, c, engine) {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const dist = Math.hypot(dx, dy);
  const min = p.radius + c.r;
  if (dist >= min || dist === 0) return;
  const nx = dx / dist, ny = dy / dist;
  p.x = c.x + nx * min;
  p.y = c.y + ny * min;
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    const bounce = -vn * c.restitution;
    p.px = p.x - nx * bounce;
    p.py = p.y - ny * bounce;
    const hit = -vn;
    if (hit > 3) {
      p.impact = Math.min(1, hit / 14);
      if (engine.onImpact) engine.onImpact(p, hit);
    }
  }
}

// Particle-particle: soft circles that push apart and trade a little velocity.
// Pairs already joined by an unbroken constraint never collide: a weld (or a
// bar's own links) holds two points at a fixed distance, and a contact push
// between them would fight the constraint every step, jittering the joint
// and pumping energy into the structure instead of letting it rest.
function collideParticles(engine) {
  const ps = engine.particles;
  const indexOf = new Map();
  for (let i = 0; i < ps.length; i++) indexOf.set(ps[i], i);
  const linked = new Set();
  for (const c of engine.constraints) {
    if (c.broken) continue;
    const i = indexOf.get(c.a), j = indexOf.get(c.b);
    if (i === undefined || j === undefined) continue;
    linked.add(i < j ? `${i},${j}` : `${j},${i}`);
  }
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      if (linked.has(`${i},${j}`)) continue;
      const b = ps[j];
      if (a.fixed && b.fixed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist, ny = dy / dist;
      const overlap = (min - dist) / 2;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      a.x -= nx * overlap * (a.invMass / wSum) * 2;
      a.y -= ny * overlap * (a.invMass / wSum) * 2;
      b.x += nx * overlap * (b.invMass / wSum) * 2;
      b.y += ny * overlap * (b.invMass / wSum) * 2;
    }
  }
}

// Collisions run twice per substep — once before and once after the final
// constraint pass — because stiff constraints would otherwise drag a
// particle back through the floor they were just pushed out of. Inside one
// pass, particles push each other first and the static geometry last, so a
// heavy crate cannot ratchet a beam down through the pillar it rests on.
function collideAll(engine) {
  collideParticles(engine);
  for (const p of engine.particles) {
    for (const seg of engine.segments) collideSegment(p, seg, engine);
    for (const c of engine.circles) collideStaticCircle(p, c, engine);
  }
}

export function stepEngine(engine, dtSeconds) {
  const sub = 2;
  const dt = (dtSeconds * engine.timeScale) / sub;
  for (let s = 0; s < sub; s++) {
    if (engine.forces) engine.forces(dt);
    integrate(engine, dt);
    solveConstraints(engine, 6);
    collideAll(engine);
    solveConstraints(engine, 3);
    collideAll(engine);
  }
  breakOverstressed(engine);
  // drop broken links so the arrays stay short in long chaotic sessions
  if (engine.constraints.length > 400) {
    engine.constraints = engine.constraints.filter((c) => !c.broken);
  }
}

// Remove every particle/constraint whose tag matches, and every constraint
// touching a removed particle. Used by delete, clear and challenge resets.
export function removeByTag(engine, tag) {
  const gone = new Set(engine.particles.filter((p) => p.tag === tag));
  engine.particles = engine.particles.filter((p) => p.tag !== tag);
  engine.constraints = engine.constraints.filter(
    (c) => !gone.has(c.a) && !gone.has(c.b),
  );
  return gone.size;
}
