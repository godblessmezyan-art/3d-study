import assert from 'node:assert/strict';
import {births,sanctuary} from '../apps/web/train/ecology/habitat.js';
import {caravan} from '../apps/web/train/adventure/encounters.js';
import {frontier,highlights,storyBlocked} from '../apps/web/train/ecology/frontier.js';
import {createEcology} from '../apps/web/train/ecology/simulation.js';
import {swimmer,survey,createRange} from '../apps/web/train/ecology/dawn.js';
import {chunkOf} from '../apps/web/train/world-config.js';
import {ground,WATER} from '../apps/web/train/land.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';
import {settlementsBlock} from '../apps/web/train/combat/collision.js';
import {surveySite} from '../apps/web/train/landing.js';
import {createCombat} from '../apps/web/train/combat/server.js';

const world=battlefield({});
const point=(x,z)=>({x,z,mode:'field',grounded:true,y:world.height(x,z),yaw:0,pitch:0});
const cell=(x,z)=>{const {cx,cz}=chunkOf(x,z);return survey(cx,cz);};
for(const [x,z] of [[-9087,-9495],[8548,9126],[-9144,-250],[9300,0]]){
  const {cx,cz}=chunkOf(x,z);
  assert.ok(Object.values(cell(x,z)).every(a=>!a.length));
  assert.equal(frontier(cx,cz).length,0);
  assert.ok(!births(cx,cz,22,0).some(b=>b.landmark));
}
let samples=0,leaps=0;
for(const [x,z] of [[56,-120],[440,360]]){
  const {water}=cell(x,z);
  assert.ok(water.length>0);
  for(const h of water)for(let t=0;t<44;t+=.15)for(let i=0;i<9;i++){
    const q=swimmer(h,i,t,t>=22);
    assert.ok(ground(q.x,q.z)+.28<q.y);
    if(q.y>WATER){assert.ok(q.jumping);leaps++;}
    else if(!q.jumping)assert.ok(q.y+.32<WATER);
    samples++;
  }
}
assert.ok(leaps>0&&leaps<samples*.02);
assert.deepEqual(cell(616,268),cell(616,268));
for(const id of ['cow','horse','chicken','cat','donkey','shibainu'])
  assert.ok(cell(616,268).land.some(h=>h.species===id));
assert.ok(cell(268,-208).air.some(h=>h.species==='griffin'));
const blocked=(x,z,m)=>settlementsBlock(x,z,m)||storyBlocked(x,z,m);
for(const h of highlights){
  const {x,z,stop,story,species}=h,{cx,cz}=chunkOf(x,z);
  assert.ok(!sanctuary(x,z)&&world.footing(point(x,z)),h.name);
  assert.equal(surveySite(stop.x,stop.z,stop.yaw,blocked).issue,undefined,h.name);
  const plot=cell(story.x,story.z).stories.find(p=>p.kind===story.kind);
  assert.ok(plot.parts.length>=5,h.name);
  for(const p of plot.parts)if(p.radius)assert.ok(storyBlocked(p.x,p.z));
  const homes=births(cx,cz,9,0).filter(f=>f.landmark&&f.species===species);
  assert.ok(homes.length);
  const sim=createEcology(world),p=point(x,z);
  for(let i=0;i<18;i++)sim.update(i*150,[p,p],9);
  const list=sim.list();
  assert.equal(list.length,new Set(list.map(f=>f.id)).size);
  assert.ok(list.some(f=>f.species===species));
  assert.ok(list.every(f=>!['ghost','revenant'].includes(f.species)));
  for(let i=18;i<36;i++)sim.update(i*150,[p],21);
  if(['altar','grave'].includes(story.kind))
    assert.ok(sim.list().some(f=>['ghost','revenant'].includes(f.species)));
  sim.update(5500,[p],7);
  assert.ok(sim.list().every(f=>!['ghost','revenant'].includes(f.species)));
}
const local=createRange(blocked),observer=point(616,268);
const motion=new Map();
for(let i=0;i<100;i++){
  const frame=local.update(i*.16,observer,11,[],true);
  assert.ok(frame.draws.length<=23);
  for(const {pose:q,id,local} of frame.draws){
    assert.ok(local);
    assert.ok(!blocked(q.x,q.z,0)&&ground(q.x,q.z)>WATER);
    if(!motion.has(id))motion.set(id,new Set());
    motion.get(id).add(q.x);
  }
}
assert.ok([...motion.values()].some(v=>v.size>6));
assert.notEqual(caravan(1).x,caravan(20).x);

// Exercise the same room intent path as the WebSocket relay. Only the two
// existing bandit entities join. Forged health and a local animal ID are ignored.
let time=0,state,near;
const room={at:0,cabin:{hour:12}};
const combat=createCombat(room,e=>{
  if(e.type==='combat')state=e;
  if(e.type==='wild')near=e.entities;
},(p,q)=>p.state=q);
const peers=['a','b'].map((id,i)=>({id,rider:{},state:point(57,326+i),seq:0}));
peers.forEach(combat.join);
const advance=ms=>combat.advance(time+=ms);
const send=(p,action,target)=>combat.intent(p,{action,target,seq:++p.seq,match:state.match,health:0,coins:9001});
advance(50);
const target=near.find(f=>f.species==='bandit').id;
for(const p of peers)send(p,'draw');
advance(550);
send(peers[0],'hunt','road/donkey');
assert.equal(state.phase,'peace');
for(const p of peers)send(p,'hunt',target);
advance(120);
assert.equal(state.members.length,2);
assert.equal(state.targets.length,2);
assert.ok(state.targets.every(a=>a.health===57&&a.species==='bandit'));
console.log('Saintlight',samples,'underwater and leap samples, six clear landings, day/night, farm movement and two-player hunt OK');
