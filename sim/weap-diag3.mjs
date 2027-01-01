import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9361, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  const w = async () => h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); if (!a) return -1; return JSON.parse(a).me.w; })()`);
  const press = (code) => h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: ${JSON.stringify(code)}, bubbles: true })); })()`);
  await h.sleep(800);
  console.log('start w', await w());
  await press('Digit2'); await h.sleep(400); console.log('A: no set, Digit2 ->', await w());
  await h.sleep(1500);
  await h.evalIso(`window.__sdgwAim.set({ autoFire: false, autoSwitch: false })`); await h.sleep(200);
  await press('Digit3'); await h.sleep(400); console.log('B: set(auto off), Digit3 ->', await w());
  await h.sleep(800);
  await h.evalIso(`window.__sdgwAim.set({ autoFire: true, autoSwitch: false })`); await h.sleep(200);
  await press('Digit1'); await h.sleep(400); console.log('C: autoFire on, Digit1 ->', await w());
  await h.sleep(500);
  await h.evalIso(`window.__sdgwAim.set({ autoFire: false, autoSwitch: true })`); await h.sleep(200);
  await press('Digit2'); await h.sleep(400); console.log('D: autoSwitch on only, Digit2 ->', await w());
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }