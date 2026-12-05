// audio.js — the ship's sounds, synthesised with WebAudio. No audio file
// is loaded: the engine, the scan and the discovery chime are all built
// from oscillators, so the game stays silent on disk and offline.

export function buildAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine hum: two detuned saws through a low-pass, pitch follows throttle.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 42;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 42 * 1.5;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 220;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      osc2.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type = 'sine', vol = 0.18, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    setEngine(throttle) {
      if (!ctx || muted) return;
      if (engineGain) engineGain.gain.setTargetAtTime(0.02 + throttle * 0.06, ctx.currentTime, 0.1);
      if (engineOsc) engineOsc.frequency.setTargetAtTime(42 + throttle * 38, ctx.currentTime, 0.1);
    },
    scan() { blip(880, 0.12, 'sine', 0.16); blip(1320, 0.18, 'sine', 0.12, 0.09); },
    discovery() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.35, 'sine', 0.16, i * 0.09)); },
    mine() { blip(220, 0.1, 'square', 0.1); blip(180, 0.14, 'square', 0.1, 0.08); },
    click() { blip(660, 0.06, 'sine', 0.1); },
    alarm() { blip(196, 0.25, 'square', 0.12); blip(196, 0.25, 'square', 0.12, 0.3); },
    anomaly() { blip(1046, 0.15, 'sine', 0.14); blip(1568, 0.25, 'sine', 0.12, 0.12); },
    flare() { blip(110, 0.5, 'sawtooth', 0.14); blip(110, 0.5, 'sawtooth', 0.14, 0.55); },
    lock() { blip(740, 0.08, 'sine', 0.12); blip(988, 0.12, 'sine', 0.12, 0.08); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
  };
}
