import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9295, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  console.log('boost patch:', await h.evalMain(`JSON.stringify(window.__sdgwBoost || null)`));
  const read = () => h.evalMain(`(() => { const el = document.querySelector('b[style*="--boost"]'); return el ? el.style.width : null; })()`);
  const series = [await read()];
  for (let k = 0; k < 5; k++) {
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32, text: ' ' });
    await h.sleep(120);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await h.sleep(600);
    series.push(await read());
  }
  console.log('jump x5 gauge series:', JSON.stringify(series));
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }