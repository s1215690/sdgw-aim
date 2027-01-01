// 預判提前量測試：用合成世界（固定投影模型）餵 data-sdgw-fr bridge，
// 驗證 content.js 嘅 lead 方向／量值（目標橫移 300 世界單位/秒，距離 1000，canvas 800×480）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
const div = () => ({ style: {}, appendChild() {}, getBoundingClientRect: () => rect(0, 0, 100, 100) });

function run({ leadMs, v = 300, secs = 12 }) {
  const W = 800, H = 480, cx = 400, cy = 240, K = H * 1.2217;
  let s = 11;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let tick = 0, now = 0, raf;
  let yaw = 0;              // 相機水平角（+ = 轉右）
  let tgtX = 100;           // 目標世界 X（Z=1000 固定）
  let mxAcc = 0;
  const foe = {
    opacity: 1,
    getBoundingClientRect() {
      // 投影：s_x = -K*(a·r)/(a·f)，f=(sin y,0,cos y)、r=(-cos y,0,sin y)
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const ax = tgtX, az = 1000;
      const af = ax * fx + az * fz;
      const ar = ax * (-fz) + az * fx;
      const sx = -K * ar / af;
      const sy = 0;
      return rect(cx + sx - 10, cy + sy - 40 - 15, 20, 15);
    },
    nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: '100%' } }) },
  };
  const canvas = { clientWidth: W, clientHeight: H, offsetWidth: W, offsetHeight: H, getBoundingClientRect: () => rect(0, 0, W, H) };
  let curBridge = '';
  const docEl = { getAttribute: (k) => (k === 'data-sdgw-fr' ? curBridge : null) };
  const env = {
    innerWidth: W, innerHeight: H,
    document: { body: div(), documentElement: docEl, createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [foe], pointerLockElement: canvas },
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    addEventListener() {},
    requestAnimationFrame(fn) { raf = fn; },
    performance: { now: () => now },
    localStorage: { getItem: () => '3', setItem() {} },
    MouseEvent: class { constructor(t, i) { this.type = t; this.movementX = i.movementX; this.movementY = i.movementY; this.buttons = i.buttons; } },
    chrome: { storage: { local: { get: () => Promise.resolve({}) }, onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} } } },
    Math: Object.assign(Object.create(Math), { random: rand }),
  };
  env.window = env;
  runInNewContext(source, env);
  env.dispatchEvent = (ev) => { mxAcc += ev.movementX * (240 / (3 * 30 + 150)) * (240 / (3 * 30 + 150)) / (240 / (3 * 30 + 150)); return true; };
  // 上面簡化：content 派 stepX/scale，game 乘以 scale → stepX px；相機 yaw 每 px ≈ 1/K
  env.dispatchEvent = (ev) => { mxAcc += ev.movementX * (240 / (3 * 30 + 150)) / K; return true; };
  env.__sdgwAim.set({ leadMs, key: 'Mouse2', enabled: true, xray: true, conePx: 900 });
  env.__sdgwAim.press(true);
  const stepMs = 16.6667;
  let errSum = 0, n = 0, lastTargetOff = 0, leadSeen = 0;
  for (let f = 0; f < secs * 60; f++) {
    now += stepMs; tick++;
    tgtX = 100 + v * (f * stepMs / 1000);
    curBridge = JSON.stringify({ t: tick, team: 1, cam: [0, 0, 0], look: [Math.round(Math.sin(yaw) * 1000), 0, Math.round(Math.cos(yaw) * 1000)], u: [[2, 2, 1, 100, 100, tgtX, 0, 1000]] });
    raf();
    yaw += mxAcc; mxAcc = 0;
    if (f > secs * 60 * 0.7) {   // 後 30% 量測
      const st = env.__sdgwAim.stats();
      const sx = 1; // 誤差：lead 後嘅殘差 = dist（content 用 best + lead - 中心）
      if (st.active) { errSum += st.dist; n++; lastTargetOff = foe.getBoundingClientRect().left + 10 - cx; leadSeen += st.lead; }
    }
  }
  return { meanDist: n ? errSum / n : -1, targetOff: lastTargetOff, meanLead: n ? leadSeen / n : 0, n };
}

const a = run({ leadMs: 0 });
console.log('lead 0ms  :', JSON.stringify(a));
assert.ok(Math.abs(a.targetOff) < 25, 'lead 0：準星應該瞄住目標（偏移 ' + a.targetOff.toFixed(1) + 'px）');
const b = run({ leadMs: 300 });
console.log('lead 300ms:', JSON.stringify(b));
// 目標越行越遠 → 角度速度細，lead 只有幾個 px；重點係「準星超前」（targetOff < 0）而同 lead 一致
assert.ok(b.targetOff < -1.2 && b.targetOff > -30, 'lead 300：準星應該喺目標前面（實際 ' + b.targetOff.toFixed(1) + 'px）');
assert.ok(b.meanLead > 3, 'lead 應該輸出 >3px（實際 ' + b.meanLead.toFixed(1) + '）');
console.log('LEAD OK');
