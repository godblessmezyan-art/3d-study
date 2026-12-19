import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {ground,WATER,SIZE} from '../apps/web/train/land.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {surface,createFlightControl} from '../apps/web/train/navigation.js';
import {createMovement} from '../apps/web/train/movement.js';
import {WORLD_ID} from '../apps/web/train/atlas.js';
import {biomes} from '../apps/web/train/mere/profiles.js';
import {layout,clusters,parts,bridge,jetty,blocked,clearing,overlook,
  drops,stream,reserved,rooftop,routes} from '../apps/web/train/mere/plan.js';

assert.deepEqual(Object.values(biomes).map(b=>b.nature),[95,92,90,85,80,75,70,45,25]);
assert.deepEqual(layout(),clusters);
assert.equal(new Set(parts.map(p=>p.id)).size,parts.length);
for(const [i,cluster] of layout(0).entries()){
  const other=layout(1)[i];
  assert.equal(cluster.id,other.id);
  assert.notDeepEqual(cluster.parts,other.parts);
}
const raw=readFileSync(new URL('../apps/web/train/mere/silvermere.glb',import.meta.url));
const asset=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
assert.equal(asset.asset.version,'2.0');
assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
for(const mesh of asset.meshes) for(const {attributes} of mesh.primitives)
  for(const name of ['POSITION','NORMAL','TEXCOORD_0']) assert.ok(Number.isInteger(attributes[name]),name);
const heritage=new URL('../apps/web/train/heritage/',import.meta.url);
for(const name of [
  'stone_wall_02_diff_1k.webp','stone_wall_02_nor_gl_1k.webp','stone_wall_02_arm_1k.webp',
  'cobblestone_floor_03_diff_1k.webp','cobblestone_floor_03_nor_gl_1k.webp','cobblestone_floor_03_arm_1k.webp',
  'medieval_blocks_05_diff_1k.webp','medieval_blocks_05_nor_gl_1k.webp','medieval_blocks_05_arm_1k.webp',
  'clay_roof_tiles_diff_1k.webp','clay_roof_tiles_nor_gl_1k.webp','clay_roof_tiles_arm_1k.webp'
]) assert.ok(existsSync(new URL(name,heritage)),name+' texture');
assert.match(readFileSync(new URL('../apps/web/train/heritage/atelier.js',import.meta.url),'utf8'),/stone_wall_02_diff_1k\.webp/);
const spans=parts.filter(p=>p.model==='span');
assert.equal(spans.length*bridge.span,bridge.end-bridge.start);
for(const x of [bridge.start,bridge.end]){
  for(const dz of [-1,0,1]) assert.ok(Math.abs(ground(x,bridge.z+dz)-bridge.y)<.15);
}
for(const span of spans) assert.ok(ground(span.x,span.z)<bridge.y-3.5);
assert.ok(ground((bridge.start+bridge.end)/2,bridge.z)<WATER);
assert.equal(surface(jetty.x,jetty.z),jetty.y);
assert.ok(ground(jetty.x,jetty.z)<WATER);
assert.equal(ground(jetty.x+jetty.halfLength,jetty.z),jetty.y);
let maxGap=0,maxBury=0;
for(const p of parts){
  const node=asset.nodes.find(n=>n.name==='GEO-'+p.model);
  assert.ok(node,'GLB node '+p.model);
  const bounds=asset.meshes[node.mesh].primitives.map(m=>asset.accessors[m.attributes.POSITION]);
  const top=Math.max(...bounds.map(b=>b.max[1]))*p.scale;
  assert.ok(rooftop(p.x,p.z)>=p.y+top-.01,p.model+' clearance');
  if(['wheel','span'].includes(p.model)) continue;
  assert.ok(Math.abs(p.y-ground(p.x,p.z))<.05,p.model+' anchor');
  for(const i of [-1,-.5,0,.5,1]) for(const j of [-1,-.5,0,.5,1]){
    const x=p.x+(p.rx*i*Math.cos(p.angle)+p.rz*j*Math.sin(p.angle))*p.scale;
    const z=p.z+(p.rz*j*Math.cos(p.angle)-p.rx*i*Math.sin(p.angle))*p.scale;
    const gap=p.y-ground(x,z);
    maxGap=Math.max(gap,maxGap);
    maxBury=Math.max(-gap,maxBury);
    assert.ok(gap<1 && gap>-.32,p.id+' apron '+gap);
  }
}
const wheel=parts.find(p=>p.model==='wheel');
assert.ok(wheel.y-3.88<stream(wheel.x).y);
assert.ok(wheel.y-3.88>ground(wheel.x,wheel.z));
for(const d of drops) assert.ok(stream(d+4).y-stream(d-4).y>16);
for(let x=90;x<=275;x++) {
  const {y,z}=stream(x);
  assert.ok(y>=ground(x,z),'buried race at '+x);
  assert.ok(y<=stream(x+1).y,'reversed water');
}
let grade=0;
for(const path of routes) for(let i=1;i<path.length;i++) {
  const [x,z]=path[i-1],[u,v]=path[i];
  const length=Math.hypot(u-x,v-z),n=Math.ceil(length*2);
  let last=ground(x,z);
  for(let k=1;k<=n;k++){
    const a=x+(u-x)*k/n,b=z+(v-z)*k/n;
    const h=ground(a,b);
    grade=Math.max(grade,Math.abs(h-last)*n/length);
    last=h;
    // Allow the final few steps up to the door to overlap a wall collider.
    if(Math.hypot(a-path.at(-1)[0],b-path.at(-1)[1])>2.7)
      assert.ok(!blocked(a,b),'blocked path '+a+','+b);
  }
}
assert.ok(grade<.75);
let roots=0;
for(const [i,j] of [[-1,-1],[0,-1],[0,-2],[1,-1],[1,-2],[2,-2]]){
  const tile=generate(i,j,0);
  for(const bucket of ['trees','stonepine','broad','willow','blossom']) {
    const row=tile[bucket];
    for(let k=0;k<row.length;k+=6){
      const x=i*SIZE+row[k],z=j*SIZE+row[k+2];
      assert.ok(!reserved(x,z,.23),bucket+' on road or lot');
      assert.ok(Math.abs(row[k+1]-ground(x,z))<.001,'floating '+bucket);
      roots++;
    }
  }
}
assert.ok(roots>500);
const a=generate(0,-1,0);
generate(1,-2,2);
assert.deepEqual(a,generate(0,-1,0),'tile order dependence');
Object.assign(globalThis,{innerWidth:1200,innerHeight:800});
const t={x:-14,y:3.6,z:bridge.z-3,yaw:0,landed:true};
const m=createMovement(t,{obstacles:[]},{blocked});
m.go('field',true);
Object.assign(m.body,{x:20,z:3,yaw:-Math.PI/2});
m.keys.add('KeyW');
for(let i=0;i<626;i++) m.update(.04,{close:0},true);
assert.ok(m.location().x>100,'walk through pavilion and across bridge');
const d=createFlightControl(()=>{});
d.blocked=blocked;
d.overlook(overlook);
d.speed(30);
for(let i=0;i<450 && d.train.odometer<233;i++) d.update(.04);
assert.ok(d.train.odometer>=233,'failed to cruise toward lake');
d.land();
for(let i=0;i<1300&&!d.train.landed;i++) d.update(.04);
assert.ok(d.train.landed && Math.hypot(d.train.x-clearing.x,d.train.z-clearing.z)<20,'flight to clearing');
console.log({world:WORLD_ID,structures:parts.length,roots,grade,maxGap,maxBury,landing:[d.train.x,d.train.z]});
