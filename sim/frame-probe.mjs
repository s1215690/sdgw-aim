import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9315, { headless: true });
try {
  const r = await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    if (!urls.length) return 'no sim.js url';
    const mod = await import(urls[0]);
    window.__simMod = mod;
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const orig = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = orig.apply(this, a); window.__lastFrame = out; window.__lastFrameArgs = a.map(x => typeof x === 'string' ? x.slice(0, 200) : x); return out; };
    }
    return 'patched ' + urls[0];
  })()`);
  console.log('patch:', r);
  await h.sleep(1500);
  const info = await h.evalMain(`(() => {
    const s = window.__lastFrame;
    if (!s) return 'no frame captured';
    try {
      const j = JSON.parse(s);
      const u = j.Units && j.Units[0];
      return JSON.stringify({ keys: Object.keys(j).slice(0, 40), unitKeys: u ? Object.keys(u) : null, unit0: u ? Object.fromEntries(Object.entries(u).slice(0, 25).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v).slice(0, 120) : v])) : null });
    } catch (e) { return 'parse fail ' + e.message + ' ' + String(s).slice(0, 300); }
  })()`);
  console.log('FRAME INFO:', info);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }