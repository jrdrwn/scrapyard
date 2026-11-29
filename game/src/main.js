// main.js — the game loop and the wiring between engine, world, renderer,
// input and audio. Owns the game state: parts, tools, undo stack, effects,
// banners and the score. Also exposes a small debug handle (window.__scrapyard)
// so automated playtests can build, launch and win without a mouse.

import { makeEngine, stepEngine } from './physics.js';
import {
  spawnPart, weldParts, removePart, movePartTo, rotatePart, partCentre, PART_TYPES,
} from './parts.js';
import {
  WORLD_W, WORLD_H, GROUND_Y, CHALLENGES, buildScene, checkWin, scoreFor,
} from './world.js';
import { drawFrame } from './render.js';
import { buildToolbar, makeKeyHandler, attachPointer } from './input.js';
import {
  makeAudio, playThud, playCreak, playBoing, playPop, playWhoosh, playWin, playClick,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD_W;
canvas.height = WORLD_H;

const engine = makeEngine();
const audio = makeAudio();

// ---- state ---------------------------------------------------------------
const state = {
  parts: [],          // player-built parts (challenge props live in scene)
  scene: null,        // current challenge scene
  challenge: 'free',
  tool: 'place',      // place | move | weld | delete
  selectedPart: 'beam',
  ghost: null,        // {type, x, y, angle} or null
  ghostAngle: 0,
  snap: true,
  playing: true,
  windOn: false,
  gravity: 980,
  undoStack: [],      // part records, newest last
  fx: [],             // dust / spark particles
  shake: 0,
  banner: null,       // {title, sub, age}
  score: 0,
  partsUsed: 0,
  challengeStart: 0,
  selected: null,     // part being dragged / deleted
  dragOffset: null,
  weldFirst: null,    // first part picked for welding
  lastThudAt: 0,
};

let sceneParts = []; // challenge props (crate, capsule, tower, ...)

function allParts() {
  return [...state.parts, ...sceneParts];
}

// ---- effects ---------------------------------------------------------------
function burst(x, y, color, n, size) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 120;
    state.fx.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.5 + Math.random() * 0.5, maxLife: 1,
      size: size * (0.6 + Math.random() * 0.8),
      color,
    });
  }
  if (state.fx.length > 300) state.fx.splice(0, state.fx.length - 300);
}

engine.onImpact = (p, strength) => {
  const now = performance.now();
  if (strength > 6) {
    state.shake = Math.min(14, state.shake + strength * 0.5);
    burst(p.x, p.y + p.radius * 0.5, 'rgba(190,170,140,0.9)', 5, 4);
  }
  if (now - state.lastThudAt > 90) {
    state.lastThudAt = now;
    playThud(audio, Math.min(1, strength / 16));
  }
};

engine.onBreak = (c) => {
  const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
  burst(mx, my, 'rgba(255,200,90,0.9)', 10, 3);
  playCreak(audio, 0.9);
  state.shake = Math.min(14, state.shake + 4);
};

// Balloon lift and rocket thrust are per-frame forces, applied by the
// engine once per substep so they share gravity's timestep.
engine.forces = (dt) => applyPartForces(dt);

