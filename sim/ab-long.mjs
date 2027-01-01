import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9235);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const cs = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = cs[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return cs.length;
  })()`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);

  // 用 extension 自己嘅 scan() 結果做伺服：將最近可見敵人拉近 cone 內（<300px）
  const scanList = () => h.evalIso(`window.__sdgwAim.scan().filter(p => p.onScreen && !p.occluded).map(p => ({ dx: Math.round(p.x - innerWidth/2), dy: Math.round(p.y - innerHeight/2), op: +p.op.toFixed(2) }))`);
  const bringTarget = async () => {
    for (let i = 0; i < 140; i++) {
      const s = await scanList();
      const inC = s.filter(p => Math.hypot(p.dx, p.dy) < 320);
      if (inC.length) return { ok: true, s: inC };
      // 從全部 tag（含 offscreen 投影）揀最近嗰個方向
      const all = await h.evalIso(`window.__sdgwAim.scan().map(p => ({ dx: Math.round(p.x - innerWidth/2), dy: Math.round(p.y - innerHeight/2) })).filter(p => Math.abs(p.dx) < 6000 && Math.abs(p.dy) < 6000)`);
      const cand = all.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0] || { dx: 200, dy: 0 };
      const mx = cand.dx >= 0 ? 45 : -45;
      const my = cand.dy > 60 ? -30 : cand.dy < -60 ? 30 : 0;
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${my}, bubbles: true }))`);
      await h.sleep(45);
    }
    return { ok: false };
  };

  for (let r = 0; r < 3; r++) {
    const pre = await bringTarget();
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    let lockedN = 0; const dists = []; let signFlips = 0, lastS = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; dists.push(st.dist); }
      if (lastS !== null && (st.sx !== lastS[0] || st.sy !== lastS[1])) signFlips++;
      lastS = [st.sx, st.sy];
    }
    await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await h.sleep(1100);
    const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
    const avg = dists.length ? (dists.reduce((a, b) => a + b, 0) / dists.length).toFixed(1) : '-';
    const minD = dists.length ? Math.min(...dists) : '-';
    console.log('LONG', r, 'pre=' + pre.ok, 'locked=' + lockedN + '/20', 'avgDist=' + avg, 'minDist=' + minD, 'signFlips=' + signFlips, 'switches=' + log.filter(m => m.startsWith('switch')).length, 'releases=' + log.filter(m => m.startsWith('release')).length, 'log=' + JSON.stringify(log.slice(0, 20)));
  }
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }