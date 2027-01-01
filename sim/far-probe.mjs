import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9395, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, key: 'Mouse2', conePx: 900, aimCenter: true })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let printed = 0;
  for (let i = 0; i < 240 && printed < 12; i++) {
    await h.sleep(250);
    const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
    if (!s.active || s.paf == null) continue;
    if (s.paf < 2000) continue;
    printed++;
    console.log(JSON.stringify({ af: s.paf, ex: s.ex, ey: s.ey, dist: s.dist, bx: s.bx, by: s.by, ppx: s.ppx, ppy: s.ppy, ah: s.pah, poy: s.poy, lead: s.lead }));
  }
  console.log('done printed=' + printed);
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }