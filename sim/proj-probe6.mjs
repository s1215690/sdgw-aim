import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9329, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /simpkg\/sim\.js/.test(n));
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
    const cp = me.CamPos, lk = typeof me.CamLook === 'string' ? JSON.parse(me.CamLook) : me.CamLook;
    let f = [lk.X - cp.X, lk.Y - cp.Y, lk.Z - cp.Z]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let r = [-f[2], 0, f[0]]; const rl = Math.hypot(...r); r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0].getBoundingClientRect();
    const cx = cv.left + cv.width / 2, cy = cv.top + cv.height / 2;
    const tags = [...document.querySelectorAll('div.tag.foe')].map(e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2 - cx), y: Math.round(b.bottom + 40 - cy), op: +(+e.style.opacity).toFixed(2) }; }).filter(t => t.op >= 0.12);
    const us = j.Units.filter(u2 => u2.Team !== me.Team && u2.Active !== false).map(u2 => {
      const a = [u2.Pos.X - cp.X, u2.Pos.Y - cp.Y, u2.Pos.Z - cp.Z];
      const af = a[0] * f[0] + a[1] * f[1] + a[2] * f[2];
      const ar = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
      const au = a[0] * u[0] + a[1] * u[1] + a[2] * u[2];
      return { id: u2.Id, per1000x: Math.round(1000 * ar / af), per1000y: Math.round(1000 * (-au / af)) };
    });
    return JSON.stringify({ tags, us, f: f.map(v => +v.toFixed(3)) });
  })()`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }
