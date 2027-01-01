import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9261);
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ key: 'Mouse2', conePx: 500, enabled: true, strength: 1, xray: true })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(600);

  const nowMs = () => h.evalIso(`Math.round(performance.now())`);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  // 1) 60 秒長按：每秒採樣一次 dist/locked/sx/sy；震動用相鄰兩次鎖定樣本之間 dist 變化與 tag 位置變化評估
  await h.send('Target.activateTarget', { targetId: h.tId });
  await press();
  const t0 = await nowMs();
  const samples = [];
  for (let s = 0; s < 60; s++) {
    await h.sleep(1000);
    const r = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { d: st.dist, a: st.active, sx: st.sx, sy: st.sy, disp: st.dispatched }; })()`);
    samples.push(r);
    if (s % 10 === 9 || s === 0) console.log('MINUTE', s + 1 + 's', JSON.stringify(r));
  }
  const t1 = await nowMs();
  const log = await h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${t0} && e.t <= ${t1}).map(e => e.m)`);
  await release();
  const lockedCount = samples.filter(x => x.a).length;
  const lockedDs = samples.filter(x => x.a).map(x => x.d);
  // 抖動指標：locked 狀態下相鄰 1s 樣本誤差差異中位數與 90 分位（排除失鎖切換）
  const diffs = [];
  for (let i = 1; i < samples.length; i++) if (samples[i].a && samples[i - 1].a) diffs.push(Math.abs(samples[i].d - samples[i - 1].d));
  diffs.sort((a, b) => a - b);
  const med = diffs.length ? diffs[Math.floor(diffs.length / 2)] : -1;
  const p90 = diffs.length ? diffs[Math.floor(diffs.length * 0.9)] : -1;
  console.log('HOLD-60s SUMMARY: lockedSamples=' + lockedCount + '/60, avgLockedD=' + (lockedDs.length ? (lockedDs.reduce((a, b) => a + b, 0) / lockedDs.length).toFixed(1) : '-'), 'minLockedD=' + (lockedDs.length ? Math.min(...lockedDs) : '-'), 'median|Δd| per sec=' + med + 'px, p90=' + p90 + 'px');
  console.log('HOLD-60s LOG (' + log.length + ' entries):', JSON.stringify(log.slice(0, 40)));

  // 2) 短按 10 次
  let sl = 0, swTotal = 0;
  for (let k = 0; k < 10; k++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press();
    const ts = await nowMs();
    await h.sleep(400);
    const st = await h.evalIso(`window.__sdgwAim.stats()`);
    if (st.active) sl++;
    const te = await nowMs();
    const l2 = await h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${ts} && e.t <= ${te} && e.m.startsWith('sign')).length`);
    swTotal += l2;
    await release();
    await h.sleep(200);
  }
  console.log('SHORT 10: active=' + sl + '/10, sign flips during holds=' + swTotal);
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }