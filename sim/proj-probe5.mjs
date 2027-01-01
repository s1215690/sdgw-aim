import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9327, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const orig = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = orig.apply(this, a); window.__f = out; return out; };
    }
    return 1;
  })()`);
  await h.sleep(1000);
  console.log(await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    const cp = me.CamPos, lk = me.CamLook;
    let f = [lk.X - cp.X, lk.Y - cp.Y, lk.Z - cp.Z]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let r = [-f[2], 0, f[0]]; const rl = Math.hypot(...r); r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0].getBoundingClientRect();
    const cx = cv.left + cv.width / 2, cy = cv.top + cv.height / 2;
    const hpOf = e => { const g = e.nextElementSibling; if (!g || !String(g.className).includes('gauge')) return null; const b = g.querySelector('b'); return b ? parseFloat(b.style.width) : null; };
    const tags = [...document.querySelectorAll('div.tag.foe')].map(e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.bottom + 40, op: +(+e.style.opacity).toFixed(2), hp: hpOf(e) }; }).filter(t => t.op >= 0.12);
    const rows = [];
    for (const uu of j.Units) {
      if (uu.Team === me.Team || uu.Active === false) continue;
      const hp = uu.HpMax ? uu.Hp / uu.HpMax * 100 : null;
      const m = tags.find(t => t.hp != null && hp != null && Math.abs(t.hp - hp) < 2);
      if (!m) { rows.push({ id: uu.Id, hp: hp && +hp.toFixed(1), match: null }); continue; }
      const a = [uu.Pos.X - cp.X, uu.Pos.Y - cp.Y, uu.Pos.Z - cp.Z];
      const af = a[0] * f[0] + a[1] * f[1] + a[2] * f[2];
      const ar = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
      const au = a[0] * u[0] + a[1] * u[1] + a[2] * u[2];
      rows.push({ id: uu.Id, hp: +hp.toFixed(1), dx: Math.round(m.x - cx), dy: Math.round(m.y - cy), af: Math.round(af), ar: Math.round(ar), au: Math.round(au), qx: ar ? +( (m.x - cx) * af / ar ).toFixed(0) : null, qy: au ? +((m.y - cy) * af / au).toFixed(0) : null, vel: [ +uu.Vel.X.toFixed(2), +uu.Vel.Y.toFixed(2), +uu.Vel.Z.toFixed(2) ] });
    }
    return JSON.stringify(rows);
  })()`));
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }