// Real Chrome + unpacked extension live test via CDP (no code injection into page world).
// Launches Chrome with --load-extension=<repo root>, drives UI login + bot match, then
// inspects the extension's isolated world via executionContextId and drives real input via CDP.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const PORT = 9223;
const UDD = path.join(process.env.TEMP || 'C:\\Temp', 'sdgw-aim-live-' + Date.now());
fs.mkdirSync(UDD, { recursive: true });

const args = [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`,
  '--no-first-run', '--no-default-browser-check', '--disable-features=Translate',
  '--window-size=1280,860', '--window-position=60,60',
  `--disable-extensions-except=${REPO}`,
  `--load-extension=${REPO}`,
  '--autoplay-policy=no-user-gesture-required',
  '--mute-audio',
  'https://sd.yongpu.net/',
];
const chrome = spawn(CHROME, args, { stdio: 'ignore', detached: false });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
process.on('exit', () => { try { chrome.kill(); } catch {} });

async function targets() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
  return r.json();
}
let target = null;
for (let i = 0; i < 60; i++) {
  try { const t = await targets(); target = t.find(x => x.type === 'page' && x.url.includes('sd.yongpu.net')); } catch {}
  if (target) break;
  await sleep(250);
}
if (!target) { console.error('NO TARGET'); chrome.kill(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
const ctxs = new Map();
const exceptions = [];
const logs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
  if (m.method === 'Runtime.executionContextCreated') {
    const c = m.params.context;
    ctxs.set(c.id, { id: c.id, name: c.name, origin: c.origin, type: c.auxData?.type, frameId: c.auxData?.frameId });
  }
  if (m.method === 'Runtime.executionContextDestroyed') { ctxs.delete(m.params.executionContextId); }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || '').slice(0, 300) + ' ctx=' + m.params.executionContextId);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    logs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
  }
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalIn = async (expr, contextId = undefined, awaitPromise = true) => {
  const r = await send('Runtime.evaluate', { expression: expr, contextId, awaitPromise, returnByValue: true });
  if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
};
let isoId = undefined;
const isolatedCtx = () => isoId;
const findIso = async () => {
  const list = [...ctxs.values()].filter(c => c.type === 'isolated');
  for (const c of list) {
    try { const v = await evalIn('!!window.__sdgwAim', c.id); if (v) { isoId = c.id; return isoId; } } catch (e) {}
  }
  return undefined;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { ['master','music','effects','operator'].forEach(k => localStorage.setItem('sdg.volume.' + k, '0')); } catch (e) {}" });
await evalIn("(() => { try { ['master','music','effects','operator'].forEach(k => localStorage.setItem('sdg.volume.' + k, '0')); } catch (e) {} })()").catch(() => {});
await sleep(2000);

// --- 1. login (create fresh account) ---
const user = 'dbg' + Math.random().toString(36).slice(2, 8);
const pass = 'SdgwTest12345';
const clickText = (txt, idx = 0) => `(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === ${JSON.stringify(txt)}); (b[${idx}] || b[b.length-1])?.click(); return b.length; })()`;
await evalIn(clickText('Create account', 0));
await sleep(300);
await evalIn(`(() => {
  const ins = [...document.querySelectorAll('input')];
  const t = ins.find(i => i.type === 'text'), p = ins.find(i => i.type === 'password');
  const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); };
  set(t, ${JSON.stringify(user)}); set(p, ${JSON.stringify(pass)});
  return true;
})()`);
await evalIn(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Create account').pop(); b.click(); return 1; })()`);
await sleep(3000);
console.log('LOGGED IN:', (await evalIn('document.body.innerText.slice(0,80)')).replace(/\n/g, ' | '));

// --- 2. bot match Easy 4v4 ---
const inRoom = await evalIn(`[...document.querySelectorAll('button')].some(b => (b.innerText||'').trim() === 'Leave')`);
if (inRoom) {
  await evalIn(clickText('Leave'));
  await sleep(800);
  await evalIn(`(() => { const b = [...document.querySelectorAll('button')].find(x => /^(OK|Confirm|확인)$/.test((x.innerText||'').trim())); b && b.click(); })()`);
  await sleep(800);
}
await evalIn(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').includes('SortieIn a room')); b.click(); })()`);
await sleep(800);
await evalIn(clickText('Bot match', 0));
await sleep(500);
await evalIn(clickText('Easy', 0));
await evalIn(clickText('4v4', 0));
await evalIn(clickText('Next ›', 0));
await sleep(1200);
await evalIn(clickText('Start', 0));
await sleep(9000);
console.log('IN BATTLE:', JSON.stringify(await evalIn(`({ canvases: [...document.querySelectorAll('canvas')].filter(c=>c.clientWidth>500).length, foes: document.querySelectorAll('div.tag.foe').length, txt: document.body.textContent.slice(0,120) })`)));

// --- 3. verify extension isolated world + storage + HUD ---
await findIso();
console.log('TARGETS:', JSON.stringify(await targets().then(t => t.map(x => x.type + ':' + (x.url || '').slice(0, 90)))));
console.log('CTXS:', JSON.stringify([...ctxs.values()]));
const st0 = await evalIn(`(() => {
  const h = window.__sdgwAim;
  return h ? { ok: true, stats: h.stats(), key: h.stats().key, scanLen: (() => { try { return h.scan().length; } catch(e) { return 'ERR ' + e.message; } })() } : { ok: false };
})()`, isolatedCtx());
console.log('TARGETS:', JSON.stringify(await targets().then(t => t.map(x => x.type + ':' + (x.url || '').slice(0, 90))))); console.log('CTXS:', JSON.stringify([...ctxs.values()]));
console.log('EXT HOOK:', JSON.stringify(st0), 'ctx', isolatedCtx());
const stored = isoId ? await evalIn(`new Promise(r => chrome.storage.local.get('sdgw_aim', r))`, isoId) : 'NO ISO CTX';
console.log('STORED CFG:', JSON.stringify(stored));

// --- 4. enter play: click canvas + shim pointer lock (headless-like env cannot hold lock) ---
const box = await evalIn(`(() => { const c = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0]; const b = c.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2, w: b.width, h: b.height }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
await sleep(800);
await evalIn(`(() => {
  const cs = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
  Object.defineProperty(document, 'pointerLockElement', { get: () => cs[0], configurable: true });
  document.dispatchEvent(new Event('pointerlockchange'));
  window.dispatchEvent(new Event('pointerlockchange'));
  return cs.length;
})()`);
await sleep(300);

const probeErr = async () => evalIn(`(() => {
  const c = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0];
  const b = c.getBoundingClientRect();
  return [...document.querySelectorAll('div.tag.foe')].map(t => {
    const r = t.getBoundingClientRect(); const o = +getComputedStyle(t).opacity;
    return { dx: Math.round(r.left + r.width/2 - (b.left + b.width/2)), dy: Math.round(r.bottom - (b.top + b.height/2)), op: +o.toFixed(2) };
  }).filter(f => f.op >= 0.4 && Math.abs(f.dx) < 2000 && Math.abs(f.dy) < 2000).sort((p,q) => Math.hypot(p.dx,p.dy) - Math.hypot(q.dx,q.dy));
})()`);

// 測試掃描方向
{
  const a = await probeErr();
  for (let i = 0; i < 5; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y, movementX: 50, movementY: 0 }); await sleep(40); }
  await sleep(300);
  const b = await probeErr();
  console.log('SWEEP PROBE before:', JSON.stringify(a.slice(0,2)), 'after +50x5:', JSON.stringify(b.slice(0,2)));
}

// 用 DOM 事件掃描直到有敵人喺 cone 內（先用 nearest 方向）— 用頁面 dispatch（同 self 一致）
for (let i = 0; i < 60; i++) {
  const e = await probeErr();
  const near = e[0];
  if (near && Math.abs(near.dx) < 300 && Math.abs(near.dy) < 150) { console.log('TARGET IN RANGE step', i, JSON.stringify(near)); break; }
  const mx = near ? -Math.sign(near.dx) * 40 : 40;
  const my = near ? -Math.sign(near.dy) * 30 : 0;
  await evalIn(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${my}, bubbles: true }))`);
  await sleep(40);
}
console.log('PRE-HOLD FOES:', JSON.stringify((await probeErr()).slice(0, 4)));

// --- 5. A/B: hold RMB continuously via real CDP input, sample extension isolated world ---
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
const samples = [];
for (let i = 0; i < 25; i++) {
  await sleep(150);
  samples.push(isoId ? await evalIn(`(() => { const h = window.__sdgwAim; const f = [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); const b = [...document.querySelectorAll('canvas')].filter(c=>c.clientWidth>500)[0].getBoundingClientRect(); return { dx: Math.round(r.left + r.width/2 - (b.left+b.width/2)), dy: Math.round(r.bottom - (b.top+b.height/2)), op: +(+getComputedStyle(t).opacity).toFixed(2) }; }).filter(x => x.op >= 0.4).sort((p,q)=>Math.hypot(p.dx,p.dy)-Math.hypot(q.dx,q.dy)); return { st: h.stats(), nearest: f[0] || null }; })()`, isoId) : 'NO ISO');
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
console.log('HOLD SAMPLES (every 150ms, continuous hold):');
for (const s of samples) console.log(JSON.stringify(s));

const extLog = isoId ? await evalIn(`(() => { try { return JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').slice(-30); } catch(e) { return String(e); } })()`, isoId) : null;
console.log('EXT LOG:', JSON.stringify(extLog));
console.log('HUD:', await evalIn(`(() => { const el = [...document.querySelectorAll('div')].find(d => (d.textContent||'').startsWith('HELD') || (d.textContent||'').startsWith('idle')); return el ? el.textContent : 'NONE'; })()`, isoId || undefined));
console.log('EXCEPTIONS:', JSON.stringify(exceptions.slice(0, 20)));
console.log('CONSOLE ERRORS:', JSON.stringify(logs.slice(0, 20)));

ws.close();
chrome.kill();
console.log('DONE');
process.exit(0);