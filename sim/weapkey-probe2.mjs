import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9355, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      for (const m of ['step', 'frame']) {
        if (typeof C.prototype[m] !== 'function') continue;
        const orig = C.prototype[m];
        C.prototype[m] = function (...a) { (window.__calls = window.__calls || []).push([m, a.length, a.map(x => typeof x === 'string' ? x.slice(0, 600) : x)]); if (window.__calls.length > 30) window.__calls.shift(); return orig.apply(this, a); };
      }
    }
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 1;
  })()`);
  await h.sleep(500);
  console.log('calls:', await h.evalMain(`JSON.stringify(window.__calls)`));
  console.log('sample input keys:', await h.evalMain(`(() => { const c = (window.__calls||[]).slice().reverse().find(x => x[2].some(y => typeof y === 'string' && y.includes('WeaponKey'))); return c ? JSON.stringify({ WeaponKey: JSON.parse(c[2].find(y => typeof y === 'string' && y.includes('WeaponKey'))).WeaponKey }) : 'none yet'; })()`));
  await h.evalMain(`(() => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true, cancelable: true })); })()`);
  await h.sleep(300);
  console.log('after Digit2 calls tail:', await h.evalMain(`JSON.stringify((window.__calls||[]).slice(-3))`));
  console.log('bridge me w:', await h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); const j = JSON.parse(a); return j.me ? j.me.w : null; })()`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }