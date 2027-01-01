import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9397, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; };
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
  console.log(await h.evalMain(`(() => { const j = JSON.parse(window.__f); const me = j.Units.find(u => u.HasCamera); return JSON.stringify({ hasLockedKey: 'Locked' in me, locked: me.Locked, keys: Object.keys(me).filter(k => /lock|aim|hit/i.test(k)) }); })()`));
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, key: 'Mouse2', conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let seen = 0;
  for (let i = 0; i < 80 && seen < 20; i++) {
    await h.sleep(300);
    const lk = await h.evalMain(`(() => { const j = JSON.parse(window.__f); const me = j.Units.find(u => u.HasCamera); return me.Locked ? 1 : 0; })()`);
    const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
    if (!s.active) continue;
    seen++;
    console.log(JSON.stringify([lk, s.dist, s.ex || 0, s.ey || 0, s.paf || 0]));
  }
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }