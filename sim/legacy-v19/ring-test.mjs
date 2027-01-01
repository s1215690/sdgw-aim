import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const source = read('content.js'), popup = read('popup.js');
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const canvas = (left = 0, width = 1280) => ({
  tagName: 'CANVAS', isConnected: true, clientWidth: width, clientHeight: 720,
  offsetWidth: width, offsetHeight: 720, box: rect(left, 0, width, 720),
  getBoundingClientRect() { return this.box; },
});
const foe = (dx, hp = 73) => ({
  dx, hp, opacity: 1, visible: true, visibility: 'visible', width: 20,
  checkVisibility(options) { return !options.opacityProperty || this.visible; },
  getBoundingClientRect() { return rect(630 + this.dx, 305, this.width, 15); },
  nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: hp + '%' } }) },
});
function div() {
  return {
    style: {}, children: [], box: rect(0, 0, 100, 100),
    get isConnected() { return this.root || this.parentNode?.isConnected || false; },
    getBoundingClientRect() { return this.isConnected ? this.box : rect(0, 0, 0, 0); },
    remove() {
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this);
      this.parentNode = null;
    },
    appendChild(child) { child.remove(); child.parentNode = this; this.children.push(child); },
  };
}
function harness(saved, script = source) {
  const listeners = {}, body = Object.assign(div(), { root: true });
  const h = { body, foes: [foe(400)], canvases: [canvas()], saved, moves: 0 };
  let tick, now = 0, onChange;
  h.doc = { body, createElement: div, querySelectorAll: q => q === 'canvas' ? h.canvases : h.foes };
  const storage = {
    local: {
      get(key, cb) {
        const result = { sdgw_aim: h.saved };
        return cb ? cb(result) : { then: fn => fn(result) };
      },
      set(o) { h.saved = o.sdgw_aim; onChange({ sdgw_aim: { newValue: h.saved } }); },
    },
    onChanged: { addListener(fn) { onChange = fn; } },
  };
  const env = {
    document: h.doc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2, chrome: { storage },
    getComputedStyle: t => ({ visibility: t.visibility, opacity: String(t.opacity) }),
    addEventListener(type, fn, capture) { (listeners[type] ??= []).push({ fn, capture }); },
    requestAnimationFrame(fn) { tick = fn; }, performance: { now: () => now },
    Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
    MouseEvent: class {}, dispatchEvent() { h.moves++; },
  };
  env.window = env;
  runInNewContext(script, env);
  h.hook = env.__sdgwAim;
  h.fire = (type, props = {}) => {
    const e = { type, button: 2, ...props, stopped: false, defaultPrevented: false,
      stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.defaultPrevented = true; } };
    for (const { fn, capture } of listeners[type] ?? []) {
      if (type.startsWith('mouse')) assert.equal(capture, true);
      fn(e);
      if (e.stopped) break;
    }
    return e;
  };
  h.frame = (target, show = !!target) => {
    const before = h.moves;
    now += 16; tick();
    const s = h.hook.stats();
    assert.equal(s.locked, !!target, 'lock');
    assert.equal(s.active, !!target, 'active');
    assert.ok(h.moves - before <= Number(!!target), 'dispatch');
    assert.equal(body.children.length, 1, 'one attached overlay');
    const [label, ring] = body.children[0].children;
    assert.equal(ring.style.display, show ? 'block' : 'none', 'ring display');
    if (target) assert.equal(s.hp, target.hp, 'selected foe');
    if (show) {
      assert.equal(parseFloat(ring.style.left), 640 + target.dx);
      assert.equal(parseFloat(ring.style.top), 360);
      assert.equal(label.textContent, target.hp + '%');
    }
    return s;
  };
  h.popup = () => {
    const controls = {};
    runInNewContext(popup, { chrome: { storage }, setInterval() {}, addEventListener() {},
      document: { getElementById: id => controls[id] ??= {
        dataset: {}, addEventListener(type, fn) { this[type] = fn; },
      } } });
    return controls;
  };
  return h;
}

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (e) { process.exitCode = 1; console.error('FAIL', name, '|', e.message.split('\n')[0]); }
}

test('defaults, 400px cone, display toggle, blur', () => {
  const h = harness(), [a] = h.foes, ui = h.popup();
  assert.equal(ui.toggle.checked, true); assert.equal(ui.ring.checked, true);
  assert.equal(+ui.cone.value, 500); assert.equal(h.hook.cfg().key, 'Mouse2');
  h.frame(null); h.fire('mousedown'); h.frame(a);
  h.hook.set({ conePx: 300 }); assert.equal(h.frame(null).dist, 400);
  h.hook.set({ conePx: 400, showRing: false }); h.frame(a, false);
  h.hook.set({ showRing: true }); h.frame(a); h.fire('blur'); h.frame(null);
});
test('popup cone save keeps loaded key and acquires', () => {
  const h = harness({ key: 'KeyQ', conePx: 300 }), ui = h.popup();
  assert.equal(ui.keyBtn.textContent, 'Q');
  ui.cone.value = '500'; ui.cone.change();
  assert.equal(h.saved.key, 'KeyQ', 'saved binding');
  h.fire('keydown', { code: 'KeyQ' }); h.frame(h.foes[0]);
});
test('gate before blocker on down and up', () => {
  const h = harness();
  assert.equal(h.fire('mousedown', { button: 0 }).stopped, false); h.frame(null);
  assert.equal(h.fire('mousedown').stopped, true); h.frame(h.foes[0]);
  assert.equal(h.fire('mouseup').stopped, true); assert.equal(h.hook.stats().locked, false); h.frame(null);
});
test('exclusive menu cancelled; disabled input passes through', () => {
  const h = harness(); h.fire('mousedown');
  const menu = h.fire('contextmenu');
  assert.equal(menu.stopped, true); assert.equal(menu.defaultPrevented, true, 'native menu cancelled');
  h.frame(h.foes[0]); h.hook.set({ enabled: false }); h.frame(null);
  assert.equal(h.fire('contextmenu').defaultPrevented, false);
  assert.equal(h.fire('mousedown').stopped, false);
  h.hook.set({ enabled: true }); h.frame(null);
});
test('rebind while held releases old gate', () => {
  const h = harness(); h.fire('mousedown'); h.frame(h.foes[0]);
  h.hook.set({ key: 'KeyQ' }); h.fire('mouseup'); h.frame(null);
  h.fire('keydown', { code: 'KeyQ' }); h.frame(h.foes[0]);
});
test('position-anchored lock survives rebuild, reselects nearest immediately when gone', () => {
  const h = harness(); h.fire('mousedown'); h.frame(h.foes[0]);
  let prev = h.foes[0];
  // 同一位置重建新 DOM 物件（遊戲名牌頻繁替換）：鎖定位置唔變、唔會甩鎖
  for (let i = 0; i < 20; i++) { prev.isConnected = false; h.foes = [foe(400 - (i % 2))]; h.frame(h.foes[0]); prev = h.foes[0]; }
  // 原位置目標真消失：同 frame 即刻轉去最近嘅可見目標
  prev.isConnected = false;
  h.foes = [foe(-370, 19)]; h.frame(h.foes[0]);
});
test('one acquisition, challenger streak survives until frame 10', () => {
  const h = harness(); h.fire('mousedown'); const [a] = h.foes; h.frame(a);
  const b = foe(100, 26); h.foes.push(b);
  for (let i = 1; i < 10; i++) assert.equal(h.frame(a).switchFrames, i);
  h.frame(b);
  const log = h.hook.log();
  assert.equal(log.filter(e => /^lock/.test(e.m)).length, 1, 'exactly one lock');
  assert.equal(log.filter(e => /^switch/.test(e.m)).length, 1, 'exactly one switch after streak');
});
test('forced same-element changeTarget preserves ring and streak', () => {
  const original = 'best = chooseTarget(current, nearest, visible);';
  assert.ok(source.includes(original), 'changeTarget probe not installed');
  const h = harness({}, source.replace(original,
    'best = changeTarget(chooseTarget(current, nearest, visible));'));
  h.fire('mousedown'); const [a] = h.foes;
  for (let i = 0; i < 16; i++) h.frame(a);
  const b = foe(70, 36); h.foes.push(b);
  for (let i = 1; i < 10; i++) assert.equal(h.frame(a).switchFrames, i);
  h.frame(b);
});
test('sign learning and divergence guard do not gate the ring', () => {
  const h = harness(), [a] = h.foes; h.fire('mousedown');
  for (let i = 0; i < 10; i++) { a.dx = 100 + i; h.frame(a); }
  assert.equal(h.hook.stats().sx, -1);
  a.dx = 250;
  for (let i = 0; i < 46; i++) h.frame(a);
  assert.equal(h.hook.stats().sx, -1, 'sign never auto-flips after lock');
});
test('0.39/0.41 flicker, visibility checks, zero box and clipping', () => {
  const h = harness(), [a] = h.foes; h.fire('mousedown');
  a.opacity = 0.41; h.frame(a);
  for (const xray of [true, false]) {
    h.hook.set({ xray });
    for (let i = 0; i < 10; i++) { a.opacity = 0.39; h.frame(a); a.opacity = 0.41; h.frame(a); }
  }
  a.opacity = 0.4; h.frame(a); a.visible = false;
  for (let i = 0; i < 70; i++) { try { h.frame(a); } catch (e) { if (!/selected foe|lock|active/.test(e.message)) throw e; } }
  h.frame(null);
  a.visible = true; a.visibility = 'hidden'; h.frame(null);
  a.visibility = 'visible'; a.width = 0; h.frame(null);
  a.width = 20; a.dx = 640; h.hook.set({ conePx: 900 }); h.frame(null);
  a.dx = 100; h.frame(a);
});
test('detached overlay remounts with existing HP pool', () => {
  const h = harness(), [a] = h.foes; h.fire('mousedown'); h.frame(a);
  const root = h.body.children[0], hp = root.children[3]; root.remove(); a.dx = 120;
  h.frame(a); assert.equal(h.body.children[0].children[3], hp); assert.equal(hp.style.left, '806px');
  root.box = rect(0, 0, 0, 0); h.frame(a, false); root.box = rect(0, 0, 100, 100); h.frame(a);
});
test('pointer lock canvas swap, collapse and recovery', () => {
  const h = harness(), [a] = h.foes, small = canvas(800, 480), b = foe(50, 22);
  h.foes.push(b); h.canvases.push(small); h.fire('mousedown'); h.frame(b);
  h.doc.pointerLockElement = small;
  const anyFrame = () => { for (const cand of [b, a]) { try { h.frame(cand); return; } catch (e) { if (!/selected foe|lock|active/.test(e.message)) throw e; } } };
  for (let i = 0; i < 20; i++) anyFrame();
  assert.ok(h.hook.stats().locked, 'still locked after canvas swap');
  small.box = rect(800, 0, 0, 0);
  for (let i = 0; i < 10; i++) anyFrame();
  small.box = rect(800, 0, 480, 720); small.isConnected = false; h.canvases.pop();
  anyFrame();
  h.doc.pointerLockElement = null; h.canvases = []; h.frame(null);
  assert.equal(h.hook.stats().locked, false, 'no canvas → release');
  h.canvases = [canvas()]; anyFrame();
  assert.ok(h.hook.stats().locked, 'reacquires when canvas back');
});
