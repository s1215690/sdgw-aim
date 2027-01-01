import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9399, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) {
        const out = o.apply(this, a);
        window.__f = out;
        try {
          const j = JSON.parse(out);
          const idx = j.Units.findIndex(u => u.HasCamera);
          if (idx >= 0 && typeof this.view === 'function') { const v = this.view(idx); window.__w = JSON.stringify({ t: typeof v, aimHit: v && v.aimHit, keys: v ? Object.keys(v).length : -1, proto: v ? Object.getOwnPropertyNames(Object.getPrototypeOf(v) || {}).slice(0, 20) : null }); }
        } catch (e) {}
        return out;
      };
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
  console.log('view sample:', String(await h.evalMain(`window.__w || 'null'`)).slice(0, 400));
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, key: 'Mouse2', conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let seen = 0;
  for (let i = 0; i < 80 && seen < 20; i++) {
    await h.sleep(300);
    const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
    if (!s.active) continue;
    const w = JSON.parse(String(await h.evalMain(`window.__w || 'null'`)) || 'null');
    seen++;
    console.log(JSON.stringify({ lock: w && (w.Locked ? 1 : 0), aimHit: w && w.aimHit ? 1 : 0, keys: w ? Object.keys(w).slice(0, 12) : null, dist: s.dist, ex: s.ex, ey: s.ey, af: s.paf }));
  }
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }