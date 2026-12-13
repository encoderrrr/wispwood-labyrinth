// shot.mjs — headless-Chromium driver for Wispwood Labyrinth.
//   node shot.mjs shots   capture the four frozen ?shot= scenes, 1280x720
//   node shot.mjs play    scripted playtest: begin, walk, click-path,
//                         flare, pause, force the way out, descend
// Node standard library only; talks CDP to the local Chromium build.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1252/chrome-linux/chrome';
const PORT = 9361;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function serveGame() {
  const root = new URL('./game/', import.meta.url).pathname;
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function launch() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--disable-dev-shm-usage', '--user-data-dir=/tmp/wispwood-chrome-profile',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,760',
    '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return chrome;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chromium did not start');
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
    if (data.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + JSON.stringify(data.params.exceptionDetails).slice(0, 300));
    }
    if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      errors.push('console: ' + JSON.stringify(data.params.args).slice(0, 300));
    }
    if (data.method === 'Network.loadingFailed') {
      errors.push('network: ' + JSON.stringify(data.params).slice(0, 200));
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.result && res.result.exceptionDetails) {
      throw new Error('evaluate failed: ' + JSON.stringify(res.result.exceptionDetails).slice(0, 400));
    }
    return res.result.result.value;
  };
  const goto = async (url) => { await send('Page.navigate', { url }); await sleep(1300); };
  const key = async (keyName, code) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code });
    await sleep(60);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code });
  };
  const holdKey = async (keyName, code, holdMs) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code });
    await sleep(holdMs);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code });
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const screenshot = async () => {
    const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 87 });
    return Buffer.from(res.result.data, 'base64');
  };
  return { send, evaluate, goto, key, holdKey, click, screenshot, errors, close: () => ws.close() };
}

async function takeShots(base) {
  const page = await connect();
  mkdirSync(new URL('./screenshots/', import.meta.url).pathname, { recursive: true });
  const scenes = [
    ['cover', '1-cover.jpg'],
    ['menu', '2-menu.jpg'],
    ['gate', '3-locked-gate.jpg'],
    ['victory', '4-victory.jpg'],
  ];
  for (const [scene, file] of scenes) {
    await page.goto(`${base}/?shot=${scene}`);
    const state = await page.evaluate(
      'window.__wisp.state.screen + " depth " + (window.__wisp.state.levelIdx + 1)'
      + ' + " steps " + window.__wisp.state.depth.steps');
    const bytes = await page.screenshot();
    writeFileSync(new URL(`./screenshots/${file}`, import.meta.url).pathname, bytes);
    console.log(file, bytes.length, 'bytes, state', state);
  }
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

async function playtest(base) {
  const page = await connect();
  const ev = page.evaluate;
  await page.goto(`${base}/`);
  console.log('menu screen:', await ev('window.__wisp.state.screen'));
  await page.click(464, 605); // LIGHT THE LANTERN
  await sleep(500);
  console.log('after begin:', await ev('window.__wisp.state.screen'),
    'depth:', await ev('window.__wisp.state.depth.level.name'),
    'wardens:', await ev('window.__wisp.state.depth.wardens.length'));
  // Walk the true route by click-pathing to a tile well along it.
  const target = await ev(`(() => { const d = window.__wisp.state.depth;
    const p = d.layout.solution[Math.min(26, d.layout.solution.length - 1)];
    return [p.x, p.y]; })()`);
  await ev(`(() => { const d = window.__wisp.state.depth;
    d.cam.x = Math.max(0, ${target[0]} * 46 - 464); d.cam.y = Math.max(0, ${target[1]} * 46 - 360);
    return 'cam'; })()`);
  const clickAt = await ev(`(() => { const d = window.__wisp.state.depth;
    return [(${target[0]} + 0.5) * 46 - d.cam.x, (${target[1]} + 0.5) * 46 - d.cam.y]; })()`);
  await page.click(clickAt[0], clickAt[1]);
  await sleep(2600);
  console.log('after click-walk: steps', await ev('window.__wisp.state.depth.steps'),
    'time', await ev('Math.round(window.__wisp.state.depth.time)'),
    'exploredFloor', await ev('window.__wisp.state.depth.exploredFloor'));
  // Keyboard walk + sprint + flare.
  await page.holdKey('d', 'KeyD', 700);
  await page.key(' ', 'Space');
  await sleep(400);
  console.log('after flare: oil', await ev('Math.round(window.__wisp.state.depth.oil)'),
    'flareT', await ev('window.__wisp.state.depth.flareT.toFixed(2)'));
  // Pause / resume.
  await page.key('p', 'KeyP');
  await sleep(200);
  console.log('paused:', await ev('window.__wisp.state.paused'));
  await page.key('p', 'KeyP');
  // Step onto the way out: depth clears, then descend.
  await ev(`(() => { const s = window.__wisp.state; const d = s.depth;
    d.layout.gates.forEach((g) => { g.open = true; });
    d.player.x = d.layout.exit.x + 0.5; d.player.y = d.layout.exit.y + 0.5;
    return 'at exit'; })()`);
  await sleep(700);
  console.log('after exit:', await ev('window.__wisp.state.screen'),
    'score', await ev('window.__wisp.state.score'),
    'clear time', await ev('window.__wisp.state.lastClear && Math.round(window.__wisp.state.lastClear.time)'));
  await page.key('Enter', 'Enter');
  await sleep(500);
  console.log('descended:', await ev('window.__wisp.state.screen'),
    'depth', await ev('window.__wisp.state.depth.level.name'));
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

const server = await serveGame();
const base = `http://127.0.0.1:${server.address().port}`;
const chrome = await launch();
try {
  if (process.argv[2] === 'play') await playtest(base);
  else await takeShots(base);
} finally {
  chrome.kill();
  server.close();
}
