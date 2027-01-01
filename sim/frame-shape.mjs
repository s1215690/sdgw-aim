import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9377, { headless: true });
try {
  const r = await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; };
    }
    return 'ok ' + urls.length;
  })()`);
  console.log(r);
  await h.sleep(1200);
  const dump = await h.evalMain(`(() => {
    if (!window.__f) return 'no frame';
    const j = JSON.parse(window.__f);
    const u = j.Units[0];
    const out = { keys: Object.keys(j).join(','), hitCount: j.HitCount, hits: j.Hits ? j.Hits.length : null, hits0: j.Hits && j.Hits[0] ? JSON.stringify(j.Hits[0]).slice(0, 300) : null, unitKeys: Object.keys(u).join(',') };
    return JSON.stringify(out);
  })()`);
  console.log(String(dump).slice(0, 1500));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }