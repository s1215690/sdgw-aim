import { launchInBattle } from './cdp-lib.mjs';
import fs from 'node:fs';
const h = await launchInBattle(9233);
const out = [];
try {
  await h.sleep(1000);
  // pointer lock shim（測試環境無真 pointer lock；用嚟俾遊戲接受 mouse 轉向）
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

  const findTarget = async () => {
    for (let i = 0; i < 100; i++) {
      const v = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return { dx: Math.round(r.left + r.width/2 - (b.left+b.width/2)), dy: Math.round(r.bottom - (b.top+b.height/2)), op: +(+getComputedStyle(t).opacity).toFixed(2) }; }).filter(x => x.op >= 0.4); })()`);
      const inCone = v.filter(x => Math.abs(x.dx) < 300 && Math.abs(x.dy) < 160);
      if (inCone.length) return inCone[0];
      const all = v.length ? v : [{ dx: 100, dy: 0 }];
      const n = all.reduce((a, b) => Math.abs(a.dx) < Math.abs(b.dx) ? a : b);
      // 方向：之前觀察 +movementX 令 dx 變負（鏡頭右轉畫面左移），所以 dx>0 要 +movementX
      const mx = n.dx > 0 ? 40 : -40;
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${n.dy > 40 ? -20 : n.dy < -40 ? 20 : 0}, bubbles: true }))`);
      await h.sleep(45);
    }
    return null;
  };

  // 3 次長按 4s
  for (let r = 0; r < 3; r++) {
    const pre = await findTarget();
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    let lockedN = 0, dists = [], signChanges = 0, lastSx = null, lastSy = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; dists.push(st.dist); }
      if (lastSx !== null && (st.sx !== lastSx || st.sy !== lastSy)) signChanges++;
      lastSx = st.sx; lastSy = st.sy;
    }
    await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await h.sleep(1100); // 等 flush
    const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
    const switches = log.filter(m => m.startsWith('switch')).length;
    const rels = log.filter(m => m.startsWith('release')).length;
    const avgD = dists.length ? (dists.reduce((a, b) => a + b, 0) / dists.length).toFixed(1) : '-';
    console.log('LONG', r, 'pre=', JSON.stringify(pre), 'locked=' + lockedN + '/20', 'avgDist=' + avgD, 'signChanges=' + signChanges, 'switches=' + switches, 'releases=' + rels, 'log=' + JSON.stringify(log.slice(0, 25)));
  }

  // 15 次短按
  await h.sleep(300);
  await findTarget();
  await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
  let shortLocked = 0;
  for (let k = 0; k < 15; k++) {
    await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
    await h.sleep(250);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) shortLocked++;
    await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
    await h.sleep(120);
    if (k % 5 === 4) await findTarget();
  }
  await h.sleep(1100);
  const slog = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
  console.log('SHORT locked = ' + shortLocked + '/15', 'switches=' + slog.filter(m => m.startsWith('switch')).length, 'log sample=' + JSON.stringify(slog.slice(0, 30)));
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('AB ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }