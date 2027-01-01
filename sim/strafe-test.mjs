import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9363, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);   // 等 countdown 完
  const key = async (code, ms = 50) => {
    const k = code === 'KeyQ' ? 'q' : 'e', vk = code === 'KeyQ' ? 81 : 69;
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await h.sleep(ms);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const run = async (label, selfLead) => {
    await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, autoFire: false, autoSwitch: false, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900, selfLead: ${selfLead} })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    await h.sleep(800);
    const ds = [];
    const res = [];
    const t0 = Date.now(); let n = 0;
    while (Date.now() - t0 < 9000) {
      await key((n % 2) ? 'KeyE' : 'KeyQ');
      n++;
      for (let i = 0; i < 3; i++) {
        await h.sleep(100);
        const s = await h.evalIso(`JSON.stringify((() => { const s = window.__sdgwAim.stats(); return [s.active ? 1 : 0, s.dist || 0, s.lead || 0]; })())`);
        try { const a = JSON.parse(s); if (a[0]) { ds.push(a[1]); res.push(Math.abs(a[1] - a[2])); } } catch (e) {}
      }
    }
    ds.sort((x, y) => x - y);
    const mean = ds.length ? ds.reduce((x, y) => x + y, 0) / ds.length : -1;
    console.log(label, 'selfLead=' + selfLead, 'n=' + ds.length, 'meanDist=' + mean.toFixed(1), 'median=' + (ds.length ? ds[Math.floor(ds.length / 2)] : -1), 'p90=' + (ds.length ? ds[Math.floor(ds.length * 0.9)] : -1), 'max=' + (ds.length ? ds[ds.length - 1] : -1), 'resid=' + (res.length ? (res.reduce((x, y) => x + y, 0) / res.length).toFixed(1) : -1));
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(300);
  };
  await run('STRAFE', true);
  await run('STRAFE', false);
  await run('STRAFE', true);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }