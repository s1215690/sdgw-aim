import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9413, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); window.__f = out; return out; };
    }
    return 'ok';
  })()`);
  await h.sleep(2500);
  const rows = [];
  let prev = null;
  for (let i = 0; i < 120 && rows.length < 12; i++) {
    await h.sleep(200);
    const s = await h.evalMain(`(() => { const j = JSON.parse(window.__f); const out = []; for (const u of j.Units) { if (u.HasCamera) continue; out.push([u.Id, u.Yaw, u.MoveDir, u.Move, u.Pos.X, u.Pos.Z]); } return JSON.stringify(out.slice(0, 4)); })()`);
    const cur = JSON.parse(s);
    if (prev) for (const c of cur) { const p = prev.find(x => x[0] === c[0]); if (!p) continue; const dx = c[4] - p[4], dz = c[5] - p[5], sp = Math.hypot(dx, dz) / 0.2; if (sp > 30) rows.push([c[0], c[1], c[2], c[3], dx / 0.2, dz / 0.2]); }
    prev = cur;
  }
  console.log('units sample:', JSON.stringify(await h.evalMain(`(() => { const j = JSON.parse(window.__f); return j.Units.map(u => ({ id: u.Id, cam: !!u.HasCamera, yaw: +u.Yaw.toFixed(2), move: u.Move, dir: u.MoveDir, px: Math.round(u.Pos.X), pz: Math.round(u.Pos.Z) })); })()`)).slice(0, 600));
  console.log('id\tyaw\tyawDeg\tMoveDir\tMove\tvelX\tvelZ\tspeed\tvelAngleDeg\tsinYaw\tcosYaw');
  for (const r of rows) {
    const yaw = r[1], sp = Math.hypot(r[4], r[5]);
    const va = Math.atan2(r[4], r[5]) * 180 / Math.PI;
    console.log([r[0], yaw.toFixed(3), (yaw * 180 / Math.PI).toFixed(0), r[2], r[3], r[4].toFixed(0), r[5].toFixed(0), sp.toFixed(0), va.toFixed(0), Math.sin(yaw).toFixed(2), Math.cos(yaw).toFixed(2)].join('\t'));
  }
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }