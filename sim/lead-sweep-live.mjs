import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9385, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) {
        const out = o.apply(this, a);
        try { const j = JSON.parse(out); if (j.Hits) for (const x of j.Hits) window.__hits.push([x.attackerId, x.targetId, x.dmg, x.isHitscan ? 1 : 0, j.Tick]); } catch (e) {}
        window.__f = out; return out;
      };
    }
    window.__hits = [];
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 'ok';
  })()`);
  await h.sleep(1800);
  const myId = await h.evalMain(`(() => { const j = JSON.parse(window.__f); const u = j.Units.find(x => x.HasCamera); return JSON.stringify([u.Id, u.Machine, u.Weapon]); })()`);
  console.log('me:', myId);
  const mid = JSON.parse(myId)[0];
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  const hitsMine = () => h.evalMain(`(() => window.__hits.filter(x => x[0] === ${mid}).length)()`);
  const hitsDmg = () => h.evalMain(`(() => window.__hits.filter(x => x[0] === ${mid}).reduce((s, x) => s + x[2], 0))()`);
  const sweep = async (lead, secs) => {
    await h.evalIso(`window.__sdgwAim.set({ leadMs: ${lead}, autoFire: true, autoSwitch: false, firePx: 18, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
    await h.evalIso(`window.__sdgwAim.press(true)`);
    await h.sleep(secs * 1000);
    const n = await hitsMine(), d = await hitsDmg();
    await h.evalIso(`window.__sdgwAim.press(false)`);
    await h.sleep(400);
    console.log('lead=' + lead, 'hits=' + n, 'dmg=' + d);
    return n;
  };
  // baseline reset
  await h.evalMain(`window.__hits.length = 0`);
  const leads = [0, 100, 250, 400];
  const tot = {};
  for (const L of leads) tot[L] = 0;
  for (let round = 0; round < 2; round++) {
    for (const L of leads) {
      await h.evalMain(`window.__hits.length = 0`);
      tot[L] += await sweep(L, 12);
    }
  }
  console.log('TOTAL', JSON.stringify(tot));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }