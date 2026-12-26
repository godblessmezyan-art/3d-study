import assert from 'node:assert/strict';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {createSorcery} from '../apps/web/train/magic/server.js';
import {animal,createEcology,fleeRadius} from '../apps/web/train/ecology/simulation.js';
import {bestiary,creature} from '../apps/web/train/ecology/registry.js';
import {pasture} from '../apps/web/train/ecology/pasture.js';
import {survey} from '../apps/web/train/ecology/dawn.js';
import {orbiting} from '../apps/web/train/ecology/orbits.js';
import {chunkOf} from '../apps/web/train/world-config.js';
import {createMovement} from '../apps/web/train/movement.js';
import {playerSnapshot} from '../apps/web/train/snapshots.js';
import {modes} from '../apps/web/train/combat/zones.js';

const world=battlefield({});
const position=(x,z)=>({mode:'field',x,z,y:world.height(x,z,'field'),yaw:0,pitch:0,grounded:true});
const face=(p,q)=>p.yaw=Math.atan2(p.x-q.x,p.z-q.z);
function roomAt(p,weapon='bow',partner){
  let t=0,state,wild;
  const room={at:0,cabin:{hour:11},fallen:new Map()};
  const combat=createCombat(room,e=>{
    if(e.type==='combat')state=structuredClone(e);
    if(e.type==='wild')wild=e;
  },(peer,q)=>peer.state=q,world);
  const send=(action,extra={},i=0)=>combat.intent(peers[i],{seq:++peers[i].seq,match:state.match,action,...extra});
  const peers=[p,partner].filter(Boolean).map((state,i)=>({id:'player'+i,rider:{},seq:0,state}));
  const advance=ms=>combat.advance(t+=ms);
  function move(p,i=0){
    const peer=peers[i];
    if(!combat.move(peer,p,state.fighters[i].revision))return false;
    peer.state=p;
    return true;
  }
  for(const [i,peer] of peers.entries()){
    assert.ok(world.footing(peer.state,'field'));
    combat.join(peer);
    send(weapon==='sword'?'draw':'equip',{weapon},i);
  }
  for(let i=0;i<5;i++)advance(200);
  return {room,send,advance,move,get state(){return state;},get wild(){return wild;},
    get target(){return state.targets?.[0];}};
}

// Sprint uphill through a butterfly hunt. The slope used to cause a stale
// height rejection at 32 m, followed by an invisible wall at 36 m.
Object.assign(globalThis,{innerWidth:1280,innerHeight:720});
for(const paired of [false,true]){
  const p=position(-699,-272),target='orbit/butterfly/-699,-272/0';
  const e=roomAt(p,'sword',paired?position(-697.5,-272):null);
  e.send('hunt',{target});
  if(paired)e.send('hunt',{target},1);
  const {center,match}=e.state;
  assert.equal(e.target.id,target);
  assert.equal(e.state.members.length,paired?2:1);
  const motion=createMovement({x:156.25,z:82,y:21,yaw:0,landed:true,speed:0},{obstacles:[]},{blocked:()=>false});
  motion.go('field',true);
  motion.restore(p);
  motion.body.combat=true;
  motion.keys.add('KeyW');
  motion.keys.add('ShiftLeft');
  assert.equal(e.move(position(p.x,p.z-44)),false,'teleport cannot withdraw');
  e.advance(200);
  assert.equal(e.state.phase,'fight');
  for(let i=0;i<70;i++){
    e.advance(50);
    motion.update(.05,{close:0},true);
    const next=playerSnapshot(motion);
    assert.ok(Math.abs(next.y-world.height(next.x,next.z,'field'))<1e-6);
    const inside=Math.hypot(next.x-center.x,next.z-center.z)<=modes.hunt.leash;
    if(!inside&&motion.body.combat){
      assert.equal(e.move({...next,y:next.y+1}),false,'bad footing cannot withdraw');
      e.advance(50);
      assert.ok(e.state.members.includes('player0'));
    }
    assert.ok(e.move(next),'legal sprint step '+i);
    motion.body.combat=e.state.members.includes('player0');
    assert.equal(motion.body.combat,inside);
  }
  assert.ok(motion.location().z<-313);
  assert.equal(e.state.phase,paired?'fight':'peace');
  assert.deepEqual(e.state.members,paired?['player1']:[]);
  assert.ok(e.state.fighters[0].drawn&&!e.state.fighters[0].receipts);
  assert.ok(!e.room.fallen.has(target));
  if(paired){
    assert.equal(e.state.match,match);
    assert.equal(e.target.health,1);
  }
}

// A first strike needs no hunt button. The simulated relay must still
// reject backward swings, forged damage and immediate duplicate hits.
for(const action of ['attack','heavy','tech','cast']){
  const p=position(602,235),e=roomAt(p,action==='cast'?'staff':'sword');
  const sheep=[...pasture(p,1,11)].find(f=>f.species==='sheep'&&Math.hypot(p.x-f.pose.x,p.z-f.pose.z)<3);
  const intent={manual:true,target:sheep.id,spell:'fire0',damage:999};
  face(p,sheep.pose);
  p.yaw+=Math.PI;
  e.send('attack',intent);
  assert.equal(e.state.phase,'peace');
  e.advance(950);
  face(p,sheep.pose);
  p.pitch=-.14;
  e.send(action,intent);
  assert.equal(e.state.phase,'fight',action);
  assert.equal(e.state.fighters[0].action.kind,action);
  assert.equal(e.target.health,35);
  e.send('heavy',intent);
  assert.equal(e.state.fighters[0].action.kind,action);
  e.advance(950);
  assert.ok(e.target.health<35,action);
  if(action==='heavy'){
    e.advance(1200);
    assert.equal(e.state.phase,'peace');
    assert.ok(e.state.fighters[0].drawn);
    assert.ok(e.state.fighters[0].cd.heavy>e.state.at);
  }
}
// Every registered animal has independent health, even if many share a
// single mesh. Starting a hunt must never access a missing hostile skill.
for(const def of bestiary().filter(d=>d.animal)){
  const hero={id:'a',health:100,peer:{state:position(616,268)}};
  const target=animal({id:'test/'+def.id,x:619,z:268,species:def.id},position(619,268),0);
  target.routed=def.flying||def.aquatic||def.render==='pasture';
  const fallen=new Map(),sim=createEcology(world,fallen);
  sim.start(target,hero,0);
  sim.update(1100,[],11,[hero],()=>assert.fail('passive animal struck the player'));
  assert.equal(sim.packet(target).max,def.hp);
  assert.equal(target.health,def.hp);
  target.health=0;
  sim.damage(target,hero,def.hp,1100,false);
  assert.equal(sim.packet(target).state,'dead');
  assert.equal(fallen.get(target.id),1100+def.respawn);
}
{
  // A gust cannot push an animal outside both its escape search and the
  // combat leash, leaving it unable to take even one legal step.
  const p=position(616,268),f=animal({id:'doe',x:p.x,z:p.z,species:'deer'},position(p.x+27,p.z),0);
  f.anchor={x:p.x-.5,z:p.z};
  const magic=createSorcery({room:{},world:{clear:()=>true,height:()=>0}});
  magic.displace(f,{peer:{state:p}},{push:4.5});
  assert.ok(f.peer.state.x>p.x+27&&f.peer.state.x-f.anchor.x<=fleeRadius);
}
{
  const a=position(616,268),b=position(617,268),e=roomAt(a,'bow',b);
  const cow=e.wild.entities.find(f=>f.species==='cow');
  assert.ok(cow);
  assert.equal(e.wild.entities.filter(f=>f.id===cow.id).length,1);
  e.send('hunt',{target:'dawn/4,2/0/999',health:0});
  assert.equal(e.state.phase,'peace');
  e.send('hunt',{target:cow.id,health:0});
  assert.equal(e.target.health,75);
  e.send('hunt',{target:e.wild.entities.find(f=>f.species==='cat').id},1);
  assert.equal(e.state.members.length,1);
  e.send('hunt',{target:cow.id},1);
  assert.equal(e.state.members.length,2);
  e.advance(500);
  for(const [i,p] of [a,b,a,b].entries()){
    face(p,e.target.pose);
    e.send('attack',{damage:5000},i%2);
    e.advance(1300);
    assert.equal(e.target.health,Math.max(0,75-20*(i+1)));
    assert.equal(e.state.targets.length,1);
  }
  assert.equal(e.state.reason,'狩猎成功');
  assert.ok(e.state.fighters.every(f=>!f.receipts&&f.health===f.caps.health));
  e.advance(4600);
  e.advance(600);
  assert.ok(!e.wild.entities.some(f=>f.id===cow.id));
  e.advance(creature('cow').respawn);
  assert.equal(e.wild.entities.find(f=>f.id===cow.id)?.health,75);
}
{
  const p=position(602,235),e=roomAt(p,'sword');
  const sheep=[...pasture(p,1,11)].find(f=>f.species==='sheep'&&Math.hypot(p.x-f.pose.x,p.z-f.pose.z)<3);
  assert.ok(sheep);
  e.send('hunt',{target:sheep.id});
  e.advance(500);
  face(p,e.target.pose);
  e.send('attack');e.advance(700);
  assert.equal(e.target.health,12);
  e.send('attack');e.advance(700);
  assert.equal(e.target.state,'dead');
  assert.ok(e.wild.hidden.includes(sheep.id));
  e.advance(4600);
  e.send('draw');e.advance(500);
  e.send('hunt',{target:sheep.id});
  assert.equal(e.state.phase,'peace');
  e.advance(creature('sheep').respawn);
  assert.ok(!e.room.fallen.has(sheep.id));
}
{
  // Fire from the ferry pier at a specific submerged member of a shoal.
  const p=position(398.26,359.58),e=roomAt(p);
  const {cx,cz}=chunkOf(p.x,p.z);
  const fish=[...orbiting([survey(cx,cz)],p,1,false)].find(f=>f.id==='orbit/bass/408,360/0');
  e.send('hunt',{target:fish.id});
  assert.equal(e.target.id,fish.id);
  face(p,e.target.pose);
  e.advance(500);e.send('attack');e.advance(1200);
  assert.equal(e.target.health,0);
  assert.ok(e.wild.hidden.includes(fish.id));
}
{
  const p=position(-159.74,51.48),e=roomAt(p);
  const whale=[...pasture(p,1,11)].find(f=>f.species==='leviathan');
  e.send('hunt',{target:whale.id});
  assert.ok(e.target.pose.y>p.y+50);
  e.advance(5200);
  assert.ok(e.target.pose.y<p.y+12);
  face(p,e.target.pose);
  e.send('attack');e.advance(1500);
  assert.equal(e.target.health,e.target.max-20);
}
console.log('Animal health, real field melee, co-op archery, aquatic and airborne targets, single deaths and respawn OK');
