import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9359, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  const w = async () => h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); if (!a) return -1; return JSON.parse(a).me.w; })()`);
  await h.sleep(600);
  await h.evalIso(`window.__sdgwAim.set({ autoFire: true, autoSwitch: true, firePx: 18, leadMs: 250, key: 'Mouse2', enabled: true, conePx: 900 })`);
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(500);
  console.log('with set() first: w after Digit2 =', await w());
  await h.sleep(800);
  console.log('later:', await w());
  await h.evalIso(`window.__sdgwAim.set({ autoFire: false, autoSwitch: false })`);
  await h.sleep(300);
  console.log('after turning off autos:', await w());
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit3', bubbles: true })); })()`);
  await h.sleep(400);
  console.log('after Digit3 (autos off):', await w());
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }