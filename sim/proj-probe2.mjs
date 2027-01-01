import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9321, { headless: true });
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
  console.log(await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    const cp = me.CamPos, yaw = me.CamYaw, pitch = me.CamPitch;
    const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    const r = [-fz, 0, fx];
    const ux = 0 * fz - r[2] * fy, uy = r[2] * fx - r[0] * fz, uz = r[0] * fy - 0 * fx;
    const tags = [...document.querySelectorAll('div.tag')].map(e => ({ txt: (e.innerText || '').trim().slice(0, 30), left: +parseFloat(e.style.left).toFixed(0), top: +parseFloat(e.style.top).toFixed(0), foe: e.classList.contains('foe'), op: +(+e.style.opacity).toFixed(2) }));
    const K = 1000;
    const proj = [];
    for (const u of j.Units) {
      if (u.Team === me.Team) continue;
      const a = [u.Pos.X - cp.X, u.Pos.Y - cp.Y, u.Pos.Z - cp.Z];
      const d = a[0] * fx + a[1] * fy + a[2] * fz;
      const rr = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
      const uu = a[0] * ux + a[1] * uy + a[2] * uz;
      proj.push({ d: Math.round(d), sxK: Math.round(631 + K * rr / d), syK: Math.round(354 - K * uu / d) });
    }
    return JSON.stringify({ tags, proj });
  })()`));
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }