import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9371, { headless: true });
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
  await h.sleep(400);
  const hpSnap = () => h.evalMain(`(() => {
    const a = document.documentElement.getAttribute('data-sdgw-fr');
    if (!a) return 'null';
    const j = JSON.parse(a);
    const out = {};
    for (const u of j.u) if (u[1] !== j.team) out[u[0]] = u[3];
    return JSON.stringify(out);
  })()`);
  const key = async (code) => {
    const k = code === 'KeyQ' ? 'q' : 'e', vk = code === 'KeyQ' ? 81 : 69;
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await h.sleep(50);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const run = async (selfLead, secs) => {
    await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, autoFire: true, autoSwitch: true, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900, selfLead: ${selfLead} })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    await h.sleep(500);
    let prev = JSON.parse(await hpSnap());
    let dmg = 0; let n = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      if (n % 2 === 0) await key('KeyQ'); else await key('KeyE');
      n++;
      await h.sleep(200);
      const cur = JSON.parse(await hpSnap());
      for (const k of Object.keys(cur)) if (prev[k] != null && cur[k] < prev[k]) dmg += prev[k] - cur[k];
      prev = cur;
    }
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(300);
    console.log('selfLead=' + selfLead, 'dmg=' + dmg, 'dps=' + (dmg / secs).toFixed(1));
    return dmg;
  };
  for (let i = 0; i < 2; i++) { await run(true, 12); await run(false, 12); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }