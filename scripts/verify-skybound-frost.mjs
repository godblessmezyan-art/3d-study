import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SIZE,ground} from '../apps/web/train/land.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {createFlightControl,surface} from '../apps/web/train/navigation.js';
import {createMovement} from '../apps/web/train/movement.js';
import {parts,routes,clusters,layout,insideFrost,bridge,rooftop,reserved,blocked,lake,overlook,iceDepth,
  cx,cz,capital,clearing} from '../apps/web/train/frost/plan.js';

assert.deepEqual(layout(),clusters);
assert.equal(new Set(parts.map(p=>p.id)).size,parts.length);
for(const [i,c] of layout(0).entries()){
  const other=layout(1)[i];
  assert.equal(c.id,other.id);
  assert.notDeepEqual(c.parts,other.parts);
  assert.equal(c.profile.nature,92);
}
const raw=readFileSync(new URL('../apps/web/train/frost/frostcrown.glb',import.meta.url));
assert.equal(raw.toString('ascii',0,4),'glTF');
const asset=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
assert.equal(asset.asset.version,'2.0');
assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
for(const mesh of asset.meshes)for(const primitive of mesh.primitives)
  for(const name of ['POSITION','NORMAL','TEXCOORD_0'])assert.ok(Number.isInteger(primitive.attributes[name]),name);
for(const n of asset.nodes)assert.ok(!n.matrix && !n.translation && !n.rotation && !n.scale,n.name);
for(const key of ['abbey_fine','refuge_fine','span_fine','lamp','ice'])
  assert.ok(asset.nodes.some(n=>n.name==='GEO-'+key));
let maxGap=0;
for(const p of parts){
  assert.ok(insideFrost(p.x,p.z));
  const node=asset.nodes.find(n=>n.name==='GEO-'+p.model);
  assert.ok(node,p.model);
  const bounds=asset.meshes[node.mesh].primitives.map(m=>asset.accessors[m.attributes.POSITION]);
  const top=Math.max(...bounds.map(b=>b.max[1]));
  assert.ok(top>0 && top*p.scale<=p.height,p.id+' height '+top*p.scale);
  assert.ok(rooftop(p.x,p.z)>=p.y+top*p.scale);
  if(p.model==='span')continue;
  for(const i of [-1,-.5,0,.5,1])for(const j of [-1,-.5,0,.5,1]){
    const x=p.x+(p.rx*i*Math.cos(p.angle)+p.rz*j*Math.sin(p.angle))*p.scale;
    const z=p.z+(p.rz*j*Math.cos(p.angle)-p.rx*i*Math.sin(p.angle))*p.scale;
    const gap=Math.abs(ground(x,z)-p.y);
    maxGap=Math.max(maxGap,gap);
    assert.ok(gap<.24,p.id+' foundation '+gap);
  }
}
for(let i=-230;i<=230;i+=5)for(let j=-230;j<=230;j+=5){
  if(i*i+j*j<=230**2)assert.ok(!insideFrost(capital.x+i,capital.z+j),'city footprint');
}
assert.equal(ground(capital.x,capital.z),capital.y);
assert.equal(surface(capital.port.x,capital.port.z),capital.y);
assert.equal(parts.filter(p=>p.model==='span').length*bridge.span,bridge.end-bridge.start);
for(const x of [bridge.start,bridge.end])for(const dz of [-2,0,2])
  assert.ok(Math.abs(ground(x,cz+dz)-bridge.y)<.05,'abutment');
assert.ok(ground(cx,cz)<lake.y && lake.y<bridge.y);
assert.ok(ground(lake.x,lake.z)<lake.y && blocked(lake.x,lake.z));
// Flood the actual bed from the middle. Every visible patch of ice
// must belong to this connected basin and stay inside the mesh rim.
const covered=new Set(),pending=[[0,0]];
while(pending.length){
  const [x,z]=pending.pop(),key=x+','+z;
  if(covered.has(key) || ground(cx+x,cz+z)>=lake.y)continue;
  assert.ok(Math.abs(x)<76 && Math.abs(z-8)<104,'ice reaches mesh edge');
  covered.add(key);
  pending.push([x+2,z],[x-2,z],[x,z+2],[x,z-2]);
}
assert.ok(covered.size>2000);
for(let x=-76;x<=76;x+=2)for(let z=-96;z<=112;z+=2){
  const icy=iceDepth(x,z,ground(cx+x,cz+z))>0;
  assert.equal(icy,covered.has(x+','+z),'detached sheet at '+[x,z]);
}
assert.equal(surface(cx,cz),bridge.y);
assert.ok(blocked(cx,cz+2.2));
assert.ok(!blocked(cx,cz));
let grade=0, steepest;
for(const path of routes)for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[u,v]=path[i],length=Math.hypot(u-x,v-z),n=Math.ceil(length*2);
  let last=ground(x,z);
  for(let k=1;k<=n;k++){
    const a=x+(u-x)*k/n,b=z+(v-z)*k/n,h=ground(a,b);
    const pitch=Math.abs(h-last)*n/length;
    if(pitch>grade){grade=pitch;steepest=[a-cx,b-cz];}
    last=h;
    assert.ok(!blocked(a,b),'blocked at '+[a-cx,b-cz]);
  }
}
assert.ok(grade<.75,'grade '+grade+' at '+steepest);
let roots=0,trees=0;
const left=Math.floor((cx-147)/SIZE),right=Math.floor((cx+147)/SIZE);
const north=Math.floor((cz-120)/SIZE),south=Math.floor((cz+211)/SIZE);
for(let i=left;i<=right;i++)for(let j=north;j<=south;j++){
  const tile=generate(i,j,0);
  for(const bucket of ['trees','shrubs','rocks','grass','broad','stonepine','willow','blossom']){
    const row=tile[bucket];
    for(let k=0;k<row.length;k+=6){
      const x=i*SIZE+row[k],z=j*SIZE+row[k+2];
      assert.ok(!reserved(x,z,.23),bucket+' on road or lot');
      assert.ok(Math.abs(row[k+1]-ground(x,z))<.001,'floating '+bucket);
      if(insideFrost(x,z)){
        roots++;
        if(bucket==='trees')trees++;
      }
    }
  }
}
assert.ok(trees>100);
const tile=generate(left,north,0);
generate(right,south,2);
assert.deepEqual(tile,generate(left,north,0));
// Cross all five spans using the actual walking controller.
Object.assign(globalThis,{innerWidth:1200,innerHeight:800});
const m=createMovement({x:cx-55,z:cz-3,y:bridge.y,yaw:0,landed:true},{obstacles:[]},{blocked});
m.go('field',true);
Object.assign(m.body,{x:23,z:3,yaw:-Math.PI/2});
m.keys.add('KeyW');
for(let i=0;i<412;i++)m.update(.04,{close:0},true);
assert.ok(m.location().x>bridge.end);
const d=createFlightControl(()=>{});
d.blocked=blocked;
d.overlook(overlook);
d.land();
for(let i=0;i<1200 && !d.train.landed;i++)d.update(.04);
assert.ok(d.train.landed && Math.hypot(d.train.x-clearing.x,d.train.z-clearing.z)<18,'landing near inn');
console.log({region:'frostcrown',clusters:clusters.length,structures:parts.length,roots,trees,grade,maxGap,assetBytes:raw.length});
