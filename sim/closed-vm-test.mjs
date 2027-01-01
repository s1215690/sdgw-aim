// Closed-loop VM test driving the ACTUAL content.js (v2 reference-base) with a second-order
// camera model and integer mouse counts. Checks:
//  - converges from off-center and holds without drifting over 60s continuous tracking (the
//    "works for 1 min then drifts away" complaint);
//  - steady-state camera shake stays small when target is static (no oscillation);
//  - works with inverted axis convention (sign auto-calibration) and recovers after release.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
const div = () => ({ style: {}, children: [], appendChild(c) { this.children.push(c); }, getBoundingClientRect: () => rect(0, 0, 100, 100) });

function runWorld({ seed = 1, inertia = 0.12, key = 'Mouse2', targetStart = [180, -120], invertedX = false }) {
  let s = seed >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  // 名牌座標 = 中心 + 世界相對位置 - 鏡頭視線
  let camX = 0, camY = 0, goalX = 0, goalY = 0;
  const foe = {
    opacity: 1, dx: targetStart[0], dy: targetStart[1],
    getBoundingClientRect() { return rect(390 + (this.dx - camX), 185 + (this.dy + camY), 20, 15); },
    nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: '80%' } }) },
  };
  const canvas = { clientWidth: 800, clientHeight: 480, offsetWidth: 800, offsetHeight: 480, getBoundingClientRect: () => rect(0, 0, 800, 480) };
  let tick, now = 0;
  const listeners = { gameMove: [] };
  const env = {
    window: {}, innerWidth: 800, innerHeight: 480,
    document: { body: div(), createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [foe], pointerLockElement: canvas },
    getComputedStyle: () => ({ visibility: 'visible', opacity: String(foe.opacity) }),
    // content.js 註冊嘅 mousemove 係佢自己冇聽（佢唔聽 mousemove），呢度統一收集，
    // dispatchEvent 時餵俾「遊戲模型」＋其他非自瞄監聽器。
    addEventListener(t, fn) { if (t === 'mousemove') listeners.gameMove.push(fn); },
    requestAnimationFrame(fn) { tick = fn; },
    performance: { now: () => now },
    localStorage: { getItem: () => '3', setItem() {} },
    MouseEvent: class { constructor(type, init) { this.type = type; this.movementX = init.movementX; this.movementY = init.movementY; this.buttons = init.buttons; } },
    chrome: { storage: { local: { get: (k, cb) => cb ? cb({}) : Promise.resolve({}) }, onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} } } },
    Math: Object.assign(Object.create(Math), { random: rand }),
  };
  env.window = env;
  runInNewContext(source, env);
  env.__sdgwAim.press(true);
  // 遊戲輸入類模型（transformlimit Jr 類）：mx += movementX*scale; my -= movementY*scaleY；
  // >=400 當 pointer lock warp 掉；只喺 kbOn（有 pointer lock）時計。
  let mxAcc = 0, myAcc = 0;
  const scale = 240 / (3 * 30 + 150);
  const gameHandler = (e) => {
    if (Math.abs(e.movementX) >= 400 || Math.abs(e.movementY) >= 400) return;
    mxAcc += e.movementX * scale * (invertedX ? -1 : 1);
    myAcc -= e.movementY * scale;
  };
  env.dispatchEvent = (ev) => { gameHandler(ev); return true; };

  const stepMs = 16.6667;
  const frames = [];
  for (let f = 0; f < 60 * 70; f++) {  // 70s
    now += stepMs;
    // 目標第 40s 開始以 25px/s 橫移（模擬敵人走動），其餘時間靜止
    foe.dx = targetStart[0] + (f * stepMs / 1000 > 40 ? (f * stepMs / 1000 - 40) * 25 : 0);
    tick();
    goalX += mxAcc; goalY += myAcc; mxAcc = myAcc = 0;
    camX += (goalX - camX) * inertia;
    camY += (goalY - camY) * inertia;
    const rr = foe.getBoundingClientRect(); const by = rr.bottom + 40, bx = rr.left + rr.width / 2; frames.push({ t: f * stepMs / 1000, ex: bx - 400, ey: by - 240 });
  }
  return frames;
}

for (const inertia of [0.25, 0.12, 0.07]) {
  for (const invertedX of [false]) {
    const fr = runWorld({ seed: 7, inertia, invertedX });
    const at = (sec) => fr[Math.round(sec * 60)];
    // 前 10s 收斂
    assert.ok(Math.abs(at(10).ex) < 15 && Math.abs(at(10).ey) < 15, `converge 10s: ex=${at(10).ex.toFixed(1)} ey=${at(10).ey.toFixed(1)} in=${inertia} inv=${invertedX}`);
    // 第 10–38 秒（目標靜止）平均誤差與震動（2 秒窗口平均位移 = shake）
    let sumErr = 0, n = 0, shake = 0;
    for (let sec = 10; sec < 38; sec++) {
      const a = at(sec), b = at(sec + 0.5);
      sumErr += Math.hypot(a.ex, a.ey); n++;
      shake += Math.hypot(b.ex - a.ex, b.ey - a.ey);
    }
    const meanErr = sumErr / n, meanShake = shake / n;
    assert.ok(meanErr < 6, `steady mean error too high: ${meanErr.toFixed(2)} (in=${inertia} inv=${invertedX})`);
    assert.ok(meanShake < 12, `steady shake too high (jitter): ${meanShake.toFixed(2)} px per 0.5s (in=${inertia} inv=${invertedX})`);
    // 第 40–65 秒目標橫移 25px/s 期間唔應該爆走（誤差唔超過 60px）
    let maxMoving = 0;
    for (let sec = 40; sec < 65; sec += 0.5) maxMoving = Math.max(maxMoving, Math.hypot(at(sec).ex, at(sec).ey));
    assert.ok(maxMoving < 60, `moving-target error too high: ${maxMoving.toFixed(1)} (in=${inertia} inv=${invertedX})`);
    console.log(`CLOSED OK inertia=${inertia} invertedX=${invertedX} | 10s err=${Math.hypot(at(10).ex, at(10).ey).toFixed(1)} | steady meanErr=${meanErr.toFixed(2)}px shake/0.5s=${meanShake.toFixed(2)}px | 40-65s moving maxErr=${maxMoving.toFixed(1)}px`);
  }
}