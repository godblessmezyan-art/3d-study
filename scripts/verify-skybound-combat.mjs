import assert from 'node:assert/strict';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {zone} from '../apps/web/train/combat/zones.js';
import {surface} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {settlementsBlock} from '../apps/web/train/combat/collision.js';
import {createAdventure} from '../apps/web/train/adventure/ledger.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {inn,at} from '../apps/web/train/rooms/plan.js';
import {createTraveler} from '../apps/web/train/traveler.js';
import {createArmMotion} from '../apps/web/train/combat/arms.js';
import {bowPose} from '../apps/web/train/combat/bow.js';
import {weapons,skill,magazine,reloadTime} from '../apps/web/train/combat/armory.js';
import {stickVector,preferences,createPlayerInput} from '../apps/web/train/player-input.js';
import {createFrameBudget,mobileProfile} from '../apps/web/train/mobile/performance.js';
import {rollOpponent,sparring} from '../apps/web/train/combat/sparring.js';

// Hit each draw interval once so random matchmaking cannot mask a broken
// rank or a staff fighter that never actually casts.
{
  const titles=new Set();
  for(let i=0;i<10;i++){
    const rival=rollOpponent(()=>(i+.5)/10);
    titles.add(rival.title);
    let state;
    const motion={body:{},restore(p){this.body={...p};},location(){return this.body;}};
    const world={motion,battle:{weaponsReady:true},adventure:{inventory:{weapon:'dual'}}};
    const actions=new Set();
    const match=sparring(world,event=>{
      state=event;
      const action=event.fighters[1].action;
      if(action)actions.add(action.kind);
    },assert.fail,rival);
    match.start();
    const [player,bot]=state.fighters;
    assert.equal(player.weapon,'dual');
    assert.equal(bot.weapon,i<5?'sword':'staff');
    assert.equal(bot.health,[100,140,220,340,500,100,120,160,220,300][i]);
    for(let n=0;n<500&&state.phase!=='result';n++)match.step(.05);
    // The fifth-tier swordsman's opening lunge now defeats a 100 HP trainee.
    if(i===4){
      assert.ok(actions.has('tech'));
      assert.equal(state.fighters[0].health,0);
      assert.ok(!actions.has('attack'));
    }else assert.ok(actions.has(i<5?'attack':'cast'),rival.title);
    assert.equal(state.winner,bot.id,rival.title);
  }
  assert.equal(titles.size,10);
  console.log('Arena + equipped weapon, all 10 rank and class combinations, active melee and casting OK');
}

// Sample actual local and world transforms, including the exact damage frame.
{
  const actor=createTraveler(),motion=createArmMotion(actor);
  const point=node=>node.getWorldPosition(node.position.clone());
  for(const weapon of weapons)for(const kind of ['attack','heavy']) {
    const {windup,period}=skill(weapon,kind),impact=windup/period;
    const lead=actor.limbs[weapon.key==='shield'?0:1];
    let start,travel=0,flex=0;
    for(const t of [0,impact*.56,impact,impact+.39*(1-impact),1]) {
      motion.pose(weapon.key,t,impact,true,kind==='heavy',0,1);
      for(const {arm,elbow,wrist} of actor.limbs) {
        assert.ok(Math.abs(point(arm).distanceTo(point(elbow))-.268)<1e-6);
        assert.ok(Math.abs(point(elbow).distanceTo(point(wrist))-.282)<1e-6);
      }
      const hand=point(lead.wrist),elbow=point(lead.elbow);
      start??={hand,elbow};
      travel=Math.max(travel,start.hand.distanceTo(hand));
      flex=Math.max(flex,start.elbow.distanceTo(elbow));
      if(t===impact)assert.ok(hand.z<-.5,weapon.key+' extends on contact');
      if(t===1)assert.ok(hand.distanceTo(start.hand)<1e-6,weapon.key+' recovers');
    }
    assert.ok(travel>.19&&flex>.07,weapon.key+' '+kind+' moves the arm');
  }
  const nock={start:0,kind:'attack'};
  const draw=t=>bowPose({nock},t);
  const span=t=>{
    motion.pose('bow',0,.4,false,false,0,1,draw(t));
    return point(actor.limbs[0].wrist).distanceTo(point(actor.limbs[1].wrist));
  };
  assert.ok(span(750)>span(300)+.25,'string hand pulls away from the bow');
  assert.equal(draw(2400).pull,1);
  const loose=bowPose({action:{kind:'attack',start:2400,charge:1}},2490);
  assert.ok(!loose.arrow&&loose.pull===0&&loose.hand===1,'released string springs free of the hand');
  motion.rest();
  actor.dispose();
  console.log(weapons.length,'weapons, attack and heavy arm travel, contact, recovery and joint lengths OK');
}

const pose=(x,z,yaw=0)=>({mode:'field',x,z,y:surface(x,z)+1.65,yaw,pitch:0,grounded:true});
const a={id:'a',rider:{}},b={id:'b',rider:{}};
let t,s,last,log,seq;
function setup(z=45,gap=2,room={at:0}) {
  t=0;seq={a:0,b:0};log=[];
  a.state=pose(160,z);b.state=pose(160,z-gap,Math.PI);
  s=createCombat(room,e=>{if(e.type==='combat')log.push(last=structuredClone(e));},(p,state)=>p.state=state);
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
// Draw with the target behind us. Only release samples the final aim,
// starts recovery and pays stamina. Client-supplied power is ignored.
setup(49,9);send(a,'equip',{weapon:'bow'});step(500);start();
a.state.yaw=Math.PI;
send(a,'nock');
const drawn=fighter(a).nock.seq;
step(2200);
assert.equal(fighter(a).nock.seq,drawn);
assert.equal(fighter(a).stamina,100);
assert.equal(fighter(a).action,null);
assert.equal(last.shots.length,0);
a.state.yaw=0;
send(a,'attack',{manual:true,nock:drawn,charge:100,damage:999});
assert.equal(fighter(a).nock,undefined);
assert.equal(fighter(a).stamina,82);
assert.equal(last.shots.length,1);
assert.equal(last.shots[0].attack.velocity,32);
assert.equal(last.shots[0].attack.windup,0);
assert.equal(last.shots[0].dz,-1);
step(350);
assert.equal(fighter(b).health,74);
step(1000);
send(a,'attack',{nock:drawn});step(500);
assert.equal(fighter(a).action,null,'a released arrow cannot be repeated');
send(a,'nock',{heavy:true});
const cancelled=fighter(a).nock.seq;
send(a,'cancelBow',{nock:cancelled});
send(a,'heavy',{nock:cancelled});
assert.equal(last.shots.length,0);
assert.equal(fighter(a).action,null);
send(a,'nock',{heavy:true});
send(a,'heavy',{nock:fighter(a).nock.seq,charge:1});
assert.equal(last.shots[0].attack.velocity,21,'tap has no extra charge');
assert.equal(last.shots[0].attack.damage,20);
setup();send(a,'equip',{weapon:'bow'});step(500);start();
send(a,'nock');
const interrupted=fighter(a).nock.seq;
send(b,'attack');step(1000);
assert.equal(fighter(a).nock,undefined);
send(a,'attack',{nock:interrupted});step(800);
assert.equal(fighter(b).health,100,'a hit interrupts the held bow');
setup();send(a,'equip',{weapon:'bow'});step(500);
send(a,'nock');step(400);
send(a,'attack',{nock:fighter(a).nock.seq,manual:true});
assert.equal(last.phase,'peace');
assert.ok(last.shots[0].attack.practice);
step(1200);
assert.equal(last.shots.length,0);
assert.equal(fighter(b).health,100,'practice arrows never damage a bystander');
console.log('Bow draw, manual release, power cap, cancellation, interruption and practice arrows OK');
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

const aisle=(z,yaw=0)=>({mode:'walk',x:0,z,y:2.73,yaw,pitch:0,grounded:true});
function armBoth() {
  for(const peer of [a,b])send(peer,'draw');
  step(510);
}
const toggle=(peer,enabled=true)=>send(peer,'free',{enabled});
setup();
armBoth();toggle(a);
const waitingMatch=last.match;
send(a,'attack');
send(b,'free',{enabled:true,match:waitingMatch});
assert.ok(fighter(b).free,'second switch can cross the first attack');
toggle(b,false);
assert.ok(fighter(a).free);
step(650);
assert.equal(fighter(b).health,77,'disabling as defender does not cancel an incoming hit');
s.leave(b,false);toggle(a,false);
assert.equal(last.phase,'peace','can turn off while the partner is disconnected');
s.join(b);step(2501);armBoth();toggle(a);send(a,'attack');
send(a,'free',{enabled:false,match:waitingMatch});
assert.equal(last.phase,'fight','old withdrawal cannot cancel another fight');

setup();
a.state=aisle(1.7);b.state=aisle(.35,Math.PI);
armBoth();
send(a,'attack',{damage:999,enabled:true});
step(660);
assert.equal(last.phase,'peace');
assert.equal(fighter(b).health,100);
assert.ok(fighter(a).stamina<100);
toggle(a);
send(a,'attack');step(660);
assert.equal(last.mode,'free');assert.equal(last.phase,'fight');assert.equal(last.space,'walk');
assert.equal(s.move(a,pose(160,45),0),false);
assert.equal(fighter(b).free,false);
assert.equal(fighter(b).health,77);
assert.equal(b.state.y,2.73);
send(b,'attack',{enabled:true,damage:999});step(660);
assert.equal(fighter(a).health,100,'off means no outgoing damage, even on a counter');
s.leave(b,false);step(5000);s.join(b);
assert.equal(last.mode,'free');assert.equal(fighter(b).health,77);
assert.ok(!fighter(b).free&&fighter(a).free);
toggle(b);
send(a,'heavy');step(150);
const beforeOff=last.match;
toggle(a,false);step(1000);
assert.equal(fighter(b).health,77,'cancel only own pending hit');
assert.ok(fighter(b).free);
send(b,'attack');step(660);
assert.equal(fighter(a).health,77,'the other attacker can still deal damage');
toggle(b,false);
assert.equal(last.phase,'peace');
assert.ok(last.fighters.every(f=>!f.free&&f.health===100));
send(a,'attack',{match:beforeOff});step(1700);
assert.equal(fighter(b).health,100);

setup();
send(b,'equip',{weapon:null});send(a,'draw');step(550);toggle(a);send(a,'attack');step(660);
assert.equal(fighter(b).health,77,'unarmed traveller takes damage');
step(12000);
assert.equal(last.phase,'peace');
assert.ok(fighter(a).free&&!fighter(b).free,'after inactivity the traveller is free to leave');
setup();
a.state=aisle(1.7);
b.state={...aisle(.35),mode:'seat',place:'desk'};
b.rider.place='desk';
send(a,'draw');step(550);toggle(a);send(a,'attack');step(660);
assert.equal(b.rider.place,null);
assert.equal(fighter(b).health,77,'sitting passenger steps into the aisle');

const car={at:0,cabin:{fixtures:{bedDoor:false},hour:10},flight:{x:160,y:230,z:80,yaw:1.3}};
setup(45,2,car);
a.state=aisle(5);b.state=aisle(3,Math.PI);
armBoth();toggle(a);toggle(b);
send(a,'attack');step(680);
assert.equal(fighter(b).health,100,'closed cabin door blocks melee');
send(a,'equip',{weapon:'bow'});step(480);
send(a,'attack');step(1100);
assert.equal(fighter(b).health,100,'closed cabin door blocks arrows');
assert.equal(s.move(a,aisle(3.9),fighter(a).revision),false,'cannot cross closed door');
car.cabin.fixtures.bedDoor=true;
car.flight.x+=130;
send(a,'attack');step(1100);
assert.equal(fighter(b).health,80,'local aim follows the moving train');
send(a,'attack');step(380);
assert.equal(last.shots.length,1);
toggle(a,false);
assert.equal(last.shots.length,0);
step(1000);assert.equal(fighter(b).health,80);
assert.ok(fighter(b).free);

setup();
a.state=aisle(1);armBoth();toggle(a);toggle(b);send(a,'attack');step(900);
assert.equal(last.phase,'peace','no mixing local and world coordinates');
setup();
assert.ok(!world.footing(pose(-395,-48),'field'),'no fighting inside the solid cathedral');
const west=pose(-351.1,-61.4),east=pose(-348.7,-61.4);
assert.ok(world.footing(west,'field')&&world.footing(east,'field'));
assert.ok(!world.clear(west,east,false,'field'),'a loggia column blocks an otherwise reachable hit');
a.state=pose(-335,-48);b.state=pose(-335,-50,Math.PI);
assert.equal(zone(a.state),'safe');
challenge();assert.equal(last.phase,'peace');
armBoth();toggle(a);toggle(b);send(a,'attack');step(185000);
assert.equal(last.phase,'fight','no arena timer');
for(let i=0;i<4;i++){send(a,'attack');step(660);}
assert.equal(last.winner,a.id);
assert.equal(fighter(a).score,0);
step(4300);assert.equal(last.phase,'peace');
assert.ok(last.fighters.every(f=>!f.free&&f.health===100));
setup();
function insideInn(v,yaw) {
  const {x,y,z}=at(inn,0,v);
  return {...pose(x,z,yaw+inn.lot.angle),y:y+1.65};
}
a.state=insideInn(3,0);b.state=insideInn(1,Math.PI);
armBoth();toggle(a);toggle(b);
send(a,'attack');step(290);
assert.equal(fighter(b).health,77,'free combat on a venue floor');
console.log('Independent attacker permissions, practice, cabins, partitions, cities, venue floors, recovery and cancellation OK');

// The client supplies only the action and the choice of aim. Range, damage,
// cooldowns, displacement and resource cost come from the room's weapon.
for(const weapon of weapons){
  const {key}=weapon,tech=skill(weapon,'tech');
  setup(48,key==='sword'?4:key==='spear'||key==='staff'?4.8:2);
  if(key!=='sword'){send(a,'equip',{weapon:key});step(510);}
  start();
  if(key==='dual'){send(b,'attack');step(750);}
  if(tech.radius)a.state.yaw=Math.PI;
  const from=a.state.z,to=b.state.z,hp=fighter(a).health;
  send(a,'tech',{damage:500,range:500,manual:true,pitch:1.5,weapon:'bogus'});
  assert.equal(fighter(a).action.kind,'tech');
  assert.equal(fighter(a).stamina,100-tech.cost);
  assert.equal(fighter(a).mana,100-(tech.mana||0));
  step(tech.windup-1);
  assert.equal(fighter(b).health,100);
  step(155);
  assert.equal(fighter(b).health,100-tech.damage,key+' technique damage');
  if(key==='sword')assert.ok(a.state.z<from-1.7);
  if(key==='shield')assert.ok(b.state.z<to-3);
  if(tech.pull)assert.ok(b.state.z>to+1.9);
  if(key==='bow')assert.ok(fighter(b).rootUntil>last.at);
  if(key==='dual')assert.equal(fighter(a).health,hp+Math.round(tech.leech*tech.damage));
  step(1150);
  send(a,'equip',{weapon:key==='sword'?'staff':'sword'});step(500);
  send(a,'tech');step(100);
  assert.ok(!fighter(a).action,'swapping cannot bypass shared technique cooldown');
}
setup(48,8);send(a,'equip',{weapon:'staff'});step(500);start();
a.state.pitch=.72;
send(a,'attack',{manual:true,pitch:0});step(290);
assert.ok(last.shots[0].slope>.6,'manual shot uses validated elevation');
step(1200);assert.equal(fighter(b).health,100,'shooting overhead misses');
a.state.pitch=-.055;send(a,'heavy',{manual:true});step(900);
assert.equal(last.shots[0].attack.splash,3);
step(550);assert.equal(fighter(b).health,54,'charged orb hits at reticle height');
setup();start();a.state.pitch=1.39;
send(a,'attack',{manual:true});step(650);
assert.equal(fighter(b).health,100,'cannot slash a level opponent while looking straight up');
setup();armBoth();send(a,'tech');step(1500);
assert.equal(fighter(b).health,100,'no technique damage in practice');
assert.equal(a.state.z,45,'no displacement in practice');
console.log('All techniques, aim elevation, loadout cooldown and safe practice OK');

// The server owns the magazine through swaps and interruptions, including
// practice. No client-supplied count, duration or airborne height is trusted.
setup();
send(a,'equip',{weapon:'rifle'});step(500);
assert.equal(fighter(a).ammo,magazine);
for(let i=1;i<=magazine;i++){
  send(a,'attack',{ammo:500});
  send(a,'attack');
  assert.equal(fighter(a).ammo,magazine-i);
  step(210);
}
send(a,'attack',{ammo:500});step(300);
assert.equal(fighter(a).ammo,0);
assert.equal(fighter(a).action,null);
send(a,'equip',{weapon:'sword'});step(500);
send(a,'equip',{weapon:'rifle'});step(500);
assert.equal(fighter(a).ammo,0);
send(a,'reload',{duration:1});step(reloadTime-1);
send(a,'attack');
assert.equal(fighter(a).ammo,0);
assert.equal(fighter(a).action.kind,'reload');
step(1);
assert.equal(fighter(a).ammo,magazine);
send(a,'reload');
assert.equal(fighter(a).action,null);
start();
send(a,'attack');step(260);
send(a,'reload');send(b,'attack');step(1600);
assert.equal(fighter(a).ammo,magazine-1);
const leap={...a.state,leap:true,hop:120};
assert.ok(s.move(a,leap,fighter(a).revision));
assert.equal(leap.hop,0);
step(280);
assert.ok(s.move(a,leap,fighter(a).revision));
assert.ok(leap.hop>0&&leap.hop<1);
assert.equal(s.move(a,{...leap,grounded:false,y:leap.y+1},fighter(a).revision),false);
console.log('Rifle cadence, reload completion, interruption, swap and jump validation OK');

assert.deepEqual(stickVector(2,-2,100),{x:0,y:-0,running:false});
assert.ok(stickVector(18,0,100).x<stickVector(32,0,100).x);
assert.ok(stickVector(-30,-46,100).running);
assert.ok(stickVector(47,0,100,true).running);
assert.ok(!stickVector(42,0,100,true).running);
assert.equal(preferences('not json').look,100);
assert.equal(preferences('{"assist":100}').assist,40);
const budget=createFrameBudget();
let tier;
for(let i=0;i<510;i++)tier=budget.sample(.04)||tier;
assert.ok(tier.limited&&budget.limited&&tier.scale===.64&&budget.fps===25);
for(let i=0;i<510;i++)tier=budget.sample(1/60)||tier;
assert.ok(tier.scale>.64&&budget.fps===60);
assert.equal(mobileProfile('auto',false,1,4,8).tier,'low');
assert.equal(mobileProfile('ultra',true,1,8,8).tier,'low');
for(const hz of [30,60,90,120,144]){
  budget.reset();
  let submitted=0;
  for(let i=0;i<hz*5;i++)submitted+=Number(budget.due(i*1000/hz));
  assert.equal(submitted,5*Math.min(hz,60),'frame pacing at '+hz+' Hz');
  assert.ok(budget.due(60000)&&!budget.due(60001),'no burst after a long pause');
}
{
  const config=preferences('{"haptics":false}'),body={pitch:1.4,yaw:0};
  const combat={visible:true,aimReady:true,canAim:true,unlock(){},friction:()=>1,look(dx,dy){body.yaw+=dx;body.pitch-=dy;}};
  const input=createPlayerInput({motion:()=>({body}),battle:()=>combat,config,reduced:()=>false});
  input.shot();input.step(.1);input.reset();
  assert.equal(body.pitch,1.4,'a capped kick must not pull the reticle down');
  body.pitch=0;
  input.command('holdAim',true);
  combat.canAim=false;input.step(.016);assert.equal(input.aiming,false);
  combat.canAim=true;input.step(.016);assert.equal(input.aiming,true);
  input.command('holdAim',false);input.command('aim',true);
  combat.canAim=false;input.step(.016);combat.canAim=true;input.step(.016);
  assert.equal(input.aiming,false,'a toggle does not resume automatically');
  globalThis.innerWidth=844;
  function swipe(n){
    body.yaw=0;
    for(let i=0;i<n;i++)input.look(80/n,0,'touch');
    for(let i=0;i<10;i++)input.step(.016);
    return body.yaw;
  }
  const regular=swipe(1);
  assert.ok(Math.abs(swipe(16)-regular)<1e-9,'equal travel across different pointer event rates');
  config.assist=0;
  assert.ok(Math.abs(regular/swipe(1)-.78)<1e-6,'assist only slows a manual swipe');
  combat.firing=true;
  const hip=swipe(1);
  input.command('aim',true);const scoped=swipe(1);
  input.command('zoom');const twice=swipe(1);
  input.command('zoom');const four=swipe(1);
  assert.ok(hip>scoped&&scoped>twice&&twice>four);
  delete globalThis.innerWidth;
}
console.log('Touch dead zone, sprint hysteresis, preferences and adaptive budget OK');

const store={setItem(k,v){this.data=v;},getItem(){return this.data;}};
const pack=()=>createAdventure(createNetwork(),store).inventory;
{
  pack().equip('great');assert.equal(pack().weapon,'great');
  pack().equip(null);assert.equal(pack().weapon,null);
  const result={phase:'result',winner:'a',match:1};
  pack().honors.record({...result,mode:'free'},'a');
  assert.equal(pack().honors.data.wins,0);
  pack().honors.record(result,'b');
  assert.equal(pack().honors.data.wins,0);
  for(let i=0;i<3;i++)pack().honors.record(result,'a');
  assert.equal(pack().honors.data.wins,1);
  assert.equal(pack().honors.title,'授剑骑士');
}
console.log('Combat permissions, collisions, cooldowns, stamina, block, dodge, ranged flight, pause and recovery OK');
