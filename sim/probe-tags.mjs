// Probe DOM structure/attributes of .tag.foe and sibling gauge to find a stable per-enemy key.
import { spawn } from 'node:child_process';
import path from 'node:path';
const REPO = 'D:\\Harness Project\\sdgw-aim';
const CHROME = 'C:\\Users\\s1215\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const PORT = 9228;
const UDD = path.join('D:', 'Harness Project', 'sdgw-aim', 'sim', '.live-profile');
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${UDD}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1280,860', '--window-position=0,0', `--disable-extensions-except=${REPO}`, `--load-extension=${REPO}`,
  '--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  'https://sd.yongpu.net/',
], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill(); } catch {} });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let target = null;
for (let i = 0; i < 60; i++) { try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'page' && x.url.includes('sd.yongpu.net')); } catch {} if (target) break; await sleep(250); }
const tId = target.id;
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res } = pending.get(m.id); pending.delete(m.id); res(m.result); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, { res }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
const evalMain = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result?.value; };
try {
  await sleep(3000);
  // 直接入已存登入 → BOT 4v4
  if (await evalMain(`document.querySelectorAll('input[type=password]').length`)) {
    const creds = JSON.parse((await import('node:fs')).readFileSync('D:\\Harness Project\\sdgw-aim\\sim\\.live-creds.json', 'utf8'));
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Log in'); b[0]?.click(); })()`);
    await sleep(300);
    await evalMain(`(() => { const ins = [...document.querySelectorAll('input')]; const t = ins.find(i => i.type === 'text'), p = ins.find(i => i.type === 'password'); const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); }; set(t, ${JSON.stringify(creds.user)}); set(p, 'SdgwTest12345'); })()`);
    await evalMain(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.innerText||'').trim() === 'Log in'); b[b.length - 1].click(); })()`);
    await sleep(3500);
  }
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').includes('SortieIn a room')); b && b.click(); })()`);
  await sleep(800);
  if (await evalMain(`[...document.querySelectorAll('button')].some(x => (x.innerText||'').trim() === 'Bot match')`)) {
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Bot match').click(); })()`);
    await sleep(400);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Easy').click(); })()`);
    await evalMain(`(() => { [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Next ›').click(); })()`);
    await sleep(1500);
  }
  await evalMain(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText||'').trim() === 'Start'); b && b.click(); })()`);
  for (let i = 0; i < 30; i++) { await sleep(1000); if (await evalMain(`document.querySelectorAll('div.tag.foe').length > 0`)) break; }
  await sleep(1500);

  console.log('SAMPLE HTML:', JSON.stringify(await evalMain(`(() => { const t = document.querySelector('div.tag.foe'); const g = t && t.nextElementSibling; return { outer: t ? t.outerHTML : null, nextTag: g ? g.tagName + '.' + g.className : null, nextHtml: g ? g.outerHTML.slice(0, 300) : null, parentTag: t ? t.parentElement.tagName + '.' + t.parentElement.className : null, parentChildCount: t ? t.parentElement.children.length : 0, parentKids: t ? [...t.parentElement.children].slice(0, 20).map(c => c.tagName + '.' + c.className + ':' + (c.textContent || '').slice(0, 14)) : null }; })()`)));

  // 追蹤 2 秒：同一台機（用 text + 位置接近）嘅 tag 元素變化幾快
  const stats = await evalMain(`new Promise(resolve => {
    const prev = new Map(); // name -> {el, x, y}
    let swaps = 0, samples = 0, emptyFrames = 0;
    const hist = [];
    const t0 = performance.now();
    function step() {
      const list = [...document.querySelectorAll('div.tag.foe')];
      const cur = new Map();
      for (const t of list) { const n = (t.textContent||'').trim(); const r = t.getBoundingClientRect(); if (!cur.has(n)) cur.set(n, []); cur.get(n).push({ el: t, x: r.left, y: r.top }); }
      if (samples > 0) {
        for (const [name, arr] of cur) {
          const p = prev.get(name);
          if (p) { const m = arr.find(a => a.el === p.el); if (!m) { swaps++; hist.push(Math.round(performance.now() - t0) + 'ms ' + name.slice(0, 14) + ' element replaced'); } }
        }
      }
      prev.clear();
      for (const [n, arr] of cur) prev.set(n, arr[0]);
      samples++;
      if (performance.now() - t0 < 2000) setTimeout(step, 50); else resolve({ samples, swaps, hist: hist.slice(0, 25) });
    }
    step();
  })`);
  console.log('REPLACEMENT STATS over 2s:', JSON.stringify(stats, null, 1));
} catch (e) { console.error('ERR', e.message); } finally { ws.close(); chrome.kill(); process.exit(0); }