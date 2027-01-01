import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9383, { headless: true });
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
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, autoFire: true, autoSwitch: false, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  for (let i = 0; i < 14; i++) {
    await h.sleep(700);
    const s = await h.evalMain(`(() => { const j = JSON.parse(window.__f); return JSON.stringify({ hc: j.HitCount, h: j.Hits ? j.Hits.slice(0, 2) : null, hl: j.Hits ? j.Hits.length : -1 }); })()`);
    const o = JSON.parse(s);
    if (o.hc > 0 && o.hl > 0) { console.log('sample:', s.slice(0, 900)); break; }
  }
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }