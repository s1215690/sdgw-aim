import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9365, { headless: true });
try {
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
  await h.sleep(2500);
  // 揀遠程槍（Digit2）＋ 指到敵人
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(400);
  const stats = () => h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.findIndex(u => u.HasCamera);
    return JSON.stringify({ shots: j.Shots || 0, dmg: (j.DmgDone && j.DmgDone[me]) || 0, tick: j.Tick });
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
    const a = JSON.parse(await stats());
    const t0 = Date.now(); let n = 0;
    while (Date.now() - t0 < secs * 1000) {
      await key((n % 2) ? 'KeyE' : 'KeyQ'); n++;
      await h.sleep(250);
    }
    const b = JSON.parse(await stats());
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(300);
    const ds = b.shots - a.shots, dd = b.dmg - a.dmg;
    console.log('selfLead=' + selfLead, 'shots=' + ds, 'dmg=' + dd, 'dmgPerShot=' + (ds > 0 ? (dd / ds).toFixed(1) : 'n/a'), 'dps=' + (dd / secs).toFixed(1));
    return { ds, dd };
  };
  for (let i = 0; i < 2; i++) { await run(true, 12); await run(false, 12); }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }