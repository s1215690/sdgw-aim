import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9273, { headless: true });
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

  await press();
  const t0 = await h.evalIso(`Math.round(performance.now())`);
  const samples = [];
  for (let s = 0; s < 60; s++) {
    await h.sleep(1000);
    const r = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { d: st.dist, a: st.active, sx: st.sx, sy: st.sy }; })()`);
    samples.push(r);
    if (s % 10 === 9 || s === 0) console.log('MINUTE', s + 1 + 's', JSON.stringify(r));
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
  const blurs = log.filter(m => m.includes('blur')).length;
  console.log('HEADLESS HOLD-60s: locked=' + lockedN + '/60 avgD=' + (ds.length ? (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(1) : '-') + ' minD=' + (ds.length ? Math.min(...ds) : '-') + ' median|Δd|=' + (diffs.length ? diffs[Math.floor(diffs.length / 2)] : -1) + 'px p90=' + (diffs.length ? diffs[Math.floor(diffs.length * 0.9)] : -1) + 'px signFlips=' + flips + ' blurDrops=' + blurs);
  console.log('LOG counts:', JSON.stringify(log.reduce((o, m) => { const k = m.split(' ')[0] + (m.startsWith('sign') ? m.slice(0, 12) : ''); o[k] = (o[k] || 0) + 1; return o; }, {})));

  // 短按 15 次
  let sl = 0;
  for (let k = 0; k < 15; k++) {
    await press(); await h.sleep(300);
    if ((await h.evalIso(`window.__sdgwAim.stats()`)).active) sl++;
    await release(); await h.sleep(150);
  }
  console.log('HEADLESS SHORT 15: active=' + sl + '/15');
  console.log('EXCEPTIONS', JSON.stringify(h.exceptions));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }