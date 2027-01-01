import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9275, { headless: true });
try {
  await h.sleep(1200);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    // 50ms 探針：記錄各類 tag 數量
    window.__gap = [];
    window.__gapTimer = setInterval(() => {
      const b = window.__lockCanvas.getBoundingClientRect(); const cx = b.left + b.width/2, cy = b.top + b.height/2;
      let tags = 0, onAny = 0, onOp12 = 0, onOp12Cone = 0, minDistAny = 1e9, minDistOp12 = 1e9;
      for (const t of document.querySelectorAll('div.tag.foe')) {
        const s = getComputedStyle(t); if (s.visibility !== 'visible') continue;
        const op = +s.opacity; const r = t.getBoundingClientRect();
        const x = r.left + r.width/2, y = r.bottom + 40;
        const on = x >= Math.max(0, b.left) && x < Math.min(innerWidth, b.right) && y >= Math.max(0, b.top) && y < Math.min(innerHeight, b.bottom);
        const d = Math.hypot(x - cx, y - cy);
        tags++;
        if (on) { onAny++; if (d < minDistAny) minDistAny = d; }
        if (on && op >= 0.12) { onOp12++; if (d < minDistOp12) minDistOp12 = d; if (d <= 500) onOp12Cone++; }
      }
      window.__gap.push({ t: Math.round(performance.now()), tags, onAny, onOp12, onOp12Cone, minAny: onAny ? Math.round(minDistAny) : -1, min12: onOp12 ? Math.round(minDistOp12) : -1 });
    }, 50);
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 500, enabled: true, strength: 1, xray: true })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(300);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  await h.sleep(30000);
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  const probe = await h.evalMain(`(() => { clearInterval(window.__gapTimer); return window.__gap; })()`);
  const log = await h.evalIso(`window.__sdgwAim.log().map(e => ({ t: e.t, m: e.m }))`);
  const idles = log.filter(e => e.m === 'idle');
  console.log('30s: idle gaps =', idles.length);
  for (const it of idles.slice(0, 6)) {
    const near = probe.filter(p => p.t >= it.t - 150 && p.t <= it.t + 250);
    console.log('idle@' + it.t + ':', JSON.stringify(near.map(p => [p.t - it.t, 'all=' + p.tags, 'onAny=' + p.onAny + '(' + p.minAny + ')', 'op12=' + p.onOp12 + '(' + p.min12 + ')', 'coneOK=' + p.onOp12Cone])));
  }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }