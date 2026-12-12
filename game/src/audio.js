// Every sound is synthesised with Web Audio on the spot (no sound files): soft footfalls that turn
// glassy on frost, a dull knock on a wall, the ember's crackle, the flare's whoosh, the wisp's
// chime, a gulp of oil, the gloam's sip, the gutter, a dead end's cold fall, and the rising
// chord when an exit is reached.
import { STAR_GAP, STAR_POP } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let noise = null;

  /** Browsers start audio only after a gesture: call this from the first key or click. */
  function wake() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  function tone(freq, time, { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + time);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + time);
    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + time + 0.02);
  }

  function hiss(time, { gain = 0.2, freq = 1200, q = 1, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + time);
    src.connect(filter).connect(env).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + time + 0.02);
  }

  const play = {
    step: (frost) => (frost ? tone(1400 + frost * 300, 0.05, { type: 'triangle', gain: 0.05 }) : hiss(0.05, { gain: 0.09, freq: 500 + Math.random() * 200, q: 3 })),
    bump: () => tone(90, 0.12, { type: 'square', gain: 0.08, slide: 0.6 }),
    ember: () => {
      hiss(0.6, { gain: 0.3, freq: 900, q: 0.7 });
      tone(160, 0.4, { type: 'sawtooth', gain: 0.07, slide: 0.4 });
    },
    flare: () => {
      hiss(0.9, { gain: 0.25, freq: 3000, q: 0.5 });
      tone(330, 0.8, { gain: 0.08, slide: 2 });
    },
    wisp: () => [880, 1175, 1568].forEach((f, k) => tone(f, 0.35, { gain: 0.07, delay: k * 0.07 })),
    flask: () => [392, 523].forEach((f, k) => tone(f, 0.18, { type: 'triangle', gain: 0.12, delay: k * 0.06 })),
    drain: () => tone(600, 0.45, { type: 'sine', gain: 0.12, slide: 0.3 }),
    snuff: () => {
      hiss(1, { gain: 0.25, freq: 300, q: 0.4 });
      tone(220, 1, { type: 'triangle', gain: 0.1, slide: 0.25 });
    },
    // The gate's note, then one note per star, timed with the stars popping in the banner.
    exit: (stars = 1) => [523, 659, 784, 1047].slice(0, 1 + stars).forEach((f, k) => tone(f, 0.7, { type: 'triangle', gain: 0.12, delay: k === 0 ? 0 : STAR_POP + (k - 1) * STAR_GAP })),
    // A dead end's bottom: two cold notes falling, the sound of a wrong turn.
    deadend: () => {
      tone(392, 0.32, { type: 'sine', gain: 0.09 });
      tone(294, 0.5, { type: 'sine', gain: 0.09, delay: 0.14 });
    },
    fizzle: () => hiss(0.15, { gain: 0.1, freq: 2000, q: 2 }),
    click: () => tone(660, 0.06, { type: 'triangle', gain: 0.06 }),
  };

  return {
    wake,
    play,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
