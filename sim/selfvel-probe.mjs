import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9375, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  const meP = () => h.evalMain(`(() => { const a = document.documentElement.getAttribute('data-sdgw-fr'); if (!a) return null; const j = JSON.parse(a); return JSON.stringify([j.t, j.me.p]); })()`);
  console.log('before:', await meP());
  await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 });
  await h.sleep(50);
  await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 });
  for (let i = 0; i < 4; i++) { await h.sleep(120); console.log('t+' + (i + 1) * 120, await meP()); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }