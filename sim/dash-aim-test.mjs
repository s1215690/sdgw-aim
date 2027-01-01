import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9427, { headless: true });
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
    await h.sleep(40);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, rapidSwap: false, key: 'Mouse2', conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  // 等有目標
  for (let i = 0; i < 80; i++) { await h.sleep(300); const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`); if (s.indexOf('"active":true') >= 0) break; }
  const run = async (selfLead) => {
    await h.evalIso(`window.__sdgwAim.set({ selfLead: ${selfLead} })`);
    await h.sleep(400);
    const dash = [], rest = [];
    for (let rep = 0; rep < 40 && (dash.length < 24 || rest.length < 16); rep++) {
      // 等有目標先做 dash
      let act = false;
      for (let w = 0; w < 20 && !act; w++) {
        const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
        act = !!s.active; if (!act) await h.sleep(200);
      }
      if (!act) continue;
      await key('KeyQ');
      for (let i = 0; i < 6; i++) {
        await h.sleep(70);
        const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
        if (s.active) dash.push([Math.abs(s.ex), Math.abs(s.ey), s.ex, s.ey]);
      }
      await h.sleep(900);
      for (let i = 0; i < 4; i++) {
        await h.sleep(90);
        const s = JSON.parse(await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
        if (s.active) rest.push([Math.abs(s.ex), Math.abs(s.ey), s.ex, s.ey]);
      }
    }
    const avg = (arr, i) => arr.length ? arr.reduce((s, x) => s + x[i], 0) / arr.length : NaN;
    const sx = arr => arr.length ? arr.reduce((s, x) => s + x[2], 0) / arr.length : NaN;
    console.log('selfLead=' + selfLead, 'dash n=' + dash.length, '|ex|=' + avg(dash, 0).toFixed(1), '|ey|=' + avg(dash, 1).toFixed(1), 'biasX=' + sx(dash).toFixed(1),
      '|| rest n=' + rest.length, '|ex|=' + avg(rest, 0).toFixed(1), '|ey|=' + avg(rest, 1).toFixed(1));
  };
  await run(true);
  await run(false);
  await run(true);
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }