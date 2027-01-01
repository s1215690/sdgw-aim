import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9351, { headless: true });
try {
  await h.sleep(600);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  const meInfo = () => h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); if (!a) return null; const j = JSON.parse(a); return JSON.stringify(j.me ? { w: j.me.w, sl: j.me.sl, wd: j.me.wd } : null); })()`);
  console.log('bridge me:', (await meInfo() || '').slice(0, 500));
  await h.sleep(2500);   // 等開場 countdown 過（期間武器鍵唔生效）
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, autoFire: true, autoSwitch: true, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  // 先按 Digit2 揀遠程槍（預設武器係槽 0 近戰）
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(500);
  console.log('after Digit2 me:', (await meInfo() || '').slice(0, 200));
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let prevW = -1, switches = 0, shotsSeen = 0, prevBullets = null;
  for (let i = 0; i < 24; i++) {
    await h.sleep(500);
    const mi = await meInfo();
    const st = await h.evalIso(`JSON.stringify((() => { const s = window.__sdgwAim.stats(); return { a: s.active, d: s.dist, ld: s.lead }; })())`);
    let info = null;
    try { info = JSON.parse(mi); } catch {}
    const cur = info && info.sl[info.w];
    if (info) {
      if (prevW !== -1 && info.w !== prevW) { switches++; console.log('SWITCH', prevW, '->', info.w, 'at i', i); }
      prevW = info.w;
      if (prevBullets && cur && cur[0] < prevBullets) shotsSeen++;
      prevBullets = cur ? cur[0] : null;
    }
    if (i % 4 === 0 || info && cur) console.log('i', i, 'w', info && info.w, 'bul', cur && cur[0], 'stats', st.slice(0, 80));
  }
  console.log('RESULT switches=', switches, 'bulletDrops=', shotsSeen);
  const log = await h.evalIso(`JSON.stringify(window.__sdgwAim.log().slice(-12).map(e => e.m))`);
  console.log('log tail:', log);
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }