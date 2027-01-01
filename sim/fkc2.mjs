import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9369, { headless: true });
try {
  try {
    const r1 = await h.evalMain("(async () => { const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\/sim\.js/.test(n)); const mod = await import(urls[0]); for (const C of [mod.WebSim, mod.WebMatch]) { const o = C.prototype.frame; C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; }; } return 'patched'; })()");
    console.log('r1', r1);
  } catch (e) { console.log('E1', e.message); }
  await h.sleep(800);
  try {
    const r2 = await h.evalMain("(() => { const j = JSON.parse(window.__f); return JSON.stringify({ keys: Object.keys(j), hitCount: j.HitCount, hits: j.Hits && j.Hits.length, traces: j.Traces && j.Traces.length, proj: j.Projectiles && j.Projectiles.length }); })()");
    console.log('r2', String(r2).slice(0, 600));
  } catch (e) { console.log('E2', e.message); }
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }
