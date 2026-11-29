// parts.js — every scrap part the player can spawn, and how it is built
// out of the engine's particles and constraints. Each builder returns a
// `part` record: { id, type, tag, points[], links[], ... } so the renderer,
// the input layer and the challenges can all talk about "the part", while
// the engine only ever sees particles and constraints.

import {
  makeParticle, makeConstraint, addParticle, addConstraint,
} from './physics.js';

let nextId = 1;

// The catalogue the toolbar shows, in order. `key` is the keyboard shortcut,
// `cost` is the scrap cost (free play ignores it; challenges count it).
export const PART_TYPES = [
  { type: 'beam',   name: 'Beam',   key: '1', cost: 2, blurb: 'Long rusted steel beam' },
  { type: 'plank',  name: 'Plank',  key: '2', cost: 1, blurb: 'Short wooden plank' },
  { type: 'wheel',  name: 'Wheel',  key: '3', cost: 3, blurb: 'Rolls — build vehicles' },
  { type: 'spring', name: 'Spring', key: '4', cost: 2, blurb: 'Bouncy coil, stores a kick' },
  { type: 'rope',   name: 'Rope',   key: '5', cost: 1, blurb: 'Floppy line, great for cranes' },
  { type: 'balloon',name: 'Balloon',key: '6', cost: 3, blurb: 'Lifts whatever it holds' },
  { type: 'rocket', name: 'Rocket', key: '7', cost: 4, blurb: 'Press F to fire it' },
  { type: 'weight', name: 'Weight', key: '8', cost: 2, blurb: 'Heavy scrap block' },
  { type: 'box',    name: 'Box',    key: '9', cost: 2, blurb: 'Sturdy crate' },
  { type: 'bumper', name: 'Bumper', key: '0', cost: 2, blurb: 'Spiky bumper, extra bounce' },
];

export function partTypeByKey(key) {
  return PART_TYPES.find((t) => t.key === key) || null;
}

function newPart(engine, type, points, links, extra) {
  const part = {
    id: nextId++,
    type,
    tag: `part-${nextId}`,
    points,
    links,
    angle: 0,
    ...(extra || {}),
  };
  for (const p of points) p.tag = part.tag;
  return part;
}

// A rigid bar: a row of closely-spaced particles (about 22px apart) so the
// bar's surface is effectively solid — a box corner cannot drop between
// two particles — plus stiff links along it and end to end.
function buildBar(engine, x, y, angle, len, mass, radius, breakAt) {
  const n = Math.max(3, Math.round(len / 22) + 1);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const points = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    points.push(addParticle(
      engine,
      makeParticle(x + dx * len * t, y + dy * len * t, mass / n, radius, false),
    ));
  }
  const links = [];
  for (let i = 0; i < n - 1; i++) {
    links.push(addConstraint(engine, makeConstraint(points[i], points[i + 1], 1, breakAt)));
  }
  // skip-one links and the end-to-end link keep the bar straight under load
  for (let i = 0; i < n - 2; i++) {
    links.push(addConstraint(engine, makeConstraint(points[i], points[i + 2], 1, breakAt)));
  }
  links.push(addConstraint(engine, makeConstraint(points[0], points[n - 1], 1, breakAt)));
  // truss: every interior point is tied to both ends, so the bar cannot bow
  // into a V under a heavy load the way a plain chain does
  for (let i = 1; i < n - 1; i++) {
    links.push(addConstraint(engine, makeConstraint(points[0], points[i], 1, breakAt)));
    links.push(addConstraint(engine, makeConstraint(points[i], points[n - 1], 1, breakAt)));
  }
  return { points, links };
}

// A box: four corner particles, a midpoint particle on each edge so the
// sides are solid frames nothing can spear through, and a centre particle.
// Links ring the frame, cross it diagonally and tie everything to the
// centre, so the box holds its shape until it is really smashed.
function buildBox(engine, x, y, w, h, mass, radius, breakAt) {
  const hw = w / 2, hh = h / 2;
  const m = mass * 0.5;
  const corners = [
    addParticle(engine, makeParticle(x - hw, y - hh, m, radius, false)),
    addParticle(engine, makeParticle(x + hw, y - hh, m, radius, false)),
    addParticle(engine, makeParticle(x + hw, y + hh, m, radius, false)),
    addParticle(engine, makeParticle(x - hw, y + hh, m, radius, false)),
  ];
  const mids = [
    addParticle(engine, makeParticle(x, y - hh, m, radius, false)),
    addParticle(engine, makeParticle(x + hw, y, m, radius, false)),
    addParticle(engine, makeParticle(x, y + hh, m, radius, false)),
    addParticle(engine, makeParticle(x - hw, y, m, radius, false)),
  ];
  const centre = addParticle(engine, makeParticle(x, y, m, radius + 2, false));
  const links = [];
  const link = (a, b, stiff) => links.push(
    addConstraint(engine, makeConstraint(a, b, stiff, breakAt)),
  );
  // the ring: corner - midpoint - corner, all the way round
  for (let i = 0; i < 4; i++) {
    link(corners[i], mids[i], 1);
    link(mids[i], corners[(i + 1) % 4], 1);
  }
  link(corners[0], corners[2], 0.9);
  link(corners[1], corners[3], 0.9);
  link(mids[0], mids[2], 0.9);
  link(mids[1], mids[3], 0.9);
  for (const p of [...corners, ...mids]) link(centre, p, 1);
  return { points: [...corners, ...mids, centre], links };
}

// A rope: a chain of small light particles. The first point is the anchor
// end the player welds or holds; the last is the free end.
function buildRope(engine, x, y, angle, len, segments) {
  const points = [];
  const links = [];
  const dx = Math.cos(angle) * len / segments;
  const dy = Math.sin(angle) * len / segments;
  let prev = null;
  for (let i = 0; i <= segments; i++) {
    const p = addParticle(
      engine, makeParticle(x + dx * i, y + dy * i, 0.25, 4, false),
    );
    points.push(p);
    if (prev) links.push(addConstraint(engine, makeConstraint(prev, p, 0.9, 0)));
    prev = p;
  }
  return { points, links };
}

// Spawn one part of `type` centred at (x, y) with rotation `angle`.
// Returns the part record, or null for an unknown type.
export function spawnPart(engine, type, x, y, angle) {
  angle = angle || 0;
  switch (type) {
    case 'beam': {
      // Heavy steel: a 150px beam masses 3.0 so a rolling crate cannot
      // sag the deck into a valley it cannot climb out of.
      const bar = buildBar(engine, x, y, angle, 150, 3.0, 7, 1.5);
      return newPart(engine, 'beam', bar.points, bar.links, { length: 150 });
    }
    case 'plank': {
      const bar = buildBar(engine, x, y, angle, 90, 1.2, 6, 1.3);
      return newPart(engine, 'plank', bar.points, bar.links, { length: 90 });
    }
    case 'wheel': {
      // Hub physics radius is 6, not the drawn 20: the rim points sit
      // 20px from the hub with radius 6, so a hub radius of 20 would
      // overlap its own rim (20+6 > 20) and collideParticles would push
      // hub and rim apart every step, pumping energy into the wheel
      // until it jittered and bounced forever instead of settling.
      const hub = addParticle(engine, makeParticle(x, y, 1.6, 6, false));
      hub.tag = 'wheel';
      // a ring of rim points keeps the wheel round and rolling
      const rim = [];
      const links = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const p = addParticle(engine, makeParticle(
          x + Math.cos(a) * 20, y + Math.sin(a) * 20, 0.4, 6, false,
        ));
        rim.push(p);
        links.push(addConstraint(engine, makeConstraint(hub, p, 1, 0)));
        const prev = rim[(i + 7) % 8];
        if (prev) links.push(addConstraint(engine, makeConstraint(prev, p, 1, 0)));
      }
      return newPart(engine, 'wheel', [hub, ...rim], links, { radius: 20 });
    }
    case 'spring': {
      const a = addParticle(engine, makeParticle(x - 28, y, 0.8, 7, false));
      const b = addParticle(engine, makeParticle(x + 28, y, 0.8, 7, false));
      const link = addConstraint(engine, makeConstraint(a, b, 0.22, 0));
      // rest length is longer than the spawn gap: it pushes apart on release
      link.rest = 84;
      return newPart(engine, 'spring', [a, b], [link], { rest: 84 });
    }
    case 'rope': {
      const rope = buildRope(engine, x, y, angle, 110, 7);
      return newPart(engine, 'rope', rope.points, rope.links, { length: 110 });
    }
    case 'balloon': {
      const p = addParticle(engine, makeParticle(x, y, 0.5, 12, false));
      p.tag = 'balloon';
      return newPart(engine, 'balloon', [p], [], { lift: 1250, radius: 26 });
    }
    case 'rocket': {
      const body = buildBar(engine, x, y, angle, 64, 1.4, 7, 1.5);
      return newPart(engine, 'rocket', body.points, body.links, {
        length: 64, thrust: 2600, fired: false, fuel: 1.6,
      });
    }
    case 'weight': {
      const p = addParticle(engine, makeParticle(x, y, 7, 13, false));
      return newPart(engine, 'weight', [p], [], { radius: 13 });
    }
    case 'box': {
      const box = buildBox(engine, x, y, 52, 52, 1.8, 8, 1.25);
      return newPart(engine, 'box', box.points, box.links, { size: 52 });
    }
    case 'bumper': {
      const p = addParticle(engine, makeParticle(x, y, 1.1, 15, false));
      p.tag = 'bumper';
      return newPart(engine, 'bumper', [p], [], { radius: 15 });
    }
    default:
      return null;
  }
}

// Weld two parts together. A wheel welds by its hub alone — one link, so
// it can still spin on its axle. Anything else gets two links, the nearest
// pair and the next-nearest pair that uses fresh points, which triangulates
// the joint so beams stay at the angle they were welded at. Returns how
// many links were made.
export function weldParts(engine, partA, partB) {
  // a wheel's axle is its hub: the first point
  if (partA.type === 'wheel' || partB.type === 'wheel') {
    const wheel = partA.type === 'wheel' ? partA : partB;
    const other = partA.type === 'wheel' ? partB : partA;
    const hub = wheel.points[0];
    let best = null, bestD = 60;
    for (const p of other.points) {
      const d = Math.hypot(p.x - hub.x, p.y - hub.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best) return 0;
    addConstraint(engine, makeConstraint(hub, best, 1, 0));
    return 1;
  }
  const pairs = [];
  const usedA = new Set(), usedB = new Set();
  for (let round = 0; round < 2; round++) {
    let bestA = null, bestB = null, bestD = 60;
    for (const a of partA.points) {
      if (usedA.has(a)) continue;
      for (const b of partB.points) {
        if (usedB.has(b)) continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < bestD) { bestD = d; bestA = a; bestB = b; }
      }
    }
    if (!bestA) break;
    pairs.push([bestA, bestB]);
    usedA.add(bestA);
    usedB.add(bestB);
  }
  for (const [a, b] of pairs) addConstraint(engine, makeConstraint(a, b, 1, 0));
  return pairs.length;
}

// Centre of a part, for labels, the ghost preview and challenge checks.
export function partCentre(part) {
  let x = 0, y = 0;
  for (const p of part.points) { x += p.x; y += p.y; }
  return { x: x / part.points.length, y: y / part.points.length };
}

// Remove a part and every constraint touching it.
export function removePart(engine, part) {
  const gone = new Set(part.points);
  engine.particles = engine.particles.filter((p) => !gone.has(p));
  engine.constraints = engine.constraints.filter(
    (c) => !gone.has(c.a) && !gone.has(c.b),
  );
}

// Move a whole part so its centre lands at (x, y), keeping its shape.
export function movePartTo(part, x, y) {
  const c = partCentre(part);
  const dx = x - c.x, dy = y - c.y;
  for (const p of part.points) {
    p.x += dx; p.y += dy; p.px += dx; p.py += dy;
  }
}

// Rotate a part around its centre by `angle` radians.
export function rotatePart(part, angle) {
  const c = partCentre(part);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (const p of part.points) {
    const dx = p.x - c.x, dy = p.y - c.y;
    p.x = c.x + dx * cos - dy * sin;
    p.y = c.y + dx * sin + dy * cos;
    p.px = p.x; p.py = p.y;
  }
  part.angle = (part.angle || 0) + angle;
}
