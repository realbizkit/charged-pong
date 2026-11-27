// Headless Chrome smoke test over the DevTools protocol (Node 22+).
//
// It drives the real UI (keyboard flow, menus, rounds, overlays) and needs the dev-only debug handle
// `window.__cp`, so run it against the Vite dev server:
//
//   pnpm dev                                   # in one terminal
//   node scripts/smoke-test.cdp.js [outDir] [url]   # in another (defaults: /tmp, http://localhost:5173/)
//
// Chrome is found via $CHROME_BIN, `google-chrome` on PATH, or the macOS app bundle.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const out = process.argv[2] || '/tmp';
const url = process.argv[3] || 'http://localhost:5173/';
const chrome =
  process.env.CHROME_BIN ||
  ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p)) ||
  'google-chrome';
const ch = spawn(
  chrome,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=9555',
    '--user-data-dir=/tmp/cdp-prof',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`);
};

(async () => {
  let list;
  for (let i = 0; i < 40; i++) {
    try {
      list = await (await fetch('http://127.0.0.1:9555/json')).json();
      break;
    } catch {
      await sleep(250);
    }
  }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pend = {};
  const logs = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) pend[d.id](d.result);
    if (d.method === 'Runtime.exceptionThrown') {
      logs.push(JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description));
    }
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      pend[++id] = r;
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
  const shot = async (f) =>
    writeFileSync(
      path.join(out, f),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    );
  const codes = {
    Enter: 13,
    Escape: 27,
    KeyD: 68,
    ArrowRight: 39,
    ArrowLeft: 37,
    ArrowUp: 38,
    ArrowDown: 40,
    KeyA: 65,
  };
  const key = async (code, k, type) =>
    send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: codes[code] || 0 });
  const tap = async (code) => {
    await key(code, code, 'keyDown');
    await key(code, code, 'keyUp');
    await sleep(150);
  };
  const state = async () =>
    JSON.parse(
      await ev(
        'JSON.stringify((()=>{const g=__cp.game;return {mode:g.mode,gm:g.match.mode,signs:g.state.players.map(p=>p.sign),fmt:g.match.format,wins:g.match.wins,round:g.match.round,hp:g.state.players.map(p=>+p.health.toFixed(1)),energy:g.state.players.map(p=>+p.energy.toFixed(1)),len:g.state.players.map(p=>+p.len.toFixed(1)),balls:g.state.balls.map(b=>({q:b.q,m:b.m,owner:b.owner}))}})())',
      ),
    );
  const forceRoundWin = () =>
    ev(
      '(()=>{const s=__cp.game.state;s.players[1].health=3;s.players[1].y=40;__cp.physics.spawnBall(s,500,300,200,0,3,0);})()',
    );
  // Number of title-screen option buttons in the DOM, and which are checked.
  const checked = () =>
    ev(
      'JSON.stringify([...document.querySelectorAll("[role=radio][aria-checked=true]")].map(e=>e.textContent.trim()))',
    ).then(JSON.parse);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1500);
  await shot('title.png');
  let s = await state();
  check(
    'starts on the title screen in Advanced / single',
    s.mode === 'title' && s.gm === 'advanced' && s.fmt === 1,
    JSON.stringify(s),
  );
  check(
    'DOM menu reflects the selection',
    JSON.stringify(await checked()) === '["ADVANCED","SINGLE"]',
    JSON.stringify(await checked()),
  );

  await tap('ArrowRight');
  s = await state();
  check('menu row 0, Right: mode wraps to attract', s.gm === 'attract', JSON.stringify(s));
  await tap('ArrowDown');
  await tap('ArrowRight');
  s = await state();
  check('Down then Right: format 3', s.fmt === 3, JSON.stringify(s));
  check(
    'DOM menu follows keyboard',
    JSON.stringify(await checked()) === '["ATTRACT","BEST 3"]',
    JSON.stringify(await checked()),
  );
  await shot('title-attract.png');

  await ev('document.querySelectorAll("[role=radio]")[1].click()'); // REPEL via mouse
  await sleep(100);
  s = await state();
  check('clicking a menu option selects it', s.gm === 'repel', JSON.stringify(s));
  await ev('document.querySelectorAll("[role=radio]")[0].click()'); // back to ATTRACT (focuses the mode row)
  await tap('Enter');
  await sleep(200);
  await tap('KeyA');
  await tap('ArrowRight');
  s = await state();
  check(
    'attract: flip keys do not change signs',
    s.mode === 'play' && s.signs[0] === 1 && s.signs[1] === -1,
    JSON.stringify(s),
  );
  await shot('play-attract.png');

  await ev('__cp.game.mode="title"');
  await sleep(100);
  await tap('ArrowLeft');
  await shot('title-bo3.png');
  s = await state();
  check('back to advanced', s.gm === 'advanced', JSON.stringify(s));

  await tap('Enter');
  await sleep(200);
  await tap('KeyA');
  await tap('ArrowRight');
  s = await state();
  check('advanced: flip keys flip signs', s.signs[0] === -1 && s.signs[1] === 1, JSON.stringify(s));
  await tap('KeyA');
  await tap('ArrowRight');
  await sleep(100);
  s = await state();
  check('two flips return to the start signs', s.signs[0] === 1 && s.signs[1] === -1, JSON.stringify(s));
  await ev('__cp.game.state.players[0].energy=1; __cp.game.state.players[1].energy=1;');
  await tap('KeyA');
  await tap('ArrowRight');
  s = await state();
  check('flip refused with 1 energy', s.signs[0] === 1 && s.signs[1] === -1, JSON.stringify(s));

  await ev('__cp.game.startMatch()');
  await sleep(200);
  await key('ArrowLeft', 'ArrowLeft', 'keyDown');
  await sleep(500);
  await key('ArrowLeft', 'ArrowLeft', 'keyUp');
  await sleep(200);
  s = await state();
  check(
    'P2 fire on Left: one ball owned by player 1',
    s.balls.length === 1 && s.balls[0].owner === 1,
    JSON.stringify(s.balls),
  );

  await ev('__cp.game.togglePause()');
  await sleep(200);
  check(
    'pause shows a DOM overlay',
    (await state()).mode === 'paused' && /PAUSED/.test(await ev('document.body.innerText')),
  );
  await shot('paused.png');
  await ev('__cp.game.togglePause()');
  await sleep(100);
  check('unpause resumes play', (await state()).mode === 'play');

  const repel = JSON.parse(
    await ev(
      `(()=>{const seen={};let same=true;for(let i=0;i<60;i++){const st=__cp.physics.createState(__cp.cfg,'repel');const ps=st.players.map(p=>p.sign);if(ps[0]!==ps[1]||!st.players[0].signLocked)same=false;seen[ps[0]]=1;}return JSON.stringify({same,seen:Object.keys(seen)});})()`,
    ),
  );
  check(
    'repel rolls the same sign for both, both signs occur',
    repel.same && repel.seen.length === 2,
    JSON.stringify(repel),
  );
  await ev('__cp.game.match.mode="repel"; __cp.game.startMatch()');
  await sleep(600);
  await shot('play-repel.png');
  await ev('__cp.game.match.mode="advanced"; __cp.game.startMatch()');
  await sleep(300);

  for (let n = 0; n < 3; n++) {
    await key('KeyD', 'd', 'keyDown');
    await sleep(1100);
    await key('KeyD', 'd', 'keyUp');
    await sleep(300);
  }
  s = await state();
  check(
    'after P1 fired 3 times the pool is spent and the paddle shrank',
    s.energy[0] < 5 && s.len[0] < 72,
    JSON.stringify(s),
  );
  await shot('play-shrunk.png');
  await sleep(2000);
  await shot('play-shrunk-glow.png');

  await forceRoundWin();
  await sleep(2500);
  s = await state();
  check('round 1 over, P1 leads 1-0', s.mode === 'roundover' && s.wins[0] === 1, JSON.stringify(s));
  const overlayText = await ev('document.body.innerText');
  check('round-over overlay is DOM text', /P1 SCORES/i.test(overlayText), overlayText);
  await shot('roundover.png');
  await tap('Enter');
  await sleep(200);
  s = await state();
  check('round 2 started', s.mode === 'play' && s.round === 2, JSON.stringify(s));
  await forceRoundWin();
  await sleep(2500);
  s = await state();
  check('match over', s.mode === 'over' && s.wins[0] === 2, JSON.stringify(s));
  check('game-over overlay is DOM text', /GAME OVER/i.test(await ev('document.body.innerText')));
  await shot('matchover.png');
  await tap('Escape');
  s = await state();
  check('Esc returns to the title', s.mode === 'title', JSON.stringify(s));

  const merged = JSON.parse(
    await ev(
      '(()=>{const s=__cp.physics.createState(__cp.cfg);__cp.physics.spawnBall(s,100,90,50,0,3,0);__cp.physics.spawnBall(s,104,90,-50,0,-2,1);__cp.physics.step(s,1/120);__cp.physics.step(s,1/120);return JSON.stringify(s.balls.map(b=>({q:b.q,m:b.m})));})()',
    ),
  );
  check(
    'merge: +3 and -2 give one ball of mass 5 and charge +1',
    merged.length === 1 && merged[0].m === 5 && merged[0].q === 1,
    JSON.stringify(merged),
  );

  await send('Page.navigate', { url: url.replace(/#.*$/, '') + '?demo=1#demo' });
  await sleep(1500);
  await sleep(9000);
  await shot('demo.png');
  s = await state();
  check('demo bots are playing', s.mode !== 'title', JSON.stringify(s));

  check('no uncaught page errors', logs.length === 0, JSON.stringify(logs));
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  ch.kill();
  process.exit(failures ? 1 : 0);
})();
