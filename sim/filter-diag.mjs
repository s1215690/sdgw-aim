import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9271);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    window.__probe = [];
    const cvs = window.__lockCanvas;
    window.__runProbe = setInterval(() => {
      const b = cvs.getBoundingClientRect(); const cx = b.left + b.width/2, cy = b.top + b.height/2;
      let allOn = 0, minAllOn = 1e9, passMinOp = 0, minPass = 1e9, opBelow12 = 0, visFail = 0;
      for (const t of document.querySelectorAll('div.tag.foe')) {
        const r = t.getBoundingClientRect(); const s = getComputedStyle(t);
        if (s.visibility !== 'visible') continue;
        const op = +s.opacity;
        const x = r.left + r.width/2, y = r.bottom + 40;
        const on = x >= Math.max(0, b.left) && x < Math.min(innerWidth, b.right) && y >= Math.max(0, b.top) && y < Math.min(innerHeight, b.bottom);
        const d = Math.hypot(x - cx, y - cy);
        if (on) { allOn++; if (d < minAllOn) minAllOn = d; }
        const cvOK = !t.checkVisibility || t.checkVisibility({ opacityProperty: true });
        if (!cvOK) visFail++;
        if (op < 0.12) opBelow12++;
        if (op >= 0.12 && on && cvOK) { passMinOp++; if (d < minPass) minPass = d; }
      }
      window.__probe.push({ t: Math.round(performance.now()), allOn, minAllOn: allOn ? Math.round(minAllOn) : -1, passMinOp, minPass: passMinOp ? Math.round(minPass) : -1, opBelow12, visFail });
    }, 50);
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 500, enabled: true, strength: 1, xray: true })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(300);
  await h.send('Target.activateTarget', { targetId: h.tId });
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  await h.sleep(15000);
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  const data = await h.evalMain(`(() => { clearInterval(window.__runProbe); const p = window.__probe; const m = window.__sdgwAim; return { probe: p, log: window.__sdgwAim ? null : null }; })()`);
  const t0 = data.probe[0].t;
  // 自瞄 stats 無歷史，改用 log 嘅 idle 時間去對比 probe
  const log = await h.evalIso(`window.__sdgwAim.log().map(e => ({ t: e.t, m: e.m }))`);
  // 只印 extension idle 前後 400ms 嘅 probe 數據
  const idleTs = log.filter(e => e.m === 'idle').map(e => e.t).filter(t => t >= t0 && t <= t0 + 16000);
  console.log('idle count:', idleTs.length, 'over 15s');
  for (const it of idleTs.slice(0, 5)) {
    const around = data.probe.filter(p => Math.abs(p.t - it) < 250);
    console.log('around idle at +' + (it - t0) + 'ms:', JSON.stringify(around.map(p => [p.t - t0, 'allOn=' + p.allOn, 'minAllOn=' + p.minAllOn, 'pass=' + p.passMinOp, 'minPass=' + p.minPass, 'op<12=' + p.opBelow12, 'visFail=' + p.visFail])));
  }
  // 全段統計：幾多成時間有 onScreen tag 但唔 pass minOp
  const blocked = data.probe.filter(p => p.passMinOp === 0 && p.allOn > 0).length;
  console.log('samples=' + data.probe.length + ', onScreen-but-blocked=' + blocked, 'minAllOn median=' + (() => { const v = data.probe.map(p => p.minAllOn).filter(x => x >= 0).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; })());
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }