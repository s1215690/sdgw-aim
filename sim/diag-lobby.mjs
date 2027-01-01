import { spawn } from 'node:child_process';
import path from 'node:path';
const CHROME = 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const UDD = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const port = 9290;
let ws; const chrome = spawn(CHROME, [`--remote-debugging-port=${port}`, `--user-data-dir=${UDD}`, '--headless=new', '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  let target = null;
  for (let i = 0; i < 60; i++) { try { const js = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = js.find(x => x.type === 'page'); if (target) break; } catch {} await sleep(250); }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__fetchLog = [];
    const of = window.fetch;
    window.fetch = async function (...a) {
      const u = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
      try {
        const r = await of.apply(this, a);
        if (/json|api|sim-data|ticket|session/i.test(u)) window.__fetchLog.push([r.status, (r.headers.get('content-type')||'').slice(0,40), u.slice(0,120)]);
        return r;
      } catch (e) { window.__fetchLog.push(['ERR', e.message, u.slice(0,120)]); throw e; }
    };
  ` });
  await send('Page.navigate', { url: 'https://sd.yongpu.net/' });
  await sleep(6000);
  console.log('TITLE:', await ev(`document.title`));
  console.log('TEXT:', (await ev(`(document.body.innerText||'').slice(0,300)`)).replace(/\n/g, ' | '));
  const log = await ev(`JSON.stringify(window.__fetchLog)`);
  console.log('FETCHES:', log);
} catch (e) { console.error('ERR', e.message); } finally { ws?.close?.(); chrome.kill(); process.exit(0); }