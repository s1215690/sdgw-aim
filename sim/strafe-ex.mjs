import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9373, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  const key = async (code) => {
    const k = code === 'KeyQ' ? 'q' : 'e', vk = code === 'KeyQ' ? 81 : 69;
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await h.sleep(50);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const run = async (selfLead) => {
    await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, autoFire: false, autoSwitch: false, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900, selfLead: ${selfLead} })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    await h.sleep(700);
    let n = 0, sum = 0, cnt = 0, mx = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 9000) {
      await key((n % 2) ? 'KeyE' : 'KeyQ'); n++;
      for (let i = 0; i < 3; i++) {
        await h.sleep(90);
        const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
        if (s.active) { const e = Math.hypot(s.ex || 0, s.ey || 0); sum += e; cnt++; if (e > mx) mx = e; }
      }
    }
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(250);
    console.log('STRAFE selfLead=' + selfLead, 'n=' + cnt, 'rms=' + (cnt ? Math.sqrt(sum / cnt * (sum / cnt)) : -1).toFixed(1), 'mean=' + (cnt ? (sum / cnt).toFixed(1) : -1), 'max=' + mx.toFixed(0));
  };
  for (let i = 0; i < 2; i++) { await run(true); await run(false); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }