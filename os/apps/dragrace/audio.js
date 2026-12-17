/* ============================================================
   Dragster — Web Audio sound engine
   All sounds generated procedurally. Toggle via window.AUDIO.setEnabled().
   ============================================================ */

window.AUDIO = (() => {
  let ctx = null;
  let enabled = true;
  let masterGain = null;

  // Engine voices
  let engOsc = null, engOsc2 = null;
  let engFilter = null, engGain = null;
  let engRunning = false;

  // ---------- Init / unlock ----------
  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.6;
      masterGain.connect(ctx.destination);
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    if (!ctx) ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function setEnabled(v) {
    enabled = !!v;
    if (!enabled) {
      stopEngine();
    }
    if (masterGain) {
      masterGain.gain.setTargetAtTime(enabled ? 0.6 : 0, ctx.currentTime, 0.05);
    }
  }
  function isEnabled() { return enabled; }

  // ---------- Engine drone ----------
  function startEngine() {
    if (!enabled || !ensure()) return;
    if (engRunning) return;
    engRunning = true;

    engOsc = ctx.createOscillator();
    engOsc2 = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc2.type = 'square';
    engOsc.frequency.value = 80;
    engOsc2.frequency.value = 80 * 1.005; // slight detune

    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 600;
    engFilter.Q.value = 4;

    engGain = ctx.createGain();
    engGain.gain.value = 0;

    engOsc.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(masterGain);

    engOsc.start();
    engOsc2.start();

    // Fade in
    engGain.gain.cancelScheduledValues(ctx.currentTime);
    engGain.gain.setTargetAtTime(0.10, ctx.currentTime, 0.15);
  }

  function updateEngine(rpm, maxRpm) {
    if (!engRunning || !engOsc) return;
    const r = Math.max(0, Math.min(1, rpm / maxRpm));
    // Frequency scales 80 → 360 Hz
    const f = 80 + r * 320;
    const f2 = f * 1.005;
    engOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.03);
    engOsc2.frequency.setTargetAtTime(f2, ctx.currentTime, 0.03);
    // Filter opens with rpm
    engFilter.frequency.setTargetAtTime(400 + r * 1800, ctx.currentTime, 0.05);
    // Gain rises slightly
    engGain.gain.setTargetAtTime(0.08 + r * 0.10, ctx.currentTime, 0.05);
  }

  function stopEngine() {
    if (!engRunning || !engOsc || !ctx) { engRunning = false; return; }
    const t = ctx.currentTime;
    engGain.gain.cancelScheduledValues(t);
    engGain.gain.setTargetAtTime(0, t, 0.2);
    setTimeout(() => {
      try {
        if (engOsc) engOsc.stop();
        if (engOsc2) engOsc2.stop();
      } catch (_) {}
      engOsc = engOsc2 = engFilter = engGain = null;
      engRunning = false;
    }, 600);
  }

  // ---------- One-shot effects ----------
  function shift(quality = 'good') {
    if (!enabled || !ensure()) return;
    const t = ctx.currentTime;
    // Noise burst
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.15, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = quality === 'perfect' ? 2200 : quality === 'good' ? 1500 : 800;
    f.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(f).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + 0.2);

    // Pitched 'click' for perfect
    if (quality === 'perfect') {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(880, t);
      o.frequency.exponentialRampToValueAtTime(1320, t + 0.15);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.18, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(og).connect(masterGain);
      o.start(t);
      o.stop(t + 0.2);
    }
  }

  function beep(freq = 660, dur = 0.08, gain = 0.18) {
    if (!enabled || !ensure()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(masterGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function tick() { beep(440, 0.08, 0.12); }
  function go()   { beep(880, 0.18, 0.20); }
  function tap()  { beep(1200, 0.04, 0.06); }
  function fail() { beep(180, 0.25, 0.18); }

  function crowd(duration = 1.4) {
    if (!enabled || !ensure()) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.7;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 800;
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.2);
    g.gain.linearRampToValueAtTime(0.10, t + duration * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(f).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + duration + 0.1);
  }

  function tireSquech() {
    if (!enabled || !ensure()) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    src.connect(f).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + 0.7);
  }

  return {
    unlock, setEnabled, isEnabled,
    startEngine, updateEngine, stopEngine,
    shift, tick, go, tap, fail, crowd, tireSquech,
  };
})();
