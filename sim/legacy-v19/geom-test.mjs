import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { bodyPoint, ringPosition } from './geom-lib.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const source = read('../content.js');
assert.ok(source.includes(read('./geom-lib.mjs').split('export {')[0].trimEnd()), 'geometry copy differs');
const rect = (left, top, width, height) => ({ left, top, width, height, right:left+width, bottom:top+height });
const element = (className, box) => ({ className, style:{}, getBoundingClientRect:()=>box,
  appendChild(child) { this.child = child; (this.children ||= []).push(child); } });
const viewport = {width:800, height:480};
// Independent viewport fixtures: local label (300,160), size 87x15, body (343.5,215).
const cases = [
  // name, bars, overlay dx/dy, canvas scale, fixed scale, fixed origin, expected x/y
  ['full',0,0,0,1,1,0,0,343.5,215],
  ['bars 40',40,0,0,1,1,0,0,383.5,215],
  ['overlay +6,+11',40,6,11,1,1,0,0,389.5,226],
  ['zoom 1.25',0,0,0,1.25,1.25,0,0,429.375,268.75],
  ['scene scale only',0,0,0,1.25,1,0,0,429.375,268.75],
  ['fixed translated',0,0,0,1,1.25,17,-9,343.5,215],
];
console.log('case | viewport x,y | error px | result');
for (const [name,bars,dx,dy,z,f,fx,fy,x,y] of cases) {
  try {
    const canvas = rect(bars,0,800-2*bars,480);
    const layout = {width:canvas.width/z,height:480/z};
    const cv = Object.assign(element('',canvas),{tagName:'CANVAS', width:1600, offsetWidth:layout.width,
      offsetHeight:layout.height,clientWidth:layout.width,clientHeight:layout.height});
    const label = element('tag foe',rect(bars+(300+dx)*z,(160+dy)*z,87*z,15*z));
    Object.assign(label.style,{left:'300px',top:'160px'});
    const frame = rect(fx,fy,100*f,100*f);
    const point = bodyPoint(label.getBoundingClientRect(),canvas,layout,{},viewport);
    const local = ringPosition(point,frame);
    const body = element('', null);
    let tick;
    let pn = 16;
    const env = {window:{}, document:{body,createElement:()=>element('',frame),
      querySelectorAll:q=>q==='canvas'?[cv]:[label]}, devicePixelRatio:2, innerWidth:800,innerHeight:480,
      getComputedStyle:t=>({visibility:'visible',opacity:t.opacity??'1'}), addEventListener(){},
      requestAnimationFrame:fn=>{tick=fn;}, performance:{now:()=>pn}};
    runInNewContext(source,env);
    const hook = env.window.__sdgwAim;
    hook.press(true); tick();
    const style = body.child.children[1].style;
    assert.equal(style.display,'block');
    assert.equal(parseFloat(style.left),local.x);
    assert.equal(parseFloat(style.top),local.y);
    const rx=fx+f*parseFloat(style.left), ry=fy+f*parseFloat(style.top);
    const error=Math.hypot(rx-x,ry-y);
    assert.ok(error<=1, `error ${error}`);
    assert.equal(hook.stats().dist,Math.round(Math.hypot(x-400,y-240)));
    label.opacity='0.2'; hook.set({xray:false}); tick();
    pn += 1000; tick(); assert.equal(style.display,'none');
    hook.set({xray:true});
    if (bars) {
      label.opacity='1'; hook.set({conePx:1000});
      label.getBoundingClientRect=()=>rect(-20,155,87,15);
      tick(); assert.equal(hook.stats().active,false,'black bar');
    }
    console.log(`${name} | ${rx},${ry} | ${error} | PASS`);
  } catch (err) { console.error(`${name} | FAIL`,err); process.exitCode=1; }
}
