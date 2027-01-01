import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9243);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 600, enabled: true, strength: 1 })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2, w: b.width, h: b.height }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(600);

  // 用遊戲 tag 投影座標（DOM rect，含離屏）做閉環指向：+movementX 令 tag 左移（dx 減少）
  const camPoint = async (maxMs = 20000) => {
    const t0 = Date.now();
    let lastDir = 1, stuck = 0, lastBest = null;
    while (Date.now() - t0 < maxMs) {
      const s = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.bottom + 40, op: +(+getComputedStyle(t).opacity).toFixed(2) }; }).filter(p => Number.isFinite(p.x) && p.x !== 0); })()`);
      const cx = box.x, cy = box.y;
      const cand = s.filter(p => Math.abs(p.x - cx) < 5000 && Math.abs(p.y - cy) < 5000);
      if (cand.length) {
        const near = cand.reduce((a, b) => Math.hypot(a.x - cx, (a.y - cy) * 0.6) - Math.hypot(b.x - cx, (b.y - cy) * 0.6));
        if (Math.hypot(near.x - cx, (near.y - cy) * 0.6) < 420 && near.op >= 0.45) return { ok: true, ms: Date.now() - t0, near: { dx: Math.round(near.x - cx), dy: Math.round(near.y - cy), op: near.op } };
        const dx = near.x - cx, dy = near.y - cy;
        const mx = dx > 0 ? 18 : -18;
        const my = dy > 40 ? 12 : dy < -40 ? -12 : 0;
        // 卡關檢查（同位置太久 → 反方向試）
        if (lastBest !== null && Math.abs(near.x - lastBest) < 3) { stuck++; if (stuck > 8) { await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx * 10}, movementY: 0, bubbles: true }))`); stuck = 0; await h.sleep(120); } } else stuck = 0;
        lastBest = near.x;
        await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${my}, bubbles: true }))`);
      } else {
        await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: 25, movementY: 0, bubbles: true }))`);
      }
      await h.sleep(60);
    }
    return { ok: false };
  };

  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  for (let trial = 0; trial < 4; trial++) {
    const pt = await camPoint();
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(120);
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    await press();
    let lockedN = 0; const ds = []; let flips = 0, lastS = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; ds.push(st.dist); }
      if (lastS !== null && lastS[0] !== undefined && (st.sx !== lastS[0] || st.sy !== lastS[1])) flips++;
      lastS = [st.sx, st.sy];
    }
    await release();
    await h.sleep(1100);
    const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
    const avg = ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-';
    console.log('TRIAL', trial, 'camPoint=' + JSON.stringify(pt), 'locked=' + lockedN + '/20', 'avgDist=' + avg, 'minDist=' + (ds.length ? Math.min(...ds) : '-'), 'signFlips=' + flips, 'switches=' + log.filter(m => m.startsWith('switch')).length, 'nonIdleReleases=' + log.filter(m => m.startsWith('release') && m !== 'release blur').length, 'log=' + JSON.stringify(log.slice(0, 12)));
  }

  // 短按 12 次（cone 600）
  let sl = 0, shortLogs = [];
  await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
  for (let k = 0; k < 12; k++) {
    if (k % 3 === 0) await camPoint(8000);
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press(); await h.sleep(250);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) sl++;
    await release(); await h.sleep(120);
  }
  await h.sleep(1100);
  const slog = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
  console.log('SHORT locked=' + sl + '/12 switches=' + slog.filter(m => m.startsWith('switch')).length, 'log=' + JSON.stringify(slog.slice(0, 24)));
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }