import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {academy,stations,campusWall} from '../apps/web/train/magic/campus.js';
import {elements,spells,spellFor} from '../apps/web/train/magic/spells.js';
import {pairs,attach,control} from '../apps/web/train/magic/reactions.js';
import {createProfiles} from '../apps/web/train/magic/profiles.js';
import {newProgress,gain,study,resolve,level,rank} from '../apps/web/train/magic/growth.js';
import {bridgeFloor,lift,manifest} from '../apps/web/train/magic/entities.js';
import {surveySite} from '../apps/web/train/landing.js';
import {zone} from '../apps/web/train/combat/zones.js';

for(const id of Object.keys(elements))assert.deepEqual(spells.filter(s=>s.element===id&&!s.world).map(s=>s.tier),[0,1,2,3]);
for(const pair of pairs)for(const [a,b] of [[pair.a,pair.b],[pair.b,pair.a]]) {
  const state={};
  assert.equal(attach(state,a,'a',0),undefined);
  const r=attach(state,b,'b',50);
  assert.equal(r.name,pair.name);
  assert.deepEqual(r.owners,['a','b']);
  assert.equal(attach(state,a,'a',60),undefined);
  assert.equal(attach(state,b,'b',70),undefined);
  assert.equal(attach(state,a,'a',5000),undefined);
  assert.equal(control(state,0,5000),1450);
  assert.equal(control(state,1500,750),0);
  assert.equal(control(state,4000,750,true),450);
}
const dir=mkdtempSync(join(tmpdir(),'skybound-mage-'));
try {
  const profile=createProfiles(dir).acquire(),f={learn:profile.learn,peer:profile,weapon:'staff'};
  for(let i=0;i<6;i++)gain(f,30,spellFor('fire0'));
  assert.equal(level(f.learn),3);
  assert.equal(rank(f.learn,'fire0'),2);
  assert.ok(study(f,'learn','fire3','lab'));
  assert.equal(study(f,'learn','fire3','library'),undefined);
  study(f,'attribute','focus');study(f,'talent','well');
  assert.ok(resolve(f,spellFor('fire0'),0).damage>17);
  assert.equal(resolve(f,spellFor('fire0'),0).mana,11);
  profile.close();
  const saved=createProfiles(dir).acquire(profile.id);
  assert.deepEqual(saved.learn,f.learn);
  saved.close();
} finally {rmSync(dir,{recursive:true});}

{
  const f={id:'cross',peer:{state:{x:123,y:30,z:-128,yaw:-Math.PI/2}}};
  const ice=manifest(f,spellFor('bridge'),10);
  assert.equal(ice.cells.length,4);
  assert.equal(bridgeFloor([ice],124,-128.3),ice.y);
  assert.equal(bridgeFloor([ice],136,-127.7),ice.y);
  assert.equal(bridgeFloor([ice],136,-126),-Infinity);
  assert.equal(bridgeFloor([],136,-127.7),-Infinity);
  for(const key of Object.keys(elements)){
    const mage={learn:newProgress(),weapon:'staff',peer:{}};
    assert.ok(study(mage,'specialize',key+'.swift','lab'));
    const advanced=spellFor(key+'3');
    mage.learn.xp=60;mage.learn.affinity[key]=3;
    assert.equal(study(mage,'learn',advanced.id,'mentor'),undefined);
    assert.equal(study(mage,'specialize',key+'.swift','lab'),undefined);
    assert.ok(resolve(mage,advanced,0).windup<advanced.windup);
    assert.equal(study(mage,'specialize',key+'.flow','lab'),undefined);
    assert.ok(resolve(mage,advanced,0).cooldown<advanced.cooldown);
  }
}
const world=battlefield({});
const pose=(x,z,yaw=0)=>({mode:'field',x,z,y:world.height(x,z),yaw,pitch:0,grounded:true});
const {x,z,stop}=academy;
assert.ok(!surveySite(stop.x,stop.z,0,campusWall).issue);
for(const [dx,dz] of Object.values(stations)) {
  const p=pose(x+dx+1,z+dz);
  assert.equal(zone(p),'safe');
  assert.ok(world.footing(p,'field'),JSON.stringify(p));
}
assert.ok(campusWall(x+7,z+3));
assert.ok(!campusWall(x+7,z+9));

function game(...positions) {
  const events=[],peers=positions.map((state,i)=>({state,id:'p'+i,rider:{},seq:0}));
  for(const peer of peers)peer.profile={learn:newProgress()};
  let t=0,last,wild;
  const battle=createCombat({at:0,cabin:{hour:9}},e=>{
    if(e.type==='wild'){wild=e.entities;return;}
    last=structuredClone(e);
    if(e.event)events.push(e.event);
  },(peer,p)=>peer.state=p);
  peers.forEach(battle.join);
  const step=dt=>battle.advance(t+=dt);
  const send=(peer,action,extra={})=>battle.intent(peer,{seq:++peer.seq,action,match:last.match,...extra});
  const cast=(p,spell)=>send(p,'cast',{spell,damage:9999,owner:'fake',mana:-1000});
  const fighter=p=>last.fighters.find(f=>f.id===p.id);
  step(100);
  for(const peer of peers)send(peer,'draw');
  step(600);
  return {battle,step,send,cast,fighter,peers,events,get state(){return last;},get wild(){return wild;}};
}
{
  const g=game(pose(160,45),pose(160,40,Math.PI)),{cast,peers:[a,b],step,send,fighter}=g;
  cast(a,'fire0');step(800);
  assert.equal(fighter(b).health,100);
  assert.ok(fighter(a).mana<100);
  assert.ok(cast(a,'fire0'));
  assert.ok(cast(a,'__proto__'));
  send(a,'invite',{target:b.id});send(b,'accept');step(3100);
  cast(a,'ice0');step(600);
  assert.equal(fighter(b).health,83);
  assert.ok(fighter(b).rootUntil>g.state.at);
  cast(a,'fire0');step(800);
  assert.equal(g.events.filter(e=>e.reaction?.name==='融解').length,1);
  assert.equal(fighter(b).health,38);
  cast(b,'light1');step(750);
  assert.equal(fighter(b).health,69); // one burn tick
  cast(a,'storm2');step(780);
  assert.equal(fighter(b).health,46);
  console.log('Peace, duel, cooldown, projectile, heal and area damage OK');
}
{
  const g=game(pose(-809,-344,-Math.PI/2),pose(-809,-342.9,-1.22));
  const {peers:[a,b],send,step,cast,events,battle,fighter}=g;
  const target=g.wild.find(t=>t.species==='titan').id;
  for(const p of [a,b])send(p,'hunt',{target});
  step(490);
  cast(a,'fire0');step(60);cast(b,'ice0');
  const seq=b.seq;
  battle.intent(b,{action:'cast',spell:'ice0',match:g.state.match,seq});
  step(100);
  b.rider.away=true;battle.leave(b,false);
  const mana=fighter(b).mana;
  step(5000);
  assert.equal(fighter(b).mana,mana);
  b.rider.away=false;battle.join(b);
  step(450);
  assert.deepEqual(events.find(e=>e.reaction)?.reaction.owners,[a.id,b.id]);
  assert.equal(g.state.targets[0].health,278);
  assert.equal(fighter(a).learn.xp,11);
  assert.equal(fighter(b).learn.xp,11);
  assert.equal(events.filter(e=>e.reaction).length,1);
  console.log('Two-player Titan combo, damage, both contributors, replay and resume OK');
}
{
  const g=game(pose(160,45)),{peers:[a],step,cast}=g;
  cast(a,'bridge');step(900);
  assert.ok(Number.isFinite(bridgeFloor(g.state.magic,160,36)));
  cast(a,'anchor');step(900);
  a.state=pose(160,47);
  cast(a,'recall');step(900);
  assert.equal(a.state.z,45);
  cast(a,'soar');step(900);
  assert.ok(lift(g.state.magic,a.id,g.state.at+2000)>6);
  step(181000);
  assert.equal(g.state.magic.length,0);
}
{
  const g=game(pose(x+15,z+9)),{peers:[a],step,cast,send,fighter}=g;
  send(a,'trial');
  for(const id of ['fire0','ice0','storm0','wind0']){cast(a,id);step(850);}
  assert.equal(fighter(a).learn.trials,1);
  assert.ok(fighter(a).learn.xp>=85);
  assert.ok(send(a,'learn',{key:'fire3'}));
  a.state=pose(x,z-11);
  send(a,'portal',{key:'range'});
  assert.equal(a.state.z,z+9);
  assert.ok(a.state.x<x);
}
{
  const g=game(pose(160,45),pose(160,43,Math.PI)),{peers:[a,b],step,send,cast,fighter}=g;
  send(a,'invite',{target:b.id});send(b,'accept');step(3100);
  cast(b,'fire2');send(a,'attack');step(700);
  assert.equal(fighter(a).health,100,'melee hit interrupts the area cast');
  assert.ok(fighter(b).mana<100&&fighter(b).cd.fire2>g.state.at);
  cast(a,'ice0');step(1100);
  const root=fighter(b).rootUntil;
  cast(a,'ice0');step(650);
  assert.equal(fighter(b).rootUntil,root,'control immunity survives another ice bolt');
}
{
  const g=game(pose(x,z+12),pose(x,z+10,Math.PI)),{peers:[a,b],send,cast,step,fighter}=g;
  send(a,'free',{enabled:true});cast(a,'fire0');step(900);
  assert.equal(g.state.phase,'peace');
  assert.equal(fighter(b).health,100);
  assert.ok(cast(a,'bridge'));
  assert.ok(cast(a,'soar'));
}
function hunt(){
  const g=game(pose(-809,-344,-Math.PI/2),pose(-809,-342.8,-1.22));
  const target=g.wild.find(t=>t.species==='titan').id;
  for(const p of g.peers)g.send(p,'hunt',{target});
  g.step(500);
  return g;
}
{
  const g=hunt(),{peers:[a,b],fighter,cast,step}=g;
  cast(b,'ward');
  for(let i=0;i<100&&fighter(a).health===100;i++)step(50);
  assert.ok(g.state.magic.some(e=>e.kind==='ward'));
  const before=fighter(a).health;
  assert.ok(before>80&&before<100);
  step(650);
  cast(b,'light1');step(550);
  assert.equal(fighter(a).health,100,'heal wounded ally');
}
{
  const g=hunt(),{peers:[a,b],fighter,cast,send,step}=g;
  b.profile.learn.skills.push('light3');
  for(let i=0;i<500&&fighter(a).health;i++){
    const warn=g.state.targets[0].warning;
    if(warn&&warn.due-g.state.at<550&&!fighter(b).action)send(b,'block');
    step(60);
  }
  assert.equal(fighter(a).action.kind,'down');
  step(700);
  cast(b,'light3');step(970);
  assert.equal(fighter(a).health,55);
  assert.equal(fighter(a).action.kind,'revive');
  assert.ok(fighter(b).cd.light3>g.state.at);
}
{
  const g=hunt(),{peers:[a,b],fighter,cast,step}=g;
  for(let i=0;i<480&&g.state.phase==='fight';i++){
    for(const [j,p] of [a,b].entries())if(!fighter(p).action) {
      const q=g.state.targets[0].pose;
      p.state.yaw=Math.atan2(p.state.x-q.x,p.state.z-q.z);
      cast(p,j?'ice0':'fire0');
    }
    step(60);
  }
  assert.equal(g.state.reason,'讨伐成功');
  const [ra,rb]=[a,b].map(p=>fighter(p).receipts[0]);
  assert.ok(ra.points&&rb.points&&ra.points+rb.points===340);
  console.log('Interrupt, immunity, sanctuary, ward, healing, revive and magic-only kill credit OK');
}
console.log('All elements, growth, eight reactions, campus, trial and temporary entities OK');
