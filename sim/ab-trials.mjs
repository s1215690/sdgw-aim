import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9239);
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
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 900, enabled: true, strength: 1 })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  for (let trial = 0; trial < 3; trial++) {
    // 按住並慢慢掃視野搵敵人（最多 6s），一旦 locked 就唔再轉向，繼續按住到累計 5s
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(100);
    await press();
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    let tLock = null;
    for (let i = 0; i < 60; i++) {
      await h.sleep(100);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { tLock = (i + 1) * 100; break; }
      // 冇鎖到先慢慢轉視野（幅度細，避免自瞄干擾）
      await h.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y, movementX: i % 20 < 10 ? 40 : -40, movementY: 0 });
    }
    if (tLock === null) { await release(); console.log('TRIAL', trial, 'no lock found within 6s scan'); continue; }
    // 鎖到後繼續按住 5 秒
    let lockedN = 0; const ds = []; let flips = 0, lastS = null;
    for (let i = 0; i < 25; i++) {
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
    console.log('TRIAL', trial, 'timeToLock=' + tLock + 'ms', 'then locked ' + lockedN + '/25 over next 5s', 'avgDist=' + avg, 'minDist=' + (ds.length ? Math.min(...ds) : '-'), 'signFlips=' + flips, 'switches=' + log.filter(m => m.startsWith('switch')).length, 'releasesDuringHold=' + log.filter(m => m.startsWith('release') && m !== 'release blur').length, 'log=' + JSON.stringify(log.slice(0, 14)));
  }
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }