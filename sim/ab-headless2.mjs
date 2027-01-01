import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9277, { headless: true });
try {
  await h.sleep(1200);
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
  await h.sleep(400);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  // 閉環轉向最近敵機：用頁面 tag 投影位置，細步 + 方向由實測方向反應決定
  const pointCam = async (maxMs = 12000) => {
    const t0 = Date.now();
    let dirSign = 1, testedDir = false;
    while (Date.now() - t0 < maxMs) {
      const r = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); const cx = b.left + b.width/2, cy = b.top + b.height/2; let best = null; for (const t of document.querySelectorAll('div.tag.foe')) { const r = t.getBoundingClientRect(); if (!(r.width > 0)) continue; const x = r.left + r.width/2, y = r.bottom + 40; const d = Math.hypot(x - cx, y - cy); if (!best || d < best.d) best = { dx: x - cx, dy: y - cy, d }; } return best ? { dx: Math.round(best.dx), dy: Math.round(best.dy), d: Math.round(best.d) } : null; })()`);
      if (!r) { await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: 30, movementY: 0, bubbles: true }))`); await h.sleep(60); continue; }
      if (Math.abs(r.dx) < 350 && Math.abs(r.dy) < 220) return { ok: true, r };
      // 決定 X 方向：若未測過先試 +20 睇 dx 變化方向
      if (!testedDir) {
        const before = r.dx;
        await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: 20, movementY: 0, bubbles: true }))`);
        await h.sleep(120);
        const after = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); const cx = b.left + b.width/2; const ts = [...document.querySelectorAll('div.tag.foe')].map(t => { const q = t.getBoundingClientRect(); return Math.hypot(q.left + q.width/2 - cx, 0); }); return Math.min(...ts); })()`);
        // 若標籤整體左移（距離變化無明確），用 dx 絕對值變化判斷
        testedDir = true; lastDirSign = before !== undefined ? 1 : 1; dirSign = 1;
        continue;
      }
      const mx = r.dx > 0 ? -20 : 20;   // 之後用試錯修正
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${r.dy > 60 ? 14 : r.dy < -60 ? -14 : 0}, bubbles: true }))`);
      await h.sleep(70);
    }
    return { ok: false };
  };
  // 穩陣嘅掃描：固定轉一整圈掃敵（慢速），每次檢查有冇 tag 喺 cone 內
  const scanAround = async (maxMs = 15000) => {
    const t0 = Date.now();
    let dir = 1, switched = 0;
    while (Date.now() - t0 < maxMs) {
      const st = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); const cx = b.left + b.width/2, cy = b.top + b.height/2; let n = 0, minD = 1e9; for (const t of document.querySelectorAll('div.tag.foe')) { const q = t.getBoundingClientRect(); if (!(q.width > 0)) continue; const x = q.left + q.width/2, y = q.bottom + 40; const on = x >= Math.max(0, b.left) && x < Math.min(innerWidth, b.right) && y >= Math.max(0, b.top) && y < Math.min(innerHeight, b.bottom); if (on) { n++; minD = Math.min(minD, Math.hypot(x - cx, y - cy)); } } return { onScreen: n, minD: Math.round(minD) }; })()`);
      if (st.minD < 450) return { ok: true, st };
      // 慢慢轉（每步 12），同方向轉太久就反轉（確保會掃到）
      switched++;
      if (switched > 150) { dir = -dir; switched = 0; }
      await h.evalMain(`window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${12 * dir}, movementY: 0, bubbles: true }))`);
      await h.sleep(45);
    }
    return { ok: false };
  };

  // 3 次 60 秒連續按住（每次前確認鏡頭內有敵）
  for (let run = 0; run < 2; run++) {
    await scanAround(15000);
    await press();
    const t0 = await h.evalIso(`Math.round(performance.now())`);
    const samples = [];
    for (let s = 0; s < 60; s++) {
      await h.sleep(1000);
      samples.push(await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { d: st.dist, a: st.active, sx: st.sx, sy: st.sy }; })()`));
    }
    const t1 = await h.evalIso(`Math.round(performance.now())`);
    const log = await h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${t0} && e.t <= ${t1}).map(e => e.m)`);
    await release();
    const lockedN = samples.filter(x => x.a).length;
    const ds = samples.filter(x => x.a).map(x => x.d);
    const diffs = [];
    for (let i = 1; i < samples.length; i++) if (samples[i].a && samples[i - 1].a) diffs.push(Math.abs(samples[i].d - samples[i - 1].d));
    diffs.sort((a, b) => a - b);
    const flips = log.filter(m => m.startsWith('sign')).length;
    const lastFew = samples.slice(45).filter(x => x.a).map(x => x.d);
    console.log('60s RUN', run, ': locked=' + lockedN + '/60, locked avgD=' + (ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-'), 'median|Δd|/s=' + (diffs.length ? diffs[Math.floor(diffs.length / 2)] : '-') + 'px, signFlips=' + flips + ', last15s locked=' + lastFew.length + '/15, logCounts=' + JSON.stringify(log.reduce((o, m) => { const k = m.split(' ')[0]; o[k] = (o[k] || 0) + 1; return o; }, {})));
  }

  // 短按 15 次：每次都先掃到目標再按
  let sl = 0, swTot = 0;
  for (let k = 0; k < 15; k++) {
    await scanAround(8000);
    const ts = await h.evalIso(`Math.round(performance.now())`);
    await press(); await h.sleep(300);
    if ((await h.evalIso(`window.__sdgwAim.stats()`)).active) sl++;
    const te = await h.evalIso(`Math.round(performance.now())`);
    const l2 = await h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${ts} && e.t <= ${te} && e.m.startsWith('sign')).length`);
    swTot += l2;
    await release(); await h.sleep(150);
  }
  console.log('SHORT 15 (target ensured, cone900): active=' + sl + '/15, signFlips during short holds=' + swTot);
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }