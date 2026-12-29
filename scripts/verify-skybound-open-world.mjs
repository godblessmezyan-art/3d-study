import assert from 'node:assert/strict';
import {bestiary,creature} from '../apps/web/train/ecology/registry.js';
import {body,createEcology,entity} from '../apps/web/train/ecology/simulation.js';
import {births,sanctuary} from '../apps/web/train/ecology/habitat.js';
import {sites} from '../apps/web/train/ecology/sites.js';
import {capitals} from '../apps/web/train/atlas.js';
import {highlights,range} from '../apps/web/train/ecology/frontier.js';
import {createRange,survey} from '../apps/web/train/ecology/dawn.js';
import {orbiting} from '../apps/web/train/ecology/orbits.js';
import {pasture} from '../apps/web/train/ecology/pasture.js';
import {settlements,point} from '../apps/web/train/country/plan.js';
import {counters} from '../apps/web/train/valley/daily.js';
import {fair} from '../apps/web/train/adventure/encounters.js';
import {bazaar,planFor} from '../apps/web/train/heritage/plan.js';
import {citizen,residentsNear} from '../apps/web/train/ecology/people.js';
import {chunkOf} from '../apps/web/train/world-config.js';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {weapons,weaponFor} from '../apps/web/train/combat/armory.js';
import {hurtbox} from '../apps/web/train/combat/target.js';
import {campaign,order} from '../apps/web/train/war/campaign.js';
import {createField} from '../apps/web/train/war/field.js';
import {inn,at,venues} from '../apps/web/train/rooms/plan.js';
import {roads} from '../apps/web/train/valley/plan.js';
import {zone} from '../apps/web/train/combat/zones.js';
import {WATER} from '../apps/web/train/land.js';

const real=battlefield({}),samples=new Map();
const pose=(x,z)=>({mode:'field',grounded:true,x,z,y:real.height(x,z,'field'),yaw:0,pitch:0});
function collect(q){
  const id=q.species??q.def.id;
  assert.ok(creature(id),id);
  if(samples.has(id))return;
  // Sample birds over walkable ground so they can descend during the hunt.
  if(q.state==='flight'&&!real.footing(pose(q.pose.x,q.pose.z),'field'))return;
  samples.set(id,q);
}
function birthsAt(cx,cz,hour){
  for(const h of births(cx,cz,hour,1)){
    if(samples.has(h.species))continue;
    const f=entity(h,real,0);
    if(f)collect(f);
  }
}
for(const {x,z} of [...sites,...highlights]){
  const {cx,cz}=chunkOf(x,z);
  for(const hour of [11,22])birthsAt(cx,cz,hour);
}
const herd=createRange((x,z)=>!real.footing(pose(x,z),'field'));
let time=1;
for(let cx=-7;cx<=9;cx++)for(let cz=-4;cz<=6;cz++){
  const cell=survey(cx,cz),p={x:cx*128+64,z:cz*128+64};
  for(const hour of [11,22]){
    birthsAt(cx,cz,hour);
    for(const home of cell.land)if(!samples.has(home.species)){
      for(const f of herd.step(time+=.5,[home],hour))collect(f);
    }
    for(const kind of ['air','water','insects'])for(const home of cell[kind]){
      for(const q of orbiting([cell],home,time,hour===22))collect(q);
    }
    herd.step(time+=.5,[p],hour);
    for(const v of herd.people(p,time,hour))collect(citizen(v));
  }
}
for(const p of [...capitals,{x:616,z:268}]){
  for(const q of pasture(p,1,11))collect(q);
}
for(const p of [inn.host,{x:-220,z:-56},{x:617,z:264},{x:60,z:326}]){
  for(const q of residentsNear(p,5,12))collect(q);
}
const missing=bestiary().filter(d=>!samples.has(d.id)).map(d=>d.id);
assert.deepEqual(missing,[],'every registered species has an actual source');
const units=new Map();
for(const nation of [0,4]){
  const s=campaign(),front=createField(s),p=pose(3544,176);
  for(const action of ['muster','join','serve'])assert.ok(!order(s,'test',{action,nation,post:'east',war:1,role:'佣兵'},p,10));
  front.field(0,[p],real,[]);
  for(const u of front.units(0))units.set(u.model,front.get(u.id));
}
assert.equal(units.size,6);

// Isolate range and damage from terrain. Use the actual definitions and
// normal room commands, never submit health, ownership or hit events.
const flat={height:()=>1.65,footing:()=>true,clear:()=>true};
const list=[...bestiary().map(d=>[d.id,d]),...[...units].map(([id,f])=>[id,f.def])];
function check(id,d,key,lethal){
  const military=units.has(id),weapon=weaponFor(key),z=weapon.velocity?-7:-2;
  const b={x:0,y:d.aquatic||d.flying&&d.render?1:1.65,z,yaw:0};
  const source=units.get(id)??samples.get(id);
  const target=body({id:source.id,species:d.id,x:b.x,z,pack:id,seed:.1,danger:1},b,0,d);
  target.military=military;
  target.routed=d.render==='pasture'||d.aquatic||d.flying&&d.render==='batch';
  const box=hurtbox(d,b);
  assert.ok(box.half>0&&box.radius>0);
  const hp=lethal?1:d.hp;
  target.health=hp;
  const peer={id:'p',rider:{},state:{...pose(0,0),y:1.65,pitch:Math.atan2(box.y-1.65,-z)}};
  const room={at:0,cabin:{hour:11},fallen:new Map()};
  let state,seq=0,hit,count=0;
  const wild=createEcology(flat,room.fallen);
  wild.get=k=>k===target.id?target:null;
  const local={wild,herd:{}};
  if(military)room.war={field(){},get:k=>k===target.id?target:null,canFight:()=>true,active:()=>true,wound(){count++;}};
  const sim=createCombat(room,e=>{
    if(e.type!=='combat')return;
    state=structuredClone(e);
    if(e.event?.beast)hit=e.event;
  },()=>{},flat,local);
  sim.join(peer);
  const send=(action,extra={})=>sim.intent(peer,{action,match:state.match,seq:++seq,...extra});
  send(key==='sword'?'draw':'equip',{weapon:key});
  sim.advance(500);
  send('attack',{manual:true,target:target.id,damage:99999});
  sim.advance(1280);
  const expected=Math.min(hp,weapon.damage);
  assert.equal(hit?.damage,expected,id+' '+key);
  assert.equal(hit.id,target.id);
  assert.equal(target.health,hp-expected);
  assert.equal(state.targets[0].health,target.health);
  assert.ok(state.targets[0].flash>=500);
  if(military)assert.equal(count,1);
  if(!target.health){
    assert.equal(state.targets[0].state,'dead');
    assert.equal(room.fallen.has(target.id),!military);
    assert.equal(!!state.fighters[0].receipts,!!d.loot);
  }else{
    send('yield');
    assert.equal(state.phase,'peace');
    assert.equal(target.health,hp-expected,'no reset on withdrawal');
    if(!military){
      const again=body(target.home,b,1400,d);
      assert.equal(wild.restore(again).health,target.health,'wound persists after unloading');
    }
  }
}
for(const [id,d] of list){
  for(const {key} of weapons)check(id,d,key,false);
  check(id,d,'sword',true);
}
console.log('Generated species, units, weapon and lethal cases:',samples.size,units.size,list.length*(weapons.length+1));


// Verify that an attack changes behaviour, not just health.
for(const id of ['deer','boar','bear','hunter','patrol','swordsman','watch']){
  const actor=body({id,x:0,z:-2,seed:.73,pack:id},{...pose(0,-2),y:1.65},0,creature(id));
  const hero={id:'player',health:100,peer:{state:{...pose(0,0),y:1.65}}};
  const wild=createEcology(flat);
  wild.start(actor,hero,0);
  actor.health--;
  wild.damage(actor,hero,1,20,false);
  let returned=0;
  for(let t=100;t<=1800;t+=100)wild.update(t,[hero.peer.state],12,[hero],()=>returned++);
  if(id==='deer'){
    assert.equal(actor.state,'flee');
    assert.ok(actor.peer.state.z < -3);
  }else assert.equal(returned,1,id+' retaliation');
}
console.log('Deer escape, boar, bear and armed NPC retaliation OK');

// Shoot a second time on the generated map, from a legal nearby position.
// Hold each generated specimen in its own room to isolate it from other packs.
// High orbits first descend through the normal explicit hunt command.
function shootAtSpawn(id,d){
  const source=units.get(id)??samples.get(id);
  const q=source.pose??source.peer.state;
  const target=source.peer?source:body({id:source.id,species:id,x:q.x,z:q.z,pack:source.id,seed:0,danger:1},{...q},0,d);
  if(!source.peer)target.routed=!!(d.flying||d.aquatic);
  const room={at:0,cabin:{hour:11},fallen:new Map()};
  let p;
  for(const r of [5,3,2,8,1.5]){
    for(let i=0;i<16;i++){
      const yaw=i*Math.PI/8;
      const a=pose(q.x+r*Math.sin(yaw),q.z+r*Math.cos(yaw));
      if(!real.footing(a,'field')||!real.clear(a,q,false,'field'))continue;
      const b=hurtbox(d,q);
      if(!d.hover&&!real.clear(a,b,false,'field'))continue;
      p={...a,yaw};break;
    }
    if(p)break;
  }
  assert.ok(p,id+' clear standing position at '+q.x+','+q.z);
  const wild=createEcology(real,room.fallen),peer={id:'p',rider:{},state:p};
  wild.get=k=>k===target.id?target:null;
  if(target.military)room.war={field(){},canFight:()=>true,active:()=>true,wound(){}};
  let event,state,t=0,seq=0;
  const sim=createCombat(room,e=>{
    if(e.type!=='combat')return;
    state=e;
    if(e.event?.beast)event=e.event;
  },()=>{},real,{wild,herd:{}});
  sim.join(peer);
  const send=action=>sim.intent(peer,{action,weapon:'bow',seq:++seq,match:state.match,target:target.id,manual:true});
  send('equip');sim.advance(t+=500);
  if(d.hover){
    assert.equal(send('hunt'),undefined,id);
    sim.advance(t+=12000);
  }
  const b=hurtbox(d,target.peer.state);
  p.pitch=Math.atan2(b.y-p.y,range(p,b));
  const hp=target.health;
  send('attack');sim.advance(t+=1000);
  assert.equal(event?.id,target.id,id+' at '+JSON.stringify({p,b}));
  assert.equal(target.health,Math.max(0,hp-20),id);
}
for(const [id,d] of list)shootAtSpawn(id,d);
console.log('Generated map bow hits with terrain and collision:',list.length);

function play(p,weapon='sword',hour=11){
  let state,t=0,seq=0;
  const peer={id:'a',rider:{},state:p},room={at:0,cabin:{hour},fallen:new Map()};
  const sim=createCombat(room,e=>{if(e.type==='combat')state=structuredClone(e);},(f,q)=>f.state=q,real);
  sim.join(peer);
  const send=(action,target)=>sim.intent(peer,{action,target,seq:++seq,match:state.match,manual:true});
  function step(ms){sim.advance(t+=ms);}
  if(weapon==='sword')send('draw');
  else if(weapon)sim.intent(peer,{action:'equip',weapon,seq:++seq,match:state.match});
  for(let i=0;i<10;i++)step(120);
  function move(q){
    const result=sim.move(peer,q,state.fighters[0].revision);
    if(result)peer.state=q;
    return result;
  }
  return {peer,send,move,step,get state(){return state;},get target(){return state.targets?.[0];}};
}
{
  // All fixed counters, not just one representative of the merchant class.
  const city=capitals[0],merchants=new Map();
  const country=settlements.filter(s=>['city','town'].includes(s.type)).flatMap(s=>
    [-1,1].flatMap(i=>[-1,1].map(j=>{
      const [x,z]=point(s,i*7,j*4.65);
      return {x,z};
    })));
  const stalls=[...counters,...fair,...country,...venues.map(r=>r.host),
    ...[...bazaar,...planFor(city).booths].map(q=>({x:q.x+city.x,z:q.z+city.z}))];
  for(const c of stalls)for(const v of residentsNear(c,1.2,12)){
    if(v.species==='merchant'&&range(v.pose,c)<3)merchants.set(v.id,v);
  }
  assert.equal(merchants.size,stalls.length);
  for(const {id,pose:q} of merchants.values()){
    const box=hurtbox(creature('merchant'),q);
    let p;
    for(const r of [4,3,2,6]){
      for(let i=0;i<16;i++){
        const yaw=q.yaw+i*Math.PI/8;
        const a=pose(q.x+r*Math.sin(yaw),q.z+r*Math.cos(yaw));
        if(!real.footing(a,'field')||!real.clear(a,q,false,'field')||!real.clear(a,box,false,'field'))continue;
        p={...a,yaw,pitch:Math.atan2(box.y-a.y,r)};break;
      }
      if(p)break;
    }
    assert.ok(p,'merchant behind counter '+id+' '+JSON.stringify(q));
    const e=play(p,'bow',12);
    e.send('attack',id);e.step(840);
    assert.equal(e.target?.health,28,'merchant '+id);
  }
  for(const c of counters){
    const p=pose(c.x,c.z),foot={...p,y:p.y-1};
    assert.equal(real.footing(p,'field'),false,'solid counter');
    assert.equal(real.clear(foot,foot,false,'field'),false,'low arrows hit the counter');
  }
  console.log('Market merchants and hosts, solid counters, low arrows blocked:',merchants.size);
}
{
  const e=play(pose(-220,-54));
  e.send('attack','npc/0,0/0');
  e.step(260);
  assert.equal(e.target.health,19);
  assert.ok(e.state.fighters[0].wanted>e.state.at);
  const guards=e.state.targets.filter(q=>creature(q.species).guard);
  assert.ok(guards.length);
  e.step(1100);
  assert.equal(e.target.state,'flee');
  assert.ok(e.state.targets.some(q=>q.target==='a'&&creature(q.species).guard));
  e.send('yield');
  assert.equal(e.state.phase,'peace');
  e.step(3900);
  assert.ok(e.state.targets.some(q=>creature(q.species).guard),'returning offender reacquired');
}
{
  const q=at(inn,4.65,-.5),e=play({...pose(q.x,q.z),yaw:inn.lot.angle},'bow',12);
  const target='npc/'+inn.host.id;
  e.send('hunt',target);
  assert.equal(e.target.id,target);
  e.step(500);
  e.peer.state.pitch=Math.atan2(-.825,range(e.peer.state,e.target.pose));
  e.send('attack',target);e.step(600);
  assert.equal(e.target.health,28,'keeper overhead hit');
}
{
  const e=play(pose(-809,-344),null);
  for(let i=0;i<70;i++)e.step(100);
  assert.ok(e.state.fighters[0].health<100,'ambient hostile discovers and hits unarmed player');
}
{
  const p=pose(409,360),e=play(p,'bow');
  assert.equal(p.y,WATER+.43);
  e.send('hunt','orbit/bass/408,360/0');
  assert.equal(e.target.species,'bass');
  e.step(500);
  const q=e.target.pose;
  p.yaw=Math.atan2(p.x-q.x,p.z-q.z);
  p.pitch=Math.atan2(q.y-p.y,range(p,q));
  e.send('attack',e.target.id);e.step(900);
  assert.equal(e.target.health,0,'underwater ray from swimming height');
}
console.log('Capital crime, pursuit, venue keeper, proactive hostile and swimming hit OK');

{
  const route=roads.find(r=>r.key==='highway').points;
  let prev=pose(...route[0]),metres=0,crossings=0,activeCrossing=false;
  const e=play(prev);
  for(const [i,[x,z]] of route.entries()){
    if(!i)continue;
    const [u,v]=route[i-1];
    for(let j=1;j<=20;j++){
      const q=pose(u+(x-u)*j/20,v+(z-v)*j/20);
      if(!activeCrossing&&prev.x>=-312){
        e.send('hunt','orbit/butterfly/-315,368/0');
        assert.equal(e.target.species,'butterfly');
        activeCrossing=true;
      }
      const d=range(q,prev);
      e.step(115);
      if(e.state.fighters[0].action?.kind==='hit')e.step(700);
      assert.ok(real.footing(q,'field')&&real.clear(prev,q,true,'field'));
      assert.ok(e.move(q),'walk '+q.x+','+q.z);
      if(sanctuary(q.x,q.z)!==sanctuary(prev.x,prev.z)){
        crossings++;
        if(zone(q)!==zone(prev))assert.equal(e.state.mode,'hunt');
      }
      assert.equal(e.state.fighters[0].revision,0);
      prev=q;metres+=d;
    }
  }
  assert.ok(crossings>=2&&metres>500);
  console.log('Continuous highway walk, zone changes and zero corrections',metres.toFixed(1),crossings);
}
