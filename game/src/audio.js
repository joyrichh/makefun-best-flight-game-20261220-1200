// Procedural audio: rotor chop, winch whine, radio beeps, rescue chime.
// No audio files — everything is oscillators and filtered noise, and
// nothing starts until the player's first interaction (autoplay rules).

export function makeAudio() {
  let ctx = null, rotorGain = null, rotorOsc = null, noiseGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    // Rotor: low sawtooth through a chopping LFO + broadband noise wash.
    rotorOsc = ctx.createOscillator();
    rotorOsc.type = 'sawtooth'; rotorOsc.frequency.value = 38;
    const chop = ctx.createOscillator(); chop.frequency.value = 11.5;
    const chopGain = ctx.createGain(); chopGain.gain.value = 0.5;
    rotorGain = ctx.createGain(); rotorGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    chop.connect(chopGain); chopGain.connect(rotorGain.gain);
    rotorOsc.connect(lp); lp.connect(rotorGain); rotorGain.connect(ctx.destination);
    rotorOsc.start(); chop.start();

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
    noise.connect(bp); bp.connect(noiseGain); noiseGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function blip(freq, dur = 0.12, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (rotorGain) rotorGain.gain.value = 0; if (noiseGain) noiseGain.gain.value = 0; },
    get muted() { return muted; },
    update(rotor, collective, speed) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      rotorOsc.frequency.setTargetAtTime(26 + rotor * 26, t, 0.1);
      rotorGain.gain.setTargetAtTime(rotor * (0.05 + collective * 0.05), t, 0.1);
      noiseGain.gain.setTargetAtTime(rotor * 0.02 + speed * 0.0006, t, 0.15);
    },
    beep() { blip(880, 0.1, 'square', 0.07); },
    warn() { blip(196, 0.22, 'square', 0.12); blip(196, 0.22, 'square', 0.12, 0.28); },
    hook() { blip(520, 0.14, 'triangle', 0.18); blip(780, 0.18, 'triangle', 0.18, 0.13); },
    delivered() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.24, 'triangle', 0.16, i * 0.12)); },
    crash() { blip(70, 0.7, 'sawtooth', 0.3); blip(48, 0.9, 'square', 0.22, 0.08); },
    winch(on) { if (on) blip(1240, 0.08, 'sine', 0.05); },
  };
}
