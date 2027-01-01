import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9349, { headless: true });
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
  await h.sleep(900);
  console.log(await h.evalMain(`(() => {
    const j = JSON.parse(window.__f);
    const me = j.Units.find(u => u.HasCamera);
    return JSON.stringify({
      Weapon: me.Weapon, Ws: me.Ws, nSlots: me.Slots.length,
      slots: me.Slots.map(s => Object.fromEntries(Object.entries(s).filter(([k]) => typeof s[k] !== 'object'))),
      charge: [me.ChargeLv, me.Charging, me.ChargeRec, me.ChargeTick, me.ChargeLock],
      sp: me.Sp, spMax: null, M: me.M, Form: me.Form, Attack: me.Attack,
    });
  })()`));
  // sim-data 是否已被 boost.js 截到？睇 window 有冇
  console.log('sdgw boost fetch info:', await h.evalMain(`JSON.stringify(window.__sdgwBoost || null)`));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }