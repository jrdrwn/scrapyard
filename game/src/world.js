// world.js — the scrapyard scene and its three challenges.
// The world owns the static ground, the challenge setups and the win checks.
// It knows nothing about the canvas or the mouse; main.js asks it what the
// player has to do and whether they have done it yet.

import { addSegment, addStaticCircle, makeParticle, addParticle, makeConstraint, addConstraint } from './physics.js';
import { spawnPart, partCentre } from './parts.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 640;

// Challenge ids, in toolbar order.
export const CHALLENGES = [
  { id: 'free',    name: 'Free Play',   blurb: 'No goal — just build wild things' },
  { id: 'bridge',  name: 'Bridge the Gap', blurb: 'Span the chasm and roll the crate across' },
  { id: 'launch',  name: 'Launch the Capsule', blurb: 'Land the capsule inside the ring' },
  { id: 'tower',   name: 'Topple the Tower', blurb: 'Knock the stacked tower flat with a wrecking ball' },
];

// Build the static ground for a challenge. Returns the scene record:
// { challenge, segments, goal, crate, capsule, towerBoxes, ring, ... }
export function buildScene(engine, challengeId) {
  engine.segments.length = 0;
  engine.circles.length = 0;
  const scene = { challenge: challengeId, goal: null, crate: null, capsule: null, towerBoxes: [], ring: null, ball: null, anchor: null, won: false, score: 0 };

  // The flat yard floor, always there in free play.
  if (challengeId === 'free') {
    addSegment(engine, 0, GROUND_Y, WORLD_W, GROUND_Y, 0.6, 0.15);
    addSegment(engine, 0, 0, 0, WORLD_H, 0.4, 0.3); // left wall
    addSegment(engine, WORLD_W, 0, WORLD_W, WORLD_H, 0.4, 0.3); // right wall
    return scene;
  }

  if (challengeId === 'bridge') {
    // Two cliffs with a chasm between them. The crate starts on the left.
    // The chasm is two beams wide, with one joint resting on a rock pillar.
    addSegment(engine, 0, GROUND_Y, 470, GROUND_Y, 0.6, 0.15);
    addSegment(engine, 710, GROUND_Y, WORLD_W, GROUND_Y, 0.6, 0.15);
    // chasm walls, so a fallen crate rests at the bottom instead of vanishing
    addSegment(engine, 470, GROUND_Y, 470, WORLD_H, 0.4, 0.2);
    addSegment(engine, 710, GROUND_Y, 710, WORLD_H, 0.4, 0.2);
    addSegment(engine, 470, WORLD_H, 710, WORLD_H, 0.6, 0.1);
    // approach ramps: the deck sits a little above the cliff tops, so a
    // short ramp at each edge lets the crate roll up onto it
    addSegment(engine, 428, GROUND_Y, 478, GROUND_Y - 14, 0.5, 0.1);
    addSegment(engine, 702, GROUND_Y - 14, 752, GROUND_Y, 0.5, 0.1);
    // a rock pillar mid-chasm: the bridge joint rests on it
    addSegment(engine, 550, WORLD_H, 550, 636, 0.7, 0.1);
    addSegment(engine, 630, WORLD_H, 630, 636, 0.7, 0.1);
    addSegment(engine, 550, 636, 630, 636, 0.7, 0.1);
    addSegment(engine, 0, 0, 0, WORLD_H, 0.4, 0.3);
    addSegment(engine, WORLD_W, 0, WORLD_W, WORLD_H, 0.4, 0.3);
    const crate = spawnPart(engine, 'box', 150, GROUND_Y - 40, 0);
    crate.tag = 'crate';
    for (const p of crate.points) p.tag = 'crate';
    scene.crate = crate;
    scene.goal = { x: 710, y: GROUND_Y, text: 'Roll the crate past this line' };
    return scene;
  }

  if (challengeId === 'launch') {
    addSegment(engine, 0, GROUND_Y, WORLD_W, GROUND_Y, 0.6, 0.15);
    addSegment(engine, 0, 0, 0, WORLD_H, 0.4, 0.3);
    addSegment(engine, WORLD_W, 0, WORLD_W, WORLD_H, 0.4, 0.3);
    // a launch ramp on the left and a bouncy bumper mid-field
    addSegment(engine, 90, GROUND_Y, 300, GROUND_Y - 130, 0.3, 0.25);
    addStaticCircle(engine, 560, GROUND_Y - 18, 18, 0.85);
    // the ring: a glowing target zone floating on the right
    scene.ring = { x: 1060, y: 300, r: 62 };
    const capsule = spawnPart(engine, 'balloon', 210, GROUND_Y - 190, 0);
    // the capsule is a weight the player must loft: swap the balloon point
    // for a plain heavy one and keep the balloon look in the renderer
    capsule.type = 'capsule';
    capsule.lift = 0; // no free float: the player has to launch it
    capsule.points[0].mass = 2.2;
    capsule.points[0].invMass = 1 / 2.2;
    capsule.points[0].radius = 16;
    capsule.points[0].tag = 'capsule';
    capsule.tag = 'capsule';
    scene.capsule = capsule;
    scene.goal = { x: 1060, y: 300, text: 'Land the capsule inside the ring' };
    return scene;
  }

  if (challengeId === 'tower') {
    addSegment(engine, 0, GROUND_Y, WORLD_W, GROUND_Y, 0.6, 0.15);
    addSegment(engine, 0, 0, 0, WORLD_H, 0.4, 0.3);
    addSegment(engine, WORLD_W, 0, WORLD_W, WORLD_H, 0.4, 0.3);
    // a stack of crates on the right, five high, slightly offset for drama
    const tower = [];
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y - 26 - row * 52;
      const x = 980 + (row % 2 === 0 ? 0 : 6);
      const box = spawnPart(engine, 'box', x, y, 0);
      box.tag = 'tower';
      for (const p of box.points) p.tag = 'tower';
      const c = partCentre(box);
      box.startX = c.x;
      box.startY = c.y;
      tower.push(box);
    }
    scene.towerBoxes = tower;
    // the crane: an anchor high above the yard, a rope and a heavy ball.
    // The anchor sits close enough that a good swing reaches the tower:
    // rope 364px from (820, 200) puts the ball's rest point at (820, 564),
    // and its arc crosses the tower (x 980) at y ~527 — straight through
    // the stack's middle rows — so a solid swing ploughs through the
    // tower instead of clipping its top and sailing over the rest.
    const anchor = addParticle(engine, makeParticle(820, 200, 1, 6, true));
    anchor.tag = 'anchor';
    scene.anchor = anchor;
    let prev = anchor;
    const ropePts = [anchor];
    for (let i = 1; i <= 14; i++) {
      const p = addParticle(engine, makeParticle(820, 200 + i * 26, 0.3, 5, false));
      p.tag = 'wreckrope';
      addConstraint(engine, makeConstraint(prev, p, 0.95, 0));
      ropePts.push(p);
      prev = p;
    }
    // Ball physics radius 20 (drawn 24): the last rope point sits 26px
    // away with radius 5, so a radius of 24 would overlap it (24+5 > 26)
    // and collideParticles would shove ball and rope apart every step,
    // pumping energy into the pendulum and making its swing erratic.
    // Heavy ball: mass 12 so one good swing carries enough momentum to
    // shove the whole stack, not just clip the top boxes off it.
    const ball = addParticle(engine, makeParticle(820, 200 + 14 * 26, 12, 20, false));
    ball.tag = 'wreckball';
    addConstraint(engine, makeConstraint(prev, ball, 1, 0));
    scene.ball = ball;
    scene.ropePts = ropePts;
    scene.goal = { x: 980, y: GROUND_Y - 130, text: 'Knock the tower flat' };
    return scene;
  }

  return scene;
}

