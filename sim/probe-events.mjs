import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9249);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 600, enabled: true })`);
  // 喺兩個 world 都裝記錄：main world 記 isTrusted + stack
  await h.evalMain(`window.__ev = []; ['mousedown','mouseup','contextmenu'].forEach(t => window.addEventListener(t, e => { if (e.button === 2) window.__ev.push({ t: Math.round(performance.now()), type: t, trusted: e.isTrusted, btn: e.button, stack: (e.type==='mousedown' ? (new Error().stack||'').split('\\\\n').slice(2,5).join('|') : '') }); }, true));`);
  await h.evalIso(`window.__evIso = []; ['mousedown','mouseup'].forEach(t => window.addEventListener(t, e => { if (e.button === 2) window.__evIso.push({ t: Math.round(performance.now()), type: t, trusted: e.isTrusted }); }, true));`);

  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  // 單次按住 4 秒，唔做任何其他操作
  await h.send('Target.activateTarget', { targetId: h.tId });
  await h.sleep(200);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  await h.sleep(4000);
  const mid = await h.evalMain(`window.__ev.slice()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  await h.sleep(300);
  console.log('MAIN WORLD EVENTS during single 4s CDP hold:', JSON.stringify(mid));
  console.log('ISO WORLD EVENTS:', JSON.stringify(await h.evalIso(`window.__evIso`)));
  console.log('LOG:', JSON.stringify(await h.evalIso(`window.__sdgwAim.log().slice(-30)`)));
  console.log('STATS NOW:', JSON.stringify(await h.evalIso(`window.__sdgwAim.stats()`)));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }