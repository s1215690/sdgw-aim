import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9367, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\/sim\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) { const o = C.prototype.frame; C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; }; }
    return 1;
  })()`);
  await h.sleep(800);
  console.log(await h.evalMain(`(() => { const j = JSON.parse(window.__f); return JSON.stringify({ keys: Object.keys(j), hitCount: j.HitCount, hitsLen: j.Hits && j.Hits.length, hits0: j.Hits && j.Hits[0], tracesLen: j.Traces && j.Traces.length, traces0: j.Traces && j.Traces[0], projLen: j.Projectiles && j.Projectiles.length, proj0: j.Projectiles && j.Projectiles[0] }).slice(0, 900); })()`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }
