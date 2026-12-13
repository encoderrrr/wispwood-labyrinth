// audio.js — every sound in Wispwood, synthesized with WebAudio.
// One job: a soft woodland hush, footsteps, chimes, creaks and fanfares.
// No audio files; the context wakes on the first click or key press.

let ctx = null;
let master = null;
let muted = false;
let hushNodes = null;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startHush();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

// Filtered noise, breathing slowly: wind in the hedge tops.
function startHush() {
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.022;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(); lfo.start();
  hushNodes = { src, gain };
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, freq, gain, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  step(sprint) { noiseBurst(0.07, sprint ? 900 : 620, 0.045); },
  bump() { tone(96, 0.09, { type: 'triangle', gain: 0.1, slide: -30 }); },
  gem(n) { tone(880 + (n % 8) * 90, 0.22, { gain: 0.12 }); tone(1760 + (n % 8) * 90, 0.3, { gain: 0.05, delay: 0.04 }); },
  key() { tone(659, 0.16, { type: 'triangle', gain: 0.16 }); tone(988, 0.28, { type: 'triangle', gain: 0.16, delay: 0.1 }); },
  gate() { noiseBurst(0.5, 240, 0.14); tone(140, 0.55, { type: 'sawtooth', gain: 0.045, slide: 90 }); },
  locked() { tone(220, 0.12, { type: 'square', gain: 0.05 }); tone(185, 0.16, { type: 'square', gain: 0.05, delay: 0.1 }); },
  oil() { tone(523, 0.14, { gain: 0.1, slide: 180 }); },
  flare() { noiseBurst(0.45, 1600, 0.1); tone(1180, 0.4, { gain: 0.06, slide: 700 }); },
  hurt() { tone(392, 0.25, { type: 'sawtooth', gain: 0.12, slide: -220 }); noiseBurst(0.2, 500, 0.1); },
  wardenNear() { tone(1175, 0.18, { type: 'sine', gain: 0.035, slide: -160 }); },
  click() { tone(740, 0.06, { type: 'triangle', gain: 0.08 }); },
  depthClear() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.15, delay: i * 0.13 }));
  },
  victory() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.65, { type: 'triangle', gain: 0.16, delay: i * 0.16 }));
    noiseBurst(1.4, 3200, 0.035, 0.2);
  },
  defeat() { [440, 415, 349, 262].forEach((f, i) => tone(f, 0.6, { type: 'triangle', gain: 0.13, delay: i * 0.22 })); },
};
