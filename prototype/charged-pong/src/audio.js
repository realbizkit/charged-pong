window.CP = window.CP || {};

// Tiny WebAudio chiptune synth: square/triangle beeps and noise bursts.
CP.Audio = function (cfg) {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : cfg.audio.volume;
    master.connect(ctx.destination);
    return true;
  }

  function beep(freq, dur, type, vol, slideTo, delay) {
    if (!ensure()) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol == null ? 0.6 : vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, vol) {
    if (!ensure()) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = vol || 0.6;
    s.buffer = buf;
    s.connect(g).connect(master);
    s.start();
  }

  const sfx = {
    fire: (e) => beep(e.sign > 0 ? 520 + e.q * 60 : 300 + e.q * 40, 0.12, 'square', 0.4, e.sign > 0 ? 880 : 180),
    sign: (e) => beep(e.sign > 0 ? 740 : 330, 0.05, 'square', 0.3),
    paddle: () => beep(240, 0.07, 'square', 0.5, 320),
    wall: () => beep(160, 0.04, 'triangle', 0.4),
    merge: () => beep(660, 0.08, 'triangle', 0.4, 990),
    ready: () => beep(1200, 0.05, 'triangle', 0.18, 1500),
    round: () => [440, 660].forEach((f, i) => beep(f, 0.14, 'square', 0.4, null, i * 0.12)),
    damage: (e) => { noise(0.25 + Math.min(0.3, e.amount / 60), 0.7); beep(110, 0.3, 'sawtooth', 0.5, 40); },
    empty: () => beep(110, 0.06, 'square', 0.3),
    start: () => [330, 440, 660].forEach((f, i) => beep(f, 0.1, 'square', 0.4, null, i * 0.09)),
    gameover: () => [520, 440, 360, 260, 180].forEach((f, i) => beep(f, 0.2, 'square', 0.5, null, i * 0.15)),
  };

  return {
    resume() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    play(name, e) { if (sfx[name]) sfx[name](e || {}); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : cfg.audio.volume;
      return muted;
    },
    get muted() { return muted; },
  };
};
