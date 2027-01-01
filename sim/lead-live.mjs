import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9337, { headless: true });
try {
  await h.sleep(1000);
  const attr = await h.evalMain(`document.documentElement.getAttribute('data-sdgw-fr')`);
  console.log('bridge attr:', attr ? attr.slice(0, 260) : 'MISSING');
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 300, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  const rows = [];
  for (let i = 0; i < 20; i++) {
    await h.sleep(600);
    const s = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { a: st.active, d: st.dist, ld: st.lead, vx: st.vx, vy: st.vy, vz: st.vz, hp: st.hp }; })()`);
    rows.push(s);
  }
  await h.evalIso(`window.__sdgwAim.press(false)`);
  console.log('rows:', JSON.stringify(rows));
  // tick 更新率
  const t0 = await h.evalMain(`JSON.parse(document.documentElement.getAttribute('data-sdgw-fr')).t`);
  await h.sleep(1000);
  const t1 = await h.evalMain(`JSON.parse(document.documentElement.getAttribute('data-sdgw-fr')).t`);
  console.log('bridge tick rate (ticks/s):', t1 - t0);
  const ex = await h.evalMain(`JSON.stringify(window.__sdgwAim ? 'n/a' : '')`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }