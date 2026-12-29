import assert from 'node:assert/strict';
import {bell,bellDock,lane,relief,start,summit,vista} from '../apps/web/train/bell/grade.js';
import {plots,fountain,vineRows,bellRoof,cloister,marketPose} from '../apps/web/train/bell/plan.js';
import {layoutCity,cityBlocked} from '../apps/web/train/city-plan.js';
import {createMovement} from '../apps/web/train/movement.js';
import {surface,clearance} from '../apps/web/train/airspace.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {smooth} from '../apps/web/train/geology/noise.js';

const grid=layoutCity(bell);
const blocked=(x,z)=>cityBlocked(grid,x-bell.x,z-bell.z);
const relay=battlefield({});
assert.equal(clearance(bell.port.x,bell.port.z),bell.y);
assert.ok(bellRoof(vista.x-511,bell.z)>bell.y+summit+90);
assert.ok(blocked(vista.x-fountain.s,bell.z+fountain.z));
assert.ok(!blocked(vista.x,bell.z));
// All hillside lots must meet their own shelf even if another terrace is
// close enough for its retaining wall to overlap the transition slope.
for(const p of plots){
  const s=start-p.x;
  if(s<255||s>450||p.model==='wall'||p.model==='bridge')continue;
  const depth=relief(s,p.z)-p.y;
  assert.ok(depth>=0&&depth<.6,`${p.model} at ${s}/${p.z} buried by ${depth} m`);
}
for(let t=0;t<260;t+=2)for(let i=0;i<32;i++){
  const {px,pz}=marketPose(t,i);
  assert.ok(!cityBlocked(grid,px,pz,.25),`blocked market resident ${i} at ${t}`);
}

const train={...bellDock,speed:0,stowed:true};
const motion=createMovement(train,{obstacles:[]},{blocked,keyboard:true});
globalThis.innerWidth=900;
globalThis.innerHeight=1600;
motion.go('field',true);
// The empty apron has neither a hidden door nor a hull on either client or relay.
const dock=battlefield({flight:train});
const center={...bell.port,y:bell.port.y+1.65,mode:'field',grounded:true};
assert.ok(!motion.canBoard && dock.footing(center,'field'));
motion.body.yaw=Math.PI/2;
motion.keys.add('KeyW');
for(let i=0;i<60;i++)motion.update(1/60,{close:0},false);
assert.ok(motion.body.x<0);
train.stowed=false;
motion.go('field',true);
assert.ok(motion.canBoard && !dock.footing(center,'field'));
motion.body.yaw=Math.PI/2;
motion.keys.add('KeyW');
for(let i=0;i<60;i++)motion.update(1/60,{close:0},false);
assert.ok(motion.body.x>=2.08);
motion.restore(vista);
motion.keys.add('KeyW');
motion.body.armed=true;
const path=s=>lane(s)+1.48*smooth(5,13,s)*smooth(26,19,s);
const pose={close:0};
let previous=motion.location();
let s=0;
for(let frame=0;frame<11000&&s<494;frame++){
  const dx=.52,dz=bell.z+path(s+dx)-previous.z;
  motion.body.yaw=Math.atan2(dx,-dz)-train.yaw;
  motion.update(1/60,pose,false);
  const next=motion.location();
  if(frame%8===0){
    assert.ok(relay.footing({...next,grounded:true,mode:'field'},'field'),'relay blocked at '+s);
    assert.ok(Math.abs(next.y-surface(next.x,next.z)-1.65)<.01);
  }
  s=vista.x-next.x;
  assert.ok(frame<10||previous.x>next.x,'walk blocked at '+s+' / '+(next.z-bell.z));
  previous=next;
}
assert.ok(s>=494&&Math.abs(previous.y-bell.y-summit-1.65)<.01);
const court=previous;
const aisle=cloister.s+1.96;
for(let i=0;i<=cloister.count;i++){
  const z=bell.z+cloister.z+cloister.span*i;
  assert.ok(blocked(vista.x-cloister.s,z));
  if(i<cloister.count)assert.ok(!blocked(vista.x-cloister.s,z+cloister.span/2));
}
// Enter through the second opening, walk the entire colonnade, and exit
// through the last opening with the normal collision and server checks.
const first=cloister.z+cloister.span*.5,last=cloister.z+(cloister.count-.5)*cloister.span;
for(const [target,v] of [[494,first+cloister.span],[aisle,first+cloister.span],
                         [aisle,first],[aisle,last],[498,last]]){
  const x=vista.x-target,z=bell.z+v;
  for(let frame=0;Math.hypot(previous.x-x,previous.z-z)>.11;frame++){
    assert.ok(frame<650,`cloister blocked at ${previous.x},${previous.z}`);
    motion.body.yaw=Math.atan2(previous.x-x,previous.z-z)-train.yaw;
    motion.update(1/60,pose,false);
    previous=motion.location();
    if(frame%8===0)assert.ok(relay.footing({...previous,grounded:true,mode:'field'},'field'));
  }
}
const lens=Math.tan(vista.fov*Math.PI/360);
function project(s,h,z=0){
  const d=s*Math.cos(vista.pitch)+(h-1.65)*Math.sin(vista.pitch);
  return [.5-z/(2*d*lens*9/16),.5-Math.tan(Math.atan2(h-1.65,s)-vista.pitch)/(2*lens)];
}
const tip=project(511,summit+113),arch=project(vineRows[0],5.89),water=project(fountain.s,.55,fountain.z);
assert.ok(tip[1]>=0&&tip[1]<.045&&Math.abs(arch[1]-.48)<.03);
assert.ok(Math.abs(water[0]-.6)<.03&&Math.abs(water[1]-.75)<.03);
console.log('洛铃堡',plots.length,'plots, reached forecourt',court,'walked cloister',previous,'projected',{tip,arch,water});
