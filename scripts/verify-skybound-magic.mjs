import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {academy,stations,campusWall} from '../apps/web/train/magic/campus.js';
import {elements,spells,spellFor} from '../apps/web/train/magic/spells.js';
import {pairs,attach,control} from '../apps/web/train/magic/reactions.js';
import {createProfiles} from '../apps/web/train/magic/profiles.js';
import {newProgress,gain,study,resolve,level,rank,career,careerBonus,nextPoint,points,talentPoints,weaponDamage,vitalCaps} from '../apps/web/train/magic/growth.js';
import {createVitals,setCaps} from '../apps/web/train/vitals.js';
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
  assert.equal(study(f,'vocation','mage'),undefined);
  profile.close();
  const saved=createProfiles(dir).acquire(profile.id);
  assert.deepEqual(saved.learn,f.learn);
  saved.close();
  // A pre-vocation character can choose either side, regardless of weapon style.
  const legacy=structuredClone(f.learn);
  delete legacy.vocation;
  delete legacy.attributes.strength;
  legacy.xp=14440;
  writeFileSync(join(dir,profile.id+'.json'),JSON.stringify(legacy));
  const old=createProfiles(dir).acquire(profile.id),hero={learn:old.learn,peer:old};
  assert.equal(level(old.learn),8);
  assert.equal(career(old.learn).title,'待立誓');
  assert.equal(study(hero,'vocation','warrior'),undefined);
  assert.equal(career(old.learn).title,'传奇剑圣');
  assert.equal(study(hero,'attribute','strength'),undefined);
  assert.equal(points(old.learn),17);
  assert.ok(study(hero,'vocation','mage','lab'));
  assert.equal(study(hero,'vocation','mage','mentor'),undefined);
  assert.equal(career(old.learn).title,'传奇法师');
  assert.equal(old.learn.attributes.focus,1);
  assert.ok(study(hero,'retrain','','range'));
  assert.equal(study(hero,'retrain','','mentor'),undefined);
  assert.equal(points(old.learn),19);
  assert.deepEqual(old.learn.skills,legacy.skills);
  assert.deepEqual(old.learn.mastery,legacy.mastery);
  assert.deepEqual(old.learn.talents,legacy.talents);
  old.close();
} finally {rmSync(dir,{recursive:true});}

for(const side of ['warrior','mage']){
  const p=newProgress(),f={learn:p,peer:{},weapon:'sword'};
  const titles=side==='warrior'?['魔法师','战士','高阶战士','大战士','剑师','大剑师','剑圣','传奇剑圣','半神剑圣','战神']:
    ['魔法师','大魔法师','魔导士','大魔导士','魔导师','大魔导师','圣魔导师','传奇法师','半神法师','法神'];
  gain(f,39);
  assert.ok(study(f,'vocation',side,'mentor'));
  let caps=vitalCaps(p);
  const increase={health:0,mana:0,stamina:0};
  assert.deepEqual(caps,{health:100,mana:100,stamina:100});
  assert.equal(careerBonus(p).weapon,0);
  assert.equal(careerBonus(p).magic,0);
  for(const [i,xp] of [40,160,360,1000,2560,5760,11560,21160,36000].entries()){
    gain(f,xp-1-p.xp);
    assert.equal(career(p).title,titles[i]);
    assert.equal(level(p),i+1);
    assert.equal(nextPoint(p),xp);
    gain(f,1);
    if(!i){
      assert.ok(study(f,'vocation','constructor'));
      assert.equal(career(p).title,'待立誓');
      assert.equal(study(f,'vocation',side),undefined);
    }
    assert.equal(level(p),i+2);
    const raised=vitalCaps(p);
    for(const key of Object.keys(caps)){
      const delta=raised[key]-caps[key];
      assert.ok(delta>increase[key],side+' '+titles[i+1]+' accelerates '+key);
      increase[key]=delta;
    }
    caps=raised;
    assert.equal(career(p).title,titles[i+1]);
    assert.equal(points(p),Math.sqrt(xp/40));
    const power=[25,75,150,250,400,625,1000,1600,4000][i];
    const bonus=careerBonus(p);
    assert.equal(bonus.weapon,side==='warrior'?power:0);
    assert.equal(bonus.magic,side==='mage'?power:0);
    assert.equal(bonus.guard,side==='warrior'?[4,8,12,16,20,25,30,36,45][i]:0);
    if(level(p)===9){
      assert.equal(weaponDamage(p,23),side==='warrior'?391:23);
      assert.equal(resolve(f,spellFor('fire0'),0).damage,side==='mage'?289:17);
    }
  }
  gain(f,1000);
  assert.equal(level(p),10);
  assert.equal(career(p).next,undefined);
  assert.equal(nextPoint(p),null);
  assert.equal(points(p),30);
  assert.deepEqual(caps,side==='warrior'?{health:6500,mana:2020,stamina:3940}:{health:3300,mana:8100,stamina:1700});
  assert.deepEqual(vitalCaps(p),caps);
  assert.equal(talentPoints(p),3);
  assert.equal(weaponDamage(p,23),side==='warrior'?943:23);
  const magic=side==='mage'?41:1;
  assert.equal(careerBonus(p).regen,side==='mage'?320:80);
  assert.equal(resolve(f,spellFor('fire0'),0).damage,17*magic);
  assert.equal(resolve(f,spellFor('fire0'),0).burnDamage,3*magic);
  assert.equal(resolve(f,spellFor('storm3'),0).damage,52*magic);
  assert.equal(resolve(f,spellFor('light1'),0).heal,34*magic);
  assert.equal(resolve(f,spellFor('ice1'),0).shield,32*magic);
  assert.equal(resolve(f,spellFor('storm1'),0).charge,38*magic);
}
console.log('Both vocations, all promotion thresholds, max level, mentor and old profiles OK');

{
  const body={},travel=createVitals(body);
  Object.assign(body,{health:50,mana:50,stamina:50});
  const caps={health:6500,mana:2020,stamina:3940};
  setCaps(body,caps);
  assert.deepEqual([body.health,body.mana,body.stamina],[3250,1010,1970]);
  travel.update(1);
  assert.deepEqual([body.health,body.stamina],[3380,2758]);
  travel.update(70);
  assert.equal(body.health,6500);
  assert.equal(body.stamina,3940);
  travel.impact(14);
  assert.equal(body.health,6488);
  body.health=0;
  setCaps(body);
  assert.equal(body.health,0);
}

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
  const g=game(pose(x-15,z+9)),{peers:[a],send,step,fighter}=g;
  assert.ok(send(a,'vocation',{key:'mage',xp:36000}));
  send(a,'block');step(1400);
  assert.equal(fighter(a).learn.xp,0);
  send(a,'attack');send(a,'attack');step(800);
  assert.equal(fighter(a).learn.xp,4);
  assert.equal(g.state.shots.length,0);
  g.battle.sortie([a.id],36);
  assert.deepEqual(fighter(a).caps,{health:120,mana:112,stamina:110});
  send(a,'free',{enabled:true});
  assert.ok(send(a,'vocation',{key:'mage'}));
  send(a,'free',{enabled:false});
  send(a,'vocation',{key:'warrior',tier:10});
  assert.equal(career(fighter(a).learn).title,'战士');
  assert.deepEqual(fighter(a).caps,{health:140,mana:112,stamina:124});
  assert.equal(fighter(a).health,140);
  assert.ok(send(a,'vocation',{key:'mage',station:'mentor'}));
  a.state=pose(x-3,z+12);
  send(a,'vocation',{key:'mage'});
  assert.equal(career(fighter(a).learn).title,'大魔法师');
  assert.deepEqual(fighter(a).caps,{health:120,mana:150,stamina:110});
  assert.equal(fighter(a).mana,150);
  send(a,'path',{key:'knight'});
  assert.equal(fighter(a).learn.vocation,'mage');
  assert.equal(fighter(a).learn.xp,40);
  g.cast(a,'ice0');step(500);
  assert.equal(fighter(a).mana,142,'second tier restores 8 mana per second');
}
{
  const g=game(pose(160,45),pose(160,43,Math.PI)),{peers:[a,b],send,step,cast,fighter}=g;
  g.battle.sortie([a.id,b.id],35999);
  send(a,'vocation',{key:'warrior'});send(b,'vocation',{key:'mage'});
  assert.equal(career(fighter(b).learn).title,'半神法师');
  g.battle.sortie([a.id,b.id],1);
  assert.equal(career(fighter(b).learn).title,'法神');
  assert.equal(career(fighter(a).learn).title,'战神');
  send(a,'invite',{target:b.id});send(b,'accept');step(3100);
  send(a,'vocation',{key:'mage'});
  send(a,'attack');step(700);
  assert.equal(fighter(a).learn.vocation,'warrior');
  assert.equal(fighter(a).learn.xp,36003);
  assert.equal(fighter(b).health,3300-943);
  cast(b,'ice0');
  assert.equal(fighter(b).mana,8100-12);
  step(700);
  assert.equal(fighter(a).health,6500-383);
  assert.equal(fighter(b).mana,8100);
  cast(b,'light1');step(700);
  assert.equal(fighter(b).health,3300);
  cast(b,'storm1');step(750);
  assert.equal(fighter(b).mana,8100);
  step(3000);
  assert.equal(fighter(a).stamina,3940);
  send(a,'yield');step(4600);
  assert.equal(fighter(a).health,6500);
  send(a,'invite',{target:b.id});send(b,'accept');step(93500);
  assert.equal(g.state.reason,'时间到');
  assert.equal(g.state.winner,undefined,'both at full health, different maxima');
  console.log('Relay vocation rules, weapon practice, attacks, resistance and mana regeneration OK');
}
// Same basic spell, no skill points, gear bonus or prior affinity. Only
// the ascended caster should defeat a full-health world boss on impact.
for(const [xp,damage] of [[0,17],[21160,289],[36000,620]]){
  const g=game(pose(8538,9126,-Math.PI/2)),{peers:[a],send,cast,step,events}=g;
  if(xp){
    g.battle.sortie([a.id],xp);
    send(a,'vocation',{key:'mage'});
  }
  const target=g.wild.find(t=>t.species==='dragon').id;
  assert.equal(send(a,'hunt',{target}),undefined);
  step(500);
  assert.equal(g.state.targets[0].health,620);
  cast(a,'fire0');step(1000);
  assert.equal(events.find(e=>e.beast&&e.spell==='fire0')?.damage,damage);
  assert.equal(g.state.targets[0].health,620-damage);
  if(xp===36000)assert.equal(g.state.reason,'讨伐成功');
  else {
    step(1000);
    assert.equal(g.state.targets[0].health,620-damage-(xp?51:3));
  }
}
console.log('One fire bolt against a full-health dragon at tiers I, IX and X OK');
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
  assert.equal(g.state.phase,'fight');
  assert.ok(fighter(b).health<100,'free combat magic also works at the academy');
  send(a,'free',{enabled:false});
  assert.equal(g.state.phase,'peace');
  send(a,'draw');step(500);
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
  g.battle.sortie([a.id],160);
  assert.equal(fighter(a).health,0,'an XP reward must not revive the downed ally');
  assert.equal(fighter(a).caps.health,160);
  step(700);
  cast(b,'light3');step(970);
  assert.equal(fighter(a).health,88,'revive returns 55% of current maximum health');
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
