import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9429, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  const keyQ = async () => { await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 }); await h.sleep(40); await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 }); };
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, rapidSwap: false, key: 'Mouse2', conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  for (let i = 0; i < 60; i++) { await h.sleep(300); const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`); if (s.indexOf('"active":true') >= 0) break; }
  const run = async (selfLead, ms) => {
    await h.evalIso(`window.__sdgwAim.set({ selfLead: ${selfLead} })`);
    await h.sleep(300);
    const t0 = Date.now(); let n = 0, sx = 0, sy = 0;
    while (Date.now() - t0 < ms) {
      await keyQ();
      for (let i = 0; i < 4; i++) {
        await h.sleep(60);
        const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
        if (s.active) { n++; sx += Math.abs(s.ex); sy += Math.abs(s.ey); }
      }
      await h.sleep(400);
    }
    console.log('selfLead=' + selfLead, 'n=' + n, '|ex|=' + (n ? (sx / n).toFixed(1) : 'NaN'), '|ey|=' + (n ? (sy / n).toFixed(1) : 'NaN'));
  };
  await run(true, 22000);
  await run(false, 22000);
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }