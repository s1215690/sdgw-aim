import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9237);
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
  // 模擬用戶儲存設定：cone 900、Mouse2、xray true
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 900, enabled: true, strength: 1 })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);

  const scanAll = () => h.evalIso(`window.__sdgwAim.scan().map(p => ({ dx: Math.round(p.x - innerWidth/2), dy: Math.round(p.y - innerHeight/2), on: p.onScreen, oc: p.occluded }))`);
  const bringTarget = async () => {
    for (let i = 0; i < 140; i++) {
      const s = await scanAll();
      const inC = s.filter(p => p.on && !p.oc && Math.hypot(p.dx, p.dy) < 500);
      if (inC.length) return true;
      const cand = s.filter(p => Math.abs(p.dx) < 6000 && Math.abs(p.dy) < 6000).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0] || { dx: 200, dy: 0 };
      const mx = cand.dx >= 0 ? 45 : -45;
      const my = cand.dy > 60 ? -30 : cand.dy < -60 ? 30 : 0;
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${my}, bubbles: true }))`);
      await h.sleep(40);
    }
    return false;
  };
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  // 1) 3 次長按 4s
  for (let r = 0; r < 3; r++) {
    const ok = await bringTarget();
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(120);
    await press();
    let lockedN = 0; const ds = []; let flips = 0, lastS = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; ds.push(st.dist); }
      if (lastS !== null && (st.sx !== lastS[0] || st.sy !== lastS[1])) flips++;
      lastS = [st.sx, st.sy];
    }
    await release();
    await h.sleep(1100);
    const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
    const avg = ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-';
    console.log('LONG', r, 'found=' + ok, 'locked=' + lockedN + '/20', 'avg=' + avg, 'min=' + (ds.length ? Math.min(...ds) : '-'), 'signFlips=' + flips, 'switch=' + log.filter(m => m.startsWith('switch')).length, 'log=' + JSON.stringify(log.slice(0, 14)));
  }

  // 2) 15 次短按（每次開始前確保有敵人喺畫面）
  let sl = 0;
  for (let k = 0; k < 15; k++) {
    await bringTarget();
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press(); await h.sleep(250);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) sl++;
    await release(); await h.sleep(120);
  }
  console.log('SHORT (cone900): locked = ' + sl + '/15');

  // 3) 20 次狂點（200ms on / 100ms off），期間有敵人喺鏡頭範圍
  await bringTarget();
  let rl = 0, swTotal = 0;
  await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
  for (let k = 0; k < 20; k++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press(); await h.sleep(200);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) rl++;
    await release(); await h.sleep(100);
  }
  await h.sleep(1100);
  const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
  console.log('RAPID 20 (cone900): locked = ' + rl + '/20', 'switches in log=' + log.filter(m => m.startsWith('switch')).length, 'releases non-idle=' + log.filter(m => m.startsWith('release')).length);
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }