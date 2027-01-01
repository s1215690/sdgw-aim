import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9391, { headless: true });
try {
  await h.evalMain(`(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('simpkg/sim.js') >= 0);
    const mod = await import(urls[0]);
    window.__trace = []; window.__pt = 0; window.__pw = -1; window.__pb = [];
    function hook(out) {
      try {
        const j = JSON.parse(out);
        const me = (j.Units || []).find(u => u.HasCamera);
        if (!me) return;
        const sl = me.Slots || [];
        const b = sl.map(s => (s && s.Bullets) | 0);
        const cool = sl.map(s => (s && s.Cool) | 0);
        let shot = false;
        for (let i = 0; i < b.length; i++) if (window.__pb[i] !== undefined && b[i] < window.__pb[i]) shot = true;
        if (shot || me.Weapon !== window.__pw) window.__trace.push([j.Tick, me.Weapon, b.join('/'), cool.join('/'), me.Attack || '']);
        window.__pw = me.Weapon; window.__pb = b;
      } catch (e) {}
    }
    for (const C of [mod.WebSim, mod.WebMatch]) {
      const o = C.prototype.frame;
      C.prototype.frame = function (...a) { const out = o.apply(this, a); if (typeof out === 'string') hook(out); return out; };
    }
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
    return 'ok';
  })()`);
  await h.sleep(2500);
  await h.evalMain(`(() => { for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'Digit2', bubbles: true })); })()`);
  await h.sleep(300);
  const rp = process.env.RAPID !== '0';
  const gate = process.env.GATE === '1';
  await h.evalIso(`window.__sdgwAim.set({ enabled: true, autoFire: true, autoSwitch: true, rapidSwap: ${rp}, rapidCd: 80, firePx: 18, key: 'Mouse2', conePx: 900, autoLead: true, leadBias: 0, aimHitGate: ${gate} })`);
  await h.evalIso(`window.__sdgwAim.press(true)`);
  let tries = 0;
  while (tries++ < 40) { await h.sleep(500); const s = await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`); if (s.indexOf('"active":true') >= 0) break; }
  await h.evalMain(`window.__trace = []; window.__pt = 0`);
  await h.sleep(9000);
  const tr = await h.evalMain(`JSON.stringify(window.__trace.slice(0, 60))`);
  console.log('trace:', tr);
  console.log('stats:', await h.evalIso(`JSON.stringify(window.__sdgwAim.stats())`));
  await h.evalIso(`window.__sdgwAim.press(false)`);
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }