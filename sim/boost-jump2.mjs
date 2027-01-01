import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9297, { headless: true });
try {
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  console.log('boost patch:', await h.evalMain(`JSON.stringify(window.__sdgwBoost || null)`));
  console.log('localStorage keys:', await h.evalMain(`JSON.stringify(Object.keys(localStorage).filter(k => /sdg|key/i.test(k)).slice(0, 40))`));
  await h.evalMain(`(() => {
    window.__boostSamples = [];
    window.__boostTimer = setInterval(() => {
      const el = document.querySelector('b[style*="--boost"]');
      if (el) window.__boostSamples.push(parseFloat(el.style.width));
    }, 40);
  })()`);
  for (let k = 0; k < 3; k++) {
    await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32, text: ' ' });
    await h.sleep(100);
    await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await h.sleep(900);
  }
  const s = await h.evalMain(`(() => { clearInterval(window.__boostTimer); const a = window.__boostSamples; return JSON.stringify({ n: a.length, min: Math.min(...a), max: Math.max(...a), dips: a.filter(v => v < 99.9).slice(0, 12) }); })()`);
  console.log('samples:', s);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }