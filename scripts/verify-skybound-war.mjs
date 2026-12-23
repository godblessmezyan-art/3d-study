import assert from 'node:assert/strict';
import {campaign,order,tick} from '../apps/web/train/war/campaign.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {createField} from '../apps/web/train/war/field.js';
import {restore} from '../apps/web/train/war/server.js';
import {createAirRoom} from '../apps/web/train/vehicle/room.js';
import {posts,sites,district} from '../apps/web/train/war/atlas.js';
import {finishMission} from '../apps/web/train/war/strategy.js';
import {createEconomy,goods} from '../apps/web/train/adventure/economy.js';
import {city} from '../apps/web/train/marches/plan.js';

const world=battlefield({}),p={x:3544,z:176,mode:'field',grounded:true};
function border(nation,near){
  const s=campaign(),f=createField(s);
  const act=(action,pose=p)=>order(s,'test',{action,nation,post:'east',war:1,role:'佣兵'},pose,10);
  for(const a of ['muster','join','serve'])assert.ok(!act(a));
  assert.ok(act('supply',{...p,x:3000}));
  let peak=0;
  for(let t=0;t<151000;t+=100){
    if(t%1000===0)tick(s,10,f.local);
    f.field(t,near?[p]:[],world,[]);
    if(near)for(const u of f.units(t))if(u.aim)assert.notEqual(f.get(u.aim).force.id,u.nation);
    if(t===22000&&near) {
      const before=f.units(t);
      assert.ok(before.some(g=>g.health<g.max));
      const restored=restore(JSON.parse(JSON.stringify(s))),reopened=createField(restored);
      assert.deepEqual(restored.war,s.war);
      assert.equal(restored.players.test.points,s.players.test.points);
      reopened.field(0,[p],world,[]);
      assert.deepEqual(reopened.units(0).map(u=>[u.id,u.health]),before.map(u=>[u.id,u.health]));
      f.field(t,[],world,[]);
      assert.equal(f.units(t).length,0);
      f.field(t,[p],world,[]);
      for(const u of f.units(t))assert.equal(u.health,before.find(g=>g.id===u.id).health);
    }
    peak=Math.max(peak,f.units(t).length);
    if(t%15000===0&&s.war){assert.ok(!act('supply'));assert.ok(act('supply'));}
  }
  console.log('border',nation,peak,s.last,s.players.test.marks);
  assert.equal(s.lands.east.owner,nation);
  assert.equal(s.relations['0-4'].stance,'停战');
  assert.ok(s.players.test.marks>0);
  assert.ok(near?peak>=10&&peak<=14:peak===0);
  assert.ok(act('supply'));
  const copy=restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(copy,s);
  for(let t=0;t<61;t++)tick(copy,10);
  assert.equal(copy.players.test.marks,s.players.test.marks);
  assert.ok(copy.lands.east.defense>s.lands.east.defense);
}
border(4,false);
border(0,false);
border(4,true);
const base=campaign();
assert.equal(Object.keys(base.states).length,8);
assert.equal(Object.keys(base.relations).length,28);
assert.equal(posts.length,20);
assert.ok(sites.some(p=>p.kind==='道路')&&sites.some(p=>p.kind==='桥梁'));
assert.equal(district(city.x,city.z).id,'east');
const economy=createEconomy(null,{}),tea=goods.find(g=>g.key==='tea');
const regular=economy.quote(tea,'city');
economy.marketsAtWar({city:{tariff:2,closed:true}});
assert.equal(economy.quote(tea,'city').buy,regular.buy+2);
assert.match(economy.trade({coins:100},tea,'city',true),/战时管制/);
economy.marketsAtWar({});
assert.deepEqual(economy.quote(tea,'city'),regular);
assert.throws(()=>restore({version:3}),/Unsupported/);
assert.ok(!order(base,'trader',{action:'accept',event:base.event.id},p,8));
assert.ok(finishMission(base,base.players.trader,'escort'));
assert.ok(!finishMission(base,base.players.trader,'escort'));
assert.equal(base.players.trader.marks,15);
const old=restore({version:1,players:{legacy:{rep:{4:40}}},lands:{east:{owner:4}}});
assert.equal(old.players.legacy.rep[4],40);
assert.equal(old.players.legacy.rep[6],0);
assert.equal(old.lands.east.owner,4);
const history=new Set(),kinds=new Set();
const begin=performance.now();
for(let t=0;t<18000;t++){
  tick(base,(8+t/150)%24);
  kinds.add(base.event.kind);
  if(base.war)history.add(base.war.post);
  assert.ok(Object.values(base.relations).filter(r=>r.stance==='战争').length<=1);
  assert.equal(base.players.trader.side,null);
}
console.log('Simulated 5 hours in',Math.round(performance.now()-begin),'ms',history,kinds);
assert.ok(history.size>=7&&kinds.size===6);
for(const q of posts){
  const state=campaign(),field=createField(state);
  for(const r of Object.values(state.relations))r.stance='敌对';
  const homeBorder=posts.find(p=>p.rival!=null&&p.home===q.home);
  assert.ok(homeBorder,q.name);
  const rival=q.rival??homeBorder.rival;
  if(q.kind==='王城'){
    assert.ok(order(state,'general',{action:'muster',post:q.id},null,8));
    state.lands[homeBorder.id].owner=rival;
  }
  assert.ok(!order(state,'general',{action:'muster',post:q.id},null,8));
  assert.equal(state.war.attack.id,rival);
  field.field(0,[q],world,[]);
  assert.equal(field.units(0).length,12,q.name);
  assert.ok(field.units(0).every(u=>world.footing(u.pose)),q.name);
  assert.ok(!order(state,'general',{action:'join',nation:rival,role:'皇家骑士'},null,8));
  assert.ok(!order(state,'general',{action:'serve',nation:rival,war:1},null,8));
  assert.ok(order(state,'general',{action:'join',nation:q.home,role:'佣兵'},null,8));
  order(state,'general',{action:'peace'},null,8);
  assert.ok(order(state,'general',{action:'supply',nation:rival,war:1},{...q,mode:'field',grounded:true},8));
  if(q.kind==='王城'){
    state.war.defend.morale=0;
    for(let i=0;i<13;i++)tick(state,9);
    assert.equal(state.lands[q.id].owner,rival);
    assert.ok(order(state,'general',{action:'muster',post:homeBorder.id},p,9));
    state.lands[homeBorder.id].owner=q.home;
    state.next=1000;
    while(state.time<440)tick(state,9);
    assert.ok(!order(state,'general',{action:'muster',post:q.id},p,9));
    assert.equal(state.war.attack.id,q.home);
    assert.equal(state.war.goal,'收复');
    state.war.defend.morale=0;
    for(let i=0;i<13;i++)tick(state,9);
    assert.equal(state.lands[q.id].owner,q.home);
  }
}
console.log('All border spawns, peace, locked allegiance, capital siege, armistice and recovery verified');
const receipts=[],train={x:3544,y:210,z:176,yaw:0};
const room=createAirRoom((...args)=>receipts.push(args),()=>({war:1,nation:0,ally:'warship',enemy:'sail'}));
function send(action,data={}){
  return room.intent('pilot',{action,vehicleId:room.shipFor('pilot')?.id,...data},train);
}
assert.ok(!send('deploy',{model:'warship'}));
room.advance(200,8);
assert.ok(!send('mission',{key:'fleet'}));
assert.equal(room.snapshot().ships.filter(s=>s.npc==='raider').length,2);
for(let t=0;t<600&&room.snapshot().job.state==='active';t++){
  const foe=room.snapshot().ships.find(s=>s.npc==='raider'&&s.hull);
  if(foe)send('fire',{target:foe.id,kind:'main',element:'fire'});
  room.advance(100,8);
}
assert.equal(room.snapshot().job.state,'complete');
assert.equal(receipts.length,1);
assert.equal(receipts[0][2].war,1);
console.log('Fleet battle verified');
