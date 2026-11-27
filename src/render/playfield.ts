// Canvas playfield: court, balls, trails, paddles, particles and screen shake.
// Drawn 1:1 on a 640x360 canvas; CSS scales it with pixelated sampling. All text, HUD, menus and
// overlays are Vue DOM components (see ../ui).
import type { Config } from '../core/config';
import { ballRadius, chargeFromHold } from '../core/physics';
import type { GameEvent, Player, SimState } from '../core/types';
import type { Game } from '../game/engine';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface Playfield {
  onEvent(e: GameEvent): void;
  draw(game: Game, dt: number, t: number): void;
}

export function createPlayfield(canvas: HTMLCanvasElement, cfg: Config): Playfield {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not supported');
  const FW = cfg.field.w;
  const FH = cfg.field.h;
  canvas.width = FW;
  canvas.height = FH;
  const L = cfg.look;
  const particles: Particle[] = [];
  let shake = 0;

  const colorOf = (q: number) => (Math.abs(q) < 0.05 ? L.neutralColor : q > 0 ? L.posColor : L.negColor);

  function disc(cx: number, cy: number, r: number, color: string) {
    if (!ctx) return;
    ctx.fillStyle = color;
    const ri = Math.round(r);
    for (let y = -ri; y <= ri; y++) {
      const hw = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)) + 0.35);
      ctx.fillRect(Math.round(cx) - hw, Math.round(cy) + y, hw * 2 + 1, 1);
    }
  }

  function burst(x: number, y: number, color: string, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.4, color });
    }
  }

  function onEvent(e: GameEvent) {
    switch (e.type) {
      case 'damage':
        if (e.amount > 0) {
          shake = Math.min(1, e.amount / 16) * L.screenShake;
          burst(e.x, e.y, colorOf(e.q), 36, 180);
        }
        break;
      case 'paddle':
        burst(e.x, e.y, colorOf(e.q), 10, 80);
        break;
      case 'merge':
        burst(e.x, e.y, colorOf(e.q), 16, 90);
        break;
      default:
        break;
    }
  }

  function updateParticles(dt: number) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    shake = Math.max(0, shake - dt * 8);
  }

  function drawPaddle(c: CanvasRenderingContext2D, p: Player, t: number) {
    const col = p.id === 0 ? L.p1Color : L.p2Color;
    const px = Math.round(p.x);
    const pw = cfg.paddle.w;
    const top = Math.round(p.y - p.len / 2);
    const len = Math.round(p.len);
    if (L.glow && p.energy >= cfg.shot.energyMax - 1e-6) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      c.fillStyle = col;
      c.globalAlpha = 0.1 + 0.08 * pulse;
      c.fillRect(px - 6, top - 6, pw + 12, len + 12);
      c.globalAlpha = 0.18 + 0.1 * pulse;
      c.fillRect(px - 2, top - 2, pw + 4, len + 4);
      c.globalAlpha = 1;
    }
    c.fillStyle = col;
    c.fillRect(px, top, pw, len);

    // charge-sign / charge-level "barrel" indicator on the paddle's inner face
    const mag = p.charging ? chargeFromHold(cfg, p.chargeT) : cfg.shot.qMin;
    const ix = Math.round(p.dir > 0 ? p.x + pw + 4 : p.x - 4 - 6);
    const iy = Math.round(p.y);
    const sc = colorOf(p.sign);
    c.fillStyle = sc;
    c.fillRect(ix, iy - 3, 6, 6);
    c.fillStyle = L.bg;
    c.fillRect(ix + 1, iy - 1, 4, 2);
    if (p.sign > 0) c.fillRect(ix + 2, iy - 2, 2, 4);
    if (p.charging) {
      const blen = Math.round(4 + mag * 8);
      c.fillStyle = sc;
      const fx = p.dir > 0 ? ix + 8 : ix - blen - 2;
      c.fillRect(fx, iy - 1, blen, 2);
      if ((Math.floor(t * 20) & 1) === 0) c.fillRect(fx, iy - 3, blen, 6);
    }
  }

  function drawField(c: CanvasRenderingContext2D, state: SimState, t: number) {
    const f = cfg.field;
    c.fillStyle = L.bg;
    c.fillRect(0, 0, FW, FH);
    c.fillStyle = L.dim;
    for (let y = f.top + 8; y < f.bottom; y += 16) c.fillRect(FW / 2 - 2, y, 4, 8);
    c.fillRect(0, f.top - 2, FW, 2);
    c.fillRect(0, f.bottom, FW, 2);

    for (const b of state.balls) {
      const col = colorOf(b.q);
      const r = ballRadius(cfg, b);
      c.globalAlpha = 0.35;
      for (let i = 0; i < b.trail.length; i += 2) {
        disc(b.trail[i].x, b.trail[i].y, Math.max(1, r * (i / b.trail.length) * 0.7), col);
      }
      c.globalAlpha = 1;
      disc(b.x, b.y, r, col);
      disc(b.x - r * 0.3, b.y - r * 0.3, Math.max(1, r * 0.3), '#ffffff');
      if (r >= 3 && Math.abs(b.q) >= 0.05) {
        const cx = Math.round(b.x);
        const cy = Math.round(b.y);
        const arm = Math.max(1, Math.round(r * 0.45));
        const th = r >= 5 ? 2 : 1;
        c.fillStyle = L.bg;
        c.fillRect(cx - arm, cy - Math.floor(th / 2), arm * 2 + 1, th);
        if (b.q > 0) c.fillRect(cx - Math.floor(th / 2), cy - arm, th, arm * 2 + 1);
      }
    }

    for (const p of state.players) drawPaddle(c, p, t);

    for (const p of particles) {
      c.globalAlpha = Math.min(1, p.life * 3);
      c.fillStyle = p.color;
      c.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    c.globalAlpha = 1;
  }

  return {
    onEvent,
    draw(game, dt, t) {
      updateParticles(dt);
      if (!ctx) return;
      ctx.save();
      if (shake > 0.05) {
        ctx.translate(Math.round((Math.random() - 0.5) * shake * 2), Math.round((Math.random() - 0.5) * shake * 2));
      }
      if (game.mode === 'title') {
        ctx.fillStyle = L.bg;
        ctx.fillRect(0, 0, FW, FH);
      } else {
        drawField(ctx, game.state, t);
      }
      ctx.restore();
    },
  };
}
