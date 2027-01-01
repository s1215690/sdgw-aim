import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9241);
try {
  await h.sleep(1000);
  // 1) 自動搵啱 pointer lock canvas：逐個 shim，派 mousemove 睇 tag 位有冇變
  const pick = await h.evalMain(`(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    const snap = () => [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return Math.round(r.left); }).join(',');
    const results = [];
    for (const c of wide) {
      Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true });
      document.dispatchEvent(new Event('pointerlockchange'));
      window.dispatchEvent(new Event('pointerlockchange'));
      await sleep(200);
      const before = snap();
      for (let i = 0; i < 8; i++) { window.dispatchEvent(new MouseEvent('mousemove', { movementX: 40, movementY: 0, bubbles: true })); await sleep(20); }
      await sleep(150);
      const after = snap();
      results.push({ moved: before !== after, before: before.slice(0, 60), after: after.slice(0, 60) });
    }
    // 揀到最後一個有效嘅；若都冇郁，嘗試撳 canvas 再試
    const good = results.findIndex(r => r.moved);
    if (good >= 0) {
      Object.defineProperty(document, 'pointerLockElement', { get: () => wide[good], configurable: true });
      document.dispatchEvent(new Event('pointerlockchange'));
      window.dispatchEvent(new Event('pointerlockchange'));
      window.__lockCanvas = wide[good];
    } else {
      window.__lockCanvas = wide[0];
    }
    return { wideCount: wide.length, good, results };
  })()`);
  console.log('LOCK CANVAS PICK:', JSON.stringify(pick));
  if (pick.good < 0) {
    // 撳一下 canvas 再試一次
    const b = await h.evalMain(`(() => { const r = window.__lockCanvas.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; })()`);
    await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    await h.sleep(600);
  }

  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 900, enabled: true, strength: 1 })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  for (let trial = 0; trial < 3; trial++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(150);
    await press();
    await h.evalMain(`localStorage.removeItem('sdgw_aim_log')`);
    let tLock = null;
    for (let i = 0; i < 60; i++) {
      await h.sleep(100);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { tLock = (i + 1) * 100; break; }
      // 掃視野搵敵人（用遊戲 window mousemove）
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: 50, movementY: 0, bubbles: true }))`);
    }
    if (tLock === null) { await release(); console.log('TRIAL', trial, 'no lock within 6s'); continue; }
    let lockedN = 0; const ds = []; let flips = 0, lastS = null, lastDist0 = null;
    for (let i = 0; i < 25; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; ds.push(st.dist); if (lastDist0 === null) lastDist0 = st.dist; }
      if (lastS !== null && lastS[0] !== undefined && (st.sx !== lastS[0] || st.sy !== lastS[1])) flips++;
      lastS = [st.sx, st.sy];
    }
    await release();
    await h.sleep(1100);
    const log = await h.evalIso(`JSON.parse(localStorage.getItem('sdgw_aim_log') || '[]').map(e => e.m)`);
    const avg = ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-';
    console.log('TRIAL', trial, 'timeToLock=' + tLock + 'ms', 'lockedNext5s=' + lockedN + '/25', 'avgDist=' + avg, 'minDist=' + (ds.length ? Math.min(...ds) : '-'), 'signFlips=' + flips, 'switches=' + log.filter(m => m.startsWith('switch')).length, 'nonIdleReleases=' + log.filter(m => m.startsWith('release') && m !== 'release blur').length, 'log=' + JSON.stringify(log.slice(0, 16)));
  }
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }