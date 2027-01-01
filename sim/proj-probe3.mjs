import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9323, { headless: true });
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
  await h.sleep(1200);
  const out = await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    const cp = me.CamPos, yaw = me.CamYaw, pitch = me.CamPitch;
    const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    const r = [-fz, 0, fx];
    const ux = 0 * fz - r[2] * fy, uy = r[2] * fx - r[0] * fz, uz = r[0] * fy - 0 * fx;
    const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0].getBoundingClientRect();
    const cx = cv.left + cv.width / 2, cy = cv.top + cv.height / 2;
    const tags = [...document.querySelectorAll('div.tag.foe')].map(e => { const b = e.getBoundingClientRect(); return { txt: (e.innerText || '').trim().slice(0, 22), x: Math.round(b.left + b.width / 2), y: Math.round(b.bottom), op: +(+e.style.opacity).toFixed(2) }; });
    const us = [];
    for (const u of j.Units) {
      if (u.Team === me.Team || u.Active === false) continue;
      const a = [u.Pos.X - cp.X, u.Pos.Y - cp.Y, u.Pos.Z - cp.Z];
      const d = a[0] * fx + a[1] * fy + a[2] * fz;
      const rr = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
      const uu = a[0] * ux + a[1] * uy + a[2] * uz;
      us.push({ d: Math.round(d), angX: +(rr / d).toFixed(3), angY: +(uu / d).toFixed(3), px1000: [Math.round(cx + 1000 * rr / d), Math.round(cy - 1000 * uu / d)] });
    }
    return JSON.stringify({ cv: [Math.round(cv.width), Math.round(cv.height)], cx, cy, tags, us, meCam: { yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3) } });
  })()`);
  console.log(out);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }