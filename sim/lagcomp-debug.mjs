// 滯後補償測試：目標近距離高速橫移（Z=300，v=600 世界單位/秒 → 螢幕 ~1170px/s），
// 純 P（lagComp 0）穩態誤差應 ≈ v_screen/9 ≈ 130px；加 lagComp 110ms 應大幅減少。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
const div = () => ({ style: {}, appendChild() {}, getBoundingClientRect: () => rect(0, 0, 100, 100) });

function run({ lagCompMs, v = 600, Z = 300, secs = 10 }) {
  const W = 800, H = 480, cx = 400, cy = 240, K = H * 1.2217;
  let s = 13;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let tick = 0, now = 0, raf, yaw = 0, tgtX = 0, mxAcc = 0;
  const foe = {
    opacity: 1,
    getBoundingClientRect() {
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const af = tgtX * fx + Z * fz;
      const ar = tgtX * (-fz) + Z * fx;
      return rect(cx + (-K * ar / af) - 10, cy - 40 - 15, 20, 15);
    },
    nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: '100%' } }) },
  };
  const canvas = { clientWidth: W, clientHeight: H, offsetWidth: W, offsetHeight: H, getBoundingClientRect: () => rect(0, 0, W, H) };
  let curBridge = '';
  const env = {
    innerWidth: W, innerHeight: H,
    document: { body: div(), documentElement: { getAttribute: (k) => (k === 'data-sdgw-fr' ? curBridge : null) }, createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [foe], pointerLockElement: canvas },
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    addEventListener() {}, requestAnimationFrame(fn) { raf = fn; }, performance: { now: () => now },
    localStorage: { getItem: () => '3', setItem() {} },
    MouseEvent: class { constructor(t, i) { this.type = t; this.movementX = i.movementX; this.movementY = i.movementY; this.buttons = i.buttons; } },
    chrome: { storage: { local: { get: () => Promise.resolve({}) }, onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} } } },
    Math: Object.assign(Object.create(Math), { random: rand }),
  };
  env.window = env;
  runInNewContext(source, env);
  env.dispatchEvent = (ev) => { mxAcc += ev.movementX * (240 / (3 * 30 + 150)) / K; return true; };
  env.__sdgwAim.set({ leadMs: 0, lagCompMs, key: 'Mouse2', enabled: true, xray: true, conePx: 900 });
  env.__sdgwAim.press(true);
  const stepMs = 16.6667;
  let errSum = 0, n = 0;
  for (let f = 0; f < secs * 60; f++) {
    now += stepMs; tick++;
    tgtX = tgtX + v * stepMs / 1000;
    curBridge = JSON.stringify({ t: tick, team: 1, cam: [0, 0, 0], look: [Math.round(Math.sin(yaw) * 1000), 0, Math.round(Math.cos(yaw) * 1000)], u: [[2, 2, 1, 100, 100, tgtX, 0, Z]] });
    raf();
    yaw += mxAcc; mxAcc = 0;
    if (f > secs * 60 * 0.6) { const st = env.__sdgwAim.stats(); if (st.active) { errSum += st.dist; n++; } }
    if (f % 90 === 0) { const st = env.__sdgwAim.stats(); console.log('f', f, 'active', st.active, 'dist', st.dist, 'tgtSx', (foe.getBoundingClientRect().left + 10 - cx).toFixed(0), 'led', st.lead); }
  }
  return n ? errSum / n : -1;
}
const a = run({ lagCompMs: 0 });
const b = run({ lagCompMs: 110 });
console.log('high-speed target: mean err lagComp 0ms =', a.toFixed(1), 'px; lagComp 110ms =', b.toFixed(1), 'px');
assert.ok(b < a * 0.5, 'lagComp 應該明顯減低高速目標嘅穩態誤差（' + b.toFixed(1) + ' vs ' + a.toFixed(1) + '）');
console.log('LAGCOMP OK');
