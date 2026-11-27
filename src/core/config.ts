// Every tunable lives here. Units: logical pixels (the field is 640x360), seconds.

export type ModeKey = 'attract' | 'repel' | 'advanced';
export type CollisionMode = 'merge' | 'bounce' | 'none';

export interface ModeDef {
  label: string;
  /** Starting charge sign per player; 'random' = one shared sign per round, rolled when the round starts. */
  signs: [number, number] | 'random';
  /** Players cannot flip their sign. */
  locked: boolean;
  desc: string;
}

export interface KeyMap {
  up: string;
  down: string;
  sign: string;
  fire: string;
}

export const CONFIG = {
  // Logical resolution (rendered 1:1 on the canvas). top/bottom = playable wall rows; HUD sits above top.
  field: { w: 640, h: 360, top: 24, bottom: 358 }, // top leaves room for the HUD strip

  match: {
    health: 100,
    // Damage dealt to a side = |charge| * damageScale when a ball crosses its back wall.
    damageScale: 4,
    // Offered on the title screen: 1 = single match, otherwise best-of-N rounds.
    formats: [1, 3, 5, 7] as number[],
    defaultFormat: 1,
  },

  // Charge-assignment modes, picked on the title screen.
  modes: {
    default: 'advanced' as ModeKey,
    list: ['attract', 'repel', 'advanced'] as ModeKey[],
    defs: {
      attract: { label: 'ATTRACT', signs: [1, -1], locked: true, desc: 'P1 SHOOTS +, P2 SHOOTS -. LOCKED.' },
      repel: {
        label: 'REPEL',
        signs: 'random',
        locked: true,
        desc: 'BOTH SHOOT THE SAME RANDOM SIGN EACH ROUND. LOCKED.',
      },
      advanced: { label: 'ADVANCED', signs: [1, -1], locked: false, desc: 'P1 STARTS +, P2 STARTS -. FLIP FREELY.' },
    } as Record<ModeKey, ModeDef>,
  },

  paddle: {
    w: 6,
    h: 72, // full length, at full energy
    minLengthFrac: 1 / 3, // length at zero energy; paddle shrinks linearly with spent energy
    x: 16, // distance of paddle's outer edge from its wall
    // Elastic keyboard movement: start slow, accelerate while held, brake quickly on release.
    startSpeed: 75, // px/s when a key is first pressed
    topSpeed: 760, // px/s speed limit
    accel: 1400, // px/s^2 while a key is held (~0.5 s from start to top speed)
    brake: 14, // 1/s exponential damping after release (~70 ms time constant)
    reverseDecel: 3000, // px/s^2 when pressing the opposite direction while moving
    // Vertical offset of the hit point (-1..1) adds this much vy to a returned ball.
    spin: 140,
    // Fraction of the paddle's own vertical velocity added to a returned ball (moving paddle adds/removes momentum).
    vyTransfer: 0.125,
    // A returned ball keeps its charge; speed is multiplied by this (then clamped).
    returnSpeedGain: 1.04,
  },

  shot: {
    qMin: 1, // charge magnitude of a tap shot
    qMax: 4, // charge magnitude after holding fire for chargeTime
    chargeTime: 1.0,
    speed: 210, // initial horizontal ball speed
    paddleVyInfluence: 0.3, // how much paddle motion aims the shot
    cooldown: 0.25,
    energyMax: 10, // charge-unit pool; each shot costs |q|, shown as paddle length
    energyRegen: 0.8, // per second
    flipCost: 2, // charge units spent to flip your sign (Advanced mode); refused if the pool is lower
  },

  ball: {
    // A fresh ball has mass = |q|. Merging adds masses AND adds signed charges,
    // so mass is conserved while the net charge can shrink (even to a neutral ball).
    baseMass: 0,
    massPerCharge: 1.0,
    baseRadius: 1.65,
    radiusPerMass: 0.6, // radius = baseRadius + radiusPerMass * mass
    maxRadius: 7.5,
    maxSpeed: 460,
    minSpeed: 30, // total-speed floor so balls never freeze; low enough not to disturb orbits
    maxBalls: 40,
    trail: 8,
  },

  // Coulomb-like force between each pair of balls: F = k * q1 * q2 / (d^2 + softening^2)
  // Positive F repels (like charges), negative F attracts (opposite charges).
  physics: {
    k: 520000, // 20x the original 320x180 prototype's value: 8x for the doubled field, then 2.5x stronger on purpose
    // Extra multipliers on top of k, applied by force sign (F<0 attracts, F>0 repels).
    attractionGain: 1,
    repulsionGain: 1,
    softening: 6, // small: strong close-range pull, so orbiting pairs are easy to form
    maxAccel: 12000,
    interactionRange: 800, // larger than the field diagonal, so every pair interacts
    // What happens when two balls touch: 'merge' (mass and momentum conserved,
    // charges add), 'bounce' (elastic), or 'none' (ghost through each other).
    collision: 'merge' as CollisionMode,
    wallRestitution: 1.0,
    timestep: 1 / 240, // fine step keeps tight orbits stable
  },

  look: {
    posColor: '#ff4d5e',
    negColor: '#35e8ff',
    bg: '#05060f',
    fg: '#d8ffe9',
    dim: '#27304f',
    neutralColor: '#9aa3c7',
    hint: '#6f7aa8', // dimmed UI text
    glow: true, // paddle glows while its energy pool is full
    p1Color: '#ffd23d',
    p2Color: '#7dff5a',
    screenShake: 6,
  },

  audio: { volume: 0.18 },

  keys: {
    p1: { up: 'KeyW', down: 'KeyS', sign: 'KeyA', fire: 'KeyD' } as KeyMap,
    p2: { up: 'ArrowUp', down: 'ArrowDown', sign: 'ArrowRight', fire: 'ArrowLeft' } as KeyMap,
    start: ['Enter', 'Space'],
    pause: 'KeyP',
    mute: 'KeyM',
    back: 'Escape',
  },
};

export type Config = typeof CONFIG;
