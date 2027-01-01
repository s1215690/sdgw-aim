import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9389, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    window.__shots = 0; window.__sw = 0; window.__prev = null; window.__wp = 0;
    function hook(out) {
      try {
        const j = JSON.parse(out);
        const me = (j.Units || []).find(u => u.HasCamera);
        if (!me) return;
        if (window.__wp && me.Weapon !== window.__wp) window.__sw++;
        window.__wp = me.Weapon;
        const sl = me.Slots || [];
        if (window.__prev) {
          for (let i = 0; i < sl.length; i++) {
            const b = (sl[i] && sl[i].Bullets) | 0, pb = (window.__prev[i] !== undefined ? window.__prev[i] : b);
            if (b < pb) window.__shots += pb - b;
          }
        }
        window.__prev = sl.map(s => (s && s.Bullets) | 0);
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
  await h.sleep(400);
  const read = () => h.evalMain(`JSON.stringify([window.__shots, window.__sw])`);
  const run = async (rapid, secs) => {
    await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: true, autoSwitch: true, rapidSwap: ${rapid}, firePx: 18, key: 'Mouse2', conePx: 900, leadBias: 0, autoLead: true })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    let tries = 0;
    while (tries++ < 60) {
      await h.sleep(500);
      const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
      if (s.indexOf('"active":true') >= 0) break;
    }
    await h.evalMain(`window.__shots = 0; window.__sw = 0`);
    let activeN = 0; const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      await h.sleep(400);
      const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
      if (s.indexOf('"active":true') >= 0) activeN++;
    }
    const [shots, sw] = JSON.parse(await read());
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(300);
    console.log('rapidSwap=' + rapid, 'shots=' + shots, 'switches=' + sw, 'shots/s=' + (shots / secs).toFixed(2), 'active%=' + Math.round(activeN * 0.4 / secs * 100));
    return shots;
  };
  for (let i = 0; i < 2; i++) { await run(false, 12); await run(true, 12); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }