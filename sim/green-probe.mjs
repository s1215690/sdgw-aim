import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9405, { headless: true });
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
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, rapidSwap: false, key: 'Mouse2', conePx: 900, aimHitGate: true })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let seen = 0, one = 0;
  for (let i = 0; i < 120 && seen < 30; i++) {
    await h.sleep(250);
    const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
    if (!s.active) continue;
    seen++; if (s.lk === 1) one++;
    console.log(JSON.stringify({ lk: s.lk, bk: s.bk, ex: s.ex, ey: s.ey, dist: s.dist, af: s.paf }));
  }
  console.log('seen', seen, 'lk=1', one);
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }