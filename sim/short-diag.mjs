import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9265);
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
  await h.sleep(500);
  const press = () => h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  const release = () => h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });

  // 1) 10 次短按，同時記錄當刻 scan() 狀態（幾多個 onScreen tag、最近幾遠、opacity）
  console.log('--- SHORT DIAG (cone500, xray on) ---');
  for (let k = 0; k < 10; k++) {
    await h.send('Target.activateTarget', { targetId: h.tId });
    await press();
    await h.sleep(120);
    const r1 = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); const sc = window.__sdgwAim.scan(); const on = sc.filter(p=>p.onScreen); const d = on.map(p=>Math.round(Math.hypot(p.x-innerWidth/2,p.y-innerHeight/2))); return { a: st.active, d: st.dist, onCnt: on.length, onDs: d.sort((a,b)=>a-b).slice(0,4), totalTags: sc.length, ops: sc.map(p=>+p.op.toFixed(2)).slice(0,5) }; })()`);
    await h.sleep(200);
    const st2 = await h.evalIso(`window.__sdgwAim.stats()`);
    console.log('short', k, JSON.stringify(r1), 'after320ms active=' + st2.active + ' d=' + st2.dist);
    await release();
    await h.sleep(120);
  }

  // 2) 12 秒長按，每 200ms 記：active + 當刻最近 onScreen tag 距離（判斷係冇目標定係甩鎖）
  console.log('--- LONG DIAG ---');
  await h.send('Target.activateTarget', { targetId: h.tId });
  await press();
  const t0 = await h.evalIso(`Math.round(performance.now())`);
  for (let i = 0; i < 60; i++) {
    await h.sleep(200);
    const r = await h.evalIso(`(() => { const st = window.__sdgwAim.stats(); const sc = window.__sdgwAim.scan(); const on = sc.filter(p=>p.onScreen); const ds = on.map(p=>Math.round(Math.hypot(p.x-innerWidth/2,p.y-innerHeight/2))).sort((a,b)=>a-b); return { a: st.active ? 1 : 0, sd: st.dist, nd: ds[0] ?? -1, n: ds.length }; })()`);
    if (i % 2 === 0 || !r.a) process.stdout.write(`${(i * 0.2).toFixed(1)}s:[act=${r.a},sd=${r.sd},nd=${r.nd},n=${r.n}] `);
  }
  console.log('');
  const t1 = await h.evalIso(`Math.round(performance.now())`);
  console.log('LOG:', JSON.stringify(await h.evalIso(`window.__sdgwAim.log().filter(e => e.t >= ${t0} && e.t <= ${t1}).map(e => e.t - ${t0} + 'ms ' + e.m)`)));
  await release();
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }