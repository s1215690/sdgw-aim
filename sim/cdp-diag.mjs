// Focused live diagnostic: track ONE target and log tag lifecycle (removed / recreated / occluded)
// plus extension stats and scan() view during a 6s hold. Reuses persistent profile + login.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const PORT = 9227;
const UDD = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const CREDS_FILE = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-creds.json');
const args = [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${UDD}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1280,860', '--window-position=0,0',
  `--disable-extensions-except=${REPO}`, `--load-extension=${REPO}`,
  '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  'https://sd.yongpu.net/',
];
const chrome = spawn(CHROME, args, { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill(); } catch {} });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let target = null;
for (let i = 0; i < 60; i++) { try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'page' && x.url.includes('sd.yongpu.net')); } catch {} if (target) break; await sleep(250); }
const tId = target.id;
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const ctxs = new Map(); const exceptions = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
  if (m.method === 'Runtime.executionContextCreated') { const c = m.params.context; ctxs.set(c.id, { id: c.id, name: c.name, origin: c.origin, type: c.auxData?.type }); }
  if (m.method === 'Runtime.executionContextDestroyed') ctxs.delete(m.params.executionContextId);
  if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || '').slice(0, 200)); }
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { ['master','music','effects','operator'].forEach(k => localStorage.setItem('sdg.volume.' + k, '0')); } catch (e) {}" });
const mainCtx = () => [...ctxs.values()].filter(c => c.type === 'default' && c.origin === 'https://sd.yongpu.net').map(c => c.id).pop();
const evalMain = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, contextId: mainCtx(), awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('MAIN ERR ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result?.value; };
let isoId;
const evalIso = async (expr) => {
  if (!isoId || !ctxs.has(isoId)) {
    isoId = undefined;
    for (const c of ctxs.values()) if (c.type === 'isolated' && String(c.name).includes('SDGW')) { isoId = c.id; break; }
  }
  const r = await send('Runtime.evaluate', { expression: expr, contextId: isoId, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('ISO ERR ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
};

try {
  await send('Page.bringToFront'); await send('Target.activateTarget', { targetId: tId });
  await sleep(2500);
  // 確保已登入；如需 login 就用保存嘅 creds
  const hasForm = await evalMain(`document.querySelectorAll('input[type=password]').length`);
  if (hasForm) {
    const creds = JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8'));
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Log in'); b[0]?.click(); })()`);
    await sleep(300);
    await evalMain(`(() => { const ins = [...document.querySelectorAll('input')]; const t = ins.find(i => i.type === 'text'), p = ins.find(i => i.type === 'password'); const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }; set(t, ${JSON.stringify(creds.user)}); set(p, 'SdgwTest12345'); })()`);
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Log in'); b[b.length - 1].click(); })()`);
    await sleep(3500);
  }
  console.log('STATE:', (await evalMain(`(document.body.textContent||'').slice(0,60)`)).replace(/\s+/g, ' '));

  // 開一局 BOT
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').includes('SortieIn a room')); b && b.click(); })()`);
  await sleep(800);
  if (await evalMain(`[...document.querySelectorAll('button')].some(x => (x.innerText||'').trim() === 'Bot match')`)) {
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Bot match').click(); })()`);
    await sleep(400);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Easy').click(); })()`);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === '4v4').click(); })()`);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Next ›').click(); })()`);
    await sleep(1500);
  }
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Start'); b && b.click(); })()`);
  for (let i = 0; i < 30; i++) { await sleep(1000); if (await evalMain(`document.querySelectorAll('div.tag.foe').length > 0`)) { console.log('tags at', i + 1, 's'); break; } }
  await sleep(1500);

  await evalMain(`(() => {
    const cs = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = cs[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    // 標記每個名牌嘅出現／消失，監視 DOM
    window.__tagEvents = [];
    window.__tagIds = new WeakMap(); let nextId = 1;
    const tid = el => { if (!window.__tagIds.has(el)) window.__tagIds.set(el, nextId++); return window.__tagIds.get(el); };
    const mo = new MutationObserver(muts => {
      for (const m of muts) {
        for (const n of m.removedNodes) { if (n.nodeType === 1 && (n.matches && n.matches('div.tag.foe'))) window.__tagEvents.push('-removed #' + tid(n) + ' ' + (n.textContent||'').slice(0,18)); }
        for (const n of m.addedNodes) { if (n.nodeType === 1 && (n.matches && n.matches('div.tag.foe'))) window.__tagEvents.push('+added #' + tid(n) + ' ' + (n.textContent||'').slice(0,18)); }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return true;
  })()`);
  const box = await evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sleep(500);

  // servo 有敵人入鏡頭
  const visList = () => evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { id: window.__tagIds.get(t), dx: Math.round(r.left + r.width/2 - (b.left+b.width/2)), dy: Math.round(r.bottom - (b.top+b.height/2)), op: +(+getComputedStyle(t).opacity).toFixed(2) }; }).filter(x => x.op >= 0.4); })()`);
  for (let i = 0; i < 80; i++) {
    const v = await visList();
    if (v.some(x => Math.abs(x.dx) < 250 && Math.abs(x.dy) < 150)) { console.log('target in view', JSON.stringify(v)); break; }
    await evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${-Math.sign((v[0]||{dx:100}).dx) * -40}, movementY: 0, bubbles: true }))`);
    await sleep(50);
  }
  await evalMain(`localStorage.removeItem('sdgw_aim_log')`);

  // 6 秒長按採樣：extension stats + scan() 見到乜 + 所有 tag 狀態
  await send('Target.activateTarget', { targetId: tId });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    const st = await evalIso(`window.__sdgwAim.stats()`);
    const scan = await evalIso(`window.__sdgwAim.scan().map(p => ({ on: p.onScreen, oc: p.occluded, op: +p.op.toFixed(2), d: Math.round(Math.hypot(p.x - innerWidth/2, p.y - innerHeight/2)) }))`);
    const domTags = await evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { id: window.__tagIds.get(t), dx: Math.round(r.left + r.width/2 - (b.left+b.width/2)), dy: Math.round(r.bottom - (b.top+b.height/2)), op: +(+getComputedStyle(t).opacity).toFixed(2) }; }); })()`);
    console.log(i, 'locked=' + st.locked, 'd=' + st.dist, 'hp=' + (st.hp ?? '-'), 'disp=' + st.dispatched, '| extScan:', JSON.stringify(scan), '| dom:', JSON.stringify(domTags));
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  console.log('EXT LOG:', JSON.stringify(await evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`)));
  console.log('TAG EVENTS:', JSON.stringify((await evalMain(`window.__tagEvents`)).slice(0, 60)));
  console.log('EXCEPTIONS:', JSON.stringify(exceptions.slice(0, 10)));
} catch (e) {
  console.error('SCRIPT ERR', e.message);
} finally {
  ws.close(); chrome.kill(); console.log('DONE'); process.exit(0);
}