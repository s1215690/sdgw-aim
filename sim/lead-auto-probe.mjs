import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9387, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(300);
  console.log('wd:', await h.evalIso(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); const j = JSON.parse(a); return JSON.stringify({ w: j.me.w, wd: j.me.wd }); })()`));
  await h.evalIso(`window.__sdgwAim.set({ autoLead: true, leadBias: 0, lagCompMs: 110, autoFire: false, autoSwitch: false, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  for (let i = 0; i < 40; i++) {
    await h.sleep(500);
    const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
    if (s.indexOf('"active":true') >= 0) console.log('active stats:', s);
  }
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }