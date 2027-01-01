import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9299, { headless: true });
try {
  await h.evalMain(`(() => {
    window.__keys = [];
    addEventListener('keydown', e => window.__keys.push(['down', e.code, e.isTrusted, e.target && e.target.tagName]), true);
    const cs = [...document.querySelectorAll('canvas')].map((c, i) => ({ i, w: c.clientWidth, h: c.clientHeight, cls: String(c.className).slice(0, 40) }));
    window.__canvases = cs;
  })()`);
  console.log('canvases:', await h.evalMain(`JSON.stringify(window.__canvases)`));
  await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32, text: ' ' });
  await h.sleep(120);
  await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
  await h.sleep(300);
  console.log('keys seen:', await h.evalMain(`JSON.stringify(window.__keys)`));
  // 有冇 canvas 的 pointer lock 現狀
  console.log('pointerLockElement now:', await h.evalMain(`JSON.stringify(document.pointerLockElement && String(document.pointerLockElement.className))`));
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }