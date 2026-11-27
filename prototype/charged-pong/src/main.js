window.CP = window.CP || {};

(function () {
  const cfg = CP.CONFIG;
  const canvas = document.getElementById('screen');
  const renderer = CP.Renderer(canvas, cfg);
  const audio = CP.Audio(cfg);

  const game = {
    cfg,
    menuRow: 0, // title-screen focus: 0 = mode, 1 = format
    mode: 'title', // title | play | roundover | over | paused
    state: CP.physics.createState(cfg, cfg.modes.default),
    match: { format: cfg.match.defaultFormat, mode: cfg.modes.default, wins: [0, 0], round: 1, lastWinner: -1 },
  };
  let input;

  function syncLockedUi() {
    document.body.classList.toggle('sign-locked', cfg.modes.defs[game.match.mode].locked);
  }

  function newRound() {
    game.state = CP.physics.createState(cfg, game.match.mode);
    game.mode = 'play';
    syncLockedUi();
    if (input) input.sync();
  }

  function startMatch() {
    game.match.wins = [0, 0];
    game.match.round = 1;
    newRound();
    audio.play('start');
  }

  function roundEnded(winner) {
    const m = game.match;
    m.lastWinner = winner;
    if (winner >= 0) m.wins[winner]++;
    if (winner >= 0 && m.wins[winner] >= Math.ceil(m.format / 2)) {
      game.mode = 'over';
      audio.play('gameover');
    } else {
      game.mode = 'roundover';
      audio.play('round');
    }
  }

  function selectFormat(f) {
    if (game.match.format !== f) { game.match.format = f; audio.play('sign', { sign: 1 }); }
  }

  function selectMode(m) {
    if (game.match.mode !== m) {
      game.match.mode = m;
      game.state = CP.physics.createState(cfg, m);
      syncLockedUi();
      audio.play('sign', { sign: -1 });
    }
  }

  const hooks = {
    gesture: () => audio.resume(),
    start() {
      if (game.mode === 'title' || game.mode === 'over') startMatch();
      else if (game.mode === 'roundover') {
        if (game.match.lastWinner >= 0) game.match.round++;
        newRound();
        audio.play('start');
      }
    },
    tap(fx, fy) {
      if (game.mode === 'title') {
        const hit = renderer.menuOptionAt(fx, fy);
        if (hit) {
          game.menuRow = hit.kind === 'mode' ? 0 : 1;
          if (hit.kind === 'mode') selectMode(hit.value); else selectFormat(hit.value);
          return;
        }
      }
      hooks.start();
    },
    menuRow(dir) { game.menuRow = (game.menuRow + dir + 2) % 2; },
    menuChoose(dir) {
      const kind = game.menuRow === 0 ? 'mode' : 'format';
      const list = kind === 'mode' ? cfg.modes.list : cfg.match.formats;
      const cur = kind === 'mode' ? game.match.mode : game.match.format;
      const next = list[(list.indexOf(cur) + dir + list.length) % list.length];
      if (kind === 'mode') selectMode(next); else selectFormat(next);
    },
    back() { if (game.mode === 'over') game.mode = 'title'; },
    pause() { if (game.mode === 'play') game.mode = 'paused'; else if (game.mode === 'paused') game.mode = 'play'; },
    mute() { const m = audio.toggleMute(); document.getElementById('mute').textContent = m ? 'SOUND OFF (M)' : 'SOUND ON (M)'; },
  };
  input = CP.attachInput(game, canvas, cfg, hooks);

  function pump() {
    const evs = game.state.events;
    for (const e of evs) {
      renderer.onEvent(e);
      if (e.type === 'fire') audio.play('fire', e);
      else if (e.type === 'sign') audio.play('sign', e);
      else if (e.type === 'paddle') audio.play('paddle');
      else if (e.type === 'wall') audio.play('wall');
      else if (e.type === 'merge') audio.play('merge');
      else if (e.type === 'ready') audio.play('ready');
      else if (e.type === 'damage' && e.amount > 0) audio.play('damage', e);
      else if (e.type === 'empty') audio.play('empty');
      else if (e.type === 'gameover') roundEnded(e.winner);
    }
    evs.length = 0;
  }

  let acc = 0, last = performance.now(), clock = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; clock += dt;
    if (game.mode === 'play' || game.mode === 'roundover' || game.mode === 'over') {
      acc += dt;
      const h = cfg.physics.timestep;
      while (acc >= h) { CP.physics.step(game.state, h); pump(); acc -= h; }
    }
    renderer.draw(game, dt, clock);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  game.advance = hooks.start;
  game.startMatch = startMatch;
  const demo = /^#demo(?:-(.+))?$/.exec(decodeURIComponent(location.hash));
  if (demo) {
    game.match.format = 3;
    if (demo[1] && cfg.modes.defs[demo[1]]) game.match.mode = demo[1];
    startMatch();
    CP.startDemo(game);
  }
  syncLockedUi();

  window.__cp = game; // handy for tests and console tuning
})();
