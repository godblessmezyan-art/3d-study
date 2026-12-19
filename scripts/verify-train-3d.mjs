import assert from 'node:assert/strict';
import { createFlightControl, distance, surface, islands } from '../apps/web/train/navigation.js';
import { site, capitals, nearby, closest } from '../apps/web/train/atlas.js';
import { ground, SIZE } from '../apps/web/train/land.js';
import { createIslands } from '../apps/web/train/levitation.js';
import { createMovement } from '../apps/web/train/movement.js';
const d=createFlightControl(()=>{}),t=d.train;
Object.assign(globalThis,{innerWidth:1360,innerHeight:800});
const m=createMovement(t,{obstacles:[]},{blocked:()=>false});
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
m.go('door',true);m.update(.01,{close:0},false);assert.ok(!m.body.door);
for(const dest of capitals) visit(dest);
d.approach(site(-2003,9001));visit(site(-2003,9001));
// Breaking out of final approach cannot grant a landing in mid-air.
d.approach(capitals[0]);
d.navigate(capitals[0]);
for(let i=0;i<1000 && !(distance(t,capitals[0].port)<.01 && t.climb<-3);i++) d.update(.05);
assert.ok(distance(t,capitals[0].port)<.01 && t.altitude>20 && t.climb<-3);
d.keys.add('KeyA');d.update(.05);d.clear();run(10);
assert.ok(!t.destination && !t.landing && !t.landed && t.altitude>10);
m.go('door',true);m.update(.02,{close:0},false);assert.ok(!m.body.door);

// A level outer island is a deterministic wild landing pad. Obstructing
// its centre exercises the search, sideways approach and final checks.
const sky=capitals[1], island=islands(sky)[1];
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
  if(!t.landed) assert.ok(!m.body.door);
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
console.log('flight, approach, landing, cabin lock, deterministic atlas and tile borders OK');
