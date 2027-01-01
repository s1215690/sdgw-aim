import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9345, { headless: true });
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
  await h.sleep(1000);
  for (let i = 0; i < 8; i++) {
    const code = i % 2 ? 'KeyE' : 'KeyQ';
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
    await h.sleep(60);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
    await h.sleep(200);
  }
  const st = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`);
  console.log('after dashes stats:', st.slice(0, 160));
  console.log('aimKeyHeld?', await h.evalIso(`JSON.stringify(window.__sdgwAim.cfg())`).then(s => s.slice(0, 120)));
  console.log('tags:', await h.evalMain(`JSON.stringify([...document.querySelectorAll('div.tag')].map(e => { const b = e.getBoundingClientRect(); return { foe: e.classList.contains('foe'), op: +(+(e.style.opacity||0)).toFixed(3), x: Math.round(b.left+b.width/2), y: Math.round(b.bottom), w: Math.round(b.width) }; }))`));
  console.log('scan:', await h.evalIso(`JSON.stringify(window.__sdgwAim.scan().map(f => ({ x: Math.round(f.x), y: Math.round(f.y), on: f.onScreen, op: +f.op.toFixed(2), hp: f.hp })))`));
  const fr = await h.evalMain(`document.documentElement.getAttribute('data-sdgw-fr')`);
  console.log('bridge:', fr.slice(0, 400));
  console.log('focus:', await h.evalMain(`JSON.stringify({ hidden: document.hidden, lock: document.pointerLockElement ? 'canvas' : null })`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }