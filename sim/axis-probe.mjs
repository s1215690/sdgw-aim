import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9279, { headless: true });
try {
  await h.sleep(1000);
  await h.evalMain(`(() => {
    const wide = [...document.querySelectorAll('canvas')].filter(c => c.clientWidth > 500);
    window.__lockCanvas = wide[0];
    Object.defineProperty(document, 'pointerLockElement', { get: () => window.__lockCanvas, configurable: true });
    document.dispatchEvent(new Event('pointerlockchange'));
    window.dispatchEvent(new Event('pointerlockchange'));
  })()`);
  const box = await h.evalMain(`(() => { const b = window.__lockCanvas.getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; })()`);
  await h.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await h.sleep(500);
  const probe = async (mx, my) => h.evalMain(`(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const tags = () => { const a = [...document.querySelectorAll('div.tag.foe')].map(t => { const r = t.getBoundingClientRect(); return r.top; }).filter(v => Number.isFinite(v)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
    await sleep(200);
    const b = tags();
    for (let i = 0; i < 12; i++) { window.dispatchEvent(new MouseEvent('mousemove', { movementX: ${mx}, movementY: ${my}, bubbles: true })); await sleep(16); }
    await sleep(250);
    const a = tags();
    return { before: b && +b.toFixed(1), after: a && +a.toFixed(1) };
  })()`);
  console.log('movementX +50:', JSON.stringify(await probe(50, 0)));
  console.log('movementX -50:', JSON.stringify(await probe(-50, 0)));
  console.log('movementY +50:', JSON.stringify(await probe(0, 50)));
  console.log('movementY -50:', JSON.stringify(await probe(0, -50)));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }