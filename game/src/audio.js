// All sound is synthesised with WebAudio: no audio files, nothing to fetch.
// The context is created on the first user gesture (browsers block it before that);
// every call is guarded, so a missing or muted context never breaks the game.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let cheerNoise = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    } catch {
      return null;
    }
  }

  function noiseBuffer(seconds) {
    const c = ensure();
    if (!c) return null;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function blip(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      osc.connect(g).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur + 0.02);
    } catch {
      // Sound is decoration; never let it take the game down.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    kick(power) {
      blip(150 + power * 60, 0.09, 'sine', 0.25 + power * 0.3, 55);
    },
    bounce() {
      blip(220, 0.05, 'triangle', 0.08, 140);
    },
    click() {
      blip(660, 0.06, 'square', 0.08);
    },
    whistle(long) {
      if (muted) return;
      const c = ensure();
      if (!c) return;
      try {
        const dur = long ? 0.9 : 0.35;
        const osc = c.createOscillator();
        const g = c.createGain();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        osc.type = 'square';
        osc.frequency.value = 2350;
        lfo.type = 'sine';
        lfo.frequency.value = 32;
        lfoGain.gain.value = 120;
        lfo.connect(lfoGain).connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.03);
        g.gain.setValueAtTime(0.12, c.currentTime + dur - 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
        osc.connect(g).connect(c.destination);
        osc.start();
        lfo.start();
        osc.stop(c.currentTime + dur + 0.02);
        lfo.stop(c.currentTime + dur + 0.02);
      } catch {
        // See above.
      }
    },
    cheer() {
      if (muted) return;
      const c = ensure();
      if (!c) return;
      try {
        if (!cheerNoise) cheerNoise = noiseBuffer(1.2);
        const src = c.createBufferSource();
        src.buffer = cheerNoise;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 900;
        filter.Q.value = 0.6;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.22, c.currentTime + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.15);
        src.connect(filter).connect(g).connect(c.destination);
        src.start();
        src.stop(c.currentTime + 1.2);
        blip(523, 0.25, 'triangle', 0.1);
        setTimeout(() => blip(659, 0.3, 'triangle', 0.1), 120);
        setTimeout(() => blip(784, 0.4, 'triangle', 0.1), 240);
      } catch {
        // See above.
      }
    },
  };
}