function applyPartForces(dt) {
  for (const part of allParts()) {
    if (part.type === 'balloon') {
      const p = part.points[0];
      if (!p.fixed) {
        // upward acceleration: in verlet terms, move the previous position
        // down so the next step carries the point up
        p.py += part.lift * dt * dt * 0.9;
      }
    }
    if (part.type === 'rocket' && part.fired && part.fuel > 0) {
      part.fuel -= dt;
      const a = part.points[0], b = part.points[part.points.length - 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      for (const p of part.points) {
        if (p.fixed) continue;
        p.py -= ny * part.thrust * dt * dt * 1.1;
        p.px -= nx * part.thrust * dt * dt * 1.1;
      }
      if (Math.random() < 0.5) {
        burst(a.x, a.y, 'rgba(255,180,80,0.9)', 2, 3);
      }
    }
  }
}

// ---- challenge setup -------------------------------------------------------
function pickChallenge(id) {
  const found = CHALLENGES.find((c) => c.id === id);
  if (!found) return;
  // clear the yard: player parts and challenge props alike
  for (const part of state.parts) removePart(engine, part);
  for (const part of sceneParts) removePart(engine, part);
  engine.particles = engine.particles.filter((p) => p.fixed === false && p.tag !== 'anchor' && p.tag !== 'wreckrope' && p.tag !== 'wreckball');
  engine.constraints = engine.constraints.filter((c) => !c.broken && c.a.tag !== 'anchor' && c.b.tag !== 'anchor' && c.a.tag !== 'wreckrope' && c.b.tag !== 'wreckrope' && c.a.tag !== 'wreckball' && c.b.tag !== 'wreckball');
  state.parts = [];
  sceneParts = [];
  state.undoStack = [];
  state.banner = null;
  state.score = 0;
  state.partsUsed = 0;
  state.challenge = id;
  state.challengeStart = performance.now();
  state.scene = buildScene(engine, id);
  // collect the scene's props as parts so the renderer draws them
  if (state.scene.crate) sceneParts.push(state.scene.crate);
  if (state.scene.capsule) sceneParts.push(state.scene.capsule);
  for (const b of state.scene.towerBoxes) sceneParts.push(b);
  toolbar.setStatus(found.blurb);
  playClick(audio);
}

// ---- placing, moving, welding, deleting ------------------------------------
function placePartAt(x, y) {
  const type = state.selectedPart;
  const gx = state.snap ? Math.round(x / 20) * 20 : x;
  const gy = state.snap ? Math.round(y / 20) * 20 : y;
  const part = spawnPart(engine, type, gx, gy, state.ghostAngle);
  if (!part) return;
  state.parts.push(part);
  state.undoStack.push(part);
  state.partsUsed++;
  playClick(audio);
  burst(gx, gy, 'rgba(255,255,255,0.5)', 4, 3);
}

function partAt(x, y) {
  // nearest part whose centre (or any point) is close to the cursor
  let best = null, bestD = 42;
  for (const part of allParts()) {
    for (const p of part.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}

function undo() {
  const part = state.undoStack.pop();
  if (!part) return;
  removePart(engine, part);
  state.parts = state.parts.filter((p) => p !== part);
  sceneParts = sceneParts.filter((p) => p !== part);
  playClick(audio);
}

function clearAll() {
  for (const part of state.parts) removePart(engine, part);
  state.parts = [];
  state.undoStack = [];
  state.banner = null;
  playClick(audio);
}

function fireRockets() {
  let fired = false;
  for (const part of allParts()) {
    if (part.type === 'rocket' && !part.fired) {
      part.fired = true;
      fired = true;
    }
  }
  if (fired) playWhoosh(audio);
}

// ---- toolbar hooks ---------------------------------------------------------
const toolbar = buildToolbar(document.body, {
  selectPart(type) {
    state.selectedPart = type;
    state.tool = 'place';
    toolbar.setActivePart(type);
    playClick(audio);
  },
  selectTool(name) {
    state.tool = name;
    state.weldFirst = null;
    if (name !== 'place') toolbar.setActivePart(null);
    playClick(audio);
  },
  rotate() {
    state.ghostAngle += Math.PI / 8;
    if (state.selected) rotatePart(state.selected, Math.PI / 8);
    playClick(audio);
  },
  undo,
  clearAll,
  toggleSnap(btn) {
    state.snap = !state.snap;
    if (btn) btn.textContent = state.snap ? 'Snap: ON' : 'Snap: OFF';
    playClick(audio);
  },
  playPause() {
    state.playing = !state.playing;
    toolbar.playBtn.textContent = state.playing ? '⏸ Pause' : '▶ Play';
    playClick(audio);
  },
  toggleWind(btn) {
    state.windOn = !state.windOn;
    engine.wind = state.windOn ? 160 : 0;
    if (btn) btn.textContent = state.windOn ? 'Wind: ON' : 'Wind: OFF';
    playClick(audio);
  },
  setGravity(v) {
    state.gravity = v;
    engine.gravity = v;
    toolbar.gravVal.textContent = String(v);
  },
  toggleSound(btn) {
    audio.enabled = !audio.enabled;
    if (btn) btn.textContent = audio.enabled ? '🔊 Sound' : '🔇 Muted';
  },
  pickChallenge,
  fireRockets,
  deleteSelected() {
    if (state.selected) {
      removePart(engine, state.selected);
      state.parts = state.parts.filter((p) => p !== state.selected);
      state.selected = null;
    }
  },
  cancelTool() {
    state.tool = 'place';
    state.weldFirst = null;
    toolbar.setActivePart(state.selectedPart);
  },
});

document.addEventListener('keydown', makeKeyHandler(state, {
  playPause: () => toolbar.playBtn.click(),
  rotate: () => { state.ghostAngle += Math.PI / 8; if (state.selected) rotatePart(state.selected, Math.PI / 8); },
  toggleSnap: () => { state.snap = !state.snap; },
  selectTool: (name) => { state.tool = name; state.weldFirst = null; },
  fireRockets,
  deleteSelected: () => {
    if (state.selected) {
      removePart(engine, state.selected);
      state.parts = state.parts.filter((p) => p !== state.selected);
      state.selected = null;
    }
  },
  undo,
  selectPart: (type) => {
    state.selectedPart = type;
    state.tool = 'place';
    toolbar.setActivePart(type);
  },
  cancelTool: () => { state.tool = 'place'; state.weldFirst = null; },
}));

attachPointer(canvas, {
  pointerDown(x, y, button) {
    audio.ensure();
    if (button === 2) {
      const part = partAt(x, y);
      if (part && state.parts.includes(part)) {
        removePart(engine, part);
        state.parts = state.parts.filter((p) => p !== part);
        playPop(audio);
      }
      return;
    }
    if (state.tool === 'place') {
      placePartAt(x, y);
      return;
    }
    const part = partAt(x, y);
    if (!part) return;
    if (state.tool === 'delete') {
      if (state.parts.includes(part)) {
        removePart(engine, part);
        state.parts = state.parts.filter((p) => p !== part);
        playPop(audio);
      }
      return;
    }
    if (state.tool === 'weld') {
      if (!state.weldFirst) {
        state.weldFirst = part;
        burst(partCentre(part).x, partCentre(part).y, 'rgba(126,224,129,0.9)', 6, 3);
      } else if (part !== state.weldFirst) {
        const made = weldParts(engine, state.weldFirst, part);
        if (made > 0) {
          playClick(audio);
          burst(partCentre(part).x, partCentre(part).y, 'rgba(126,224,129,0.9)', 8, 3);
        }
        state.weldFirst = null;
      }
      return;
    }
    // move tool: grab the part and drag it
    state.selected = part;
    const c = partCentre(part);
    state.dragOffset = { x: c.x - x, y: c.y - y };
    for (const p of part.points) { p.px = p.x; p.py = p.y; }
  },
  pointerMove(x, y, dragging) {
    if (state.tool === 'place') {
      state.ghost = { type: state.selectedPart, x, y, angle: state.ghostAngle };
    } else {
      state.ghost = null;
    }
    if (dragging && state.selected && state.tool === 'move') {
      movePartTo(state.selected, x + state.dragOffset.x, y + state.dragOffset.y);
    }
  },
  pointerUp() {
    state.selected = null;
    state.dragOffset = null;
  },
  pointerLeave() {
    state.ghost = null;
  },
});

// ---- the loop --------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (state.playing) {
    stepEngine(engine, dt);
    // dust drifts
    for (const f of state.fx) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 60 * dt;
      f.life -= dt;
    }
    state.fx = state.fx.filter((f) => f.life > 0);
    // win check, once per challenge
    maybeWin();
    if (state.banner) state.banner.age += dt * 1000;
  }
  state.sceneParts = sceneParts;
  drawFrame(ctx, state, now);
  requestAnimationFrame(frame);
}

