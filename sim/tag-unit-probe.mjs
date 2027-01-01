import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9317, { headless: true });
try {
  console.log('tags:', await h.evalMain(`JSON.stringify([...document.querySelectorAll('div.tag.foe')].slice(0,3).map(e => ({ html: e.outerHTML.slice(0, 400), text: (e.innerText||'').slice(0, 40) })))`));
  // patch 捕捉 frame，睇 unit Vel/Pos/Id 同自己 Cam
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
  console.log('units sample:', await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    const t = j.Units.find(u => u.Team !== me.Team && u.Active !== false);
    const pick = u => ({ Id: u.Id, Team: u.Team, M: u.M, Hp: u.Hp, Pos: u.Pos, Vel: u.Vel, Yaw: u.Yaw, PosT: typeof u.Pos, VelT: typeof u.Vel });
    return JSON.stringify({ me: pick(me), foe: t ? pick(t) : null, n: j.Units.length, nUnits: j.Units.filter(u=>u.Active!==false).length });
  })()`));
  // 隔 400ms 再拎 same Id 嘅 Pos 差
  const p1 = await h.evalMain(`(() => { const j = JSON.parse(window.__f); const t = j.Units.find(u => u.Team !== j.Units.find(x=>x.HasCamera).Team && u.Active !== false); return JSON.stringify({ Id: t.Id, Pos: t.Pos, Vel: t.Vel }); })()`);
  await h.sleep(400);
  const p2 = await h.evalMain(`(() => { const a = JSON.parse(${JSON.stringify(p1)}); const j = JSON.parse(window.__f); const t = j.Units.find(u => u.Id === a.Id); return JSON.stringify({ Id: t.Id, Pos: t.Pos, Vel: t.Vel, tick: j.Tick }); })()`);
  console.log('p1:', p1.slice(0, 300)); console.log('p2:', p2.slice(0, 300));
} finally { h.ws.close(); h.chrome.kill(); process.exit(0); }