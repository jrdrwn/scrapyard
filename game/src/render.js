// render.js — everything the player sees, drawn on one canvas.
// The scene is a scrapyard at golden hour: gradient sky, drifting clouds,
// distant crane silhouettes, and a dirt ground. Materials carry texture:
// wood grain on planks, rust speckles on beams, stitched fabric on balloons.

import { partCentre } from './parts.js';
import { WORLD_W, WORLD_H, GROUND_Y } from './world.js';

// Pre-rendered textures, made once from tiny offscreen canvases so the
// per-frame cost stays low.
function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#b98a4e';
  g.fillRect(0, 0, 128, 32);
  g.strokeStyle = 'rgba(90,55,20,0.5)';
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    const y = 4 + i * 5;
    g.moveTo(0, y);
    g.bezierCurveTo(40, y + 3, 80, y - 3, 128, y + 2);
    g.stroke();
  }
  g.fillStyle = 'rgba(70,40,10,0.35)';
  g.beginPath(); g.ellipse(30, 16, 4, 2.5, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(95, 12, 3, 2, 0, 0, Math.PI * 2); g.fill();
  return c;
}

function makeMetalTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8f96';
  g.fillRect(0, 0, 128, 32);
  // rust speckles and scratches
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 128, y = Math.random() * 32;
    g.fillStyle = `rgba(${140 + Math.random() * 60 | 0},${60 + Math.random() * 30 | 0},20,${0.25 + Math.random() * 0.4})`;
    g.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(40,42,48,0.5)';
  g.beginPath(); g.moveTo(0, 6); g.lineTo(128, 4); g.stroke();
  g.beginPath(); g.moveTo(0, 26); g.lineTo(128, 28); g.stroke();
  return c;
}

let textures = null;
function getTextures() {
  if (!textures) textures = { wood: makeWoodTexture(), metal: makeMetalTexture() };
  return textures;
}

// Clouds drift slowly; cranes stand on the horizon.
const clouds = [];
for (let i = 0; i < 7; i++) {
  clouds.push({
    x: Math.random() * WORLD_W, y: 40 + Math.random() * 130,
    s: 0.6 + Math.random() * 0.9, v: 4 + Math.random() * 7,
  });
}