// The renderer draws state.parts and state.sceneParts; sceneParts lives in
// this module (challenge props: crate, capsule, tower boxes), so hand it to
// the state each frame. Without this the challenge props simulate but are
// never drawn — an invisible crate, capsule and tower.

// Check the win condition and, on a win, raise the banner and score.
// Used by the frame loop and by the scripted stepper alike.
function maybeWin() {
  if (state.scene && !state.scene.won && state.challenge !== 'free') {
    if (checkWin(state.scene)) {
      const elapsed = (performance.now() - state.challengeStart) / 1000;
      state.score = scoreFor(state.scene, state.partsUsed, elapsed);
      const titles = {
        bridge: 'BRIDGE HOLDS!',
        launch: 'TARGET HIT!',
        tower: 'TOWER DOWN!',
      };
      state.banner = {
        title: titles[state.challenge] || 'YOU WIN!',
        sub: `Score ${state.score} — ${state.partsUsed} parts used`,
        age: 0,
      };
      playWin(audio);
      burst(WORLD_W / 2, 200, 'rgba(255,209,102,0.95)', 30, 5);
    }
  }
}

// ---- boot ------------------------------------------------------------------
pickChallenge('free');
toolbar.setActivePart('beam');
requestAnimationFrame(frame);

// ---- debug / playtest handle ----------------------------------------------
// Lets a scripted browser build, launch and win without a mouse. The game
// itself never calls these; they exist so screenshots and playtests can set
// up a scene deterministically.
window.__scrapyard = {
  state, engine,
  place(type, x, y, angle) {
    const part = spawnPart(engine, type, x, y, angle || 0);
    if (part) { state.parts.push(part); state.undoStack.push(part); state.partsUsed++; }
    return part;
  },
  weld(a, b) { return weldParts(engine, a, b); },
  pickChallenge,
  fireRockets,
  step(seconds) {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) {
      stepEngine(engine, 1 / 60);
      maybeWin();
    }
  },
  kick(x, y, vx, vy) {
    // shove the nearest particle: set its previous position so the next
    // step carries it at (vx, vy) px/s. Playtests use it to swing the
    // wrecking ball and launch the capsule.
    let best = null, bestD = 80;
    for (const p of engine.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best) return false;
    // velocity is displacement per substep (1/120 s), so divide by 120
    best.px = best.x - vx / 120;
    best.py = best.y - vy / 120;
    return true;
  },
  win() { return state.scene ? state.scene.won : false; },
  score() { return state.score; },
  parts() { return state.parts.length; },
};