// ---- win checks ----------------------------------------------------------

// Bridge: the crate's centre has crossed the far cliff edge and is resting
// near the ground on the right side.
export function checkBridge(scene) {
  if (!scene.crate) return false;
  const c = partCentre(scene.crate);
  return c.x > 730 && c.y > GROUND_Y - 80;
}

// Launch: the capsule's centre is inside the ring.
export function checkLaunch(scene) {
  if (!scene.capsule || !scene.ring) return false;
  const c = partCentre(scene.capsule);
  const dx = c.x - scene.ring.x, dy = c.y - scene.ring.y;
  return Math.hypot(dx, dy) < scene.ring.r - 8;
}

// Tower: at least three of the five tower boxes have been knocked out of
// place — shoved sideways by more than their own width, or dropped well
// below where they started. Three of five is the tower coming down; the
// wrecking ball only has to reach the stack, not scatter every last box.
export function checkTower(scene) {
  if (scene.towerBoxes.length === 0) return false;
  let down = 0;
  for (const box of scene.towerBoxes) {
    const c = partCentre(box);
    const shoved = Math.abs(c.x - box.startX) > 50;
    const dropped = c.y - box.startY > 50;
    if (shoved || dropped) down++;
  }
  return down >= 3;
}

export function checkWin(scene) {
  if (scene.won) return false;
  let won = false;
  if (scene.challenge === 'bridge') won = checkBridge(scene);
  else if (scene.challenge === 'launch') won = checkLaunch(scene);
  else if (scene.challenge === 'tower') won = checkTower(scene);
  if (won) scene.won = true;
  return won;
}

// Score: base 1000 for the win, minus 5 per scrap part spent, plus a speed
// bonus that fades over two minutes. Free play scores nothing.
export function scoreFor(scene, partsUsed, elapsedSeconds) {
  const speedBonus = Math.max(0, Math.round(400 - elapsedSeconds * 3));
  return 1000 + speedBonus - partsUsed * 5;
}
