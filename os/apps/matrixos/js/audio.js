/* ============================================================
   audio.js — Web Audio: drone ambient + SFX
   Zero dependencies. Honors browser autoplay (needs user gesture).
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;

  let ctx = null;
  let masterGain = null;
  let droneNodes = null;
  let enabled = false;          // user toggled on
  let resumedOnce = false;
  let modeFreq = 55;            // base freq (matrix mode = A1)

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);
    return ctx;
  }

  /* ──────────────── DRONE ──────────────── */
  function startDrone() {
    if (!ctx || droneNodes) return;

    // Two detuned oscillators + a low-passed noise layer + slow LFO on filter
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const o3 = ctx.createOscillator();
    o1.type = 'sawtooth';   o1.frequency.value = modeFreq;
    o2.type = 'sawtooth';   o2.frequency.value = modeFreq * 1.0072; // ~12 cent detune
    o3.type = 'sine';       o3.frequency.value = modeFreq * 2;      // octave shimmer

    const osGain = ctx.createGain();
    osGain.gain.value = 0.06;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 4;

    // Slow LFO on filter cutoff for "breathing"
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;     // very slow
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filter.frequency);

    // Noise layer (filtered)
    const bufferSize = 2 * ctx.sampleRate;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 600;
    noiseFilter.Q.value = 0.7;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.025;

    // wire
    o1.connect(osGain);
    o2.connect(osGain);
    o3.connect(osGain);
    osGain.connect(filter).connect(masterGain);

    noise.connect(noiseFilter).connect(noiseGain).connect(masterGain);

    o1.start(); o2.start(); o3.start();
    lfo.start();
    noise.start();

    droneNodes = { o1, o2, o3, lfo, noise, filter };
  }

  function stopDrone() {
    if (!droneNodes) return;
    const { o1, o2, o3, lfo, noise } = droneNodes;
    try { o1.stop(); o2.stop(); o3.stop(); lfo.stop(); noise.stop(); } catch (e) {}
    droneNodes = null;
  }

  function retuneDrone(freq) {
    modeFreq = freq;
    if (!droneNodes) return;
    const t = ctx.currentTime;
    const ramp = 1.2;
    droneNodes.o1.frequency.linearRampToValueAtTime(freq,        t + ramp);
    droneNodes.o2.frequency.linearRampToValueAtTime(freq * 1.0072, t + ramp);
    droneNodes.o3.frequency.linearRampToValueAtTime(freq * 2,    t + ramp);
  }

  /* ──────────────── SFX ──────────────── */

  // Generic short blip
  function blip({ freq = 880, dur = 0.06, type = 'square', vol = 0.06, attack = 0.002, decay = 0.05 }) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(masterGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // Filter-swept noise burst (alerts, deploys)
  function burst({ from = 2000, to = 200, dur = 0.18, vol = 0.08 }) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    const bs = 0.4 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, bs, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bs; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  // Public SFX library
  const SFX = {
    type:   () => blip({ freq: 1100 + Math.random() * 600, dur: 0.02, vol: 0.012, decay: 0.015 }),
    reply:  () => blip({ freq: 660, dur: 0.08, vol: 0.05, decay: 0.07, type: 'triangle' }),
    boot:   () => burst({ from: 200, to: 3000, dur: 0.45, vol: 0.07 }),
    deploy: () => {
      blip({ freq: 220, dur: 0.12, vol: 0.07, type: 'sawtooth' });
      setTimeout(() => blip({ freq: 330, dur: 0.12, vol: 0.07, type: 'sawtooth' }), 80);
      setTimeout(() => blip({ freq: 440, dur: 0.18, vol: 0.07, type: 'sawtooth' }), 160);
    },
    alert:  () => {
      burst({ from: 3200, to: 800, dur: 0.18, vol: 0.09 });
    },
    toggle: () => blip({ freq: 1320, dur: 0.04, vol: 0.04 }),
    pillRed:  () => {
      // descending detuned chord into red
      [880, 660, 440, 220].forEach((f, i) =>
        setTimeout(() => blip({ freq: f, dur: 0.18, vol: 0.07, type: 'sawtooth' }), i * 120));
    },
    pillBlue: () => {
      // ascending back to matrix
      [220, 440, 660, 880].forEach((f, i) =>
        setTimeout(() => blip({ freq: f, dur: 0.18, vol: 0.07, type: 'triangle' }), i * 120));
    },
  };

  /* ──────────────── public API ──────────────── */
  async function enable() {
    if (enabled) return;
    if (!ensureCtx()) return;
    if (!resumedOnce) {
      try { await ctx.resume(); } catch (e) {}
      resumedOnce = true;
    }
    enabled = true;
    startDrone();
    // fade master in
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t);
    masterGain.gain.linearRampToValueAtTime(0.85, t + 1.2);
    SFX.boot();
  }

  function disable() {
    if (!enabled || !ctx) return;
    enabled = false;
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t);
    masterGain.gain.linearRampToValueAtTime(0, t + 0.5);
    setTimeout(stopDrone, 600);
  }

  function toggle() {
    if (enabled) { disable(); return false; }
    enable();
    return true;
  }

  function setMode(mode) {
    // matrix = A1 (55Hz), zion = D1 (36.71Hz) — warmer, more human
    const freq = mode === 'zion' ? 36.71 : 55;
    retuneDrone(freq);
  }

  function beep(kind) {
    const f = SFX[kind];
    if (f) f();
  }

  MX.audio = { enable, disable, toggle, isEnabled: () => enabled, setMode, beep };
})();
