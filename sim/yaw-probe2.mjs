import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9417, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; window.__me = this.me; return out; };
    }
    return 'ok';
  })()`);
  await h.sleep(2500);
  console.log('sim.me =', await h.evalMain(`window.__me`));
  const rows = [];
  let prev = null;
  for (let i = 0; i < 150 && rows.length < 14; i++) {
    await h.sleep(200);
    const cur = JSON.parse(await h.evalMain(`(() => { const j = JSON.parse(window.__f); return JSON.stringify(j.Units.map(u => [u.Id, u.Yaw, u.MoveDir || '', u.Move || '', u.Pos.X, u.Pos.Z])); })()`));
    if (prev) for (const c of cur) {
      const p = prev.find(x => x[0] === c[0]);
      if (!p) continue;
      const dx = c[4] - p[4], dz = c[5] - p[5], sp = Math.hypot(dx, dz) / 0.2;
      if (sp < 60) continue;
      const va = Math.atan2(dx, dz);
      let d = va - c[1];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      rows.push([c[0], (c[1] * 180 / Math.PI).toFixed(0), c[2], c[3], (va * 180 / Math.PI).toFixed(0), (d * 180 / Math.PI).toFixed(0), sp.toFixed(0)]);
    }
    prev = cur;
  }
  console.log('id\tyawDeg\tMoveDir\tMove\tvelDeg\tvel-yaw\tspeed');
  for (const r of rows) console.log(r.join('\t'));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }