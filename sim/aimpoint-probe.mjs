import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9393, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, key: 'Mouse2', conePx: 900, leadMs: 250, lagCompMs: 110 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  const rows = [];
  for (let i = 0; i < 200 && rows.length < 25; i++) {
    await h.sleep(300);
    const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
    if (s.active && s.ppy != null) rows.push([s.paf, s.bx, s.ppx, s.by, s.ppy, s.pah, s.poy]);
  }
  console.log('af  tagX  projX  dX  tagY  projY  dY  aimHeight  offPx(oy)  aimCenterY');
  for (const r of rows) console.log([r[0], r[1], r[2], r[1] - r[2], r[3], r[4], r[3] - r[4], r[5], r[6], r[4] - r[6]].join('\t'));
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }