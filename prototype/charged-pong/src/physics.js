window.CP = window.CP || {};

// Pure simulation: no DOM, no audio. Emits events into state.events for the shell to consume.
(function () {
  const sign = (v) => (v < 0 ? -1 : 1);

  const massFor = (cfg, q) => cfg.ball.baseMass + cfg.ball.massPerCharge * Math.abs(q);
  const ballRadius = (cfg, b) => Math.min(cfg.ball.maxRadius, cfg.ball.baseRadius + cfg.ball.radiusPerMass * b.m);
  const paddleLen = (cfg, energy) => {
    const f = cfg.paddle.minLengthFrac;
    return cfg.paddle.h * (f + (1 - f) * Math.max(0, Math.min(1, energy / cfg.shot.energyMax)));
  };

  function makePlayer(cfg, id, mode, signs) {
    const f = cfg.field;
    return {
      id,
      dir: id === 0 ? 1 : -1, // direction this player shoots in
      x: id === 0 ? cfg.paddle.x : f.w - cfg.paddle.x - cfg.paddle.w,
      y: (f.top + f.bottom) / 2,
      vy: 0,
      vel: 0, // keyboard-driven paddle velocity (elastic movement)
      health: cfg.match.health,
      energy: cfg.shot.energyMax,
      len: cfg.paddle.h,
      wasFull: true,
      sign: signs[id],
      signLocked: mode.locked,
      charging: false,
      chargeT: 0,
      cooldown: 0,
      input: { move: 0, targetY: null, fire: false, signToggle: false },
    };
  }

  function createState(cfg, modeKey) {
    const mode = cfg.modes.defs[modeKey || cfg.modes.default];
    const shared = Math.random() < 0.5 ? -1 : 1;
    const signs = mode.signs === 'random' ? [shared, shared] : mode.signs;
    return { cfg, mode: modeKey || cfg.modes.default, roundSign: mode.signs === 'random' ? shared : 0, time: 0, balls: [], players: [makePlayer(cfg, 0, mode, signs), makePlayer(cfg, 1, mode, signs)], events: [], nextId: 1, winner: null, over: false };
  }

  function chargeFromHold(cfg, t) {
    const s = cfg.shot;
    return s.qMin + (s.qMax - s.qMin) * Math.min(1, t / s.chargeTime);
  }

  function spawnBall(state, x, y, vx, vy, q, owner) {
    const cfg = state.cfg;
    if (state.balls.length >= cfg.ball.maxBalls) return null;
    const b = { id: state.nextId++, x, y, vx, vy, q, m: massFor(cfg, q), owner, trail: [] };
    state.balls.push(b);
    return b;
  }

  function fire(state, p) {
    const cfg = state.cfg;
    const mag = Math.min(chargeFromHold(cfg, p.chargeT), p.energy);
    if (mag < cfg.shot.qMin - 1e-6) { state.events.push({ type: 'empty', player: p.id }); return; }
    const q = p.sign * mag;
    const r = Math.min(cfg.ball.maxRadius, cfg.ball.baseRadius + cfg.ball.radiusPerMass * massFor(cfg, q));
    const x = p.dir > 0 ? p.x + cfg.paddle.w + r + 1 : p.x - r - 1;
    const vy = p.vy * cfg.shot.paddleVyInfluence;
    spawnBall(state, x, p.y, p.dir * cfg.shot.speed, vy, q, p.id);
    p.energy -= mag;
    p.cooldown = cfg.shot.cooldown;
    state.events.push({ type: 'fire', player: p.id, q: mag, sign: p.sign });
  }

  function updatePlayer(state, p, dt) {
    const cfg = state.cfg;
    const pad = cfg.paddle;
    const prevY = p.y;
    const inp = p.input;

    p.cooldown = Math.max(0, p.cooldown - dt);
    p.energy = Math.min(cfg.shot.energyMax, p.energy + cfg.shot.energyRegen * dt);
    p.len = paddleLen(cfg, p.energy);
    const full = p.energy >= cfg.shot.energyMax - 1e-6;
    if (full && !p.wasFull) state.events.push({ type: 'ready', player: p.id });
    p.wasFull = full;

    const lo = cfg.field.top + p.len / 2;
    const hi = cfg.field.bottom - p.len / 2;
    if (inp.targetY != null) {
      const d = inp.targetY - p.y;
      const step = Math.max(-pad.topSpeed * dt, Math.min(pad.topSpeed * dt, d));
      p.y += step;
      p.vel = step / dt;
    } else {
      const dir = inp.move;
      if (dir !== 0) {
        if (p.vel * dir < 0) {
          p.vel += dir * pad.reverseDecel * dt;
          if (p.vel * dir >= 0) p.vel = dir * pad.startSpeed;
        } else {
          p.vel = dir * Math.max(Math.abs(p.vel), pad.startSpeed);
          p.vel += dir * pad.accel * dt;
          p.vel = Math.max(-pad.topSpeed, Math.min(pad.topSpeed, p.vel));
        }
      } else {
        p.vel *= Math.exp(-pad.brake * dt);
        if (Math.abs(p.vel) < 4) p.vel = 0;
      }
      p.y += p.vel * dt;
    }
    if (p.y < lo || p.y > hi) p.vel = 0;
    p.y = Math.max(lo, Math.min(hi, p.y));
    const v = (p.y - prevY) / dt;
    p.vy += (v - p.vy) * Math.min(1, dt * 20);

    if (inp.signToggle) {
      inp.signToggle = false;
      if (!p.signLocked) {
        if (p.energy >= cfg.shot.flipCost) {
          p.energy -= cfg.shot.flipCost;
          p.sign = -p.sign;
          state.events.push({ type: 'sign', player: p.id, sign: p.sign });
        } else {
          state.events.push({ type: 'empty', player: p.id });
        }
      }
    }

    if (inp.fire && p.cooldown <= 0 && !state.over) {
      p.charging = true;
      p.chargeT += dt;
    } else if (!inp.fire && p.charging) {
      fire(state, p);
      p.charging = false;
      p.chargeT = 0;
    } else if (!inp.fire) {
      p.charging = false;
      p.chargeT = 0;
    }
  }

  function applyForces(state, dt) {
    const { balls, cfg } = state;
    const ph = cfg.physics;
    const range2 = ph.interactionRange * ph.interactionRange;
    const s2 = ph.softening * ph.softening;
    const n = balls.length;
    const ax = new Array(n).fill(0);
    const ay = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > range2 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        let F = (ph.k * a.q * b.q) / (d2 + s2); // >0 repel, <0 attract
        if (F === 0) continue;
        F *= F < 0 ? ph.attractionGain : ph.repulsionGain;
        const ux = dx / d, uy = dy / d;
        ax[i] -= (F * ux) / a.m; ay[i] -= (F * uy) / a.m;
        ax[j] += (F * ux) / b.m; ay[j] += (F * uy) / b.m;
      }
    }
    for (let i = 0; i < n; i++) {
      const m = Math.hypot(ax[i], ay[i]);
      const k = m > ph.maxAccel ? ph.maxAccel / m : 1;
      balls[i].vx += ax[i] * k * dt;
      balls[i].vy += ay[i] * k * dt;
    }
  }

  function clampSpeed(cfg, b) {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > cfg.ball.maxSpeed) { b.vx *= cfg.ball.maxSpeed / sp; b.vy *= cfg.ball.maxSpeed / sp; }
    const min = cfg.ball.minSpeed;
    if (sp < min) {
      if (sp < 1e-6) { b.vx = sign(b.vx || 1) * min; b.vy = 0; }
      else { b.vx *= min / sp; b.vy *= min / sp; }
    }
  }

  function collideBalls(state) {
    const { balls, cfg } = state;
    const mode = cfg.physics.collision;
    if (mode === 'none') return;
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = ballRadius(cfg, a) + ballRadius(cfg, b);
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        if (mode === 'merge') {
          const m = a.m + b.m;
          a.x = (a.x * a.m + b.x * b.m) / m;
          a.y = (a.y * a.m + b.y * b.m) / m;
          a.vx = (a.vx * a.m + b.vx * b.m) / m;
          a.vy = (a.vy * a.m + b.vy * b.m) / m;
          if (Math.abs(b.q) > Math.abs(a.q)) a.owner = b.owner;
          a.q += b.q;
          a.m = m;
          a.trail = [];
          balls.splice(j, 1);
          state.events.push({ type: 'merge', x: a.x, y: a.y, q: a.q });
          return collideBalls(state);
        }
        const d = Math.sqrt(d2) || 1e-3;
        const nx = dx / d, ny = dy / d;
        const overlap = rr - d;
        const tm = a.m + b.m;
        a.x -= nx * overlap * (b.m / tm); a.y -= ny * overlap * (b.m / tm);
        b.x += nx * overlap * (a.m / tm); b.y += ny * overlap * (a.m / tm);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = (-2 * rv) / (1 / a.m + 1 / b.m);
          a.vx -= (imp / a.m) * nx; a.vy -= (imp / a.m) * ny;
          b.vx += (imp / b.m) * nx; b.vy += (imp / b.m) * ny;
          state.events.push({ type: 'wall', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }

  function moveBalls(state, dt) {
    const { cfg } = state;
    const f = cfg.field;
    const pad = cfg.paddle;
    const out = [];
    for (const b of state.balls) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > cfg.ball.trail) b.trail.shift();
      clampSpeed(cfg, b);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const r = ballRadius(cfg, b);

      if (b.y - r < f.top) { b.y = f.top + r; b.vy = Math.abs(b.vy) * cfg.physics.wallRestitution; state.events.push({ type: 'wall', x: b.x, y: b.y }); }
      else if (b.y + r > f.bottom) { b.y = f.bottom - r; b.vy = -Math.abs(b.vy) * cfg.physics.wallRestitution; state.events.push({ type: 'wall', x: b.x, y: b.y }); }

      for (const p of state.players) {
        const toward = p.dir > 0 ? b.vx < 0 : b.vx > 0;
        if (!toward) continue;
        const face = p.dir > 0 ? p.x + pad.w : p.x;
        const edge = p.dir > 0 ? b.x - r : b.x + r;
        const crossed = p.dir > 0 ? edge <= face && b.x + r >= p.x : edge >= face && b.x - r <= p.x + pad.w;
        const half = p.len / 2;
        if (crossed && Math.abs(b.y - p.y) <= half + r * 0.5) {
          const off = Math.max(-1, Math.min(1, (b.y - p.y) / half));
          b.x = p.dir > 0 ? face + r : face - r;
          b.vx = -b.vx * pad.returnSpeedGain;
          b.vy += off * pad.spin + p.vy * pad.vyTransfer;
          clampSpeed(cfg, b);
          state.events.push({ type: 'paddle', x: b.x, y: b.y, q: b.q, player: p.id });
        }
      }

      // Back walls: ball center past the field edge damages that side (every ball, whoever shot it).
      if (b.x < 0 || b.x > f.w) {
        const victim = b.x < 0 ? state.players[0] : state.players[1];
        const amount = Math.abs(b.q) * cfg.match.damageScale;
        if (!state.over) victim.health = Math.max(0, victim.health - amount);
        state.events.push({ type: 'damage', player: victim.id, amount: state.over ? 0 : amount, q: b.q, x: b.x < 0 ? 0 : f.w, y: b.y });
        out.push(b);
      }
    }
    if (out.length) state.balls = state.balls.filter((b) => !out.includes(b));
  }

  function checkWin(state) {
    const [a, b] = state.players;
    if (a.health > 0 && b.health > 0) return;
    state.over = true;
    state.winner = a.health === b.health ? -1 : a.health > b.health ? 0 : 1;
    state.events.push({ type: 'gameover', winner: state.winner });
  }

  function step(state, dt) {
    if (state.over) state.players.forEach((p) => { p.input.fire = false; });
    state.time += dt;
    for (const p of state.players) updatePlayer(state, p, dt);
    applyForces(state, dt);
    moveBalls(state, dt);
    collideBalls(state);
    if (!state.over) checkWin(state);
  }

  CP.physics = { createState, step, spawnBall, ballRadius, massFor, paddleLen, chargeFromHold };
})();
