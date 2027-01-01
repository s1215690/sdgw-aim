import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9319, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\\/sim\\.js/.test(n));
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const orig = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = orig.apply(this, a); window.__f = out; return out; };
    }
    window.__names = {};
    const sdUrl = performance.getEntriesByType('resource').map(e => e.name).find(n => /sim-data\\.json/.test(n));
    const sd = await (await fetch(sdUrl)).json();
    for (const m of sd.SimConfig.original.machines) window.__names[m.id] = m.name;
    return 1;
  })()`);
  await h.sleep(1200);
  const out = await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    if (!me) return 'no me';
    const cp = me.CamPos, yaw = me.CamYaw, pitch = me.CamPitch;
    const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    // right = cross(fwd, up=(0,1,0)) = (-fz, 0, fx)?? 用標準 cross(f, up)
    const rx = fy * 0 - fz * 1, ry = fz * 0 - fx * 0, rz = fx * 1 - fy * 0;
    const rl = Math.hypot(rx, ry, rz) || 1;
    const r = [rx / rl, ry / rl, rz / rl];
    // upCam = cross(right, fwd)
    const ux = r[1] * fz - r[2] * fy, uy = r[2] * fx - r[0] * fz, uz = r[0] * fy - r[1] * fx;
    const tags = [...document.querySelectorAll('div.tag')].map(e => ({ txt: (e.innerText || '').trim(), left: parseFloat(e.style.left), top: parseFloat(e.style.top), op: e.style.opacity }));
    const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0];
    const cvr = cv.getBoundingClientRect();
    const rows = [];
    for (const u of j.Units) {
      if (u.Team === me.Team) continue;
      const name = window.__names[u.M] || '?';
      const t = tags.find(x => x.txt.replace(/^[A-Za-z]/, '') === name || x.txt === name || x.txt.includes(name));
      const a = [u.Pos.X - cp.X, u.Pos.Y - cp.Y, u.Pos.Z - cp.Z];
      const d = a[0] * fx + a[1] * fy + a[2] * fz;
      const rr = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
      const uu = a[0] * ux + a[1] * uy + a[2] * uz;
      rows.push({ name, tag: t || null, d: Math.round(d), r: Math.round(rr), u: Math.round(uu), ratioX: d ? +(rr / d).toFixed(3) : null, ratioY: d ? +(uu / d).toFixed(3) : null, cv: [Math.round(cvr.left), Math.round(cvr.top), Math.round(cvr.width), Math.round(cvr.height)] });
    }
    return JSON.stringify(rows);
  })()`);
  console.log(out);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }