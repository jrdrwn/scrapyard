// audio.js — every sound is synthesized with WebAudio. No audio files.
// Thuds are filtered noise plus a low sine, creaks are a wobbling sawtooth,
// boings bend a sine upward, and the win jingle is three little triangle notes.

export function makeAudio() {
  return {
    ctx: null,
    enabled: true,
    // created lazily on the first user gesture, so autoplay rules stay happy
    ensure() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AC();
        } catch (e) {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    // master gain, kept low so a chaotic collapse never gets loud
    master() {
      if (!this.ctx) return null;
      if (!this._master) {
        this._master = this.ctx.createGain();
        this._master.gain.value = 0.35;
        this._master.connect(this.ctx.destination);
      }
      return this._master;
    },
  };
}

// A short burst of noise through a low-pass filter — the body of a thud.
function noiseBurst(audio, duration, cutoff, volume) {
  const ctx = audio.ctx;
  const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  src.connect(filter).connect(gain).connect(audio.master());
  src.start();
}

// A plain oscillator note with a quick envelope.
function tone(audio, type, fromHz, toHz, duration, volume, delay) {
  const ctx = audio.ctx;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, t0);
  if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), t0 + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain).connect(audio.master());
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

// A wooden/metal thud. `strength` 0..1 scales volume and depth.
export function playThud(audio, strength) {
  if (!audio.enabled || !audio.ensure()) return;
  const s = Math.min(1, Math.max(0.1, strength));
  noiseBurst(audio, 0.12, 300 + s * 500, 0.5 * s);
  tone(audio, 'sine', 120 + s * 60, 45, 0.16, 0.6 * s, 0);
}

// A creak: a sawtooth that wobbles down in pitch, like a beam under strain.
export function playCreak(audio, strain) {
  if (!audio.enabled || !audio.ensure()) return;
  const s = Math.min(1, Math.max(0.2, strain));
  tone(audio, 'sawtooth', 220 + s * 120, 90, 0.28, 0.10 * s, 0);
}

// A boing for springs and bumpers: a sine that bends up fast.
export function playBoing(audio) {
  if (!audio.enabled || !audio.ensure()) return;
  tone(audio, 'sine', 140, 620, 0.22, 0.35, 0);
}

// A soft pop for balloons and small snaps.
export function playPop(audio) {
  if (!audio.enabled || !audio.ensure()) return;
  tone(audio, 'sine', 700, 180, 0.09, 0.3, 0);
  noiseBurst(audio, 0.05, 2400, 0.18);
}

// A rocket whoosh: filtered noise that sweeps up, then a low rumble.
export function playWhoosh(audio) {
  if (!audio.enabled || !audio.ensure()) return;
  const ctx = audio.ctx;
  const len = Math.floor(ctx.sampleRate * 0.7);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(300, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 0.6);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.25, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
  src.connect(filter).connect(gain).connect(audio.master());
  src.start();
}

// The win jingle: three rising triangle notes, a little scrapyard fanfare.
export function playWin(audio) {
  if (!audio.enabled || !audio.ensure()) return;
  tone(audio, 'triangle', 523, 523, 0.16, 0.4, 0);
  tone(audio, 'triangle', 659, 659, 0.16, 0.4, 0.14);
  tone(audio, 'triangle', 784, 784, 0.34, 0.45, 0.28);
}

// A click for toolbar buttons and placement.
export function playClick(audio) {
  if (!audio.enabled || !audio.ensure()) return;
  tone(audio, 'square', 880, 660, 0.05, 0.12, 0);
}
