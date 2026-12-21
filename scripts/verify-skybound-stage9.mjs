import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {at,local,venues,inn,hall,createEntrance} from '../apps/web/train/rooms/plan.js';
import {createAdventure,quests} from '../apps/web/train/adventure/ledger.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {blocked as valleyBlocked} from '../apps/web/train/valley/plan.js';
import {blocked as eastBlocked} from '../apps/web/train/marches/plan.js';

const raw=readFileSync(new URL('../apps/web/train/rooms/hearths.glb',import.meta.url));
assert.equal(raw.toString('ascii',0,4),'glTF');
const asset=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
assert.deepEqual(asset.nodes.map(n=>n.name).sort(),['GEO-door','GEO-hall','GEO-hall_fine','GEO-inn','GEO-inn_fine']);
let triangles=0;
for(const node of asset.nodes) {
  assert.ok(!node.translation && !node.rotation && !node.scale && !node.matrix,node.name);
  const parts=asset.meshes[node.mesh].primitives;
  for(const part of parts) {
    for(const attr of ['POSITION','NORMAL','TEXCOORD_0'])
      assert.ok(Number.isInteger(part.attributes[attr]),node.name+' '+attr);
    triangles+=asset.accessors[part.indices].count/3;
  }
  if(node.name==='GEO-door') {
    const points=parts.map(p=>asset.accessors[p.attributes.POSITION]);
    assert.ok(Math.abs(Math.min(...points.map(p=>p.min[0])))<.001);
    assert.ok(Math.abs(Math.max(...points.map(p=>p.max[0]))-2)<.001);
    assert.ok(Math.abs(Math.max(...points.map(p=>p.max[1]))-2.77)<.001);
  }
}
const network=createNetwork();
assert.equal(new Set(venues.flatMap(r=>[r.lot.id,r.host.id])).size,4);
for(const room of venues) {
  const gate=createEntrance(room),{lot,depth:d,width:w,target}=room;
  const hit=(u,v)=>{const {x,z}=at(room,u,v);return gate.blocked(x,z);};
  const step=(u,v)=>gate.action(at(room,u,v));
  const start=network.roads.find(r=>r.key===(room===inn?'stationPath':'cityPath')).points[0];
  assert.ok(network.route(start,target.anchor,false).distance>0);
  assert.equal((room===inn?valleyBlocked:eastBlocked)(lot.x,lot.z),true);
  assert.equal(gate.floor(lot.x,lot.z),lot.y+.13*lot.scale);
  assert.equal(gate.floor(target.x,target.z),undefined);
  assert.equal(hit(0,d+6),undefined);
  assert.equal(hit(0,0),false);
  for(const [u,v] of room.fixtures) {
    const p=at(room,u,v),[x,z]=local(room,p.x,p.z);
    assert.ok(Math.hypot(u-x,v-z)<1e-9);
    assert.equal(hit(u,v),true);
  }
  for(let u=-w;u<=w;u+=.1) {
    assert.ok(hit(u,d));
    assert.ok(hit(u,-d));
  }
  for(let v=-d;v<=d;v+=.1)assert.ok(hit(-w,v) && hit(w,v));
  assert.equal(gate.action(target),'openRoom');
  gate.toggle(target);
  gate.step(.26,false);
  assert.equal(gate.angle,Math.PI/4);
  assert.ok(hit(0,d));
  gate.step(.26,false);
  assert.equal(gate.angle,Math.PI/2);
  for(let v=d+.84;v>=0;v-=.05)assert.equal(hit(0,v),false);
  assert.equal(hit(-1,d-1.5),true);
  gate.toggle(at(room,0,d));
  gate.step(1,false);
  assert.equal(gate.angle,Math.PI/2,'do not close on a visitor');
  assert.equal(step(0,d-2.62),'shutRoom');
  gate.toggle(at(room,0,d-2.62));
  gate.step(.01,true);
  assert.ok(hit(0,d));
  assert.equal(step(0,d-2.62),'openRoom');
  assert.equal(step(...(room===inn?[4.58,.12]:[0,.02])),'talk');
  assert.equal(step(...(room===inn?[3.6,1.47]:[-2.84,.4])),room===inn?'innBoard':'guildBoard');
  if(room===inn)assert.equal(step(-5.23,-1.4),'restInn');
}

let record;
const storage={getItem:()=>record,setItem:(_,v)=>{record=v;}};
const game=createAdventure(network,storage);
game.track(hall.key);
assert.equal(createAdventure(network,storage).state.tracking,hall.key);
const player={...at(inn,3.6,1.47),walking:true};
player.y+=1.65;
assert.ok(!game.act('honey',0,player,22));
assert.ok(game.act('honey',0,player,8));
assert.ok(!game.act('honey',0,{...player,...quests[0].stages[0]},8),'same commission on both boards');
assert.equal(createAdventure(network,storage).state.steps.honey,1);
console.log({stage:9,venues:venues.length,triangles,bytes:raw.length,doors:'walkable',boards:'shared'});
