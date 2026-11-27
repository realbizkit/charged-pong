// Game shell: fixed-step loop, mode state machine and match logic. No DOM except the rAF loop
// and WebAudio (through ./audio). The UI reads `game.view` once per frame and calls the action
// methods below; the simulation itself lives in ../core/physics.
import { CONFIG, type Config, type ModeKey } from '../core/config';
import { createState, step } from '../core/physics';
import type { GameEvent, SimState } from '../core/types';
import { createAudio, playEventSound, type AudioPlayer } from './audio';

export type GameMode = 'title' | 'play' | 'roundover' | 'over' | 'paused';

export interface Match {
  /** 1 = single match, otherwise best-of-N rounds. */
  format: number;
  mode: ModeKey;
  wins: [number, number];
  round: number;
  /** Winner of the last finished round (0, 1, or -1 for a draw). */
  lastWinner: number;
}

/**
 * Small, flat snapshot of everything the Vue UI needs. The engine mutates it in place once per
 * frame; the UI copies primitives out of it, so Vue never touches the 240 Hz simulation state.
 */
export interface GameView {
  mode: GameMode;
  /** Title-screen focus: 0 = game mode row, 1 = match format row. */
  menuRow: number;
  matchMode: ModeKey;
  format: number;
  locked: boolean;
  wins0: number;
  wins1: number;
  round: number;
  /** Increments whenever a new round is created. */
  roundId: number;
  hp0: number;
  hp1: number;
  /** +1 / -1 = shared sign announced in Repel mode, 0 = none. */
  roundSign: number;
  /** 0..1 opacity of the "this round: all balls +/-" banner. */
  bannerAlpha: number;
  /** Round winner: 0 / 1, -1 = draw, null while running. */
  winner: number | null;
  muted: boolean;
}

const BANNER_SECONDS = 2.2;

export class Game {
  readonly cfg: Config;
  readonly audio: AudioPlayer;
  mode: GameMode = 'title';
  menuRow = 0;
  state: SimState;
  match: Match;
  roundId = 0;
  readonly view: GameView;

  private eventListeners = new Set<(e: GameEvent) => void>();
  private resetListeners = new Set<() => void>();

  constructor(cfg: Config = CONFIG, audio: AudioPlayer = createAudio(cfg)) {
    this.cfg = cfg;
    this.audio = audio;
    this.state = createState(cfg, cfg.modes.default);
    this.match = {
      format: cfg.match.defaultFormat,
      mode: cfg.modes.default,
      wins: [0, 0],
      round: 1,
      lastWinner: -1,
    };
    this.view = {
      mode: this.mode,
      menuRow: 0,
      matchMode: this.match.mode,
      format: this.match.format,
      locked: false,
      wins0: 0,
      wins1: 0,
      round: 1,
      roundId: 0,
      hp0: cfg.match.health,
      hp1: cfg.match.health,
      roundSign: 0,
      bannerAlpha: 0,
      winner: null,
      muted: false,
    };
    this.updateView();
  }

  // ---- subscriptions -------------------------------------------------------------------------

  /** Subscribe to simulation events (particles, shake, ...). Audio is wired internally. */
  onEvent(fn: (e: GameEvent) => void): () => void {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  /** Called whenever `state` is replaced (new round, mode change) so input can re-sync. */
  onReset(fn: () => void): () => void {
    this.resetListeners.add(fn);
    return () => this.resetListeners.delete(fn);
  }

  private replaceState() {
    this.state = createState(this.cfg, this.match.mode);
    this.resetListeners.forEach((fn) => fn());
  }

  // ---- match flow ----------------------------------------------------------------------------

  private newRound() {
    this.replaceState();
    this.mode = 'play';
    this.roundId++;
  }

  startMatch() {
    this.match.wins = [0, 0];
    this.match.round = 1;
    this.newRound();
    this.audio.play('start');
  }

  private roundEnded(winner: number) {
    const m = this.match;
    m.lastWinner = winner;
    if (winner === 0 || winner === 1) m.wins[winner]++;
    if (winner >= 0 && m.wins[winner as 0 | 1] >= Math.ceil(m.format / 2)) {
      this.mode = 'over';
      this.audio.play('gameover');
    } else {
      this.mode = 'roundover';
      this.audio.play('round');
    }
  }

  // ---- actions (called by input and UI) ------------------------------------------------------

  /** Enter / tap: start a match, continue to the next round, or rematch. */
  start() {
    if (this.mode === 'title' || this.mode === 'over') this.startMatch();
    else if (this.mode === 'roundover') {
      if (this.match.lastWinner >= 0) this.match.round++;
      this.newRound();
      this.audio.play('start');
    }
  }

  selectFormat(f: number) {
    if (this.match.format !== f) {
      this.match.format = f;
      this.audio.play('sign', { sign: 1 });
    }
  }

  selectMode(m: ModeKey) {
    if (this.match.mode !== m) {
      this.match.mode = m;
      this.replaceState();
      this.audio.play('sign', { sign: -1 });
    }
  }

  moveMenuRow(dir: number) {
    this.menuRow = (this.menuRow + dir + 2) % 2;
  }

  /** Cycle the option of the focused menu row. */
  menuChoose(dir: number) {
    const cfg = this.cfg;
    if (this.menuRow === 0) {
      const list = cfg.modes.list;
      this.selectMode(list[(list.indexOf(this.match.mode) + dir + list.length) % list.length]);
    } else {
      const list = cfg.match.formats;
      this.selectFormat(list[(list.indexOf(this.match.format) + dir + list.length) % list.length]);
    }
  }

  focusMenuRow(row: number) {
    this.menuRow = row;
  }

  back() {
    if (this.mode === 'over') this.mode = 'title';
  }

  togglePause() {
    if (this.mode === 'play') this.mode = 'paused';
    else if (this.mode === 'paused') this.mode = 'play';
  }

  toggleMute(): boolean {
    return this.audio.toggleMute();
  }

  /** Call from any user gesture so the browser unlocks audio. */
  gesture() {
    this.audio.resume();
  }

  // ---- loop ----------------------------------------------------------------------------------

  private pump() {
    const evs = this.state.events;
    for (const e of evs) {
      this.eventListeners.forEach((fn) => fn(e));
      playEventSound(this.audio, e);
      if (e.type === 'gameover') this.roundEnded(e.winner);
    }
    evs.length = 0;
  }

  /** Advance the simulation by `dt` real seconds (fixed internal timestep). */
  private acc = 0;
  advance(dt: number) {
    if (this.mode !== 'play' && this.mode !== 'roundover' && this.mode !== 'over') return;
    this.acc += dt;
    const h = this.cfg.physics.timestep;
    while (this.acc >= h) {
      step(this.state, h);
      this.pump();
      this.acc -= h;
    }
  }

  updateView() {
    const v = this.view;
    const { state, match } = this;
    v.mode = this.mode;
    v.menuRow = this.menuRow;
    v.matchMode = match.mode;
    v.format = match.format;
    v.locked = this.cfg.modes.defs[match.mode].locked;
    v.wins0 = match.wins[0];
    v.wins1 = match.wins[1];
    v.round = match.round;
    v.roundId = this.roundId;
    v.hp0 = Math.ceil(state.players[0].health);
    v.hp1 = Math.ceil(state.players[1].health);
    v.roundSign = state.roundSign;
    v.bannerAlpha =
      this.mode === 'play' && state.roundSign !== 0 && state.time < BANNER_SECONDS
        ? Math.round(Math.min(1, (BANNER_SECONDS - state.time) * 2) * 20) / 20
        : 0;
    v.winner = state.winner;
    v.muted = this.audio.muted;
  }

  /**
   * Start the animation-frame loop. `onFrame` runs after each simulation update and view refresh
   * (draw the playfield, sync Vue). Returns a function that stops the loop.
   */
  run(onFrame: (dt: number, clock: number) => void): () => void {
    let last = performance.now();
    let clock = 0;
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      this.advance(dt);
      this.updateView();
      onFrame(dt, clock);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }
}
