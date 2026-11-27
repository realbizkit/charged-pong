// Headless Chrome smoke test over the DevTools protocol (Node 22+, google-chrome on PATH).
// Usage: node smoke-test.cdp.js [outDir]
const { spawn } = require('child_process');
const path = require('path');
const out = process.argv[2] || '/tmp';
const url = 'file://' + path.resolve(__dirname, 'index.html');
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9555', '--user-data-dir=/tmp/cdp-prof', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let list; for (let i = 0; i < 40; i++) { try { list = await (await fetch('http://127.0.0.1:9555/json')).json(); break; } catch { await sleep(250); } }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = {}; const logs = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) pend[d.id](d.result); if (d.method === 'Runtime.exceptionThrown') logs.push(JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description)); };
  const send = (method, params = {}) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
  const shot = async (f) => require('fs').writeFileSync(path.join(out, f), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const codes = { Enter: 13, Escape: 27, KeyD: 68, ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40, KeyA: 65 };
  const key = async (code, k, type) => send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: codes[code] || 0 });
  const tap = async (code) => { await key(code, code, 'keyDown'); await key(code, code, 'keyUp'); await sleep(150); };
  const state = () => ev('JSON.stringify({mode:__cp.mode,gm:__cp.match.mode,signs:__cp.state.players.map(p=>p.sign),fmt:__cp.match.format,wins:__cp.match.wins,round:__cp.match.round,hp:__cp.state.players.map(p=>+p.health.toFixed(1)),energy:__cp.state.players.map(p=>+p.energy.toFixed(1)),len:__cp.state.players.map(p=>+p.len.toFixed(1)),balls:__cp.state.balls.map(b=>({q:b.q,m:b.m}))})');
  const forceRoundWin = () => ev('(()=>{const s=__cp.state;s.players[1].health=3;s.players[1].y=40;CP.physics.spawnBall(s,500,300,200,0,3,0);})()');

  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(1000);
  await shot('title.png');
  await tap('ArrowRight');
  console.log('menu row 0, Right -> mode wraps to attract:', await state());
  await tap('ArrowDown'); await tap('ArrowRight');
  console.log('Down then Right -> format 3:', await state());
  await shot('title-attract.png');
  await tap('ArrowUp');
  await tap('Enter'); await sleep(200);
  await tap('KeyA'); await tap('ArrowRight');
  console.log('attract: flip keys must not change signs:', await state());
  await shot('play-attract.png');
  await ev('__cp.mode="title"'); await sleep(100);
  await tap('ArrowLeft');
  await shot('title-bo3.png');
  console.log('back to advanced:', await state());
  await tap('Enter'); await sleep(200);
  await tap('KeyA'); await tap('ArrowRight');
  console.log('advanced: flip keys must flip signs:', await state());
  await tap('KeyA'); await tap('ArrowRight'); await sleep(100);
  console.log('after two flips (cost 2 each, back to start signs):', await state());
  await ev('__cp.state.players[0].energy=1; __cp.state.players[1].energy=1;');
  await tap('KeyA'); await tap('ArrowRight');
  console.log('flip refused with 1 energy (signs unchanged):', await state());
  await ev('__cp.startMatch()'); await sleep(200);
  await key('ArrowLeft', 'ArrowLeft', 'keyDown'); await sleep(500); await key('ArrowLeft', 'ArrowLeft', 'keyUp'); await sleep(200);
  console.log('P2 fire on Left (expect one ball owned by player 1):', await ev('JSON.stringify(__cp.state.balls.map(b=>({owner:b.owner,q:b.q})))'));
  await ev('__cp.startMatch()'); await sleep(200);
  console.log('repel rolls (same sign per round, both signs seen):', await ev(`(()=>{const seen={};let same=true;for(let i=0;i<60;i++){const st=CP.physics.createState(__cp.cfg,'repel');const ps=st.players.map(p=>p.sign);if(ps[0]!==ps[1]||!st.players[0].signLocked)same=false;seen[ps[0]]=1;}return JSON.stringify({same,seen:Object.keys(seen)});})()`));
  await ev('__cp.match.mode="repel"; __cp.startMatch()'); await sleep(600);
  await shot('play-repel.png');
  await ev('__cp.match.mode="advanced"; __cp.startMatch()'); await sleep(300);

  for (let n = 0; n < 3; n++) { await key('KeyD', 'd', 'keyDown'); await sleep(1100); await key('KeyD', 'd', 'keyUp'); await sleep(300); }
  console.log('after P1 fired 3 times:', await state());
  await shot('play-shrunk.png');
  await sleep(2000);
  await shot('play-shrunk-glow.png');

  await forceRoundWin(); await sleep(2500);
  console.log('round 1 over:', await state()); await shot('roundover.png');
  await tap('Enter'); await sleep(200);
  console.log('round 2 started:', await state());
  await forceRoundWin(); await sleep(2500);
  console.log('match over:', await state()); await shot('matchover.png');
  await tap('Escape');
  console.log('after Esc:', await state());

  console.log('merge check:', await ev('(()=>{const s=CP.physics.createState(__cp.cfg);CP.physics.spawnBall(s,100,90,50,0,3,0);CP.physics.spawnBall(s,104,90,-50,0,-2,1);CP.physics.step(s,1/120);CP.physics.step(s,1/120);return JSON.stringify(s.balls.map(b=>({q:b.q,m:b.m})));})()'));

  await ev('location.hash="#demo"; location.reload()'); await sleep(1500);
  await sleep(9000); await shot('demo.png');
  console.log('demo:', await state());
  console.log('errors:', logs);
  ch.kill(); process.exit(0);
})();