function drawSky(ctx, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  grad.addColorStop(0, '#f7b267');
  grad.addColorStop(0.45, '#f4845f');
  grad.addColorStop(0.75, '#8d6b9e');
  grad.addColorStop(1, '#4a4e7a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // sun, low and warm
  const sun = ctx.createRadialGradient(1080, 130, 10, 1080, 130, 120);
  sun.addColorStop(0, 'rgba(255,236,180,0.95)');
  sun.addColorStop(0.4, 'rgba(255,200,120,0.55)');
  sun.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(940, 0, 280, 280);
  // clouds
  ctx.fillStyle = 'rgba(255,235,220,0.75)';
  for (const cl of clouds) {
    const x = ((cl.x + t * cl.v) % (WORLD_W + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(x, cl.y, 52 * cl.s, 16 * cl.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 34 * cl.s, cl.y + 6, 36 * cl.s, 13 * cl.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 36 * cl.s, cl.y + 7, 30 * cl.s, 11 * cl.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCranes(ctx) {
  ctx.strokeStyle = 'rgba(52,40,64,0.55)';
  ctx.fillStyle = 'rgba(52,40,64,0.55)';
  ctx.lineWidth = 5;
  // two distant tower cranes, simple silhouettes
  const crane = (x, h) => {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y); ctx.lineTo(x, GROUND_Y - h);
    ctx.moveTo(x - 90, GROUND_Y - h + 26); ctx.lineTo(x + 130, GROUND_Y - h + 26);
    ctx.moveTo(x, GROUND_Y - h); ctx.lineTo(x - 30, GROUND_Y - h - 34);
    ctx.moveTo(x, GROUND_Y - h); ctx.lineTo(x + 60, GROUND_Y - h - 20);
    ctx.stroke();
    ctx.fillRect(x - 14, GROUND_Y - h + 26, 28, 16);
    ctx.beginPath(); ctx.moveTo(x + 96, GROUND_Y - h + 26); ctx.lineTo(x + 96, GROUND_Y - h + 58); ctx.stroke();
    ctx.fillRect(x + 88, GROUND_Y - h + 58, 16, 12);
  };
  crane(180, 240);
  crane(1120, 190);
  // a pile of scrap silhouettes on the horizon
  ctx.beginPath();
  ctx.moveTo(560, GROUND_Y); ctx.lineTo(600, GROUND_Y - 42); ctx.lineTo(640, GROUND_Y - 18);
  ctx.lineTo(690, GROUND_Y - 52); ctx.lineTo(740, GROUND_Y); ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, scene) {
  // dirt with a grassy top edge
  const dirt = ctx.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
  dirt.addColorStop(0, '#7a5a38');
  dirt.addColorStop(1, '#4c3420');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#6f9e4f';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 8);
  // speckles
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 160; i++) {
    const x = (i * 97) % WORLD_W;
    const y = GROUND_Y + 12 + ((i * 53) % (WORLD_H - GROUND_Y - 16));
    ctx.fillRect(x, y, 3, 2);
  }
  // the chasm, when the bridge challenge is on
  if (scene.challenge === 'bridge') {
    ctx.fillStyle = '#241a12';
    ctx.fillRect(470, GROUND_Y, 240, WORLD_H - GROUND_Y);
    ctx.fillStyle = 'rgba(255,120,60,0.25)';
    ctx.fillRect(470, GROUND_Y + 4, 240, 3);
    // approach ramps at the cliff edges
    ctx.fillStyle = '#7a5a38';
    ctx.beginPath(); ctx.moveTo(428, GROUND_Y); ctx.lineTo(478, GROUND_Y - 14); ctx.lineTo(478, GROUND_Y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(702, GROUND_Y - 14); ctx.lineTo(752, GROUND_Y); ctx.lineTo(702, GROUND_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b5a48';
    ctx.fillRect(550, 636, 80, WORLD_H - 636);
    ctx.fillStyle = '#7d6b58';
    ctx.fillRect(550, 636, 80, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(570, 660, 4, 50);
    ctx.fillRect(602, 680, 4, 40);
    ctx.fillStyle = '#e8e0d0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE CHASM', 590, GROUND_Y + 46);
  }
}

// Draw a thick line between two points with a texture pattern.
function texturedBar(ctx, a, b, halfWidth, texture, edge) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(ang);
  ctx.fillStyle = ctx.createPattern(texture, 'repeat');
  ctx.fillRect(0, -halfWidth, len, halfWidth * 2);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, -halfWidth, len, halfWidth * 2);
  ctx.restore();
}

function drawPart(ctx, part, t) {
  const tex = getTextures();
  const pts = part.points;
  if (part.type === 'beam' || part.type === 'plank' || part.type === 'rocket') {
    const a = pts[0], b = pts[pts.length - 1];
    const strain = Math.max(...part.links.map((l) => l.strain || 0));
    if (part.type === 'beam') {
      texturedBar(ctx, a, b, 8, tex.metal, '#3a3d44');
      // rivets at the ends
      ctx.fillStyle = '#2c2e33';
      for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (part.type === 'plank') {
      texturedBar(ctx, a, b, 7, tex.wood, '#5d3f16');
    } else {
      texturedBar(ctx, a, b, 8, tex.metal, '#7a1f1f');
      // rocket nose + fins, drawn at the front end
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.moveTo(b.x + nx * 16, b.y + ny * 16);
      ctx.lineTo(b.x - ny * 9, b.y + nx * 9);
      ctx.lineTo(b.x + ny * 9, b.y - nx * 9);
      ctx.closePath(); ctx.fill();
      if (part.fired && part.fuel > 0) {
        // flame from the back end
        const fx = a.x - nx * 10, fy = a.y - ny * 10;
        const flick = 18 + Math.random() * 22;
        const fl = ctx.createLinearGradient(fx, fy, fx - nx * flick, fy - ny * flick);
        fl.addColorStop(0, 'rgba(255,220,90,0.95)');
        fl.addColorStop(0.5, 'rgba(255,120,40,0.8)');
        fl.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = fl;
        ctx.beginPath();
        ctx.moveTo(fx - ny * 8, fy + nx * 8);
        ctx.lineTo(fx - nx * flick, fy - ny * flick);
        ctx.lineTo(fx + ny * 8, fy - nx * 8);
        ctx.closePath(); ctx.fill();
      }
    }
    if (strain > 0.55) {
      // a stressed beam glows faintly red at its middle
      const m = pts[Math.floor(pts.length / 2)] || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      ctx.fillStyle = `rgba(255,60,30,${(strain - 0.55) * 1.4})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, 10, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }

  if (part.type === 'wheel') {
    const hub = pts[0];
    const r = part.radius || 20;
    const sq = hub.squash || 1;
    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.scale(1 / Math.sqrt(sq), sq);
    ctx.fillStyle = '#2b2d33';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#55595f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8a8f96';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + t * 0.001;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4)); ctx.stroke();
    }
    ctx.fillStyle = '#c8a24a';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  if (part.type === 'spring') {
    const a = pts[0], b = pts[1];
    ctx.strokeStyle = '#d7dee8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const coils = 7;
    const dx = (b.x - a.x) / coils, dy = (b.y - a.y) / coils;
    const px = -dy / (Math.hypot(dx, dy) || 1) * 9;
    const py = dx / (Math.hypot(dx, dy) || 1) * 9;
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const off = i % 2 === 0 ? 1 : -1;
      ctx.lineTo(a.x + dx * i + px * off, a.y + dy * i + py * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#8a8f96';
    for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill(); }
    return;
  }

  if (part.type === 'rope') {
    ctx.strokeStyle = '#c9a06a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    return;
  }

  if (part.type === 'balloon' || part.type === 'capsule') {
    const p = pts[0];
    const r = part.type === 'capsule' ? 20 : 26;
    ctx.save();
    ctx.translate(p.x, p.y);
    // string
    ctx.strokeStyle = 'rgba(60,40,30,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, r * 0.8); ctx.lineTo(0, r + 16); ctx.stroke();
    if (part.type === 'capsule') {
      // the capsule: a riveted steel pod with a window
      ctx.fillStyle = '#b9c2cc';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5d6b7a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7ec8e3';
      ctx.beginPath(); ctx.arc(0, -3, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3d4a58';
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      // balloon: stitched fabric panels, highlight, knot
      const g = ctx.createRadialGradient(-8, -10, 4, 0, 0, r + 4);
      g.addColorStop(0, '#ff8fa3');
      g.addColorStop(0.6, '#e63956');
      g.addColorStop(1, '#a4133c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,10,40,0.5)';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.9 * (1 - Math.abs(i) * 0.4), r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-8, -11, 6, 4, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a4133c';
      ctx.beginPath(); ctx.moveTo(-4, r - 1); ctx.lineTo(4, r - 1); ctx.lineTo(0, r + 6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (part.type === 'weight') {
    const p = pts[0];
    const r = part.radius || 13;
    const sq = p.squash || 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1 / Math.sqrt(sq), sq);
    ctx.fillStyle = '#3f434b';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#202329'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c8a24a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('5t', 0, 1);
    ctx.restore();
    return;
  }

  if (part.type === 'box') {
    ctx.fillStyle = '#b98a4e';
    ctx.strokeStyle = '#5d3f16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // cross planks + stencil mark
    ctx.strokeStyle = 'rgba(93,63,22,0.7)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
    return;
  }

  if (part.type === 'bumper') {
    const p = pts[0];
    const r = part.radius || 15;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rr = i % 2 === 0 ? r + 5 : r - 2;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4d05';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
}

// The ghost preview: where the part will land, with snap grid dots.
export function drawGhost(ctx, type, x, y, angle, snap) {
  const gx = snap ? Math.round(x / 20) * 20 : x;
  const gy = snap ? Math.round(y / 20) * 20 : y;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  const len = type === 'beam' ? 150 : type === 'plank' ? 90 : type === 'rope' ? 110 : 60;
  const dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
  if (type === 'wheel' || type === 'weight' || type === 'bumper' || type === 'balloon') {
    const r = type === 'wheel' ? 20 : type === 'weight' ? 13 : type === 'bumper' ? 15 : 26;
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.stroke();
  } else if (type === 'box') {
    ctx.strokeRect(gx - 26, gy - 26, 52, 52);
  } else if (type === 'spring') {
    ctx.beginPath(); ctx.arc(gx - 28, gy, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(gx + 28, gy, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx - 28, gy); ctx.lineTo(gx + 28, gy); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(gx - dx, gy - dy); ctx.lineTo(gx + dx, gy + dy); ctx.stroke();
  }
  ctx.restore();
  return { x: gx, y: gy };
}

// Dust puffs and sparks from impacts and breaks.
export function drawParticles(ctx, fx) {
  for (const p of fx) {
    const life = p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + (1 - life) * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The challenge goal markers: the ring, the goal line, the tower label.
export function drawGoal(ctx, scene, t) {
  if (scene.challenge === 'launch' && scene.ring) {
    const pulse = 1 + Math.sin(t * 0.004) * 0.06;
    ctx.save();
    ctx.translate(scene.ring.x, scene.ring.y);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, scene.ring.r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(0, 0, scene.ring.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TARGET', 0, 4);
    ctx.restore();
  }
  if (scene.challenge === 'bridge' && scene.goal) {
    ctx.save();
    ctx.strokeStyle = '#7ee081';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(730, GROUND_Y - 120); ctx.lineTo(730, GROUND_Y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7ee081';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('GOAL', 738, GROUND_Y - 96);
    ctx.restore();
  }
  if (scene.challenge === 'tower' && scene.anchor) {
    // the crane: a mast on the right and an arm holding the wrecking ball
    ctx.strokeStyle = '#3a3d44';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(640, GROUND_Y); ctx.lineTo(640, 90); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(640, 90); ctx.lineTo(scene.anchor.x, scene.anchor.y); ctx.stroke();
    ctx.fillStyle = '#3a3d44';
    ctx.fillRect(628, 78, 24, 24);
    // the wrecking ball itself
    const b = scene.ball;
    if (b) {
      ctx.fillStyle = '#2b2d33';
      ctx.beginPath(); ctx.arc(b.x, b.y, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#55595f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(scene.anchor.x, scene.anchor.y);
      for (const p of scene.ropePts) ctx.lineTo(p.x, p.y);
      ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

// The big win banner, drawn over the scene when a challenge is won.
export function drawBanner(ctx, banner) {
  if (!banner) return;
  const a = Math.min(1, banner.age / 300);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(WORLD_W / 2, 170);
  ctx.fillStyle = 'rgba(20,16,28,0.82)';
  const w = 560, h = 110;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner.title, 0, -14);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(banner.sub, 0, 28);
  ctx.restore();
}

// One frame: sky, cranes, ground, goal, parts, effects, banner.
export function drawFrame(ctx, state, t) {
  ctx.save();
  if (state.shake > 0.5) {
    ctx.translate(
      (Math.random() - 0.5) * state.shake,
      (Math.random() - 0.5) * state.shake,
    );
  }
  drawSky(ctx, t);
  drawCranes(ctx);
  drawGround(ctx, state.scene);
  drawGoal(ctx, state.scene, t);
  for (const part of state.parts) drawPart(ctx, part, t);
  // Challenge props (crate, capsule, tower boxes) live in sceneParts, not
  // state.parts, but they are visible parts of the scene too.
  for (const part of state.sceneParts || []) drawPart(ctx, part, t);
  drawParticles(ctx, state.fx);
  if (state.ghost) {
    drawGhost(ctx, state.ghost.type, state.ghost.x, state.ghost.y, state.ghost.angle, state.snap);
  }
  drawBanner(ctx, state.banner);
  ctx.restore();
  state.shake *= 0.88;
  if (state.shake < 0.5) state.shake = 0;
}
