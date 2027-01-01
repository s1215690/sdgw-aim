import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9341, { headless: true });
try {
  await h.sleep(800);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  await h.evalIso(`window.__sdgwAim.set({ leadMs: 250, key: 'Mouse2', enabled: true, xray: true, conePx: 900 })`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 });
  await h.sleep(300);
  // 按右鍵自瞄（hold）＋左鍵開火（hold）
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 3, clickCount: 1 });
  // 搵敵人 HP 總和
  const hpSum = () => h.evalMain(`(() => { let s = 0, n = 0; for (const t of document.querySelectorAll('div.tag.foe')) { const g = t.nextElementSibling; if (!g) continue; const b = g.querySelector('b'); if (!b) continue; const v = parseFloat(b.style.width); if (Number.isFinite(v)) { s += v; n++; } } return [s, n]; })()`);
  const stat = () => h.evalIso(`(() => { const st = window.__sdgwAim.stats(); return { a: st.active, d: st.dist, ld: st.lead }; })()`);
  const samplePhase = async (label, ms, dash) => {
    const t0 = Date.now(); let ds = [], ld = 0, n = 0, act = 0;
    let nextDash = 0;
    while (Date.now() - t0 < ms) {
      if (dash && Date.now() > nextDash) {
        const code = (Math.round((Date.now() - t0) / 300) % 2) ? 'KeyE' : 'KeyQ';
        await h.send('Input.dispatchKeyEvent', { type: 'keyDown', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
        await h.sleep(60);
        await h.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code === 'KeyE' ? 'e' : 'q', code, windowsVirtualKeyCode: code === 'KeyE' ? 69 : 81, nativeVirtualKeyCode: code === 'KeyE' ? 69 : 81 });
        nextDash = Date.now() + 250;
      }
      const st = await stat();
      if (st.a) { act++; ds.push(st.d); ld += st.ld || 0; }
      n++;
      await h.sleep(120);
    }
    ds.sort((a, b) => a - b);
    console.log(label, 'samples', n, 'active', act, 'medianDist', ds.length ? ds[Math.floor(ds.length / 2)] : -1, 'p90', ds.length ? ds[Math.floor(ds.length * 0.9)] : -1, 'meanLead', act ? (ld / act).toFixed(0) : 0);
  };
  for (let r = 0; r < 3; r++) {
    const [s0, n0] = await hpSum();
    await samplePhase('STILL#' + r, 2500, false);
    const [s1] = await hpSum();
    await samplePhase('DASH #' + r, 2500, true);
    const [s2] = await hpSum();
    console.log('  hpSum', s0.toFixed(0), '->', s1.toFixed(0), '->', s2.toFixed(0), ' (Δstill', (s0 - s1).toFixed(0), 'Δdash', (s1 - s2).toFixed(0), ') tags', n0);
  }
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 2, clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }