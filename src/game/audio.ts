// Tiny WebAudio chiptune synth: square/triangle beeps and noise bursts. No assets.
import type { Config } from '../core/config';
import type { GameEvent } from '../core/types';

export type SfxName =
  'fire' | 'sign' | 'paddle' | 'wall' | 'merge' | 'ready' | 'round' | 'damage' | 'empty' | 'start' | 'gameover';

interface SfxParams {
  sign?: number;
  q?: number;
  amount?: number;
}

export interface AudioPlayer {
  /** Call from a user gesture so the browser allows playback. */
  resume(): void;
  play(name: SfxName, params?: SfxParams): void;
  /** Returns the new muted state. */
  toggleMute(): boolean;
  readonly muted: boolean;
}

export function createAudio(cfg: Config): AudioPlayer {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;

  function ensure(): boolean {
    if (ctx) return true;
    const AC =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : cfg.audio.volume;
    master.connect(ctx.destination);
    return true;
  }

  function beep(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.6,
    slideTo?: number | null,
    delay = 0,
  ) {
    if (!ensure() || !ctx || !master) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur: number, vol = 0.6) {
    if (!ensure() || !ctx || !master) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = vol;
    s.buffer = buf;
    s.connect(g).connect(master);
    s.start();
  }

  const sfx: Record<SfxName, (p: SfxParams) => void> = {
    fire: (p) => {
      const sign = p.sign ?? 1;
      const q = p.q ?? 1;
      beep(sign > 0 ? 520 + q * 60 : 300 + q * 40, 0.12, 'square', 0.4, sign > 0 ? 880 : 180);
    },
    sign: (p) => beep((p.sign ?? 1) > 0 ? 740 : 330, 0.05, 'square', 0.3),
    paddle: () => beep(240, 0.07, 'square', 0.5, 320),
    wall: () => beep(160, 0.04, 'triangle', 0.4),
    merge: () => beep(660, 0.08, 'triangle', 0.4, 990),
    ready: () => beep(1200, 0.05, 'triangle', 0.18, 1500),
    round: () => [440, 660].forEach((f, i) => beep(f, 0.14, 'square', 0.4, null, i * 0.12)),
    damage: (p) => {
      noise(0.25 + Math.min(0.3, (p.amount ?? 0) / 60), 0.7);
      beep(110, 0.3, 'sawtooth', 0.5, 40);
    },
    empty: () => beep(110, 0.06, 'square', 0.3),
    start: () => [330, 440, 660].forEach((f, i) => beep(f, 0.1, 'square', 0.4, null, i * 0.09)),
    gameover: () => [520, 440, 360, 260, 180].forEach((f, i) => beep(f, 0.2, 'square', 0.5, null, i * 0.15)),
  };

  return {
    resume() {
      if (ensure() && ctx && ctx.state === 'suspended') void ctx.resume();
    },
    play(name, params) {
      sfx[name](params ?? {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : cfg.audio.volume;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}

/** Map a simulation event to its sound effect (match-level sounds like 'round' are played by the engine). */
export function playEventSound(audio: AudioPlayer, e: GameEvent): void {
  switch (e.type) {
    case 'fire':
      audio.play('fire', e);
      break;
    case 'sign':
      audio.play('sign', e);
      break;
    case 'paddle':
      audio.play('paddle');
      break;
    case 'wall':
      audio.play('wall');
      break;
    case 'merge':
      audio.play('merge');
      break;
    case 'ready':
      audio.play('ready');
      break;
    case 'damage':
      if (e.amount > 0) audio.play('damage', e);
      break;
    case 'empty':
      audio.play('empty');
      break;
    case 'gameover':
      break; // handled by the match state machine (round vs game over jingle)
  }
}
