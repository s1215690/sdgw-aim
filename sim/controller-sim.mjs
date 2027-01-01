// node sim/controller-sim.mjs — independent replica, no DOM or imports.
// Below L numbers refer to pre-geometry content.js. Current equivalents:
// state L20-21, scale L49-55, point L70-100, selection/reset L132-158,
// calibration L160-171, gain/dispatch L173-185 and L123-130.
// content.js L12,22-23,51-57. Held, enabled, one visible candidate.
const F = 214 / Math.tan(19*Math.PI/180), scaleFor = s => 240/(s*30+150);
const init = () => ({signX:1,signY:1,badX:0,badY:0,prevX:null,prevY:null,lastT:0});
function control(c,p,now,scale,random,strength=1) {
  // L68-79,112-137: projected body is tag bottom center + (0,40).
  if (!p || Math.abs(p.x)>381 || Math.abs(p.y)>214 || Math.hypot(p.x,p.y)>300) {
    c.prevX=c.prevY=null; c.badX=c.badY=0; c.signX=c.signY=1;
    return null;
  }
  const {x:ex,y:ey}=p;
  // L139-150: leaky counter, sixth net miss, including skipped frames.
  if (c.prevX!==null) {
    for (const [a,e] of [['X',ex],['Y',ey]]) if (Math.abs(e)>20) {
      if (Math.abs(e)<Math.abs(c['prev'+a])) c['bad'+a]=Math.max(0,c['bad'+a]-1);
      else if (++c['bad'+a]>5) {c['sign'+a]*=-1; c['bad'+a]=0;}
    }
  }
  c.prevX=ex; c.prevY=ey;
  // L152-164,103-109: MouseEvent movement fields truncate toward zero.
  const dt=Math.min(.1,Math.max(.004,(now-c.lastT)/1000)); c.lastT=now;
  const g=1-Math.exp(-9*(strength||1)*dt);
  const dx=c.signX*(ex*g),dy=c.signY*(ey*g);
  const jitter=()=> (random()-.5)*.06*Math.max(6,Math.abs(dx)+Math.abs(dy));
  const step=v=>Math.max(-50,Math.min(50,v+jitter()));
  const x=step(dx),y=step(dy);
  return random()>.03 ? [Math.trunc(x/scale),Math.trunc(y/scale)] : null;
}
function run({fps=60,scale=1,mode='static',seed=1}) {
  const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
  const c=init(), loss=mode==='loss', moving=mode==='move';
  let yaw=0,pitch=0,mx=0,my=0,reset=true,wrong=0,longest=0;
  const errors=[],xs=[];
  // Fixed world ray (X,Y,1), +Y up. Linear X yields 50 px/s in fixed camera.
  for(let i=loss?-2*fps:0;i<=3*fps;i++) {
    const now=(i+(loss?2*fps:0)+1)*1000/fps;
    if(loss && i===-fps) { // Regression fixture: previously learned opposite signs.
      Object.assign(c,{signX:-1,signY:-1,badX:3,badY:4});
    }
    if(i<0 && i>=-fps) {
      const event=control(c,null,now,scale,random);
      reset &&= !event && c.prevX===null && c.prevY===null && !c.badX && !c.badY && c.signX===1 && c.signY===1;
      continue;
    }
    const X=(moving?50*i/fps:loss?(i<0?0:-160):200)/F, Y=(loss?(i<0?-80:120):0)/F;
    const z=X*Math.sin(yaw)+Math.cos(yaw), depth=z*Math.cos(pitch)+Y*Math.sin(pitch);
    const x=F*(X*Math.cos(yaw)-Math.sin(yaw))/depth,y=F*(z*Math.sin(pitch)-Y*Math.cos(pitch))/depth;
    if(i>=0) {errors.push(depth>0?Math.hypot(x,y):Infinity); xs.push(x);}
    const event=control(c,depth>0?{x,y}:null,now,scale,random);
    if(i>=0) {
      wrong=(c.signX<0 || c.signY<0)?wrong+1:0; longest=Math.max(longest,wrong);
    }
    if(event) { mx+=event[0]*scale; my-=event[1]*scale; }
    yaw+=mx/240; pitch+=my/240; mx=my=0;
  }
  const n=errors.findIndex(e=>e<30), tail=errors.slice(2*fps),lag=tail.reduce((a,b)=>a+b)/tail.length;
  const approach=errors.findIndex(e=>e<errors[0]);
  const ratio=Math.max(...errors.slice(approach))/errors[0];
  const cross=Math.max(0,...xs.map(x=>-x))/errors[0];
  const ok=moving?Math.max(...tail)<30:n>0 && n<=fps/2 && Math.max(...errors.slice(n))<30 && ratio<1 && reset && longest<=fps/2;
  return {ok,n,t:n/fps,ratio,cross,lag,reset,wrong:longest/fps};
}
// Compare mean acquisition times within one 30 Hz tick, not identical frame counts.
const rows=[]; let failed=false,ref;
for(const [name,opts] of [['static',{}],['50px/s',{mode:'move'}],['loss 1s',{mode:'loss'}],['sens 1',{scale:scaleFor(1)}],['sens 5',{scale:scaleFor(5)}],['scale 1.6',{scale:1.6}],['scale .55',{scale:.55}],['30Hz',{fps:30}],['144Hz',{fps:144}]]) {
  const runs=Array.from({length:128},(_,i)=>run({...opts,seed:i+1}));
  const avg=k=>runs.reduce((s,r)=>s+r[k],0)/runs.length;
  const max=k=>Math.max(...runs.map(r=>r[k]));
  ref??=avg('t');
  const ok=runs.every(r=>r.ok) && (opts.mode || Math.abs(avg('t')-ref)<=1/30);
  failed ||= !ok;
  const move=opts.mode==='move';
  rows.push({name,fps:opts.fps??60,scale:(opts.scale??1).toFixed(3),frames:move?'-':`${runs[0].n}`,mean_s:move?'-':avg('t').toFixed(4),peak_pct:move?'-':(100*max('ratio')).toFixed(2),cross_pct:opts.mode?'-':(100*max('cross')).toFixed(2),lag_px:move?avg('lag').toFixed(2):'-',reset:opts.mode==='loss'?runs.every(r=>r.reset):'-',wrong_s:max('wrong'),result:ok?'PASS':'FAIL'});
}
console.table(rows); // frames: seed 1; peaks/wrong: worst over seeds 1..128
if(failed) process.exitCode=1;
