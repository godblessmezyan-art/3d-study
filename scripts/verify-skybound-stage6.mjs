import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {createDailyLife,counters,marketOpen,onDuty,positionOn} from '../apps/web/train/valley/daily.js';
import {blocked as valley,deck} from '../apps/web/train/valley/plan.js';
import {blocked as east} from '../apps/web/train/marches/plan.js';
import {obstructed} from '../apps/web/train/saints/plan.js';
import {blocked as lake} from '../apps/web/train/mere/plan.js';
import {surface} from '../apps/web/train/airspace.js';
import {WATER} from '../apps/web/train/land.js';
import {territory} from '../apps/web/train/atlas.js';
import {createLife} from '../apps/web/train/life.js';

const net=createNetwork(), daily=createDailyLife(net);
const {jobs,relays,sample,overview,capacity}=daily;
const ids=[...counters,...jobs,...relays.map(j=>j.escort)].map(p=>p.id);
assert.equal(capacity,64);
assert.equal(ids.length,capacity);
assert.equal(new Set([...ids,...relays.map(j=>j.cartId)]).size,capacity+8);
assert.equal(relays.length,8);
assert.equal(counters.length,12);
for(const [owner,start,end] of [['town',6.5,18.5],['city',8,20]]) {
  assert.deepEqual([start-.01,start,end-.01,end].map(t=>marketOpen(owner,t)),[false,true,true,false]);
}
assert.deepEqual([18.99,19,23.99,0,5.99,6].map(t=>onDuty(t,[19,6])),[false,true,true,true,true,false]);
const all=(hour,t=22)=>sample(hour,t,0,0,5000);
const morning=all(10),night=all(22);
assert.equal(morning.people.filter(p=>p.vendor).length,12);
assert.equal(morning.carts.length,8);
assert.equal(night.carts.length,0);
assert.equal(night.people.length,6);
assert.ok(night.people.every(p=>p.lantern));
assert.equal(all(7).people.filter(p=>p.vendor).length,4);
assert.equal(all(19).people.filter(p=>p.vendor).length,8);
assert.deepEqual(sample(10,9,-9000,-9000),{people:[],carts:[]});
assert.deepEqual(morning,createDailyLife(createNetwork()).sample(10,22,0,0,5000));
assert.deepEqual(all(10),morning);
assert.deepEqual([5.99,6,18.99,19].map(t=>overview(t,22).carts.length),[0,8,8,0]);
assert.ok(relays.some(j=>j.roads.includes('jadeBridge')));
assert.ok(relays.some(j=>j.roads.includes('skySpan')));

let checks=0;
function clear(j,x,z,r) {
  checks++;
  if(valley(x,z,r)||east(x,z,r)||obstructed(x,z,r)||(deck(x,z)===null && lake(x,z,r))||!(surface(x,z)>WATER))
    assert.fail(j.key+' obstructed at '+x+', '+z);
}
for(const j of jobs) {
  assert.ok(j.roads.every(k=>net.roads.some(r=>r.key===k && r.kind!=='ferry')));
  const span=j.path.length-(j.cart?6:0),leg=span/j.speed+.65+j.dwell;
  const start=leg*2*(1-j.offset);
  assert.ok(span>0);
  for(const t of [start,start+leg]) {
    const rest=positionOn(j,t-4),moving=positionOn(j,t+1);
    assert.ok(rest.stopped && !moving.stopped && moving.travel>rest.travel);
    assert.ok(Math.abs(rest.travel-positionOn(j,t-.1).travel)<.0001);
    assert.notEqual(moving.back,rest.back);
    if(!j.cart)continue;
    const cart=overview(10,t+1).carts.find(c=>c.id===j.cartId);
    assert.equal(cart.cargo,moving.back?j.returning:j.outward);
    assert.equal(cart.goal,moving.back?j.origin:j.destination);
    const close=sample(10,t+1,cart.x,cart.z,4);
    assert.ok(close.people.some(p=>p.id===j.id && p.pushing && p.line.includes(cart.cargo)));
    assert.ok(close.people.some(p=>p.id===j.escort.id && p.escort));
  }
  // Test both directions, including the turning arc of the guide and handles.
  for(let t=0;t<2*leg;t+=.27) {
    const p=positionOn(j,t);
    if(!j.cart) {clear(j,p.x,p.z,.24);continue;}
    for(const [offset,radius] of [[0,.77],[-.62,.68],[.62,.68],[-1.21,.24],[2.12,.24]])
      clear(j,p.x+offset*Math.sin(p.yaw),p.z+offset*Math.cos(p.yaw),radius);
  }
}

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const scene=new T.Scene(),camera=new T.PerspectiveCamera(75,16/9,.1,500);
scene.userData.terrain={marches:'ready'};
const life=createLife(scene,net),lights=[new T.Vector3(),new T.Vector3()];
function view(x,z,hour,low=false) {
  const y=surface(x,z)+1.65;
  camera.position.set(0,y,0);
  life.update(x,z,x,z,22,hour>=20?1:0,low,territory(x,z).capital,camera,hour);
  life.lightRoad(lights,x,z);
  return {x,z,y};
}
const count=name=>scene.getObjectByName(name).count;
for(const c of counters) {
  const p=view(...c.front,10);
  assert.equal(life.near(p)?.id,c.id);
  assert.equal(life.sign(p),undefined);
  assert.equal(count('freight-'+c.owner),0);
  view(...c.front,22,true);
  assert.ok(life.sign(p)?.includes(c.owner==='town'?'06:30 至 18:30':'08:00 至 20:00'));
  assert.ok(count('freight-'+c.owner)>0);
  assert.ok(!life.local.people.some(v=>v.vendor));
}
for(const p of night.people) {
  view(p.x,p.z,22);
  assert.ok(count('patrol-lamp')>0);
  assert.ok(lights.some(v=>v.distanceTo(new T.Vector3(0,p.y+.65,0))<.3));
}
for(const p of morning.carts) {
  view(p.x,p.z,10);
  assert.equal(count('freight-wheels'),count('freight-frame')*2);
  assert.ok(count('freight-frame')>0 && count('resident-driver')>0);
  assert.ok(lights.every(v=>v.y===-1000));
  assert.equal(count('patrol-lamp'),0);
  assert.deepEqual(life.commerce(),overview(10,22));
}
life.dispose();
assert.equal(scene.children.length,0);
console.log({stage:6,residents:capacity,counters:counters.length,patrols:night.people.length,
  relays:relays.length,metres:Math.round(relays.reduce((a,j)=>a+j.path.length,0)),checks});
