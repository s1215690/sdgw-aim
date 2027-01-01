import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9353, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const orig = C.prototype.frame;
      C.prototype.frame = function (...a) { window.__args = a; const out = orig.apply(this, a); window.__f = out; return out; };
    }
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 1;
  })()`);
  await h.sleep(500);
  console.log('frame args sample:', await h.evalMain(`JSON.stringify((window.__args || []).map(x => typeof x === 'string' ? x.slice(0, 400) : x))`));
  // 睇而家嘅 WeaponKey 欄位
  console.log('input WeaponKey now:', await h.evalMain(`(() => { const a = window.__args || []; const s = a.find(x => typeof x === 'string' && x.includes('WeaponKey')); if (!s) return 'no input json'; const j = JSON.parse(s); return JSON.stringify({ WeaponKey: j.WeaponKey, Attack: j.Attack }); })()`));
  await h.evalMain(`(() => { window.__keys = []; addEventListener('keydown', e => window.__keys.push(['kd', e.code, e.isTrusted]), true); })()`);
  await h.evalMain(`(() => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true, cancelable: true })); })()`);
  await h.sleep(300);
  console.log('keys seen:', await h.evalMain(`JSON.stringify(window.__keys)`));
  console.log('input WeaponKey after:', await h.evalMain(`(() => { const a = window.__args || []; const s = a.find(x => typeof x === 'string' && x.includes('WeaponKey')); if (!s) return 'no input json'; const j = JSON.parse(s); return JSON.stringify({ WeaponKey: j.WeaponKey }); })()`));
  console.log('bridge me w:', await h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); const j = JSON.parse(a); return j.me ? j.me.w : null; })()`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }