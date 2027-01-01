import { launchInBattle } from './cdp-lib.mjs';
const PORT = 9409;
const h = await launchInBattle(PORT, { headless: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await h.sleep(2500);
  // 由 isolated world 開 update.html（extension 頁）
  const id2 = await h.evalIso(`chrome.runtime.id`);
  console.log('ext id', id2);
  await fetch(`http://127.0.0.1:${PORT}/json/new?chrome-extension://${id2}/update.html`, { method: 'PUT' });
  await sleep(2500);
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find(x => x.url.includes('update.html'));
  if (!t) { console.log('no update tab; list=', list.map(x => x.url).join(' | ').slice(0, 300)); }
  else {
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pend = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
    const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable');
    await sleep(1500);
    const r = await send('Runtime.evaluate', { expression: `JSON.stringify({ cur: document.getElementById('cur').textContent, lat: document.getElementById('lat').textContent, st: document.getElementById('status').textContent.slice(0,200), hasPicker: typeof window.showDirectoryPicker })`, returnByValue: true });
    console.log('update page:', r.result && r.result.value);
    ws.close();
  }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }