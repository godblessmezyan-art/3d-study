import assert from 'node:assert/strict';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {zone} from '../apps/web/train/combat/zones.js';
import {surface} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {settlementsBlock} from '../apps/web/train/combat/collision.js';
import {createAdventure} from '../apps/web/train/adventure/ledger.js';
import {createNetwork} from '../apps/web/train/valley/network.js';

const pose=(x,z,yaw=0)=>({mode:'field',x,z,y:surface(x,z)+1.65,yaw,pitch:0,grounded:true});
const a={id:'a',rider:{}},b={id:'b',rider:{}};
let t,s,last,log,seq;
function setup(z=45,gap=2) {
  t=0;seq={a:0,b:0};log=[];
  a.state=pose(160,z);b.state=pose(160,z-gap,Math.PI);
  s=createCombat({at:0},e=>log.push(last=structuredClone(e)),(p,state)=>p.state=state);
  s.join(a);s.join(b);
}
const step=dt=>s.advance(t+=dt);
const fighter=p=>last.fighters.find(f=>f.id===p.id);
const send=(p,action,extra={})=>s.intent(p,{action,seq:++seq[p.id],match:last.match,...extra});
const challenge=()=>send(a,'invite',{target:b.id});
function start() {
  challenge();
  assert.equal(last.phase,'invite');
  send(a,'accept');
  assert.equal(last.phase,'invite');
  send(b,'accept');
  assert.equal(last.phase,'countdown');
  send(a,'attack');step(3001);
  assert.equal(last.phase,'fight');
  assert.equal(fighter(b).health,100);
}
assert.ok(!surveySite(156.25,82,0,settlementsBlock).issue);
assert.equal(zone(pose(-395,-48)),'safe');
const world=battlefield({});
assert.ok(!world.clear(pose(175,51),pose(178,51)),'arcade wall');
assert.ok(!battlefield({flight:{landed:true,x:160,y:21,z:44,yaw:0}}).clear(pose(157,44),pose(163,44)));
setup();
send(a,'attack',{winner:a.id,damage:1000});
assert.equal(last.phase,'peace');
a.state.mode='walk';challenge();assert.equal(last.phase,'peace');
setup();send(b,'equip',{weapon:'forged'});assert.equal(fighter(b).weapon,'sword');
send(b,'equip',{weapon:null});challenge();assert.equal(last.phase,'peace');
setup();challenge();send(b,'decline');assert.equal(last.phase,'peace');
setup();challenge();step(16000);assert.equal(last.phase,'peace');
setup();start();step(300);
assert.equal(s.move(a,pose(160,42.9),0),false,'cannot cross an opponent');
step(50);
assert.equal(s.move(a,pose(160,45.1),0),false,'stale position revision');
assert.ok(s.move(a,pose(160,45.1),fighter(a).revision));
assert.equal(s.move(a,{...a.state,mode:'walk'},fighter(a).revision),false,'no boarding during a match');
setup();start();
assert.equal(s.move(a,pose(160,56),0),false,'teleport rejected');
send(a,'attack',{damage:999,health:0,winner:'a',weapon:'great'});
step(240);
assert.equal(fighter(b).health,77);
send(a,'attack');step(600);
send(a,'attack',{seq:seq.a-1});step(720);
assert.equal(fighter(b).health,77,'cooldown and replay');
send(b,'block');send(a,'attack');step(720);
assert.equal(fighter(b).health,73);
step(650);send(b,'dodge');send(a,'attack');step(690);
assert.equal(fighter(b).health,73);
assert.ok(b.state.z<42);
send(a,'attack');step(680);assert.equal(fighter(b).health,73,'out of range');
s.leave(a,false);const frozen=last.at;step(13000);s.join(a);
assert.equal(last.at,frozen);assert.equal(fighter(b).health,73);
setup(72);start();assert.equal(last.mode,'field');
const firstMatch=last.match;
send(a,'attack',{match:firstMatch-1});
step(250);assert.equal(fighter(b).health,100,'old match cannot hit');
a.state.yaw=Math.PI;send(a,'attack');step(660);
assert.equal(fighter(b).health,100,'back turned');
a.state.yaw=0;
send(a,'heavy');step(500);s.leave(b,false);step(4300);s.join(b);
step(300);assert.equal(fighter(b).health,60);
step(530);send(a,'equip',{weapon:'spear'});step(460);
for(let i=0;i<3;i++){send(a,'attack');step(860);}
assert.equal(last.phase,'result');assert.equal(last.winner,a.id);
assert.equal(fighter(b).health,0);step(4600);assert.equal(last.phase,'peace');assert.equal(fighter(b).health,100);
for(const key of ['bow','staff']){
  setup(49,9);send(a,'equip',{weapon:key});step(500);start();
  send(a,'attack');step(450);
  assert.equal(last.shots.length,1);
  assert.equal(fighter(b).health,100);
  step(1000);
  assert.equal(fighter(b).health,key==='bow'?80:73);
  assert.equal(last.shots.length,0);
  step(1000);assert.equal(fighter(b).health,key==='bow'?80:73,'one hit per missile');
  assert.ok(key==='bow'||fighter(a).mana<100);
}
setup();start();
send(b,'dodge');send(a,'attack');
step(260);assert.equal(fighter(b).health,100);
setup();start();
send(a,'heavy');step(140);send(b,'attack');step(990);
assert.equal(fighter(a).health,77);
assert.equal(fighter(b).health,100,'stagger interrupts windup');
setup();start();
a.state.yaw=Math.PI;
for(let i=0;i<15;i++){send(a,'attack');step(645);}
assert.ok(log.filter(e=>e.fighters[0].action?.kind==='attack').length);
assert.ok(new Set(log.map(e=>e.fighters[0].action?.serial).filter(Boolean)).size<16,'stamina caps spam');
setup();start();step(90500);assert.equal(last.phase,'result');assert.equal(last.winner,undefined);
setup();start();send(a,'yield');assert.equal(last.winner,'b');
s.leave(b,true);assert.equal(last.phase,'peace');

const store={setItem(k,v){this.data=v;},getItem(){return this.data;}};
const pack=()=>createAdventure(createNetwork(),store).inventory;
{
  pack().equip('great');assert.equal(pack().weapon,'great');
  pack().equip(null);assert.equal(pack().weapon,null);
  const result={phase:'result',winner:'a',match:1};
  pack().honors.record(result,'b');
  assert.equal(pack().honors.data.wins,0);
  for(let i=0;i<3;i++)pack().honors.record(result,'a');
  assert.equal(pack().honors.data.wins,1);
  assert.equal(pack().honors.title,'授剑骑士');
}
console.log('Combat permissions, collisions, cooldowns, stamina, block, dodge, ranged flight, pause and recovery OK');
