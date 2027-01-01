import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9347, { headless: true });
try {
  await h.sleep(800);
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const orig = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = orig.apply(this, a); window.__f = out; return out; };
    }
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 1;
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 0, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  await h.sleep(1200);
  const dump = `(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    const ps = (j.Projectiles || []).slice(0, 3).map(p => Object.keys(p).length ? p : null).filter(Boolean);
    const p0 = (j.Projectiles || [])[0];
    return JSON.stringify({ tick: j.Tick, nProj: (j.Projectiles || []).length, p0: p0 ? Object.fromEntries(Object.entries(p0).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v).slice(0, 100) : v])) : null, meYaw: +me.Yaw.toFixed(3), camYaw: +(me.CamYaw ?? 0).toFixed(3), myVel: [me.Vel.X, me.Vel.Y, me.Vel.Z] });
  })()`;
  // 企定開火
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 400, button: 'left', buttons: 1, clickCount: 1 });
  await h.sleep(200);
  console.log('STILL fire:', (await h.evalMain(dump)).slice(0, 700));
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 600, y: 400, button: 'left', buttons: 0, clickCount: 1 });
  await h.sleep(500);
  // Q dash 同時開火
  await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 });
  await h.sleep(40);
  await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 });
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 400, button: 'left', buttons: 1, clickCount: 1 });
  await h.sleep(150);
  console.log('DASH fire:', (await h.evalMain(dump)).slice(0, 700));
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 600, y: 400, button: 'left', buttons: 0, clickCount: 1 });
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }