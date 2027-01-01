import { launchInBattle } from './cdp-lib.mjs';
import fs from 'node:fs';
const h = await launchInBattle(9335, { headless: true });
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
  await h.sleep(800);
  const samples = [];
  for (let i = 0; i < 30; i++) {
    await h.sleep(250);
    const s = await h.evalMain(`(() => {
      if (!window.__f) return null;
      let j; try { j = JSON.parse(window.__f); } catch (e) { return null; }
      const me = j.Units.find(u => u.HasCamera);
      if (!me) return null;
      const cv = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500)[0].getBoundingClientRect();
      const hpOf = e => { const g = e.nextElementSibling; if (!g || !String(g.className).includes('gauge')) return null; const b = g.querySelector('b'); return b ? parseFloat(b.style.width) : null; };
      const tags = [...document.querySelectorAll('div.tag.foe')].map(e => { const b = e.getBoundingClientRect(); return { x: +(b.left + b.width / 2).toFixed(1), y: +(b.bottom + 40).toFixed(1), hp: hpOf(e), op: +(+e.style.opacity).toFixed(2) }; });
      const us = j.Units.filter(u => u.Active !== false).map(u => ({ id: u.Id, team: u.Team, machine: u.M, hp: +((u.Hp / (u.HpMax || 1)) * 100).toFixed(2), pos: [u.Pos.X, u.Pos.Y, u.Pos.Z], vel: [u.Vel.X, u.Vel.Y, u.Vel.Z], dead: !!u.Dead }));
      const cam = me.CamPos; const lk = typeof me.CamLook === 'string' ? JSON.parse(me.CamLook) : me.CamLook;
      return JSON.stringify({ tick: j.Tick, cv: [cv.left, cv.top, cv.width, cv.height], myTeam: me.Team, cam: [cam.X, cam.Y, cam.Z], look: lk ? [lk.X, lk.Y, lk.Z] : null, tags, units: us });
    })()`);
    if (s) samples.push(JSON.parse(s));
  }
  fs.writeFileSync('C:/Users/s1215/AppData/Local/hermes/cache/scratch/frames.json', JSON.stringify(samples));
  console.log('captured', samples.length, 'frames; sample0 tags', samples[0]?.tags.length, 'units', samples[0]?.units.length);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }