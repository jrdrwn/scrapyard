// input.js — mouse, keyboard and the toolbar.
// The toolbar is plain DOM over the canvas: part buttons, tool buttons and
// the challenge menu. The canvas itself takes drags: click to place a part,
// drag a part to move it, drag with the move tool, right-click or Delete to
// remove. Everything the game needs to know arrives here as small callbacks.

import { PART_TYPES, partTypeByKey } from './parts.js';
import { CHALLENGES } from './world.js';

// Build the toolbar DOM inside `host`. `hooks` are the callbacks main.js
// wires up: selectPart(type), selectTool(name), playPause(), clearAll(),
// undo(), setGravity(v), setWind(on), pickChallenge(id), toggleSound().
export function buildToolbar(host, hooks) {
  const bar = document.createElement('div');
  bar.id = 'toolbar';
  host.appendChild(bar);

  const group = (label) => {
    const g = document.createElement('div');
    g.className = 'group';
    const l = document.createElement('span');
    l.className = 'glabel';
    l.textContent = label;
    g.appendChild(l);
    bar.appendChild(g);
    return g;
  };

  const button = (parent, text, title, onClick, cls) => {
    const b = document.createElement('button');
    b.className = 'tbtn' + (cls ? ' ' + cls : '');
    b.textContent = text;
    b.title = title;
    b.addEventListener('click', onClick);
    parent.appendChild(b);
    return b;
  };

  // Challenge menu
  const cg = group('Challenge');
  for (const c of CHALLENGES) {
    button(cg, c.name, c.blurb, () => hooks.pickChallenge(c.id), 'challenge');
  }

  // Parts
  const pg = group('Parts');
  const partButtons = {};
  for (const t of PART_TYPES) {
    const b = button(pg, `${t.name} [${t.key}]`, `${t.blurb} — ${t.cost} scrap`, () => hooks.selectPart(t.type), 'part');
    partButtons[t.type] = b;
  }

  // Tools
  const tg = group('Tools');
  button(tg, 'Move', 'Drag parts around (M)', () => hooks.selectTool('move'), 'tool');
  button(tg, 'Weld', 'Click two parts to weld them (W)', () => hooks.selectTool('weld'), 'tool');
  button(tg, 'Delete', 'Click a part to remove it (Del)', () => hooks.selectTool('delete'), 'tool');
  button(tg, 'Rotate ⟳', 'Rotate the ghost / selected part (R)', () => hooks.rotate(), 'tool');
  button(tg, 'Undo', 'Undo the last placement (Ctrl+Z)', () => hooks.undo(), 'tool');
  button(tg, 'Clear', 'Remove everything you built', () => hooks.clearAll(), 'tool');
  button(tg, 'Snap: ON', 'Toggle grid snap (G)', (e) => hooks.toggleSnap(e.currentTarget), 'tool');

  // Simulation
  const sg = group('World');
  const playBtn = button(sg, '⏸ Pause', 'Play / pause the simulation (Space)', () => hooks.playPause(), 'tool');
  const windBtn = button(sg, 'Wind: OFF', 'Toggle the wind', (e) => hooks.toggleWind(e.currentTarget), 'tool');
  const grav = document.createElement('label');
  grav.className = 'grav';
  grav.textContent = 'Gravity ';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0'; slider.max = '2000'; slider.value = '980'; slider.step = '20';
  slider.addEventListener('input', () => hooks.setGravity(Number(slider.value)));
  grav.appendChild(slider);
  const gravVal = document.createElement('span');
  gravVal.textContent = '980';
  grav.appendChild(gravVal);
  sg.appendChild(grav);
  button(sg, '🔊 Sound', 'Toggle sound', (e) => hooks.toggleSound(e.currentTarget), 'tool');

  // status line: what to do next, and the score
  const status = document.createElement('div');
  status.id = 'statusline';
  host.appendChild(status);

  return {
    bar, partButtons, playBtn, windBtn, gravVal, status,
    setActivePart(type) {
      for (const [t, b] of Object.entries(partButtons)) {
        b.classList.toggle('active', t === type);
      }
    },
    setStatus(text) { status.textContent = text; },
  };
}

// Keyboard shortcuts. Returns the key handler main.js attaches.
export function makeKeyHandler(state, hooks) {
  return (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'spacebar') { e.preventDefault(); hooks.playPause(); return; }
    if (k === 'r') { hooks.rotate(); return; }
    if (k === 'g') { hooks.toggleSnap(); return; }
    if (k === 'm') { hooks.selectTool('move'); return; }
    if (k === 'w') { hooks.selectTool('weld'); return; }
    if (k === 'f') { hooks.fireRockets(); return; }
    if (k === 'delete' || k === 'backspace') { hooks.deleteSelected(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); hooks.undo(); return; }
    if (k === 'escape') { hooks.cancelTool(); return; }
    const part = partTypeByKey(k);
    if (part) hooks.selectPart(part.type);
  };
}

// Pointer handling on the canvas. Converts client coords to world coords
// (the canvas is scaled to fit the window) and reports drags.
export function attachPointer(canvas, hooks) {
  let down = null; // {x, y, button, moved}
  const toWorld = (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = toWorld(e);
    down = { x: p.x, y: p.y, button: e.button, moved: false };
    hooks.pointerDown(p.x, p.y, e.button);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    if (down && Math.hypot(p.x - down.x, p.y - down.y) > 4) down.moved = true;
    hooks.pointerMove(p.x, p.y, !!down);
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = toWorld(e);
    hooks.pointerUp(p.x, p.y, down ? down.moved : false, down ? down.button : 0);
    down = null;
  });
  canvas.addEventListener('pointerleave', () => {
    hooks.pointerLeave();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
