import assert from 'node:assert/strict';
import { createFlightControl, distance, surface, islands } from '../apps/web/train/navigation.js';
import { site, capitals, nearby, closest } from '../apps/web/train/atlas.js';
import { ground, SIZE } from '../apps/web/train/land.js';
import { createIslands } from '../apps/web/train/levitation.js';
import { createMovement } from '../apps/web/train/movement.js';
import { coachBlocks } from '../apps/web/train/combat/collision.js';
import { surveySite } from '../apps/web/train/landing.js';
import { playerSnapshot } from '../apps/web/train/snapshots.js';
const d=createFlightControl(()=>{}),t=d.train;
Object.assign(globalThis,{innerWidth:1360,innerHeight:800});
const m=createMovement(t,{obstacles:[]},{blocked:()=>false});
// The pilot and tail buffers block passage, but both sides of the rear bogie are clear.
assert.ok(coachBlocks(0,-12.1) && coachBlocks(1.1,10.4));
assert.ok(!coachBlocks(0,-13) && !coachBlocks(0,11));
for(const s of [-1,1]) {
  assert.ok(coachBlocks(s*1.8,7));
  assert.ok(!coachBlocks(s*2.3,7) && !coachBlocks(s*4,8) && !coachBlocks(s*6,10));
}
function run(n) { for(let i=0;i<n;i++) d.update(.08); }
function visit(dest) {
  d.navigate(dest);
  let i=0;
  const timeout=3000+Math.ceil(distance(t,dest.port)/8);
  for(;i<timeout && !t.landed;i++) {
    d.update(.1);
    assert.ok(Number.isFinite(t.y+t.x+t.z+t.yaw));
    assert.ok(t.y>=surface(t.x,t.z)-.18,'clearance');
  }
  assert.ok(t.landed,'failed docking '+dest.id+' '+JSON.stringify(t));
  assert.ok(distance(dest.port,t)<.01 && Math.abs(t.y-dest.y)<.03,'not on apron');
  m.go('door',true);m.update(.02,{close:0},false);
  assert.ok(m.body.door);
  m.go('field',true);m.update(.02,{close:0},false);
  assert.ok(Math.abs(m.location().y-dest.y-1.65)<.03);
  m.go('walk',true);
  console.log(dest.name,Math.round(i/10)+'s',Math.round(t.odometer)+'m');
}
d.keys.add('KeyQ');run(25);d.clear();run(30);assert.ok(t.y>100);
d.keys.add('KeyA');run(20);d.clear();assert.ok(t.yaw>.55);
d.speed(55);run(52);assert.ok(t.x<-30);
d.stop();run(110);assert.equal(t.speed,0);
m.go('door',true);m.update(.01,{close:0},false);assert.ok(m.body.door && !t.landed);
for(const dest of capitals) visit(dest);
d.approach(site(-2003,9001));visit(site(-2003,9001));
// Breaking out of final approach cannot grant a landing in mid-air.
d.approach(capitals[0]);
d.navigate(capitals[0]);
for(let i=0;i<1000 && !(distance(t,capitals[0].port)<.01 && t.climb<-3);i++) d.update(.05);
assert.ok(distance(t,capitals[0].port)<.01 && t.altitude>20 && t.climb<-3);
d.keys.add('KeyA');d.update(.05);d.clear();run(10);
assert.ok(!t.destination && !t.landing && !t.landed && t.altitude>10);
m.go('door',true);m.update(.02,{close:0},false);assert.ok(m.body.door && !t.landed);

// A level outer island is a deterministic wild landing pad. Obstructing
// its centre exercises the search, sideways approach and final checks.
const sky=capitals[1], island=islands(sky)[1];
const obstructionAt=(u,v)=>surveySite(island.x,island.z,0,
  (x,z,r)=>Math.hypot(x-island.x-u,z-island.z-v)<r).issue;
assert.equal(obstructionAt(4,8),undefined);
assert.equal(obstructionAt(-5.7,9),undefined);
assert.equal(obstructionAt(1.4,8),'地面有障碍');
assert.equal(obstructionAt(3.75,3),'车门外有障碍');
// A free fall is independent of camera transitions, including reduced motion.
for(const reduced of [false,true]) {
  const hover={x:island.x,y:island.y+60,z:island.z,yaw:0,landed:false,speed:0};
  const drop=createMovement(hover,{obstacles:[]},{blocked:()=>false});
  const b=drop.body;
  const tick=(n=1)=>{for(let i=0;i<n;i++)drop.update(.05,{close:0},reduced);};
  drop.go('door',true);
  drop.go('field',reduced);
  assert.equal(drop.location().y,hover.y+2.68);
  assert.ok(!b.grounded && !drop.canBoard && !drop.location().walking);
  tick(30);
  assert.ok(drop.location().y>island.y+20 && drop.location().y<hover.y && b.verticalVelocity<0);
  drop.keys.add('KeyW');
  drop.keys.add('ShiftLeft');
  tick(4);
  assert.ok(b.x>4 && !b.running && b.stamina===100);
  drop.clear();
  if(reduced) {
    assert.ok(drop.jump() && b.gliding);
    drop.drag(.1,.18);
    tick(3);
    const snapshot=playerSnapshot(drop);
    drop.go('field',true);
    drop.restore(snapshot);
    assert.deepEqual(playerSnapshot(drop),snapshot);
  }
  tick(200);
  assert.ok(drop.onFoot && !drop.canBoard && !b.dropping && !b.gliding);
  assert.equal(drop.location().y,island.y+1.65);
  assert.equal(drop.eye.y,b.y);
  if(reduced) {
    assert.equal(b.health,100);
    assert.ok(Math.abs(b.pitch+.83)<1e-6,'manual look survives landing');
  } else {
    assert.ok(b.health>40 && b.health<100);
    assert.equal(b.pitch,-.05);
  }
  assert.ok(drop.jump() && !drop.jump());
  const hp=b.health;
  tick(20);
  assert.ok(b.grounded && b.health>=hp);
}
const divert=createMovement({x:island.x,y:island.y+30,z:island.z,yaw:0,landed:false},
  {obstacles:[]},{blocked:x=>x<island.x+6});
divert.go('field',true);
for(let i=0;i<120;i++)divert.update(.05,{close:0},true);
assert.ok(divert.onFoot && divert.location().x>=island.x+6);

// Fatigue follows real movement, not merely holding a key or pushing a wall.
const runner=createMovement({x:0,y:80,z:0,yaw:0,speed:0,landed:false},{obstacles:[]},{blocked:()=>false});
runner.go('field',true);
const advanceRunner=n=>{for(let i=0;i<n;i++)runner.update(.05,{close:0},false);};
advanceRunner(80);
assert.ok(runner.onFoot && runner.body.health===40);
runner.keys.add('ShiftRight');
advanceRunner(5);
assert.equal(runner.body.stamina,100);
runner.keys.add('KeyW');
advanceRunner(159);
assert.ok(runner.body.running && Math.abs(runner.body.speed-12)<.01);
assert.ok(Math.abs(runner.body.x-runner.eye.x)<1,'sprint camera keeps pace');
advanceRunner(1);
assert.ok(runner.body.stamina===0 && runner.body.exhausted);
advanceRunner(15);
assert.ok(!runner.body.running && runner.body.speed<4 && runner.body.stamina>0);
advanceRunner(24);
assert.ok(runner.body.running && !runner.body.exhausted);
runner.go('walk',true);
assert.ok(runner.body.stamina<30 && runner.body.health<100);
runner.stick.y=-1;
runner.stick.running=true;
advanceRunner(1);
assert.ok(runner.body.running && Math.abs(runner.body.speed-5)<.01);
advanceRunner(155);
assert.equal(runner.body.stamina,100);
assert.ok(!runner.body.running && runner.body.health<100);
advanceRunner(500);
assert.equal(runner.body.health,100);
console.log('steerable fall, glide, obstacle avoidance, landing damage, sprint, exhaustion and recovery OK');
const graph=new Set();
const floating=createIslands({add:o=>graph.add(o),remove:o=>graph.delete(o)});
floating.update(sky.x,sky.z,0,0,0,0,true);
const skyGroup=[...graph].find(g=>g.position.x===sky.x && g.position.z===sky.z);
assert.equal(skyGroup.children.length,6);
for(const [id,a] of islands(sky).entries()) {
  const [rim,top]=skyGroup.children[id].children;
  const pos=top.geometry.attributes.position, idx=top.geometry.index.array;
  const coast=rim.geometry.attributes.position;
  const radii=a.rim.map(p=>Math.hypot(p.x,p.z));
  assert.ok(Math.max(...radii)-Math.min(...radii)>a.r*.12,'eroded coast');
  for(let i=0;i<a.rim.length;i++) {
    for(const get of ['getX','getY','getZ']) assert.equal(pos[get](2*i+2),coast[get](i));
    const p=a.rim[i];
    assert.ok(Math.abs(surface(a.x+p.x,a.z+p.z)-a.y-p.y)<.001,'walkable rim');
    if(!id) assert.ok(radii[i]*p.k>=212,'city foundation');
  }
  for(let i=0;i<idx.length;i+=3) {
    const center=get=>(pos[get](idx[i])+pos[get](idx[i+1])+pos[get](idx[i+2]))/3;
    assert.ok(Math.abs(surface(a.x+center('getX'),a.z+center('getZ'))-a.y-center('getY'))<.001,
      'navigation must match each meadow triangle');
  }
}
floating.dispose();
assert.equal(graph.size,0);
d.approach(capitals[6]);assert.equal(t.y,capitals[6].y+39);
console.log('six island coastlines, terrain triangles and harbour approach OK');
function overIsland() {
  d.approach(capitals[1]);
  Object.assign(t,{x:island.x,z:island.z,y:island.y+45});
  d.land();
}
let probes=0;
d.blocked=()=>{probes++;return true;};
overIsland();
d.update(.15);
assert.ok(probes>0 && probes<=20 && t.landing && !t.landed,'search must be budgeted');
d.stop();run(60);
assert.ok(probes<=20 && !t.landing && distance(t,island)===0,'cancelled survey');
overIsland();run(60);
assert.ok(!t.landed && !t.landing && distance(t,island)===0,'blocked terrain');
d.blocked=(x,z)=>distance({x,z},island)<7;
overIsland();
run(6);assert.ok(t.landing && distance(t,island)>0);
d.keys.add('KeyQ');d.update(.04);d.clear();
const pause={...t};
run(50);assert.ok(!t.landing && !t.landed && distance(t,pause)<.001,'manual takeover');
overIsland();run(30);
assert.ok(t.landing && t.climb<0);
d.blocked=()=>true;run(50);
assert.ok(!t.landing && !t.landed && t.altitude>1,'obstacle discovered on descent');
d.blocked=(x,z)=>distance({x,z},island)<7;
overIsland();
for(let i=0;i<300 && t.landing;i++) {
  const p={...t};
  d.update(.04);
  assert.ok(distance(p,t)<=.401 && distance(t,island)<=64,'wild landing approach');
  m.update(.04,{close:0},false);
  assert.ok(m.body.door,'an open door stays open during approach');
}
assert.ok(t.landed && t.altitude===0 && t.speed===0 && t.drift===0 && m.body.door);
assert.ok(distance(t,island)>=7 && t.y===island.y);
m.go('field',true);
assert.ok(Math.abs(m.location().y-island.y-1.65)<.01);
m.body.yaw=-Math.PI/2;
m.keys.add('KeyW');m.keys.add('ShiftLeft');
for(let i=0;i<180;i++) m.update(.1,{close:0},true);
const edge=m.location();
assert.ok(distance(edge,island)>island.r*.7 && edge.y>island.y-7,'walkers must stay on the island');
assert.ok(surface(edge.x+1,edge.z)<island.y-30,'stopped at the actual cliff');
m.go('walk',true);
d.blocked=null;
// A seeded mainland site requires finding a neighbouring patch of level ground.
const forest=capitals[2], wilderness={x:forest.x-450,z:forest.z-195};
d.approach(forest);Object.assign(t,wilderness,{y:180});
d.land();run(250);
assert.ok(t.landed && distance(t,wilderness)>0 && distance(t,wilderness)<=64);
assert.ok(Math.abs(t.y-ground(t.x,t.z))<.01 && t.altitude===0);
console.log('manual takeover, bounded survey, obstacle recheck, wild landing and island rim OK');

// A landed carriage must ignore brakes and steering until the pilot lifts off.
const parked={x:t.x,y:t.y,z:t.z,yaw:t.yaw};
d.keys.add('KeyS');run(30);d.keys.delete('KeyS');
assert.ok(t.landed && distance(t,parked)===0 && Math.abs(t.y-parked.y)<.001,'brake cannot drag a parked train');
d.keys.add('KeyA');run(20);d.keys.clear();
assert.ok(t.landed && Math.abs(t.yaw-parked.yaw)<.001 && distance(t,parked)===0,'steering cannot move a parked train');

// Manual traction responds promptly, holds power through the ramp, and
// coasts with inertia once released. Braking distance matches the HUD.
const c=createFlightControl(()=>{}), car=c.train;
c.overlook({x:0,y:600,z:0,yaw:0});
car.x=0;car.z=0;
c.keys.add('KeyW');for(let i=0;i<100;i++) c.update(.02);
assert.ok(car.speed>12 && car.speed<22,'manual traction '+car.speed.toFixed(2));
assert.ok(car.power>.9,'traction power '+car.power.toFixed(2));
c.keys.delete('KeyW');
const released=car.speed;
for(let i=0;i<100;i++) c.update(.02);
assert.ok(car.power<.001 && car.brake<.001,'coasting reports neither traction nor brake');
assert.ok(car.speed<released+1.5 && car.speed>released-2,'coasting keeps momentum');
const braking=car.speed, stopX=car.x, stopZ=car.z, predicted=car.stoppingDistance;
c.keys.add('KeyS');
let brakeFrames=0;
while(car.speed>0 && brakeFrames<600){c.update(.02);brakeFrames++;}
const stoppedAt=Math.hypot(car.x-stopX,car.z-stopZ);
assert.ok(car.speed===0 && stoppedAt>0,'service brake stops the train');
assert.ok(stoppedAt<=predicted*1.12,'braking distance advisory '+stoppedAt.toFixed(1)+' vs '+predicted.toFixed(1));
for(let i=0;i<20;i++) c.update(.02);
assert.ok(car.speed===0 && Math.hypot(car.x-stopX,car.z-stopZ)===stoppedAt,'holding the brake never reverses');
c.keys.delete('KeyS');c.update(.02);
c.keys.add('KeyS');for(let i=0;i<100;i++) c.update(.02);
assert.ok(car.speed<-6,'a fresh brake pull from rest reverses '+car.speed.toFixed(2));
c.keys.delete('KeyS');c.update(.02);
c.keys.add('KeyW');
for(let i=0;i<250 && car.speed!==0;i++) c.update(.02);
assert.ok(car.speed===0,'holding forward traction brakes a reverse without flipping direction');
c.keys.delete('KeyW');c.update(.02);
c.keys.add('KeyW');for(let i=0;i<60;i++) c.update(.02);
assert.ok(car.speed>3,'a fresh traction pull accelerates forward');
c.keys.clear();

// Speed-dependent steering: the nose pivots freely while hovering, but a
// fast turn needs a wide arc and banks the cabin.
c.overlook({x:0,y:600,z:0,yaw:0});
c.keys.add('KeyA');for(let i=0;i<50;i++) c.update(.02);
const hoverYaw=car.yaw;
assert.ok(hoverYaw>.45 && Math.abs(car.steer)>.9,'hover pivot '+hoverYaw.toFixed(2));
c.keys.clear();c.overlook({x:0,y:600,z:0,yaw:0});
c.speed(70);
for(let i=0;i<1200 && Math.abs(car.speed-70)>.01;i++) c.update(.02);
for(let i=0;i<120;i++) c.update(.02);
c.keys.add('KeyA');for(let i=0;i<180;i++) c.update(.02);
const before=car.yaw;c.update(.02);
const rate=Math.abs(Math.atan2(Math.sin(car.yaw-before),Math.cos(car.yaw-before)))/.02;
assert.ok(rate<.3,'fast steering radius '+(70/Math.max(rate,1e-6)).toFixed(0)+'m');
assert.ok(car.steer>.9 && car.roll>.08,'bank into turn '+car.roll.toFixed(3));
c.keys.clear();
// A governor cruise holds its set speed and can be cancelled to a hover.
c.overlook({x:0,y:600,z:0,yaw:0});
c.speed(24);for(let i=0;i<400;i++) c.update(.02);
assert.ok(Math.abs(car.speed-24)<.05,'governor holds cruise '+car.speed.toFixed(2));
c.stop();for(let i=0;i<400 && car.speed>0;i++) c.update(.02);
assert.ok(car.speed===0 && car.governor && car.target===0,'stop engages the holding brake');
console.log('manual traction, coasting, service brake, reverse interlock and speed-dependent steering OK');
const start=site(0,0);
for(let i=0;i<380;i++) site(i,-500);
assert.deepEqual(start,site(0,0));
assert.equal(closest(start.x,start.z).id,start.id);
assert.ok(nearby(0,0,420).some(s=>s.id===start.id));
globalThis.self={};
const {generate}=await import('../apps/web/train/terrain-worker.js');
for(const cx of [-2,0,741]) for(let lod=0;lod<4;lod++){
  const tile=generate(cx,0,lod), right=generate(cx+1,0,lod);
  const n=SIZE/(2<<lod);
  for(let i=0;i<=n;i++){
    const h=tile.positions[3*(i*(n+1)+n)+1];
    assert.ok(Number.isFinite(h));
    assert.ok(Math.abs(h-right.positions[3*i*(n+1)+1])<.01,'seam');
  }
  assert.ok(tile.indices.every(i=>i<tile.positions.length/3));
}
console.log('flight, approach, landing, airborne door, deterministic atlas and tile borders OK');
