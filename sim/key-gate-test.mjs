// Gate test for v2: mouse button (Mouse2 default) and keyboard key, exclusive intercept,
// buttons bitmask passthrough on synthetic mousemove, blur release, sign reset on idle.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
const div = () => ({ style: {}, children: [], appendChild(c) { this.children.push(c); }, getBoundingClientRect: () => rect(0, 0, 100, 100) });

async function makeWorld(savedCfg) {
  let tick, now = 0;
  const listeners = {};
  const moves = [];
  let foeDx = 200;
  const foe = {
    opacity: 1, get dx() { return foeDx; }, set dx(v) { foeDx = v; },
    getBoundingClientRect() { return rect(390 + foeDx, 185, 20, 15); },
    nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: '50%' } }) },
  };
  const canvas = { clientWidth: 800, clientHeight: 480, offsetWidth: 800, offsetHeight: 480, getBoundingClientRect: () => rect(0, 0, 800, 480) };
  const store = { sdgw_aim: savedCfg };
  const env = {
    window: {}, innerWidth: 800, innerHeight: 480,
    document: { body: div(), createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [foe], pointerLockElement: canvas },
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    addEventListener(t, fn) { (listeners[t] ??= []).push(fn); },
    requestAnimationFrame(fn) { tick = fn; },
    performance: { now: () => now },
    localStorage: { getItem: () => '3', setItem() {} },
    MouseEvent: class { constructor(type, init) { Object.assign(this, { type }, init); } },
    chrome: {
      storage: { local: { get: (k, cb) => cb ? cb({ sdgw_aim: store.sdgw_aim }) : Promise.resolve({ sdgw_aim: store.sdgw_aim }) }, onChanged: { addListener() {} } },
      runtime: { onMessage: { addListener() {} } },
    },
  };
  env.window = env;
  // 捕獲 extension 派嘅 mousemove（isTrusted=false 合成事件）
  const origAdd = env.addEventListener;
  env.addEventListener = (t, fn, cap) => {
    if (t === 'mousemove') { moves.push(fn); return; }  // 遊戲/外部监聽放呢度
    origAdd(t, fn, cap);
  };
  runInNewContext(source, env);
  // 攔截 dispatchEvent：記錄 extension 派嘅事件
  const dispatchedEvents = [];
  env.dispatchEvent = (ev) => { dispatchedEvents.push(ev); return true; };
  await new Promise(r => setTimeout(r, 0)); // 等 chrome.storage.local.get 的 promise settle

  const fire = (type, props = {}) => {
    const e = { type, button: 2, code: '', repeat: false, defaultPrevented: false, stopped: false, ...props,
      preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
    const arr = (listeners[type] || []).slice();
    for (const fn of arr) { fn(e); if (e.stopped) break; }
    return e;
  };
  const frame = (ms = 16) => { now += ms; tick(); return env.__sdgwAim.stats(); };
  return { env, fire, frame, dispatchedEvents, foe, setFoeDx: (v) => { foeDx = v; } };
}

(async () => {
// 1. 預設 Mouse2：右鍵 hold/release、鍵盤 Q 唔應該觸發
{
  const w = await makeWorld({ key: 'Mouse2', conePx: 500 });
  w.frame();
  w.fire('keydown', { code: 'KeyQ' });
  assert.equal(w.frame().active, false, 'KeyQ must not trigger when Mouse2 bound');
  const down = w.fire('mousedown', { button: 2 });
  assert.equal(down.stopped, true, 'exclusive mouse button intercepted');
  let st = w.frame();
  assert.equal(st.active, true, 'RMB hold activates');
  const up = w.fire('mouseup', { button: 2 });
  assert.equal(up.stopped, true);
  st = w.frame();
  assert.equal(st.active, false, 'RMB release stops tracking');
}

// 2. buttons 位元遮罩：按住左鍵開火時自瞄派嘅 mousemove 要帶 buttons=1（+ 右鍵則 =3）
{
  const w = await makeWorld({ key: 'Mouse2', conePx: 500 });
  w.fire('mousedown', { button: 0 });     // 左鍵開火
  w.fire('mousedown', { button: 2 });     // 右鍵自瞄
  w.fire('mousedown', { button: 2 });     // 唔再重複
  w.dispatchedEvents.length = 0;
  for (let i = 0; i < 5; i++) w.frame();
  assert.ok(w.dispatchedEvents.length > 0, 'dispatched mousemoves');
  assert.ok(w.dispatchedEvents.every(e => e.buttons === 3), 'buttons must be 3 (left+right held), got ' + JSON.stringify(w.dispatchedEvents.map(e => e.buttons)));
  w.fire('mouseup', { button: 2 });
  w.dispatchedEvents.length = 0;
  w.frame();
  assert.equal(w.dispatchedEvents.length, 0, 'no mousemove after aim key release');
  w.fire('mouseup', { button: 0 });
}

// 3. 鍵盤綁定（KeyQ）唔攔截鍵盤事件，blur 釋放
{
  const w = await makeWorld({ key: 'KeyQ', conePx: 500 });
  const kd = w.fire('keydown', { code: 'KeyQ' });
  assert.equal(kd.stopped, false, 'keyboard gate must not stop game key');
  assert.equal(w.frame().active, true);
  w.fire('blur');
  assert.equal(w.frame().active, false, 'blur releases');
}

})().then(() => console.log('KEY-GATE-TEST PASS | Mouse2 exclusive hold/release | KeyQ ignored when Mouse2 bound | buttons bitmask 3 preserved | keyboard non-blocking | blur release'), (e) => { console.error(e); process.exitCode = 1; });
