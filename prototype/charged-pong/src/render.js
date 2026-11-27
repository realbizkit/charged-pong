window.CP = window.CP || {};

// Draws on a 640x360 canvas, 1:1 for field, HUD and menus; CSS scales it with pixelated sampling.
CP.Renderer = function (canvas, cfg) {
  const ctx = canvas.getContext('2d');
  const FW = cfg.field.w, FH = cfg.field.h;
  canvas.width = FW;
  canvas.height = FH;
  const { drawText, textWidth } = CP.font;
  const L = cfg.look;
  const W = FW, H = FH;
  const particles = [];
  let shake = 0;
  let menuRects = [];

  const colorOf = (q) => (Math.abs(q) < 0.05 ? L.neutralColor : q > 0 ? L.posColor : L.negColor);
  const formatLabel = (f) => (f === 1 ? 'SINGLE' : 'BEST OF ' + f);

  function disc(cx, cy, r, color) {
    ctx.fillStyle = color;
    const ri = Math.round(r);
    for (let y = -ri; y <= ri; y++) {
      const hw = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)) + 0.35);
      ctx.fillRect(Math.round(cx) - hw, Math.round(cy) + y, hw * 2 + 1, 1);
    }
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.4, color });
    }
  }

  function onEvent(e) {
    if (e.type === 'damage') { if (e.amount > 0) { shake = Math.min(1, e.amount / 16) * L.screenShake; burst(e.x, e.y, colorOf(e.q), 36, 180); } }
    else if (e.type === 'paddle') burst(e.x, e.y, colorOf(e.q), 10, 80);
    else if (e.type === 'merge') burst(e.x, e.y, colorOf(e.q), 16, 90);
  }

  function updateParticles(dt) {
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    shake = Math.max(0, shake - dt * 8);
  }

  function drawBar(x, y, w, h, frac, color, align) {
    ctx.fillStyle = L.dim; ctx.fillRect(x, y, w, h);
    const fw = Math.round(w * Math.max(0, Math.min(1, frac)));
    ctx.fillStyle = color;
    if (align === 'right') ctx.fillRect(x + w - fw, y, fw, h); else ctx.fillRect(x, y, fw, h);
  }

  function drawPaddle(p, t) {
    const col = p.id === 0 ? L.p1Color : L.p2Color;
    const px = Math.round(p.x), pw = cfg.paddle.w;
    const top = Math.round(p.y - p.len / 2), len = Math.round(p.len);
    if (L.glow && p.energy >= cfg.shot.energyMax - 1e-6) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.10 + 0.08 * pulse; ctx.fillRect(px - 6, top - 6, pw + 12, len + 12);
      ctx.globalAlpha = 0.18 + 0.10 * pulse; ctx.fillRect(px - 2, top - 2, pw + 4, len + 4);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = col;
    ctx.fillRect(px, top, pw, len);

    // charge-sign / charge-level "barrel" indicator on the paddle's inner face
    const mag = p.charging ? CP.physics.chargeFromHold(cfg, p.chargeT) : cfg.shot.qMin;
    const ix = Math.round(p.dir > 0 ? p.x + pw + 4 : p.x - 4 - 6);
    const iy = Math.round(p.y);
    const sc = colorOf(p.sign);
    ctx.fillStyle = sc;
    ctx.fillRect(ix, iy - 3, 6, 6);
    ctx.fillStyle = L.bg;
    ctx.fillRect(ix + 1, iy - 1, 4, 2);
    if (p.sign > 0) ctx.fillRect(ix + 2, iy - 2, 2, 4);
    if (p.charging) {
      const blen = Math.round(4 + mag * 8);
      ctx.fillStyle = sc;
      const fx = p.dir > 0 ? ix + 8 : ix - blen - 2;
      ctx.fillRect(fx, iy - 1, blen, 2);
      if ((Math.floor(t * 20) & 1) === 0) ctx.fillRect(fx, iy - 3, blen, 6);
    }
  }

  function drawField(state, t) {
    const f = cfg.field;
    ctx.fillStyle = L.bg; ctx.fillRect(0, 0, FW, FH);
    ctx.fillStyle = L.dim;
    for (let y = f.top + 8; y < f.bottom; y += 16) ctx.fillRect(FW / 2 - 2, y, 4, 8);
    ctx.fillRect(0, f.top - 2, FW, 2);
    ctx.fillRect(0, f.bottom, FW, 2);

    for (const b of state.balls) {
      const c = colorOf(b.q);
      const r = CP.physics.ballRadius(cfg, b);
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < b.trail.length; i += 2) disc(b.trail[i].x, b.trail[i].y, Math.max(1, r * (i / b.trail.length) * 0.7), c);
      ctx.globalAlpha = 1;
      disc(b.x, b.y, r, c);
      disc(b.x - r * 0.3, b.y - r * 0.3, Math.max(1, r * 0.3), '#ffffff');
      if (r >= 3 && Math.abs(b.q) >= 0.05) {
        const cx = Math.round(b.x), cy = Math.round(b.y);
        const arm = Math.max(1, Math.round(r * 0.45));
        const th = r >= 5 ? 2 : 1;
        ctx.fillStyle = L.bg;
        ctx.fillRect(cx - arm, cy - Math.floor(th / 2), arm * 2 + 1, th);
        if (b.q > 0) ctx.fillRect(cx - Math.floor(th / 2), cy - arm, th, arm * 2 + 1);
      }
    }

    for (const p of state.players) drawPaddle(p, t);

    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life * 3);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  const HINT = '#6f7aa8';

  function drawHud(game) {
    const [a, b] = game.state.players;
    const hw = Math.floor(W * 0.33);
    const nx = 26 + hw + 6;
    drawText(ctx, 'P1', 8, 6, L.p1Color, 1);
    drawBar(26, 5, hw, 9, a.health / cfg.match.health, L.p1Color);
    drawText(ctx, Math.ceil(a.health), nx, 6, L.fg, 1);
    drawText(ctx, 'P2', W - 8, 6, L.p2Color, 1, 'right');
    drawBar(W - 26 - hw, 5, hw, 9, b.health / cfg.match.health, L.p2Color, 'right');
    drawText(ctx, Math.ceil(b.health), W - nx, 6, L.fg, 1, 'right');
    if (game.match.format > 1) {
      const cx = Math.floor(W / 2);
      drawText(ctx, game.match.wins[0], cx - 8, 5, L.p1Color, 2, 'right');
      drawText(ctx, '-', cx, 5, L.fg, 2, 'center');
      drawText(ctx, game.match.wins[1], cx + 8, 5, L.p2Color, 2);
    }
  }

  function center(s, y, color, scale) { drawText(ctx, s, Math.floor(W / 2), y, color, scale, 'center'); }

  function optionRow(items, y, selectedValue, kind, focused) {
    const gap = 16, pad = 12, scale = 2, h = 20;
    const total = items.reduce((sum, it) => sum + textWidth(it.label, scale) + pad * 2, 0) + gap * (items.length - 1);
    let x = Math.floor((W - total) / 2);
    const left = x;
    for (const it of items) {
      const w = textWidth(it.label, scale) + pad * 2;
      const r = { x, y, w, h, kind, value: it.value };
      menuRects.push(r);
      const sel = it.value === selectedValue;
      if (sel) { ctx.fillStyle = focused ? L.fg : HINT; ctx.fillRect(r.x, r.y, r.w, r.h); }
      else { ctx.fillStyle = L.dim; ctx.fillRect(r.x, r.y, r.w, 2); ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2); }
      drawText(ctx, it.label, r.x + pad, r.y + 3, sel ? L.bg : HINT, scale);
      x += w + gap;
    }
    if (focused) {
      drawText(ctx, '<', left - 24, y + 3, L.fg, 2);
      drawText(ctx, '>', x - gap + 12, y + 3, L.fg, 2);
    }
  }

  function drawMenu(game, t) {
    ctx.fillStyle = L.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = L.dim; ctx.fillRect(0, 0, W, 2); ctx.fillRect(0, H - 2, W, 2);
    const tw = textWidth('CHARGED PONG', 6);
    const tx = Math.floor((W - tw) / 2);
    drawText(ctx, 'CHARGED', tx, 16, L.posColor, 6);
    drawText(ctx, 'PONG', tx + textWidth('CHARGED ', 6), 16, L.negColor, 6);

    menuRects = [];
    const row = game.menuRow;
    const mode = cfg.modes.defs[game.match.mode];
    center('UP DOWN: SELECT ROW    LEFT RIGHT: CHOOSE', 70, HINT, 1);

    center('GAME MODE', 90, row === 0 ? L.fg : HINT, 1);
    optionRow(cfg.modes.list.map((k) => ({ label: cfg.modes.defs[k].label, value: k })), 102, game.match.mode, 'mode', row === 0);
    center(mode.desc, 130, L.fg, 1);

    center('MATCH FORMAT', 156, row === 1 ? L.fg : HINT, 1);
    optionRow(cfg.match.formats.map((f) => ({ label: f === 1 ? 'SINGLE' : 'BEST ' + f, value: f })), 168, game.match.format, 'format', row === 1);
    center(game.match.format === 1 ? 'ONE ROUND DECIDES' : 'FIRST TO ' + Math.ceil(game.match.format / 2) + ' ROUND WINS', 196, L.fg, 1);

    const l1 = ['P1   W S: MOVE'], l2 = ['P2   UP DOWN: MOVE'];
    if (!mode.locked) { l1.push('A: FLIP CHARGE +/- (COSTS ' + cfg.shot.flipCost + ')'); l2.push('RIGHT: FLIP CHARGE +/- (COSTS ' + cfg.shot.flipCost + ')'); }
    l1.push('D: HOLD TO CHARGE,', '   RELEASE TO FIRE'); l2.push('LEFT: HOLD TO CHARGE,', '      RELEASE TO FIRE');
    l1.forEach((line, i) => drawText(ctx, line, 110, 226 + i * 12, L.p1Color, 1));
    l2.forEach((line, i) => drawText(ctx, line, 340, 226 + i * 12, L.p2Color, 1));
    if ((Math.floor(t * 2) & 1) === 0) center('ENTER OR TAP TO START', 316, L.fg, 2);
  }

  function panel(y, h) {
    ctx.fillStyle = 'rgba(5,6,15,0.82)'; ctx.fillRect(80, y, W - 160, h);
    ctx.fillStyle = L.fg; ctx.fillRect(80, y, W - 160, 2); ctx.fillRect(80, y + h - 2, W - 160, 2);
  }

  function drawOverlay(game, t) {
    const { state, match } = game;
    const blink = (Math.floor(t * 2) & 1) === 0;
    const wcol = state.winner === 0 ? L.p1Color : L.p2Color;
    if (game.mode === 'play' && state.roundSign !== 0 && state.time < 2.2) {
      const q = state.roundSign;
      ctx.globalAlpha = Math.min(1, (2.2 - state.time) * 2);
      center('THIS ROUND: ALL BALLS ' + (q > 0 ? '+' : '-'), cfg.field.top + 18, colorOf(q), 2);
      ctx.globalAlpha = 1;
    }
    if (game.mode === 'paused') {
      ctx.fillStyle = 'rgba(5,6,15,0.6)'; ctx.fillRect(0, cfg.field.top, W, H - cfg.field.top);
      center('PAUSED', 156, L.fg, 5);
    } else if (game.mode === 'roundover') {
      panel(96, 150);
      if (state.winner < 0) {
        center('DRAW', 118, L.fg, 5);
        center('ROUND REPLAYS', 170, L.fg, 2);
      } else {
        center('ROUND ' + match.round, 112, L.fg, 2);
        center('P' + (state.winner + 1) + ' SCORES', 136, wcol, 4);
        center('SCORE ' + match.wins[0] + ' - ' + match.wins[1], 180, L.fg, 2);
      }
      if (blink) center('ENTER OR TAP: NEXT ROUND', 212, L.fg, 1);
    } else if (game.mode === 'over') {
      panel(72, 204);
      center('GAME OVER', 90, L.fg, 5);
      center('P' + (state.winner + 1) + ' WINS', 134, wcol, 5);
      center(match.format > 1 ? 'MATCH ' + match.wins[0] + ' - ' + match.wins[1] : 'HP ' + Math.ceil(state.players[0].health) + ' - ' + Math.ceil(state.players[1].health), 184, L.fg, 2);
      if (blink) center('ENTER OR TAP: REMATCH', 212, L.fg, 2);
      center('ESC: MENU', 244, HINT, 1);
    }
  }

  return {
    onEvent,
    menuOptionAt(fx, fy) {
      for (const r of menuRects) if (fx >= r.x - 6 && fx <= r.x + r.w + 6 && fy >= r.y - 6 && fy <= r.y + r.h + 6) return r;
      return null;
    },
    draw(game, dt, t) {
      updateParticles(dt);
      ctx.save();
      if (shake > 0.05) ctx.translate(Math.round((Math.random() - 0.5) * shake * 2), Math.round((Math.random() - 0.5) * shake * 2));
      if (game.mode === 'title') drawMenu(game, t);
      else { drawField(game.state, t); drawHud(game); drawOverlay(game, t); }
      ctx.restore();
    },
  };
};
