window.CP = window.CP || {};

// Keyboard + touch -> per-player intent objects (state.players[i].input).
CP.attachInput = function (game, canvas, cfg, hooks) {
  const held = new Set();
  const maps = [cfg.keys.p1, cfg.keys.p2];
  const prevent = new Set([...Object.values(cfg.keys.p1), ...Object.values(cfg.keys.p2), ...cfg.keys.start]);

  function sync() {
    const ps = game.state.players;
    maps.forEach((m, i) => {
      const inp = ps[i].input;
      inp.move = (held.has(m.down) ? 1 : 0) - (held.has(m.up) ? 1 : 0);
      inp.fire = held.has(m.fire) || inp.touchFire === true;
    });
  }

  window.addEventListener('keydown', (e) => {
    if (prevent.has(e.code)) e.preventDefault();
    hooks.gesture();
    if (e.repeat) return;
    held.add(e.code);
    if (game.mode === 'title') {
      if (['ArrowUp', 'KeyW'].includes(e.code)) hooks.menuRow(-1);
      else if (['ArrowDown', 'KeyS'].includes(e.code)) hooks.menuRow(1);
      else if (['ArrowLeft', 'KeyA'].includes(e.code)) hooks.menuChoose(-1);
      else if (['ArrowRight', 'KeyD'].includes(e.code)) hooks.menuChoose(1);
    }
    if (cfg.keys.start.includes(e.code)) hooks.start();
    if (e.code === cfg.keys.back) hooks.back();
    if (e.code === cfg.keys.pause) hooks.pause();
    if (e.code === cfg.keys.mute) hooks.mute();
    maps.forEach((m, i) => { if (e.code === m.sign) game.state.players[i].input.signToggle = true; });
    sync();
  });
  window.addEventListener('keyup', (e) => { held.delete(e.code); sync(); });
  window.addEventListener('blur', () => { held.clear(); sync(); });

  // Touch: drag in a half of the screen to steer that side's paddle; buttons for sign and fire.
  const fieldY = (clientY) => {
    const r = canvas.getBoundingClientRect();
    return ((clientY - r.top) / r.height) * cfg.field.h;
  };
  const fieldX = (clientX) => {
    const r = canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * cfg.field.w;
  };
  const touchOwner = new Map();
  function touchSteer(t) {
    const r = canvas.getBoundingClientRect();
    const side = t.clientX < r.left + r.width / 2 ? 0 : 1;
    touchOwner.set(t.identifier, side);
    game.state.players[side].input.targetY = fieldY(t.clientY);
  }
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault(); hooks.gesture();
    hooks.tap(fieldX(e.changedTouches[0].clientX), fieldY(e.changedTouches[0].clientY));
    for (const t of e.changedTouches) touchSteer(t);
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) touchSteer(t);
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      const side = touchOwner.get(t.identifier);
      touchOwner.delete(t.identifier);
      if (side != null) game.state.players[side].input.targetY = null;
    }
  };
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);
  canvas.addEventListener('mousedown', (e) => { hooks.gesture(); hooks.tap(fieldX(e.clientX), fieldY(e.clientY)); });

  document.querySelectorAll('[data-btn]').forEach((el) => {
    const [side, action] = el.dataset.btn.split(':');
    const i = Number(side);
    const down = (e) => {
      e.preventDefault(); hooks.gesture();
      const inp = game.state.players[i].input;
      if (action === 'sign') inp.signToggle = true; else { inp.touchFire = true; sync(); }
    };
    const up = (e) => {
      e.preventDefault();
      if (action === 'fire') { game.state.players[i].input.touchFire = false; sync(); }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  });

  return { sync };
};
