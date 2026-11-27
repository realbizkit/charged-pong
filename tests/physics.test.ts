import { describe, expect, it } from 'vitest';
import { CONFIG, type Config } from '../src/core/config';
import { createState, massFor, paddleLen, spawnBall, step } from '../src/core/physics';

const cloneConfig = (): Config => structuredClone(CONFIG);
const DT = CONFIG.physics.timestep;

describe('merge collisions', () => {
  it('conserves mass and momentum and sums the signed charge', () => {
    const cfg = cloneConfig();
    cfg.physics.k = 0; // isolate the collision from the Coulomb force
    const state = createState(cfg, 'advanced');
    const a = spawnBall(state, 300, 180, 120, 40, 3, 0)!;
    const b = spawnBall(state, 304, 180, -90, -30, -2, 1)!;
    const mass = a.m + b.m;
    const px = a.m * a.vx + b.m * b.vx;
    const py = a.m * a.vy + b.m * b.vy;

    step(state, DT);

    expect(state.balls).toHaveLength(1);
    const [m] = state.balls;
    expect(m.m).toBeCloseTo(mass, 9);
    expect(m.q).toBeCloseTo(1, 9); // +3 and -2
    expect(m.m * m.vx).toBeCloseTo(px, 6);
    expect(m.m * m.vy).toBeCloseTo(py, 6);
    expect(state.events.some((e) => e.type === 'merge')).toBe(true);
  });

  it('keeps a neutral ball with the full summed mass when equal opposite charges merge', () => {
    const cfg = cloneConfig();
    cfg.physics.k = 0;
    const state = createState(cfg, 'advanced');
    spawnBall(state, 300, 180, 100, 0, 2, 0);
    spawnBall(state, 303, 180, -100, 0, -2, 1);

    step(state, DT);

    expect(state.balls).toHaveLength(1);
    expect(state.balls[0].q).toBeCloseTo(0, 9);
    expect(state.balls[0].m).toBeCloseTo(massFor(cfg, 2) * 2, 9);
  });
});

describe('orbits', () => {
  // Two opposite charges q and -q at distance r; circular-orbit speed from the design doc.
  it.each([2, 4])('keeps a bound pair with q = %i orbiting for 8 s', (q) => {
    const state = createState(cloneConfig(), 'advanced');
    const { k, softening } = state.cfg.physics;
    const r = 30;
    const v = Math.sqrt((k * q * r) / (2 * (r * r + softening * softening)));
    const cx = 320;
    const cy = 190;
    spawnBall(state, cx - r / 2, cy, 0, v, q, 0);
    spawnBall(state, cx + r / 2, cy, 0, -v, -q, 1);

    let minD = Infinity;
    let maxD = 0;
    const steps = Math.round(8 / DT);
    for (let i = 0; i < steps; i++) {
      step(state, DT);
      state.events.length = 0;
      expect(state.balls).toHaveLength(2);
      const [a, b] = state.balls;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      minD = Math.min(minD, d);
      maxD = Math.max(maxD, d);
    }
    expect(minD).toBeGreaterThan(18);
    expect(maxD).toBeLessThan(45);
  });
});

describe('damage', () => {
  it('equals |q| * damageScale for a ball reaching the back wall, whoever shot it', () => {
    const state = createState(cloneConfig(), 'advanced');
    // Shot by player 1 (id 1) but flying into player 0's back wall: it still hurts player 0.
    spawnBall(state, 5, 190, -200, 0, -3, 1);

    for (let i = 0; i < 240 && !state.events.some((e) => e.type === 'damage'); i++) step(state, DT);

    expect(state.players[0].health).toBe(CONFIG.match.health - 3 * CONFIG.match.damageScale);
    expect(state.players[1].health).toBe(CONFIG.match.health);
    expect(state.balls).toHaveLength(0);
  });

  it('ends the round and names the winner when a side reaches 0 health', () => {
    const state = createState(cloneConfig(), 'advanced');
    state.players[1].health = 3;
    spawnBall(state, state.cfg.field.w - 5, 190, 200, 0, 3, 0);

    for (let i = 0; i < 240 && !state.over; i++) step(state, DT);

    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);
    expect(state.events.some((e) => e.type === 'gameover' && e.winner === 0)).toBe(true);
  });
});

describe('setup and energy', () => {
  it('gives both players the same random sign in Repel mode', () => {
    for (const roll of [0.1, 0.9]) {
      const state = createState(cloneConfig(), 'repel', () => roll);
      expect(state.players[0].sign).toBe(state.players[1].sign);
      expect(state.roundSign).toBe(state.players[0].sign);
    }
  });

  it('uses fixed opposite signs in Attract mode', () => {
    const state = createState(cloneConfig(), 'attract');
    expect([state.players[0].sign, state.players[1].sign]).toEqual([1, -1]);
    expect(state.roundSign).toBe(0);
  });

  it('shrinks the paddle to one third at an empty pool', () => {
    const cfg = cloneConfig();
    expect(paddleLen(cfg, cfg.shot.energyMax)).toBeCloseTo(cfg.paddle.h, 9);
    expect(paddleLen(cfg, 0)).toBeCloseTo(cfg.paddle.h / 3, 9);
  });

  it('charges while fire is held, then spends the shot magnitude from the pool on release', () => {
    const state = createState(cloneConfig(), 'advanced');
    const p = state.players[0];
    p.input.fire = true;
    for (let i = 0; i < Math.round(1.2 / DT); i++) step(state, DT); // hold past chargeTime
    p.input.fire = false;
    const before = p.energy;
    step(state, DT);

    const shot = state.events.find((e) => e.type === 'fire');
    expect(shot).toBeDefined();
    expect(shot && shot.type === 'fire' ? shot.q : 0).toBeCloseTo(CONFIG.shot.qMax, 6);
    expect(p.energy).toBeLessThan(before - CONFIG.shot.qMax + 0.1);
    expect(state.balls).toHaveLength(1);
  });

  it('refuses a sign flip when the pool is below the flip cost', () => {
    const state = createState(cloneConfig(), 'advanced');
    const p = state.players[0];
    p.energy = 0.5;
    p.input.signToggle = true;
    step(state, DT);
    expect(p.sign).toBe(1);
    expect(state.events.some((e) => e.type === 'empty')).toBe(true);
  });
});
