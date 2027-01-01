import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9263);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 900, enabled: true, strength: 1, xray: true })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  // 短按 cone900 命中率
  let sl = 0;
  for (let k = 0; k < 15; k++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press(); await h.sleep(300);
    if ((await h.evalIso(`window.__sdgwAim.stats()`)).active) sl++;
    await release(); await h.sleep(120);
  }
  console.log('SHORT cone900 active =', sl + '/15');

  // 搵一段 3 秒鎖定區間，量鏡頭／目標震動：locked 且最近目標 pos 逐 50ms 變化
  const shakeRuns = [];
  for (let t = 0; t < 5; t++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press();
    // 等鎖定
    let ok = false;
    for (let i = 0; i < 40; i++) { await h.sleep(50); if ((await h.evalIso(`window.__sdgwAim.stats()`)).active) { ok = true; break; } }
    if (!ok) { await release(); continue; }
    const seq = [];
    for (let i = 0; i < 60; i++) {
      await h.sleep(50);
      const r = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); const sc = window.__sdgwAim.scan().filter(p=>p.onScreen); const cx=innerWidth/2, cy=innerHeight/2; sc.sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy)); const n = sc[0]; return { a: st.active, sx: st.sx, sy: st.sy, nx: n ? Math.round(n.x - cx) : null, ny: n ? Math.round(n.y - cy) : null, d: st.dist }; })()`);
      seq.push(r);
    }
    await release();
    // 取連續鎖定最長段
    let bestSeg = [], cur = [];
    for (const r of seq) { if (r.a) { cur.push(r); if (cur.length > bestSeg.length) bestSeg = cur; } else cur = []; }
    if (bestSeg.length >= 20) {
      let jx = 0, jy = 0, n = 0, flips = 0;
      for (let i = 2; i < bestSeg.length; i++) {
        // 二階差分＝高頻震動（唔計平滑移動趨勢）
        const ax = bestSeg[i].nx - 2 * bestSeg[i - 1].nx + bestSeg[i - 2].nx;
        const ay = bestSeg[i].ny - 2 * bestSeg[i - 1].ny + bestSeg[i - 2].ny;
        jx += Math.abs(ax); jy += Math.abs(ay); n++;
        if (bestSeg[i].sx !== bestSeg[i - 1].sx || bestSeg[i].sy !== bestSeg[i - 1].sy) flips++;
      }
      shakeRuns.push({ segSec: +(bestSeg.length * 0.05).toFixed(1), meanHighFreqX: +(jx / n).toFixed(1), meanHighFreqY: +(jy / n).toFixed(1), flips });
    }
  }
  console.log('SHAKE MEASUREMENT (per 50ms frame second difference of target offset, px):', JSON.stringify(shakeRuns));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }