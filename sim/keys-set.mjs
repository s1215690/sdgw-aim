// 喺測試 profile 嘅 localStorage 綁 dash = KeyX（遊戲鍵位存 sdg.keys）
import { spawn } from 'node:child_process';
import path from 'node:path';
const CHROME = 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const UDD = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const port = 9303;
const chrome = spawn(CHROME, [`--remote-debugging-port=${port}`, `--user-data-dir=${UDD}`, '--headless=new', '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  let target = null;
  for (let i = 0; i < 60; i++) { try { const js = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = js.find(x => x.type === 'page'); if (target) break; } catch {} await sleep(250); }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
  await send('Page.enable'); await send('Page.navigate', { url: 'https://sd.yongpu.net/' });
  await sleep(4000);
  await ev(`(() => { const k = JSON.parse(localStorage.getItem('sdg.keys') || '{}'); k.dash = 'KeyX'; localStorage.setItem('sdg.keys', JSON.stringify(k)); return JSON.stringify(k); })()`);
  console.log('sdg.keys now:', await ev(`localStorage.getItem('sdg.keys')`));
} finally { try { ws?.close(); } catch {} chrome.kill(); process.exit(0); }