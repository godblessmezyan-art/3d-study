import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {blocked as valley} from '../apps/web/train/valley/plan.js';
import {blocked as east} from '../apps/web/train/marches/plan.js';
import {obstructed} from '../apps/web/train/saints/plan.js';
import {surface} from '../apps/web/train/airspace.js';
import {createAdventure,saveKey,occupied} from '../apps/web/train/adventure/ledger.js';
import {interval,gates} from '../apps/web/train/adventure/encounters.js';
import {createEncounterScenery} from '../apps/web/train/adventure/scenery.js';
import {artist} from '../apps/web/train/life.js';

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const net=createNetwork(),storage={
  raw:null,getItem(k){assert.equal(k,saveKey);return this.raw;},
  setItem(k,v){assert.equal(k,saveKey);this.raw=v;},
};
let game=createAdventure(net,storage);
const reload=()=>{game.flush();game=createAdventure(net,storage);};
const event=k=>game.events.get('event/'+k);
const foot=({x,z})=>({x,z,y:surface(x,z)+1.65,walking:true});
const here=k=>foot(event(k).goal);
const play=(k,id,h=9)=>game.events.act(event(k).token,id,here(k),h);
const round=()=>game.advance(interval,1);
const ids=new Set();
function inspect(g) {
  assert.match(g.id,/^sb-[a-f0-9]{16}$/);
  assert.ok(!ids.has(g.id),g.name);
  ids.add(g.id);
  assert.ok(!valley(g.x,g.z) && !east(g.x,g.z) && !occupied(g.x,g.z) && !obstructed(g.x,g.z),g.name);
  const route=g.area==='valley'?'stationPath':g.area==='city'?'cityPath':'templePath';
  const path=net.route(net.roads.find(r=>r.key===route).points[0],g.anchor,false);
  assert.ok(path.distance>0,g.name);
}

assert.equal(game.events.list().length,5);
game.events.list().forEach(e=>inspect(e.goal));
inspect(gates[1]);
for(const e of game.events.list()) {
  const h=['stars','festival'].includes(e.kind)?21:9;
  const p=here(e.kind);
  assert.equal(game.events.near(p,h),e);
  for(const bad of [{...p,x:p.x+5},{...p,y:p.y+4},{...p,walking:false}])
    assert.equal(game.events.act(e.token,e.choices[0].id,bad,h),undefined);
  assert.equal(game.events.act(e.token,'invalid',p,h),undefined);
}
assert.equal(play('stars','新月',5),undefined);
assert.equal(play('festival','light',17.99),undefined);
assert.equal(play('wagon','repair',20),undefined);
assert.equal(play('fair','buy',19),undefined);
assert.equal(game.state.coins,24);
const offer=event('fair'),request=event('help');
game.advance(interval-.25,1);
assert.equal(game.events.remaining,1);
assert.ok(!play('help','help').stay);
const parcel=event('help').goal;
inspect(parcel);
assert.equal(game.events.act(request.token,'help',here('help'),9),undefined);
game.advance(.25,1);
assert.equal(game.events.remaining,interval);
reload();
assert.equal(game.state.tracking,request.key);
assert.equal(event('help').goal.id,parcel.id);
assert.notEqual(event('fair').goal.id,offer.goal.id);
inspect(event('fair').goal);
assert.equal(game.events.act(offer.token,'buy',here('fair'),9),undefined);
play('help','help');
reload();
assert.equal(event('help').step,2);
const final=event('help').token;
play('help','help');
assert.equal(game.events.act(final,'help',here('help'),9),undefined);
assert.equal(game.state.coins,36);
assert.equal(game.economy.data.rep.town,1);
assert.equal(game.state.tracking,null);
reload();
assert.ok(event('help').done);
assert.equal(play('help','help'),undefined);

assert.ok(play('wagon','share').error);
game.state.bag.wine=1;
game.economy.data.stock.town.pear=19;
assert.ok(play('wagon','share').message);
assert.equal(game.state.bag.wine,0);
assert.equal(game.economy.data.stock.town.pear,20);
assert.equal(game.economy.data.latest.units,1);
assert.equal(game.economy.data.rep.town,2);
assert.equal(game.state.coins,50);
game.state.bag.pear=game.economy.rank().slots;
assert.ok(play('fair','buy').error);
game.state.bag.pear=0;
game.state.coins=0;
assert.ok(play('fair','buy').error);
game.state.coins=50;
const {price,item}=event('fair');
assert.ok(play('fair','buy').message);
assert.equal(game.state.coins,50-price);
assert.equal(game.state.bag[item.key],1);
assert.equal(play('fair','buy'),undefined);

const job=game.economy.order('town');
game.contract('accept',job.id,here('stars'),3);
assert.ok(play('stars','晨星',3).stay);
assert.equal(event('stars').step,1);
assert.ok(play('stars','新月',3).stay);
assert.equal(event('stars').step,0);
play('stars','晨星',3);
assert.equal(play('festival','light',18).stay,false);
const next=event('festival').goal;
round();
reload();
assert.equal(game.economy.order('town').id,job.id);
assert.equal(event('festival').goal,next);
assert.equal(game.events.act(event('festival').token,'light',foot(gates[1]),21),undefined);
assert.equal(play('festival','light',21).stay,false);
assert.equal(game.economy.data.rep.city,1);
assert.equal(play('stars','太阳',2).stay,true);
assert.equal(play('stars','新月',2).stay,false);
assert.equal(game.state.coins,50-price+28);
assert.equal(event('stars').count,1);
inspect(event('fair').goal);
assert.equal(event('fair').goal.area,'city');
round();
reload();
assert.equal(event('fair').goal,offer.goal);
assert.equal(event('festival').count,1);
assert.ok(!event('festival').done);
play('help','help');
inspect(event('help').goal);
assert.equal(ids.size,10);
play('help','help');play('help','help');
assert.equal(game.economy.rank().slots,20);
assert.equal(event('help').count,2);
assert.deepEqual(game.state.steps,{honey:0,pear:0,ruin:0});

// Walkable roads, stable floating origin, no invisible stalls after closing.
const scene=new T.Scene(),demo=createAdventure(net);
const view=createEncounterScenery(scene,artist,demo.events);
const station={x:249,z:304};
const traveler=()=>view.update(station,0,0,9,0,false).find(person=>person.index===810);
const waiting=traveler().id;
function fetchParcel() {
  const e=demo.events.get('event/help');
  demo.events.act(e.token,'help',foot(e.goal),9);
}
fetchParcel();
assert.equal(traveler().id,waiting);
assert.match(traveler().line,/等你/);
assert.equal(scene.getObjectByName('encounter-parcel').visible,true);
fetchParcel();
assert.equal(traveler().id,waiting);
assert.match(traveler().line,/绳结/);
assert.equal(scene.getObjectByName('encounter-parcel').visible,false);
for(let i=0;i<3;i++) {
  for(const e of demo.events.list()) {
    const {x,z,anchor}=e.goal;
    const h=['stars','festival'].includes(e.kind)?21:9;
    const pos={x:anchor[0],z:anchor[1]};
    const people=view.update(pos,256,0,h,12,false);
    assert.ok(people.length<=4 && people.every(p=>Number.isFinite(p.y)));
    assert.ok(view.blocked(x,z),e.kind);
    assert.ok(!view.blocked(pos.x,pos.z),e.kind);
    if(e.kind==='festival')assert.ok(!view.blocked(1826,22));
    if(e.kind==='fair') {
      view.update(pos,0,0,21,0,true);
      assert.ok(!view.blocked(x,z));
      view.update({x,z},0,0,9,0,true);
      assert.ok(!view.blocked(x,z));
      view.update(pos,0,0,9,0,true);
      assert.equal(scene.getObjectByName('encounter-fair').position.x,x);
    }
  }
  demo.advance(interval,1);
}
view.update({x:0,z:0},0,0,21,0,true);
assert.ok(scene.children.every(m=>!m.visible));
view.dispose();
assert.equal(scene.children.length,0);
storage.raw=JSON.stringify({version:1,coins:32,steps:{pear:1}});
reload();
assert.equal(game.state.coins,32);
assert.equal(game.state.steps.pear,1);
assert.equal(event('help').step,0);
storage.raw=JSON.stringify({version:2,tracking:'event/fiction',encounters:{stars:{step:4,round:999,won:42,count:-1}}});
reload();
assert.equal(game.state.tracking,null);
assert.deepEqual(game.events.records.stars,{won:-1,count:0,step:0,round:null});
console.log({stage:11,encounters:5,locations:ids.size,marketStops:3,round:interval,legacySave:true});
