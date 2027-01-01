import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9343, { headless: true });
try {
  await h.sleep(800);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  await h.sleep(1200);
  const before = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
  console.log('before dash:', before);
  const t0 = await h.evalIso(`Math.round(performance.now())`);
  for (let i = 0; i < 8; i++) {
    const code = i % 2 ? 'KeyE' : 'KeyQ';
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
    await h.sleep(60);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
    await h.sleep(200);
    const st = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
    console.log('after dash', i, code, st.slice(0, 200));
  }
  const t1 = await h.evalIso(`Math.round(performance.now())`);
  console.log('log:', await h.evalIso(`JSON.stringify(window.__sdgwAim.log().filter(e => e.t >= ${t0 - 500}).map(e => e.m))`));
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }