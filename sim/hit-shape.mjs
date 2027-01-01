import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9381, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; };
    }
    return 'ok';
  })()`);
  await h.sleep(1500);
  console.log(await h.evalMain(`(() => { const j = JSON.parse(window.__f); return JSON.stringify({ hc: j.HitCount, hl: j.Hits && j.Hits.length, h0: j.Hits && j.Hits[0], tr: j.Traces && j.Traces.length, tr0: j.Traces && j.Traces[0] }).slice(0, 800); })()`));
  await h.sleep(1500);
  console.log(await h.evalMain(`(() => { const j = JSON.parse(window.__f); return JSON.stringify({ hc: j.HitCount, hl: j.Hits && j.Hits.length, h0: j.Hits && j.Hits[0] }).slice(0, 800); })()`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }