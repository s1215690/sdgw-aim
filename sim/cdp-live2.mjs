// Live real-extension test v2: correct main-world context (page origin), pointer lock shim verified
// by camera response, servo target into view, then hold bound key via real CDP input.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const PORT = 9226;
const PERSIST = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const CREDS_FILE = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-creds.json');
const UDD = PERSIST;
fs.mkdirSync(UDD, { recursive: true });

const args = [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`,
  '--no-first-run', '--no-default-browser-check',
  '--window-size=1280,860', '--window-position=60,60',
  `--disable-extensions-except=${REPO}`,
  `--load-extension=${REPO}`,
  '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  'https://sd.yongpu.net/',
];
const chrome = spawn(CHROME, args, { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill(); } catch {} });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function targets() { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); return r.json(); }
let target = null;
for (let i = 0; i < 60; i++) { try { target = (await targets()).find(x => x.type === 'page' && x.url.includes('sd.yongpu.net')); } catch {} if (target) break; await sleep(250); }
const tId = target.id;
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const ctxs = new Map(); const exceptions = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
  if (m.method === 'Runtime.executionContextCreated') { const c = m.params.context; ctxs.set(c.id, { id: c.id, name: c.name, origin: c.origin, type: c.auxData?.type }); }
  if (m.method === 'Runtime.executionContextDestroyed') ctxs.delete(m.params.executionContextId);
  if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || '').slice(0, 250) + ' ctx=' + m.params.executionContextId); }
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { ['master','music','effects','operator'].forEach(k => localStorage.setItem('sdg.volume.' + k, '0')); } catch (e) {}" });

const mainCtx = () => [...ctxs.values()].filter(c => c.type === 'default' && c.origin === 'https://sd.yongpu.net').map(c => c.id).pop();
const evalMain = async (expr) => {
  const cid = mainCtx();
  const r = await send('Runtime.evaluate', { expression: expr, contextId: cid, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('MAIN EVAL ERR: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
};
let isoId;
const evalIso = async (expr) => {
  if (!isoId) { for (const c of ctxs.values()) if (c.type === 'isolated') { try { if (await (async () => { const r = await send('Runtime.evaluate', { expression: '!!window.__sdgwAim', contextId: c.id, returnByValue: true }); return r.result?.value; })()) { isoId = c.id; break; } } catch {} } }
  const r = await send('Runtime.evaluate', { expression: expr, contextId: isoId, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('ISO EVAL ERR: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
};

try {
  await send('Page.bringToFront');
  await send('Target.activateTarget', { targetId: tId });
  await sleep(2500);
  // rAF rate 檢查
  console.log('RAF FPS:', await evalMain(`new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })`));
  console.log('MAIN CTX:', mainCtx(), 'href', await evalMain('location.href'));
  const creds = fs.existsSync(CREDS_FILE) ? JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8')) : null;
  let user = creds ? creds.user : 'dbg' + Math.random().toString(36).slice(2, 8);
  const hasForm = await evalMain(`document.querySelectorAll('input[type=password]').length`);
  if (hasForm) {
    const mode = creds ? 'Log in' : 'Create account';
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === ${JSON.stringify(mode)}); b[0]?.click(); return b.length; })()`);
    await sleep(300);
    await evalMain(`(() => {
      const ins = [...document.querySelectorAll('input')];
      const t = ins.find(i => i.type === 'text'), p = ins.find(i => i.type === 'password');
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); };
      set(t, ${JSON.stringify(user)}); set(p, 'SdgwTest12345'); return 1;
    })()`);
    await evalMain(`(() => { const m = ${JSON.stringify(mode)}; const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === m); b[b.length - 1].click(); return 1; })()`);
    await sleep(3500);
    if (!creds && await evalMain(`!!document.querySelector('input[type=password]')`)) throw new Error('login/create failed');
    if (!creds) fs.writeFileSync(CREDS_FILE, JSON.stringify({ user, pass: 'SdgwTest12345' }));
  }
  console.log('LOGGED IN user=' + user, (await evalMain(`(document.body.textContent||'').slice(0,80)`)).replace(/\s+/g, ' '));
  await send('Target.activateTarget', { targetId: tId });

  // bot match easy 4v4
  const stateTxt = async () => (await evalMain(`(() => { const t = document.body.textContent || ''; const b = [...document.querySelectorAll('button')].map(x => (x.innerText||'').trim()).filter(Boolean); return t.slice(0,150).replace(/\\s+/g,' ') + ' || btns: ' + b.slice(0,20).join(','); })()`));
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').includes('SortieIn a room')); b && b.click(); return 1; })()`);
  await sleep(800);
  console.log('S1', await stateTxt());
  const hasBotTab = await evalMain(`[...document.querySelectorAll('button')].some(x => (x.innerText||'').trim() === 'Bot match')`);
  if (hasBotTab) {
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Bot match').click(); return 1; })()`);
    await sleep(500);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Easy').click(); return 1; })()`);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === '4v4').click(); return 1; })()`);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Next ›').click(); return 1; })()`);
    await sleep(1500);
  }
  // 關掉首次登入裝備提示（如有 OK 掣）
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'OK'); b.forEach(x => x.click()); return b.length; })()`).catch(() => {});
  await sleep(500);
  console.log('S2', await stateTxt());
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Start'); if (b) b.click(); return !!b; })()`);
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const ok = await evalMain(`document.querySelectorAll('div.tag.foe').length > 0`);
    if (ok) { console.log('FOE TAGS PRESENT after', i + 1, 's'); break; }
    if (i % 5 === 4) {
      await send('Page.bringToFront');
      await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'OK'); b.forEach(x => x.click()); return b.length; })()`).catch(() => {});
      console.log('waiting foe tags...', await stateTxt());
    }
  }
  await sleep(1500);
  await send('Target.activateTarget', { targetId: tId });
  {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('C:/Users/s1215/AppData/Local/hermes/cache/scratch/live-shot.png', Buffer.from(shot.data, 'base64'));
    console.log('SHOT SAVED');
    console.log('PAGE DIAG:', JSON.stringify(await evalMain(`({ bodyKids: [...document.body.children].map(e => e.tagName + '.' + e.className).slice(0, 10), texts: document.querySelectorAll('*').length, canvases: [...document.querySelectorAll('canvas')].map(c => [c.width, c.height, c.clientWidth]), html: document.body.innerHTML.slice(0, 600) })`)));
  }

  // pointer lock shim in MAIN world + verify
  const shim = await evalMain(`(() => {
    const cs = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = cs[0];
    try { Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true }); } catch (e) { return 'shim err ' + e.message; }
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return { canvases: cs.length, locked: document.pointerLockElement === cs[0], plEq: document.pointerLockElement === cs[0] };
  })()`);
  console.log('SHIM:', JSON.stringify(shim));
  // click canvas to enter play (ensure menuOpen false)
  const box = await evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sleep(500);

  const tagsNow = () => evalMain(`(() => {
    const b = window.__lockCanvas.getBoundingClientRect();
    return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { dx: Math.round(r.left + r.width/2 - (b.left+b.width/2)), dy: Math.round(r.bottom - (b.top+b.height/2)), op: +(+getComputedStyle(t).opacity).toFixed(2) }; });
  })()`);

  // verify camera response to synthetic mousemove from MAIN world: +100 movementX
  {
    const a = await tagsNow();
    await evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: 100, movementY: 0, bubbles: true }))`);
    await sleep(250);
    const b = await tagsNow();
    console.log('CAMERA RESPONSE to +100 movementX (main world):', JSON.stringify(a.map(t => t.dx)), '->', JSON.stringify(b.map(t => t.dx)));
  }

  // servo: rotate camera to bring any foe within |dx|<200, |dy|<120
  for (let i = 0; i < 80; i++) {
    const t = await tagsNow();
    const vis = t.filter(x => x.op >= 0.4 && Math.abs(x.dx) < 400 && Math.abs(x.dy) < 200);
    if (vis.length) { console.log('IN VIEW at step', i, JSON.stringify(vis)); break; }
    // 用所有 tag（包含 opacity<0.4 嘅离屏位置資訊）判方向：揀 |dx| 最小嘅
    const all = t.filter(x => Number.isFinite(x.dx) && Math.abs(x.dx) < 5000).sort((p, q) => Math.abs(p.dx) - Math.abs(q.dx));
    const n = all[0];
    const sx = n ? Math.sign(n.dx) : 1;   // 從上面觀察：+movementX 令 dx 減少（鏡頭右轉）
    await evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${sx * 45}, movementY: ${n ? Math.max(-30, Math.min(30, Math.round(n.dy * 0.2))) : 0}, bubbles: true }))`);
    await sleep(45);
    if (i % 10 === 9) console.log('servo', i, JSON.stringify(t.slice(0, 4)));
  }
  console.log('BEFORE HOLD:', JSON.stringify(await tagsNow()));
  console.log('ISO STATS PRE:', JSON.stringify(await evalIso(`window.__sdgwAim.stats()`)));

  // 多輪 A/B：長按 5s 一輪 × 2 + 連續 12 次短按
  for (let round = 0; round < 2; round++) {
    await send('Target.activateTarget', { targetId: tId });
    await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    let lockedFrames = 0;
    for (let i = 0; i < 30; i++) {
      await sleep(150);
      const st = await evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) lockedFrames++;
      if (i % 5 === 0 || i === 29) console.log('LONG r' + round, i, JSON.stringify(st));
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await sleep(400);
    console.log('LONG round ' + round + ' locked ratio = ' + (lockedFrames / 30 * 100).toFixed(1) + '%');
    // 重新搵敵人入鏡頭（如果冇）
    for (let i = 0; i < 40; i++) {
      const t = await tagsNow();
      const vis = t.filter(x => x.op >= 0.4 && Math.abs(x.dx) < 380 && Math.abs(x.dy) < 180);
      if (vis.length) break;
      const all = t.filter(x => Math.abs(x.dx) < 5000).sort((p, q) => Math.abs(p.dx) - Math.abs(q.dx));
      const n = all[0]; const sx = n ? Math.sign(n.dx) : 1;
      await evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${sx * 45}, movementY: ${n ? Math.max(-25, Math.min(25, Math.round(n.dy * 0.2))) : 0}, bubbles: true }))`);
      await sleep(45);
    }
  }
  // 12 次短按（每次 300ms）
  let shortLocks = 0;
  for (let k = 0; k < 12; k++) {
    await send('Target.activateTarget', { targetId: tId });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    await sleep(300);
    const st = await evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) shortLocks++;
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await sleep(120);
  }
  console.log('SHORT PRESS locked = ' + shortLocks + '/12');

  // 密集切換壓力測試：20 次快速短按（200ms on / 100ms off），模擬玩家狂點自瞄
  let rapidLocks = 0;
  for (let k = 0; k < 20; k++) {
    await send('Target.activateTarget', { targetId: tId });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    await sleep(200);
    const st = await evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) rapidLocks++;
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await sleep(100);
  }
  console.log('RAPID 20x locked = ' + rapidLocks + '/20');
  // 驗證遊戲端收到嘅 mousemove buttons：監聽 window（page world）
  await evalMain(`window.__btnSeen = []; window.addEventListener('mousemove', e => { window.__btnSeen.push(e.buttons); }, { passive: true });`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 3, clickCount: 1 });
  await sleep(600);
  const btnSeen = await evalMain(`window.__btnSeen.slice(-40)`);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 });
  console.log('BUTTONS bitmask seen during L+R hold:', JSON.stringify(btnSeen));
  console.log('EXT LOG SUMMARY');
  const fullLog = await evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]')`);
  const kinds = {};
  for (const e of fullLog) { const k = e.m.replace(/=.*/, '').replace(/->.*/, ''); kinds[k] = (kinds[k] || 0) + 1; }
  console.log('LOG KINDS:', JSON.stringify(kinds));
  console.log('LAST 30:', JSON.stringify(fullLog.slice(-30).map(e => e.m)));
  console.log('HUD:', await evalIso(`(() => { const el = [...document.querySelectorAll('div')].find(d => (d.textContent||'').startsWith('HELD') || (d.textContent||'').startsWith('idle')); return el ? el.textContent : 'NONE'; })()`));
  console.log('EXCEPTIONS:', JSON.stringify(exceptions.slice(0, 15)));
  console.log('FINAL SXSY:', JSON.stringify(await evalIso(`window.__sdgwAim.stats()`)));
  console.log('EXT LOG:', JSON.stringify(await evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').slice(-30)`)));
  console.log('HUD:', await evalIso(`(() => { const el = [...document.querySelectorAll('div')].find(d => (d.textContent||'').startsWith('HELD') || (d.textContent||'').startsWith('idle')); return el ? el.textContent : 'NONE'; })()`));
  console.log('EXCEPTIONS:', JSON.stringify(exceptions.slice(0, 15)));
} catch (e) {
  console.error('SCRIPT ERROR', e.message);
} finally {
  ws.close(); chrome.kill();
  console.log('DONE');
  process.exit(0);
}