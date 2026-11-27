import type { Config, ModeKey } from './config';

export interface PlayerInput {
  /** -1 = up, 0 = none, 1 = down (keyboard). */
  move: number;
  /** Touch/pointer steering target (field y); null when not steering. */
  targetY: number | null;
  fire: boolean;
  /** Edge-triggered request to flip the charge sign; cleared by the simulation. */
  signToggle: boolean;
  /** Fire held via an on-screen button (merged into `fire` by the input layer). */
  touchFire?: boolean;
}

export interface Player {
  id: 0 | 1;
  /** Direction this player shoots in (+1 right, -1 left). */
  dir: 1 | -1;
  x: number;
  y: number;
  /** Smoothed vertical velocity, used for momentum transfer. */
  vy: number;
  /** Keyboard-driven paddle velocity (elastic movement). */
  vel: number;
  health: number;
  energy: number;
  len: number;
  wasFull: boolean;
  sign: number;
  signLocked: boolean;
  charging: boolean;
  chargeT: number;
  cooldown: number;
  input: PlayerInput;
}

export interface TrailPoint {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Signed charge. */
  q: number;
  /** Mass (conserved on merge). */
  m: number;
  /** Player id that shot it (or last dominant owner after a merge). */
  owner: number;
  trail: TrailPoint[];
}

/** Events emitted by the simulation; consumed by audio, particles and the match state machine. */
export type GameEvent =
  | { type: 'fire'; player: number; q: number; sign: number }
  | { type: 'sign'; player: number; sign: number }
  | { type: 'ready'; player: number }
  | { type: 'empty'; player: number }
  | { type: 'paddle'; x: number; y: number; q: number; player: number }
  | { type: 'wall'; x: number; y: number }
  | { type: 'merge'; x: number; y: number; q: number }
  | { type: 'damage'; player: number; amount: number; q: number; x: number; y: number }
  | { type: 'gameover'; winner: number };

export interface SimState {
  cfg: Config;
  mode: ModeKey;
  /** +1 / -1 for the shared sign in Repel mode, 0 otherwise. */
  roundSign: number;
  time: number;
  balls: Ball[];
  players: [Player, Player];
  events: GameEvent[];
  nextId: number;
  /** 0 / 1 = player index, -1 = draw, null while the round is running. */
  winner: number | null;
  over: boolean;
}
