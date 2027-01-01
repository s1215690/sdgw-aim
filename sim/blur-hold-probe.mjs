import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9269);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    window.__blurs = [];
    window.addEventListener('blur', e => window.__blurs.push({ t: Math.round(performance.now()), type: 'blur', target: e.target === window ? 'WINDOW' : (e.target.tagName + '.' + e.target.className), trusted: e.isTrusted }), true);
    window.addEventListener('focus', e => window.__blurs.push({ t: Math.round(performance.now()), type: 'focus' }), true);
    document.addEventListener('visibilitychange', () => window.__blurs.push({ t: Math.round(performance.now()), type: 'vis', hidden: document.hidden }));
  })()`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Target.activateTarget', { targetId: h.tId });
  await h.sleep(200);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const t0 = Date.now();
  const stats = [];
  while (Date.now() - t0 < 20000) {
    await h.sleep(500);
    const s = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { a: st.active ? 1 : 0, d: st.dist }; })()`);
    stats.push(s.a ? 'L' : '.');
  }
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  console.log('ACTIVE TIMELINE (0.5s per char, L=locked . = idle):', stats.join(''));
  console.log('BLUR/FOCUS EVENTS:', JSON.stringify(await h.evalMain(`window.__blurs`)));
  console.log('AIM LOG:', JSON.stringify(await h.evalIso(`window.__sdgwAim.log().map(e => e.m)`)));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }