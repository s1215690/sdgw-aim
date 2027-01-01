import { launchInBattle } from './cdp-lib.mjs';
const idx = parseInt(process.argv[2] || '3', 10);
const h = await launchInBattle(9301, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[${idx}];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    window.__boostSamples = [];
    window.__boostTimer = setInterval(() => {
      const el = document.querySelector('b[style*="--boost"]');
      if (el) window.__boostSamples.push(parseFloat(el.style.width));
    }, 40);
  })()`);
  console.log('boost patch:', await h.evalMain(`JSON.stringify(window.__sdgwBoost || null)`));
  for (let k = 0; k < 3; k++) {
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32, text: ' ' });
    await h.sleep(100);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await h.sleep(900);
  }
  const s = await h.evalMain(`(() => { clearInterval(window.__boostTimer); const a = window.__boostSamples; return JSON.stringify({ n: a.length, min: Math.min(...a), max: Math.max(...a) }); })()`);
  console.log('canvas idx', idx, 'samples:', s);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }