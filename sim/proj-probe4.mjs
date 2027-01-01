import { launchInBattle } from './cdp-lib.mjs';
import fs from 'node:fs';
const h = await launchInBattle(9325, { headless: true });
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
    const cp = me.CamPos, yaw = me.CamYaw, pitch = me.CamPitch, look = me.CamLook;
    const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0].getBoundingClientRect();
    const cx = cv.left + cv.width / 2, cy = cv.top + cv.height / 2;
    const tags = [...document.querySelectorAll('div.tag.foe')].map(e => { const b = e.getBoundingClientRect(); return { txt: (e.innerText || '').trim().slice(0, 22), x: Math.round(b.left + b.width / 2), y: Math.round(b.bottom), op: +(+e.style.opacity).toFixed(2) }; });
    const us = j.Units.filter(u => u.Team !== me.Team && u.Active !== false).map(u => ({ Id: u.Id, M: u.M, pos: [Math.round(u.Pos.X), Math.round(u.Pos.Y), Math.round(u.Pos.Z)], vel: [ +u.Vel.X.toFixed(2), +u.Vel.Y.toFixed(2), +u.Vel.Z.toFixed(2) ] }));
    return JSON.stringify({ cv: [cv.left, cv.top, cv.width, cv.height], me: { pos: [Math.round(me.Pos.X), Math.round(me.Pos.Y), Math.round(me.Pos.Z)], cam: [Math.round(cp.X), Math.round(cp.Y), Math.round(cp.Z)], look: [Math.round(look.X), Math.round(look.Y), Math.round(look.Z)], yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3) }, tags, us });
  })()`);
  console.log(out);
  const shot = await h.send('Page.captureScreenshot', { format: 'png' });
  const p = 'C:/Users/s1215/AppData/Local/hermes/cache/scratch/battle-probe.png';
  fs.writeFileSync(p, Buffer.from(shot.data, 'base64'));
  console.log('SHOT', p);
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }