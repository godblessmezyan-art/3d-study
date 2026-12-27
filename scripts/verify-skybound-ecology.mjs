import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sites} from '../apps/web/train/ecology/sites.js';
import {creature,bestiary} from '../apps/web/train/ecology/registry.js';
import {createEcology} from '../apps/web/train/ecology/simulation.js';
import {detour} from '../apps/web/train/ecology/path.js';
import {births,sanctuary,habitat} from '../apps/web/train/ecology/habitat.js';
import {chunkOf} from '../apps/web/train/world-config.js';
import {createCombat} from '../apps/web/train/combat/server.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {settlementsBlock} from '../apps/web/train/combat/collision.js';
import {surveySite} from '../apps/web/train/landing.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {createAdventure} from '../apps/web/train/adventure/ledger.js';

const world=battlefield({});
const pose=(x,z,yaw=-Math.PI/2)=>({mode:'field',x,z,y:world.height(x,z),yaw,pitch:0,grounded:true});
const site=id=>sites.find(s=>s.species===id);
const visit=({x,z})=>pose(x-3,z);
const homes=s=>{
  const {cx,cz}=chunkOf(s.x,s.z);
  return births(cx,cz,9,0).filter(h=>h.fixed);
};
for(const d of bestiary()){
  assert.ok(d.hp>0&&d.radius>0&&d.respawn>0,d.id);
  if(['batch','pasture','resident'].includes(d.render))continue;
  const bytes=readFileSync(new URL('../apps/web/train/ecology/models/'+(d.model||d.id)+'.glb',import.meta.url));
  const glb=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  if(d.model){
    assert.ok(glb.skins[0].joints.length>=8);
    const clips=d.animal?['Idle',d.id==='frog'?'Jump':'Stride',...(d.id==='cat'?[]:['Fall'])]:
      ['Idle','Stride','Strike','Fall',...(d.id==='bowman'?['Aim','Shoot']:[])];
    for(const name of clips)
      assert.ok(glb.animations.some(a=>a.name===name&&a.channels.length>5),d.name+' '+name);
    continue;
  }
  assert.ok(glb.skins[0].joints.length>=8);
  for(const clip of ['Idle','Stride','Threat','Strike','Fall','Graze'])
    assert.ok(glb.animations.some(a=>a.name===clip&&a.channels.length>5),d.name+' '+clip);
  assert.ok(glb.meshes.some(m=>m.name.includes('detail')));
  for(const m of glb.meshes)for(const primitive of m.primitives) {
    const weights=glb.accessors[primitive.attributes.WEIGHTS_0];
    assert.equal(weights.componentType,5121);
    assert.ok(weights.normalized);
  }
}
for(const s of sites) {
  const d=creature(s.species);
  assert.ok(d.habitat(habitat(s.x,s.z,9,0)));
  assert.equal(homes(s).length,d.pack);
  assert.deepEqual(homes(s),homes(s));
  if(d.loot) {
    assert.ok(!sanctuary(s.x,s.z));
    assert.ok(!surveySite(s.stop.x,s.stop.z,s.stop.yaw,settlementsBlock).issue);
    assert.ok(world.footing(pose(s.x,s.z)));
  }
}
assert.ok(sanctuary(0,0));
assert.ok(sanctuary(160,45),'arena excludes ecology');
{
  const herd=createEcology(world),stag=births(-7,-2,9,0).find(h=>h.species==='stag');
  assert.ok(stag&&!stag.fixed,'procedural animals also appear away from the journal sites');
  const near=pose(stag.x-4,stag.z);
  herd.update(0,[near],9);
  herd.update(300,[near],9);
  const deer=herd.get(stag.id);
  assert.equal(deer.state,'flee');
  assert.ok(deer.peer.state.x>stag.x);
  const observer=pose(stag.x-24,stag.z);
  const states=new Set();
  for(let i=1;i<=50;i++){
    herd.update(300+500*i,[observer],9);
    states.add(deer.state);
    assert.ok(herd.stats().active<=22&&herd.stats().cells<=9);
  }
  assert.ok(['rest','forage','patrol'].every(s=>states.has(s)));
  herd.update(27000,[],9);
  assert.equal(herd.stats().active,0);
}
const titan=site('titan'),visitor=visit(titan),origin=homes(titan)[0].id;
{
  const body={peer:{state:{x:0,y:0,z:0}}},goal={x:6,z:0};
  let probes=0,offset=0;
  const wall=(p,x,z)=>{
    probes++;
    if(Math.abs(x-2.5)<.6&&Math.abs(z)<=1.7)return;
    return {x,y:0,z};
  };
  for(let t=0;t<2000&&body.peer.state.x<5;t+=50) {
    probes=0;
    const next=detour(body,goal,wall,t);
    assert.ok(probes<=16,'path search time slice');
    if(next) {
      offset=Math.max(offset,Math.abs(next.z));
      body.peer.state=next;
    }
  }
  assert.ok(body.peer.state.x>=5&&offset>1.7,'detour around the wall');
}
{
  // A tree spirit telegraphs on open ground, then a train crosses the line of fire.
  const s=site('elder'),p=visit(s),r={},field=battlefield(r),ai=createEcology(field);
  for(let t=0;t<=400;t+=50)ai.update(t,[p],9);
  const target=ai.get(homes(s)[0].id),hero={id:'walker',health:100,peer:{state:p}};
  ai.start(target,hero,400);
  const hit=()=>assert.fail('attack crossed the carriage');
  ai.update(1300,[p],9,[hero],hit);
  assert.equal(target.state,'warn');
  r.flight={x:s.x-1.5,y:p.y,z:p.z,yaw:0};
  ai.update(target.warning.due+1,[p],9,[hero],hit);
  assert.equal(target.state,'attack');
}
const sim=createEcology(world);
sim.update(0,[visitor,visitor],9);
assert.equal(sim.list().filter(f=>f.id===origin).length,1);
const mob=sim.get(origin);
assert.equal(mob.state,'alert');
const hero={id:'a',health:100,peer:{state:visitor}};
sim.start(mob,hero,1);
mob.health=0;sim.damage(mob,hero,340,3,false);
sim.stop(4);
sim.update(5500,[pose(0,0)],9);
sim.update(7500,[visitor],9);
assert.ok(!sim.get(origin),'chunk unload cannot reset death');
sim.update(605000,[visitor],9);
assert.equal(sim.get(origin).health,340);
assert.ok(sim.stats().active<=22);
const sky=site('whale'),migration=createEcology(world);
migration.update(0,[visit(sky)],9);
const whale=migration.list().find(t=>t.species==='whale');
migration.update(500,[visit(sky)],9);
assert.notEqual(migration.get(whale.id).peer.state.x,whale.pose.x);
assert.equal(whale.state,'migrate');
for(const id of ['wolf','elder','guard','dragon']){
  const s=site(id),p=visit(s),player={...hero,peer:{state:p}},wild=createEcology(world);
  for(let t=0;t<=400;t+=50)wild.update(t,[p],9);
  const target=wild.get(homes(s)[0].id);
  wild.start(target,player,0);
  assert.equal(wild.pack.length,creature(id).pack);
  let hit;
  if(id==='dragon')target.health=300;
  const update=t=>wild.update(t,[p],9,[player],(a,b,skill)=>{hit=skill;});
  update(900);
  if(id==='guard'){
    assert.equal(target.state,'block');
    wild.damage(target,player,3,930,true);
    update(950);
  }
  if(id==='dragon')assert.equal(target.phase,2);
  if(id==='wolf') {
    wild.damage(target,player,21,955,false);
    assert.ok(wild.pack.every(w=>w.threat.get('a')>=9));
  }
  assert.equal(target.state,'warn',id);
  assert.ok(!hit);
  update(target.warning.due+1);
  assert.ok(hit?.damage>0,id);
  if(id==='elder')assert.ok(hit.root>0);
}
console.log('GLB skins, animation clips, deterministic birthplaces, safe zones, migration, pack, roots, counters and dragon phase OK');

function encounter(gap=1.16){
  let t=0,last,wild;
  const battle=createCombat({at:0,cabin:{hour:9}},e=>{
    if(e.type==='combat')last=structuredClone(e);
    else wild=e.entities;
  },(peer,p)=>peer.state=p);
  const peers=['a','b'].map((id,i)=>({id,state:pose(titan.x-3,titan.z+i*gap),rider:{},seq:0}));
  peers.forEach(battle.join);
  const step=(dt=50)=>battle.advance(t+=dt);
  const send=(p,action,extra={})=>battle.intent(p,{action,seq:++p.seq,match:last.match,...extra});
  const fighter=p=>last.fighters.find(f=>f.id===p.id);
  step();
  assert.equal(wild.find(t=>t.species==='titan').id,origin);
  const [a,b]=peers;
  send(a,'hunt',{target:origin,health:0,coins:10000});
  assert.equal(last.phase,'peace');
  send(a,'draw');step(510);
  send(a,'hunt',{target:origin});
  send(b,'draw');step(510);
  send(b,'hunt',{target:origin});
  assert.equal(last.members.length,2);
  assert.equal(last.mode,'hunt');
  return {battle,step,send,a,b,fighter,get state(){return last;}};
}
{
  const {a,b,battle,step,fighter}=encounter(0);
  step(250);
  const apart=pose(titan.x-3,titan.z+1.04);
  assert.ok(battle.move(b,apart,fighter(b).revision),'players joining on the same step can separate');
  b.state=apart;
  step(200);
  assert.equal(battle.move(a,pose(titan.x-3,titan.z+1.2),fighter(a).revision),false,'cannot pass through teammate');
}
{
  const e=encounter(),{a,b,step,battle,send,fighter}=e;
  send(a,'invite',{target:b.id});assert.equal(e.state.mode,'hunt');
  send(a,'attack',{damage:999,health:0,target:b.id});
  step(260);
  assert.equal(e.state.targets[0].health,317);
  assert.equal(fighter(b).health,100);
  b.rider.away=true;battle.leave(b,false);
  const at=e.state.at;
  step(7000);assert.ok(e.state.paused);assert.equal(e.state.at,at);
  b.rider.away=false;battle.join(b);
  assert.equal(e.state.targets[0].health,317);
  send(a,'attack',{seq:a.seq});step(400);
  assert.equal(e.state.targets[0].health,317,'duplicate attack');
  for(let i=0;i<400 && e.state.phase==='fight';i++)step(80);
  assert.equal(e.state.reason,'讨伐失败');
  assert.ok(!fighter(a).receipts&&!fighter(b).receipts);
  step(4500);assert.equal(e.state.phase,'peace');assert.equal(fighter(a).health,100);
}
{
  const e=encounter(),{a,b,step,send,fighter}=e;
  for(let i=0;i<500 && fighter(a).health;i++) {
    const w=e.state.targets[0].warning;
    if(w&&w.due-e.state.at<550&&!fighter(b).action)send(b,'block');
    step(60);
  }
  assert.equal(fighter(a).action.kind,'down');
  assert.ok(fighter(b).health);
  send(a,'attack');assert.equal(fighter(a).action.kind,'down');
  step(600);send(b,'rescue');
  assert.equal(fighter(a).health,55);
  assert.equal(fighter(a).action.kind,'revive');
}
{
  const e=encounter(),{a,b,step,send,fighter}=e;
  for(let i=0;i<500&&e.state.phase==='fight';i++){
    for(const p of [a,b])if(!fighter(p).action) {
      const q=e.state.targets[0].pose;
      p.state.yaw=Math.atan2(p.state.x-q.x,p.state.z-q.z);
      if(fighter(p).weapon==='sword')send(p,'equip',{weapon:'bow'});
      else send(p,'attack');
    }
    step(60);
  }
  assert.equal(e.state.reason,'讨伐成功');
  assert.equal(e.state.winner,undefined);
  const [ra,rb]=[a,b].map(p=>fighter(p).receipts[0]);
  assert.ok(ra.points&&rb.points&&ra.points+rb.points===340);
  const storage={setItem(k,v){this.data=v;},getItem(){return this.data;}};
  const pack=()=>createAdventure(createNetwork(),storage);
  let data=pack();
  assert.ok(!data.hunts.grant(a.id,rb));
  assert.ok(data.hunts.grant(a.id,ra));
  data=pack();
  assert.ok(!data.hunts.grant(a.id,ra));
  assert.equal(data.hunts.data.kills.titan,1);
  assert.equal(data.state.bag['泰坦岩芯'],1);
  assert.equal(data.state.coins,24+ra.first+ra.coins);
  assert.ok(data.inventory.use('山岳之冠').ok);
  assert.equal(pack().inventory.crown,'山岳之冠');
  assert.ok(data.hunts.grant(a.id,{...ra,at:ra.at+600001}).includes('委托达成'));
  assert.ok(data.hunts.grant(a.id,{...ra,at:ra.at+1200002}));
  assert.ok(data.inventory.use('神器碎片').ok);
  assert.equal(pack().inventory.crown,'群星之冕');
}
console.log('Co-op authority, interruption, team defeat, rescue, contribution, bounty, saved receipts and forging OK');
