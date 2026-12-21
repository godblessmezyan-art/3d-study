import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {village,penPoint,pasture,blocked,rooftop,fields} from '../apps/web/train/valley/plan.js';
import {createDailyLife} from '../apps/web/train/valley/daily.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {farmTarget,flock,grazing,innGuests,rows,tend,workday} from '../apps/web/train/valley/workday.js';
import {inn,hall} from '../apps/web/train/rooms/plan.js';
import {surface} from '../apps/web/train/airspace.js';
import {territory} from '../apps/web/train/atlas.js';
import {createLife} from '../apps/web/train/life.js';
import {createAdventure} from '../apps/web/train/adventure/ledger.js';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const net=createNetwork(),daily=createDailyLife(net);
const from=net.roads.find(r=>r.key==='stationPath').points[0];
const route=net.route(from,farmTarget.anchor,false);
assert.ok(route.distance>0);
assert.equal(fields.filter(f=>f!==pasture).length,7);
for(const [u,v,expected] of [[9,0,false],[8,0,false],[9,3,true],[0,11,true],[-9,0,true],[-7.85,0,true]]) {
  const {x,z}=penPoint(u,v);
  assert.equal(blocked(x,z),expected);
}
assert.ok(rooftop(pasture.x,pasture.z)>=pasture.y+2);
const ids=[...flock,...rows,...innGuests(19,0),inn.host,hall.host,...daily.jobs].map(v=>v.id);
assert.equal(new Set(ids).size,ids.length);
assert.ok(ids.every(k=>/^sb-[a-f0-9]{16}$/.test(k)));
const animals=(h,t)=>grazing(h,t,pasture.x,pasture.z);
assert.deepEqual(grazing(9,1,0,0),[]);
assert.deepEqual(animals(9,37),animals(9,37));
let poses=0;
for(const h of [5.7,8,12,19.52,23])for(let i=0;i<250;i++) {
  const sample=animals(h,i*.33);
  assert.equal(sample.length,9);
  for(const [k,p] of sample.entries()) {
    assert.equal(p.id,flock[k].id);
    assert.ok(!blocked(p.x,p.z,.67));
    assert.ok(gap(p,pasture)<10.6);
    assert.equal(p.y,surface(p.x,p.z));
    assert.ok(sample.every(other=>other===p || gap(other,p)>1.85));
    if(h===23) {
      assert.equal(p.walk,0);
      assert.equal(p.rest,1);
      assert.equal(gap(p,penPoint(p.u,p.v)),0);
    }
    poses++;
  }
}
for(const row of rows) {
  let last=tend(row,0),strokes=0;
  for(let i=1;i<=800;i++) {
    const p=tend(row,i/10);
    assert.ok(!blocked(p.x,p.z,.42) && gap(p,last)<.13);
    assert.ok(gap(p,row.field)<11.2 && p.work*p.stride===0);
    if(p.work>.97 && last.work<=.97)strokes++;
    last=p;
  }
  assert.ok(strokes>=18);
  assert.ok(gap(tend(row,0),last)<1e-6);
}
const shifts=h=>workday({people:[]},h,11,village.x,village.z).people.length;
assert.deepEqual([4,8,12.5,15.5,22].map(shifts),[0,4,1,4,0]);
assert.deepEqual([2,8,12,16,19,23.4].map(h=>innGuests(h,5).length),[0,2,2,0,4,1]);
let record;
const store={getItem:()=>record,setItem:(_,v)=>{record=v;}};
createAdventure(net,store).track(farmTarget.key);
assert.equal(createAdventure(net,store).state.tracking,farmTarget.key);

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const scene=new T.Scene(),camera=new T.PerspectiveCamera(75,1.6,.1,500);
scene.userData.terrain={marches:'ready'};
const doors={room:null,inside:()=>doors.room,action:()=>null};
const life=createLife(scene,net,undefined,doors);
const mesh=name=>scene.getObjectByName(name);
function view({x,z},hour,time,low=false) {
  camera.position.set(0,surface(x,z)+1.65,0);
  life.update(x,z,x,z,time,hour>=20?1:0,low,territory(x,z).capital,camera,hour);
  scene.traverse(m=>{
    if(!m.isInstancedMesh || !m.visible)return;
    assert.ok(m.count<=m.instanceMatrix.count,m.name);
    assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite),m.name);
  });
}
for(const low of [false,true]) {
  view(pasture,8,10,low);
  assert.equal(mesh('pasture-wool').count,9);
  assert.equal(mesh('pasture-legs').count,36);
  assert.equal(mesh('pasture-horns').count,2);
  assert.ok(mesh('work-hoe').count>0);
  view(pasture,22,13,low);
  assert.equal(mesh('work-hoe').count,0);
}
for(const [key,load,back] of [['quay','fruit',false],['cargo','tea',true],['mill','flour',true],['baker','bread',false]]) {
  const j=daily.jobs.find(j=>j.key===key);
  for(const returning of [true,false]) {
    const time=(2.5+Number(returning)-2*j.offset)*j.timing.leg;
    const p=daily.sample(9,time,0,0,9000).people.find(v=>v.id===j.id);
    assert.equal(p.load,back===returning?load:undefined);
    view(p,9,time);
    if(p.load)assert.ok(mesh('work-'+load).count>0);
  }
}
doors.room=inn;
view(inn.lot,19,18);
assert.equal(mesh('work-cup').count,4);
assert.equal(mesh('work-boots').count,8);
assert.equal(mesh('pasture-wool').count,0);
const guest=innGuests(19,18)[0];
assert.equal(life.near(guest).id,guest.id);
view(inn.lot,1,24);
assert.equal(mesh('work-cup').count,0);
assert.equal(life.near(guest),undefined);
life.dispose();
assert.equal(scene.children.length,0);
console.log({stage:10,flock:flock.length,poses,rows:rows.length,guests:innGuests(19,0).length,
  loads:4,route:Math.round(route.distance)});
