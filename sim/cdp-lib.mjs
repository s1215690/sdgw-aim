// Shared CDP helper: launch Chromium with the unpacked extension, login with persistent test
// account, enter an Easy bot match and wait until enemy tags exist. Mutes audio everywhere.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const REPO = 'D:\\Harness Project\\sdgw-aim';
const CHROME = 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const UDD = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const CREDS_FILE = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-creds.json');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function launchInBattle(port, opts = {}) {
  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${port}`, `--user-data-dir=${UDD}`, '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,860', '--window-position=0,0',
    ...(opts.headless ? ['--headless=new', '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'] : []),
    `--disable-extensions-except=${REPO}`, `--load-extension=${REPO}`,
    '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    'https://sd.yongpu.net/',
  ], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill(); } catch {} };
  process.on('exit', kill);

  let target = null;
  for (let i = 0; i < 80; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.type === 'page' && x.url.includes('sd.yongpu.net')); } catch {} if (target) break; await sleep(250); }
  if (!target) { kill(); throw new Error('no target'); }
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
  const evalIso = async (expr) => {
    for (const c of [...ctxs.values()].reverse()) if (c.type === 'isolated') {
      try { const r = await send('Runtime.evaluate', { expression: 'typeof window.__sdgwAim !== "undefined"', contextId: c.id, returnByValue: true }); if (r.result?.value) { const r2 = await send('Runtime.evaluate', { expression: expr, contextId: c.id, awaitPromise: true, returnByValue: true }); if (r2.exceptionDetails) throw new Error('ISO ERR ' + JSON.stringify(r2.exceptionDetails.exception?.description || r2.exceptionDetails.text)); return r2.result?.value; } } catch (e) { if (String(e.message).startsWith('ISO ERR')) throw e; }
    }
    throw new Error('no iso ctx with hook');
  };
  const stateTxt = async () => (await evalMain(`(document.body.textContent||'').slice(0,80)`)).replace(/\s+/g, ' ');
  const clickBtn = (txt) => evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === ${JSON.stringify(txt)}); if (b.length) b[b.length - 1].click(); return b.length; })()`);

  await send('Page.bringToFront'); await send('Target.activateTarget', { targetId: tId });
  await sleep(2500);

  if (await evalMain(`document.querySelectorAll('input[type=password]').length`)) {
    const creds = JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8'));
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Log in'); b[0]?.click(); })()`);
    await sleep(300);
    await evalMain(`(() => { const ins = [...document.querySelectorAll('input')]; const t = ins.find(i => i.type === 'text'), p = ins.find(i => i.type === 'password'); const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }; set(t, ${JSON.stringify(creds.user)}); set(p, 'SdgwTest12345'); })()`);
    await clickBtn('Log in');
    await sleep(3500);
  }
  console.log('LOBBY:', await stateTxt());

  // 開 Bot match：入 Sortie 面板 → 若已在房先離開
  for (let attempt = 0; attempt < 3; attempt++) {
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').includes('SortieIn a room')); b && b.click(); return 1; })()`);
    await sleep(800);
    if (await clickBtn('Bot match')) await sleep(500);
    await clickBtn('Easy');
    await clickBtn('4v4');
    await clickBtn('Next ›');
    await sleep(1500);
    // 房間畫面等 Start
    for (let i = 0; i < 20; i++) {
      if (await evalMain(`[...document.querySelectorAll('button')].some(x => (x.innerText||'').trim() === 'Start')`)) break;
      await sleep(500);
    }
    for (let tries = 0; tries < 5; tries++) {
      await clickBtn('Start');
      for (let i = 0; i < 10; i++) {
        await sleep(1000);
        if (await evalMain(`document.querySelectorAll('div.tag.foe').length > 0`)) { console.log('IN BATTLE tags present'); return { chrome: { kill }, ws, send, evalMain, evalIso, exceptions, tId, sleep }; }
      }
      console.log('Start try', tries, 'no tags yet:', await stateTxt());
      await send('Page.bringToFront');
    }
    console.log('attempt', attempt, 'failed:', await stateTxt());
  }
  throw new Error('could not enter battle');
}