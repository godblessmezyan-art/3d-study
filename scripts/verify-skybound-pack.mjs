import assert from 'node:assert/strict';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {saveKey,createAdventure,carried,quests,capacity} from '../apps/web/train/adventure/ledger.js';
import {createFleet,vehicles} from '../apps/web/train/adventure/fleet.js';
import {createMovement} from '../apps/web/train/movement.js';
import {createFlightControl,surface} from '../apps/web/train/navigation.js';
import {flightSnapshot,playerSnapshot} from '../apps/web/train/snapshots.js';

const net=createNetwork(),storage={
  getItem(k){assert.equal(k,saveKey);return this.raw;},
  setItem(k,v){assert.equal(k,saveKey);this.raw=v;},
};
function start(saved) {
  if(saved)storage.raw=JSON.stringify(saved);
  return createAdventure(net,storage);
}
const items=g=>g.inventory.list();
{
  const {inventory}=start({version:2,bag:{山岳之冠:1},inventory:{shortcut:'staff'}});
  assert.equal(inventory.shortcut,undefined);
  assert.ok(inventory.equip('staff'));
  for(const id of ['book','sword','staff','pear','unknown','群星之冕'])assert.equal(inventory.assign(id),false);
  for(const id of ['glass','lantern','山岳之冠']){
    assert.ok(inventory.assign(id));
    assert.equal(start().inventory.shortcut.key,id);
    assert.equal(start().inventory.weapon,'staff');
  }
  assert.ok(inventory.assign(null));
  assert.equal(start().inventory.shortcut,undefined);
}
assert.equal(capacity,16);
for(const version of [1,2]) {
  const old=start({version,bag:{silk:8}});
  assert.equal(carried(old.state),8);
  assert.ok(old.inventory.use('parcel').ok);
  assert.equal(carried(start().state),11);
  let game=start({version,coins:123,bag:{silk:capacity-2},steps:{pear:1,ruin:2}});
  const held=items(game);
  assert.equal(held.find(i=>i.quest==='pear').type,'委托');
  assert.equal(held.find(i=>i.quest==='ruin').name,quests[2].seal);
  assert.match(game.inventory.use('parcel').error,/3 格/);
  assert.equal(game.inventory.data.claimed,false);
  assert.equal(carried(game.state),capacity-2);
  assert.equal(game.state.coins,123);
  assert.equal(game.inventory.use('silk'),undefined);
  assert.equal(game.inventory.use('quest-pear'),undefined);
  assert.equal(game.inventory.use('pear'),undefined);
  assert.equal(game.inventory.use('not-an-item'),undefined);
  assert.equal(game.inventory.use('__proto__'),undefined);
  const {x,z}=quests[1].stages[1],stall={x,z,y:surface(x,z)+1.65};
  assert.ok(game.act('pear',1,{...stall,walking:true},10));
  game=start();
  assert.equal(items(game).find(i=>i.quest==='pear').name,quests[1].seal);
  assert.equal(carried(game.state),capacity-2);
  assert.ok(game.trade('silk','sell',{...stall,walking:true},10));
  assert.ok(game.inventory.use('parcel').ok);
  assert.equal(carried(game.state),capacity);
  for(let i=0;i<2;i++) {
    assert.equal(game.inventory.use('book').action,'read');
    assert.equal(items(game).filter(i=>i.key==='book').length,1);
    assert.equal(carried(game.state),capacity);
  }
  assert.equal(game.inventory.use('parcel'),undefined);
  assert.equal(items(game).find(i=>i.key==='pear').count,2);
  for(const id of ['lantern','glass','pear','tea'])assert.ok(game.inventory.use(id).ok);
  assert.ok(game.inventory.zoom);
  assert.equal(game.inventory.use('pear'),undefined);
  assert.equal(game.inventory.use('tea'),undefined);
  assert.equal(game.state.bag.pear,1);
  assert.equal(items(game).some(i=>i.key==='tea'),false);
  game.advance(12,10);
  game.flush();
  game=start();
  assert.equal(game.inventory.zoom,false);
  assert.deepEqual(game.inventory.data,{claimed:true,lantern:true,pear:48,tea:108});
  assert.equal(game.inventory.use('parcel'),undefined);
  game.advance(48,10);
  assert.ok(game.inventory.use('pear').ok);
  game.advance(120,10);
  assert.equal(game.inventory.data.tea,0);
  assert.equal(game.inventory.data.pear,0);
  assert.equal(carried(game.state),capacity-3);
}

let game=start({version:2,inventory:{pear:-5,tea:400,lantern:'x'},fleet:{metres:987,active:'ufo',owned:['ufo'],paint:'indigo'}});
assert.deepEqual(game.inventory.data,{claimed:false,lantern:false,pear:0,tea:0});
assert.deepEqual(game.fleet.data,{metres:987,active:'train',owned:['train','bike','mech'],paint:'jade',ground:'bike'});
assert.ok(!game.fleet.equip('train','ruby')&&!game.fleet.equip('ufo'));
assert.ok(!game.fleet.collect('ufo')&&!game.fleet.collect('unknown'));
const fly=(metres,source='solo',aboard=true)=>game.fleet.record(metres,source,aboard);
fly(400);
fly(490,'room/1');
fly(510,'room/1',false);
fly(520,'room/1');
fly(530,'room/2');
fly(3700,'room/2');
fly(0);
assert.equal(game.fleet.data.metres,987);
assert.equal(fly(13),'绯霞之翼');
assert.ok(game.fleet.equip('train','ruby'));
game=start();
assert.equal(game.fleet.data.paint,'ruby');
for(let m=0;m<=4000;m+=100)fly(m);
assert.equal(game.fleet.data.metres,5000);
assert.ok(game.fleet.equip('train','indigo'));
assert.ok(!game.fleet.equip('train','unknown'));
assert.ok(!game.fleet.equip('ufo','jade'));
assert.ok(!game.fleet.owns(vehicles[1]));
fly(4015);
game.flush();
game=start();
assert.equal(game.fleet.data.metres,5015);
assert.equal(game.fleet.data.paint,'indigo');
assert.ok(game.fleet.equip('mech'));
game=start();
assert.equal(game.fleet.data.ground,'mech');
assert.equal(game.fleet.data.active,'train');
assert.equal(game.fleet.data.paint,'indigo');
assert.equal(createFleet({ground:'ufo'},()=>{}).data.ground,'bike');
assert.ok(game.fleet.equip('train','jade'));

// Exercise model acquisition, switching and restoration with test-only entries.
// This does not give the unreleased second vehicle a gameplay implementation.
const catalog=[...vehicles,{id:'mileage',available:true,name:'Test',unlock:50},{id:'reward',available:true}];
let fleet=createFleet(null,()=>{},catalog);
assert.ok(!fleet.equip('mileage')&&!fleet.collect('mileage'));
fleet.record(0,'a',true);
assert.equal(fleet.record(50,'a',true),'Test');
assert.ok(fleet.equip('mileage'));
assert.ok(fleet.collect('reward')&&!fleet.collect('reward'));
assert.ok(fleet.equip('reward'));
fleet=createFleet(fleet.data,()=>{},catalog);
assert.equal(fleet.data.active,'reward');
assert.ok(fleet.equip('train'));
assert.equal(fleet.data.paint,'jade');
assert.equal(fleet.owns(vehicles[1]),false);

const {train}=createFlightControl(()=>{});
assert.equal(flightSnapshot({...train,paint:'ufo'}).paint,'jade');
assert.equal(flightSnapshot({...train,paint:'indigo'}).paint,'indigo');
globalThis.innerWidth=1200;
globalThis.innerHeight=900;
const motion=createMovement(train,{obstacles:[]},{});
motion.go('walk',true);
motion.keys.add('KeyW');
const measure=boost=>{
  motion.update(.04,{close:0},true,null,boost);
  return motion.body.speed;
};
const walk=measure();
assert.ok(Math.abs(measure({pear:10})-walk*1.2)<1e-6);
motion.keys.add('ShiftLeft');
const sprint=measure();
motion.keys.delete('ShiftLeft');
motion.stick.running=true;
assert.ok(Math.abs(measure({tea:5})-sprint*1.15)<1e-6);
motion.clear();
assert.ok(!motion.stick.running);
assert.ok(!motion.mount('bike'));
const t={...train,x:100,z:82,y:12,landed:true};
let wall=Infinity,indoors=false;
const field=createMovement(t,{obstacles:[]},{
  blocked:(x,z,margin)=>Math.abs(x-wall)<.17+margin,
  roomHeight:()=>indoors?12:null,
});
const b=field.body;
field.go('field',true);
indoors=true;
assert.ok(!field.mount('mech'));
indoors=false;
assert.ok(!field.mount('ufo'));
assert.ok(field.mount('bike'));
b.yaw=-Math.PI/2;
field.keys.add('KeyW');
const tick=dt=>field.update(dt,{close:0},false,null,{tea:30,pear:30});
tick(.1);
assert.ok(Math.abs(b.speed-22)<1e-6);
field.keys.add('ShiftLeft');
tick(.15);
assert.ok(Math.abs(b.speed-36)<1e-6 && b.stamina===100 && !b.running);
assert.equal(field.eye.x,b.x);
const snapshot=playerSnapshot(field);
assert.equal(snapshot.mount,'bike');
field.mount(null);
field.restore(snapshot);
assert.equal(b.mount,'bike');
wall=snapshot.x+2;
tick(.15);
assert.ok(field.location().x<wall-.33 && field.location().x>snapshot.x);
wall=Infinity;
field.clear();
assert.ok(field.mount('mech'));
field.stick.y=-1;
field.stick.running=true;
tick(.08);
assert.ok(Math.abs(b.speed-24)<1e-6 && b.stamina===100);
field.clear();
const startY=b.y;
assert.ok(field.jump() && !field.mount('bike'));
for(let i=0;i<16;i++)tick(.04);
assert.ok(b.y-startY>3.3 && b.mount==='mech');
for(let i=0;i<17;i++)tick(.04);
assert.ok(b.grounded && b.health===100);
b.combat=true;
tick(.04);
assert.equal(b.mount,null);
assert.ok(!field.mount('bike'));
b.combat=false;
assert.ok(field.mount('mech'));
field.go('walk',true);
assert.equal(b.mount,null);
assert.ok(!('mount' in playerSnapshot(field)));
console.log('Ground vehicles OK: separate save, keyboard, stick, stamina, jump, collision, restore and dismount');
console.log('Pack OK: migration, capacity, quests, trading, tools, timed movement, fleet unlock, model switching, paint and UFO lock');
