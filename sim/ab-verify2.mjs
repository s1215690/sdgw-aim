import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9247);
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

  const nowMs = () => h.evalIso(`Math.round(performance.now())`);
  const camPoint = async (maxMs = 12000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const s = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.bottom + 40, op: +(+getComputedStyle(t).opacity).toFixed(2) }; }).filter(p => Number.isFinite(p.x) && p.x !== 0); })()`);
      const cx = box.x, cy = box.y;
      const cand = s.filter(p => Math.abs(p.x - cx) < 5000 && Math.abs(p.y - cy) < 5000);
      if (cand.length) {
        const near = cand.reduce((a, b) => Math.hypot(a.x - cx, (a.y - cy) * 0.6) - Math.hypot(b.x - cx, (b.y - cy) * 0.6));
        if (Math.hypot(near.x - cx, (near.y - cy) * 0.6) < 420 && near.op >= 0.45) return { ok: true, near: { dx: Math.round(near.x - cx), dy: Math.round(near.y - cy) } };
        const mx = (near.x - cx) > 0 ? 18 : -18;
        const my = (near.y - cy) > 40 ? 12 : (near.y - cy) < -40 ? -12 : 0;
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
  const logSince = (t0) => h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${t0} - 20).map(e => e.m)`);

  for (let trial = 0; trial < 5; trial++) {
    const pt = await camPoint();
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(120);
    const t0 = await nowMs();
    await press();
    let lockedN = 0; const ds = []; let flips = 0, lastS = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; ds.push(st.dist); }
      if (lastS !== null && lastS[0] !== undefined && st.sx !== undefined && (st.sx !== lastS[0] || st.sy !== lastS[1])) flips++;
      lastS = [st.sx, st.sy];
    }
    await release();
    const log = await logSince(t0);
    const avg = ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-';
    console.log('TRIAL', trial, 'camPoint=' + (pt.ok ? 'ok' : 'FAIL') + ' locked=' + lockedN + '/20 avgDist=' + avg + ' minDist=' + (ds.length ? Math.min(...ds) : '-') + ' signFlips=' + flips + ' log=' + JSON.stringify(log));
  }

  let sl = 0, heldTrials = 0; const shortEvents = [];
  for (let k = 0; k < 15; k++) {
    await camPoint(8000);
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(80);
    const t0 = await nowMs();
    await press(); await h.sleep(300);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) sl++;
    await release(); await h.sleep(60);
    const log = await logSince(t0);
    heldTrials++; shortEvents.push(log.filter(m => m.startsWith('switch')).length + ':' + log.filter(m => m.startsWith('release') && m !== 'release blur').length);
  }
  console.log('SHORT locked=' + sl + '/' + heldTrials + ' per-trial [switches:nonIdleReleases]=' + JSON.stringify(shortEvents));
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }