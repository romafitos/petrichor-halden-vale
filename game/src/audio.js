// Procedural WebAudio: engine drone, wind, scoop splash, drop whoosh, stall
// warning. No audio files. Silent until the first user gesture.
export function makeAudio() {
  let ctx = null, engineOsc = null, engineOsc2 = null, engineGain = null, windGain = null, windSrc = null;
  let enabled = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    // Engine: two detuned saws through a lowpass.
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'sawtooth'; engineOsc2.frequency.value = 55.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 1.2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp); engineOsc2.connect(lp); lp.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); engineOsc2.start();
    // Wind: looped noise buffer through a bandpass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(bp); bp.connect(windGain); windGain.connect(ctx.destination);
    windSrc.start();
    enabled = true;
    return true;
  }
  function resume() { if (ensure() && ctx.state === 'suspended') ctx.resume(); }
  function setEngine(throttle, speed, stalled) {
    if (!enabled || !ctx) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(48 + throttle * 62 + speed * 0.25, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(48.6 + throttle * 62 + speed * 0.25, t, 0.08);
    engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.09, speed * 0.0011), t, 0.15);
    if (stalled) {
      // Stall warble: wobble the engine gain.
      engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05 + Math.sin(t * 14) * 0.015, t, 0.03);
    }
  }
  function blip(freq, dur, vol, type = 'sine') {
    if (!enabled || !ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  function noiseBurst(dur, vol, freq) {
    if (!enabled || !ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start();
  }
  return {
    resume,
    setEngine,
    scoop() { noiseBurst(0.7, 0.25, 900); },
    drop() { noiseBurst(1.1, 0.3, 500); },
    warn() { blip(880, 0.18, 0.12, 'square'); },
    win() { blip(523, 0.3, 0.15); setTimeout(() => blip(659, 0.3, 0.15), 180); setTimeout(() => blip(784, 0.5, 0.15), 360); },
    lose() { blip(220, 0.5, 0.15, 'sawtooth'); setTimeout(() => blip(165, 0.7, 0.15, 'sawtooth'), 250); },
  };
}
