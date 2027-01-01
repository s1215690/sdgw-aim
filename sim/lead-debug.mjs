import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
const div = () => ({ style: {}, appendChild() {}, getBoundingClientRect: () => rect(0, 0, 100, 100) });
let s = 7;
const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
let camX = 0, camY = 0, goalX = 0, goalY = 0, now = 0, tick;
const foe = { opacity: 1, dx: 180, dy: -120, getBoundingClientRect() { return rect(390 + (this.dx - camX), 185 + (this.dy + camY), 20, 15); }, nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: '80%' } }) } };
const canvas = { clientWidth: 800, clientHeight: 480, offsetWidth: 800, offsetHeight: 480, getBoundingClientRect: () => rect(0, 0, 800, 480) };
const env = {
  innerWidth: 800, innerHeight: 480,
  document: { body: div(), createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [foe], pointerLockElement: canvas },
  getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
  addEventListener() {}, requestAnimationFrame(fn) { tick = fn; },
  performance: { now: () => now }, localStorage: { getItem: () => '3', setItem() {} },
  MouseEvent: class { constructor(t, i) { this.type = t; this.movementX = i.movementX; this.movementY = i.movementY; this.buttons = i.buttons; } },
  chrome: { storage: { local: { get: (k, cb) => cb ? cb({}) : Promise.resolve({}) }, onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} } } },
  Math: Object.assign(Object.create(Math), { random: rand }),
};
env.window = env;
runInNewContext(source, env);
env.__sdgwAim.press(true);
let mxAcc = 0, myAcc = 0;
const scale = 240 / (3 * 30 + 150);
env.dispatchEvent = (ev) => { mxAcc += ev.movementX * scale; myAcc -= ev.movementY * scale; return true; };
const stepMs = 16.6667;
for (let f = 0; f < 60 * 40; f++) {
  now += stepMs;
  tick();
  goalX += mxAcc; goalY += myAcc; mxAcc = myAcc = 0;
  camX += (goalX - camX) * 0.12; camY += (goalY - camY) * 0.12;
  if (f % 60 === 0 && f < 60 * 20) {
    const st = env.__sdgwAim.stats();
    const rr = foe.getBoundingClientRect(); const by = rr.bottom + 40, bx = rr.left + rr.width / 2;
    console.log('t=' + (f / 60).toFixed(0) + ' ex=' + (bx - 400).toFixed(1) + ' ey=' + (by - 240).toFixed(1), 'v=' + st.vx + ',' + st.vy, 'lead=' + st.lead, 'dist=' + st.dist);
  }
}