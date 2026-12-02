// Synthesised sound: every effect is a few WebAudio oscillators, no
// audio files. The whole module is inert until the first user gesture
// creates the context, and `muted` silences everything.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let droneNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t);
  }

  return {
    /** Call from a user gesture (or a screenshot stage) to unlock audio. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Pickup chime: pitch climbs with the combo, so a streak sounds hot. */
    pickup(combo) {
      const base = 520 * Math.pow(1.059, Math.min(combo, 12));
      tone(base, 0.12, 'sine', 0.25);
      tone(base * 1.5, 0.16, 'sine', 0.15);
    },
    golden() {
      tone(660, 0.1, 'triangle', 0.25);
      tone(880, 0.14, 'triangle', 0.25);
      tone(1320, 0.22, 'sine', 0.2);
    },
    harpoon() {
      noise(0.08, 0.2, 1800);
      tone(300, 0.08, 'square', 0.08, 140);
    },
    stun() {
      tone(900, 0.18, 'square', 0.1, 300);
    },
    defuse() {
      tone(440, 0.1, 'triangle', 0.2);
      tone(587, 0.16, 'triangle', 0.2);
    },
    explosion() {
      noise(0.5, 0.5, 500);
      tone(90, 0.4, 'sine', 0.4, 35);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.25, 110);
      noise(0.2, 0.25, 900);
    },
    air() {
      tone(700, 0.3, 'sine', 0.15, 1200);
      tone(1050, 0.25, 'sine', 0.1, 1600);
    },
    lowOxygen() {
      tone(180, 0.12, 'sine', 0.2);
      tone(180, 0.12, 'sine', 0.18);
    },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.25, 'triangle', 0.22), i * 110);
      });
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => {
        setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 160);
      });
    },
    click() {
      tone(800, 0.05, 'square', 0.08);
    },
    /** A low underwater drone under the title screen and dives. */
    startDrone() {
      if (!ensure() || muted || droneNodes) return;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 55.7;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 220;
      osc.connect(filt); osc2.connect(filt);
      filt.connect(g); g.connect(master);
      osc.start(); osc2.start();
      droneNodes = { osc, osc2, g };
    },
    stopDrone() {
      if (!droneNodes) return;
      try { droneNodes.osc.stop(); droneNodes.osc2.stop(); } catch { /* already stopped */ }
      droneNodes = null;
    },
  };
}
