import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9411, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.sleep(2500);
  const key = async (code) => { await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: '${code}', bubbles: true })); })()`); await h.sleep(400); };
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: false, autoSwitch: false, key: 'Mouse2', conePx: 900, meleeNoAim: true })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let ok = 0;
  for (let i = 0; i < 80 && !ok; i++) {
    await h.sleep(300);
    const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
    if (s.indexOf('"active":true') >= 0) ok = 1;
  }
  if (!ok) { console.log('NO TARGET in view (cannot test)'); }
  await key('Digit2');
  console.log('step1 (rifle):', await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
  await key('Digit1');
  console.log('step2 (melee):', await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
  await h.sleep(1000);
  console.log('step3 (melee+1s):', await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
  await key('Digit2');
  console.log('step4 (back rifle):', await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }