import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9407, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    window.__shots = 0; window.__hits = 0; window.__prev = null; window.__id = 0;
    function hook(out) {
      try {
        const j = JSON.parse(out);
        const me = (j.Units || []).find(u => u.HasCamera);
        if (!me) return;
        window.__id = me.Id;
        const sl = me.Slots || [];
        if (window.__prev) for (let i = 0; i < sl.length; i++) { const b = (sl[i] && sl[i].Bullets) | 0, p = window.__prev[i]; if (p !== undefined && b < p) window.__shots += p - b; }
        window.__prev = sl.map(s => (s && s.Bullets) | 0);
        if (j.Hits) for (const x of j.Hits) if (x.attackerId === window.__id) window.__hits++;
      } catch (e) {}
    }
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); if (typeof out === 'string') hook(out); return out; };
    }
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 'ok';
  })()`);
  await h.sleep(2500);
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(300);
  const run = async (gate, secs) => {
    await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: true, autoSwitch: true, rapidSwap: false, aimHitGate: ${gate}, firePx: 18, key: 'Mouse2', conePx: 900 })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    let tries = 0;
    while (tries++ < 60) { await h.sleep(500); const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`); if (s.indexOf('"active":true') >= 0) break; }
    await h.evalMain(`window.__shots = 0; window.__hits = 0`);
    const t0 = Date.now(); let lk1 = 0, n = 0;
    while (Date.now() - t0 < secs * 1000) {
      await h.sleep(200);
      const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
      if (s.active) { n++; if (s.lk === 1) lk1++; }
    }
    const r = JSON.parse(await h.evalMain(`JSON.stringify([window.__shots, window.__hits])`));
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(200);
    console.log('gate=' + gate, 'shots=' + r[0], 'hits=' + r[1], 'hitRatio=' + (r[0] ? (r[1] / r[0]).toFixed(2) : 'n/a'), 'lk1=' + lk1 + '/' + n);
    return r[0];
  };
  for (let i = 0; i < 2; i++) { await run(true, 14); await run(false, 14); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }