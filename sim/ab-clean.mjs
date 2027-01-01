import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9251);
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
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);

  const nowMs = () => h.evalIso(`Math.round(performance.now())`);
  // 只喺「放開前」讀 log；t0 記喺 press 之後少少，避免包到舊事件
  const logRange = (t0, t1) => h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${t0} && e.t <= ${t1}).map(e => e.m)`);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  const sweepStep = (dx) => h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${dx}, movementY: 0, bubbles: true }))`);

  // 長按 4 秒 × 5 次：前 4s 內自瞄自己搵 cone 內目標（cone 600），我哋唔干擾
  for (let t = 0; t < 5; t++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await h.sleep(120);
    await press();
    const t0 = await nowMs();
    let lockedN = 0; const ds = []; let flips = 0, lastS = null;
    for (let i = 0; i < 20; i++) {
      await h.sleep(200);
      const st = await h.evalIso(`window.__sdgwAim.stats()`);
      if (st.locked) { lockedN++; ds.push(st.dist); }
      if (lastS !== null && lastS[0] !== undefined && st.sx !== undefined && (st.sx !== lastS[0] || st.sy !== lastS[1])) flips++;
      lastS = [st.sx, st.sy];
    }
    const t1 = await nowMs();
    const log = await logRange(t0, t1);   // 未放開就讀
    await release();
    await h.sleep(250);
    const avg = ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-';
    console.log('LONG', t, 'locked=' + lockedN + '/20 avg=' + avg + ' min=' + (ds.length ? Math.min(...ds) : '-') + ' signFlips=' + flips + ' log(during hold)=' + JSON.stringify(log));
  }

  // 短按 15 次（每次 300ms），讀 log 喺放開前
  let sl = 0; const swCounts = [], relCounts = [];
  for (let k = 0; k < 15; k++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press();
    const t0 = await nowMs();
    await h.sleep(300);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.locked) sl++;
    const t1 = await nowMs();
    const log = await logRange(t0, t1);
    swCounts.push(log.filter(m => m.startsWith('switch')).length);
    relCounts.push(log.filter(m => m.startsWith('release')).length);
    await release();
    await h.sleep(200);
  }
  console.log('SHORT locked=' + sl + '/15 totalSwitchesDuringHold=' + swCounts.reduce((a, b) => a + b, 0) + ' totalReleasesDuringHold=' + relCounts.reduce((a, b) => a + b, 0));
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }