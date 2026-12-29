import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MeshoptDecoder} from '../apps/web/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import {MeshoptDecoder as jsDecoder} from '../apps/web/node_modules/meshoptimizer/meshopt_decoder_reference.js';
import {surface,clearance} from '../apps/web/train/airspace.js';
import {ground} from '../apps/web/train/land.js';
import {settlementsBlock,vegetation} from '../apps/web/train/combat/collision.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {highCity,bridges,spans,highBlocked,highDeck,highRoof} from '../apps/web/train/heritage/highcity/plan.js';
import {footprints} from '../apps/web/train/heritage/highcity/footprints.js';
import {estates} from '../apps/web/train/heritage/highcity/marches.js';
import {home,bend,levels,viaduct,withinCapital} from '../apps/web/train/heritage/highcity/terraces.js';
import {precincts} from '../apps/web/train/heritage/highcity/palatine.js';

const {assets}=JSON.parse(readFileSync('docs/highcity-sources.json'));
const ids=[...new Set(highCity.map(p=>p.model))];
assert.deepEqual(ids.sort(),Object.keys(assets).sort());
assert.deepEqual(ids,Object.keys(footprints).sort());
let bytes=0;
await MeshoptDecoder.ready;
for(const key of ids){
  const file=readFileSync('apps/web/train/heritage/highcity/'+key+'.glb');
  bytes+=file.length;
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(8),file.length);
  const size=file.readUInt32LE(12);
  const json=JSON.parse(file.subarray(20,20+size));
  const data=file.subarray(28+size);
  const counts=[];
  for(let level=0;level<=2;level++){
    const node=json.nodes.find(n=>n.name==='GEO-'+key+'-'+level);
    assert.ok(node&&!node.matrix&&!node.translation&&!node.scale,key);
    const mesh=json.meshes[node.mesh];
    assert.equal(mesh.primitives.length,1);
    const prim=mesh.primitives[0];
    const pos=json.accessors[prim.attributes.POSITION];
    assert.ok(prim.attributes.NORMAL!=null);
    assert.ok(prim.attributes.TEXCOORD_0!=null || prim.attributes.COLOR_0!=null);
    assert.ok(pos.min.every((v,i)=>Math.abs(v-(i===1?0:-.5))<.12),key+' min '+level);
    assert.ok(pos.max.every((v,i)=>Math.abs(v-(i===1?1:.5))<.12),key+' max '+level);
    counts.push(json.accessors[prim.indices].count/3);
  }
  assert.ok(counts[0]>counts[1]&&counts[1]>counts[2],key+' LOD '+counts);
  for(const view of json.bufferViews){
    const a=view.extensions?.EXT_meshopt_compression;
    if(!a)continue;
    const buffer=new Uint8Array(a.count*a.byteStride);
    const source=data.subarray(a.byteOffset||0,(a.byteOffset||0)+a.byteLength);
    MeshoptDecoder.decodeGltfBuffer(buffer,a.count,a.byteStride,source,a.mode,a.filter);
    const fallback=new Uint8Array(buffer.length);
    jsDecoder.decodeGltfBuffer(fallback,a.count,a.byteStride,source,a.mode,a.filter);
    assert.deepEqual(fallback,buffer,key+' JS decoder '+a.mode);
  }
}
assert.equal(bridges.length,8);
assert.equal(estates.length,13);
for(const p of highCity){
  const {model,x,y,z,w,h,d,c,s}=p;
  assert.ok(highRoof(x,z)>=y+h&&clearance(x,z)>=y+h,model+' clearance');
  if(model==='aerostat'||model==='bridge')continue;
  for(const du of [-.44,0,.44])for(const dv of [-.44,0,.44]){
    const u=x+du*w*c+dv*d*s,v=z-du*w*s+dv*d*c;
    const floor=ground(u,v);
    assert.ok(floor>=y-.6&&floor<y+h*.38,model+' foundation '+[x,z,floor,y]);
  }
  const [u,v]=footprints[model][0];
  assert.ok(settlementsBlock(x+u*w*c+v*d*s,z-u*w*s+v*d*c),model+' shared proxy');
}
const obstacles=new Map();
function free(x,z){
  const i=Math.floor(x/128),j=Math.floor(z/128),k=i+','+j;
  if(!obstacles.has(k))obstacles.set(k,vegetation(generate(i,j,0,0,1),128*i,128*j));
  const plants=obstacles.get(k);
  for(let n=0;n<plants.length;n+=4)assert.ok(Math.hypot(x-plants[n],z-plants[n+1])>plants[n+2],'plant at '+[x,z]);
  assert.ok(!settlementsBlock(x,z,.25),'passage at '+[x,z]);
}
for(const p of bridges){
  assert.ok(ground(p.x,p.z)<p.y+p.h-9);
  assert.ok(highBlocked(p.x+5.8,p.z));
  assert.ok(highBlocked(p.x+14,p.z),'stay out of the ravine');
  const deck=highDeck(p.x,p.z);
  for(let t=-34;t<=34;t+=.5){
    free(p.x,p.z+t);
    assert.ok(Math.abs(surface(p.x,p.z+t)-deck)<.18,'bridge landing');
  }
}
for(const p of estates){
  for(let a=-p.radius-15;a<=0;a++)free(p.x+a*p.c,p.z-a*p.s);
}
// Walk from the western road through both gates, around each side of
// the cathedral and up to the final forecourt. Sample actual terrain triangles.
for(const sign of [-1,1]){
  const path=[[396,0],[735,0],[735,64],[799,64],[799,0],[864,0]];
  let last;
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[c,d]=path[i],n=Math.hypot(c-a,d-b)*2;
    for(let j=0;j<=n;j++){
      const s=a+(c-a)*j/n,v=(b+(d-b)*j/n)*sign;
      const x=home.x+bend(v)-s,z=home.z+v;
      free(x,z);
      const y=surface(x,z);
      if(last!=null)assert.ok(Math.abs(y-last)<1,'steep path '+[s,v,last,y]);
      last=y;
    }
  }
  assert.equal(last,levels.at(-1));
}
// Reclaimed lowlands reach the existing farm roads at either end of the
// city. Both roads should remain on the port datum through the outer belt.
assert.ok(highCity.filter(p=>p.plain).length>=200);
assert.ok(levels.at(-1)-home.y<100);
for(const sign of [-1,1])for(let r=382;r<=638;r++){
  const z=home.z+sign*r;
  free(home.x,z);
  assert.ok(Math.abs(surface(home.x,z)-home.y)<.01,'level highway '+r);
}
assert.equal(spans.length,5);
// At this bend the original road occupied a narrow cut in the new
// watershed. Preserve the shoulders as well as its drivable centre.
for(let x=-2480;x<=-2440;x++){
  assert.ok(Math.abs(ground(x,1536)-ground(x-1,1536))<1,'western pass '+x);
}
for(let u=viaduct.start-32;u<=-570;u+=.5){
  const x=home.x+u,z=home.z+viaduct.v;
  free(x,z);
  assert.ok(Math.abs(surface(x,z)-surface(x-.5,z))<.45,'viaduct ramp '+u);
  if(u<=viaduct.finish)assert.ok(Math.abs(surface(x,z)-viaduct.y)<.21);
}
for(const p of precincts){
  assert.ok(withinCapital(home.x+p.x,home.z+p.z));
  for(let t=p.a-1;t>p.d/2-p.a*.18+2;t-=.5){
    const x=home.x+p.x+p.c*t,z=home.z+p.z-p.s*t;
    free(x,z);
    assert.ok(Math.abs(surface(x,z)-p.y)<.1,p.key+' approach');
  }
}
console.log('High city',ids.length,'models',bytes,'bytes',highCity.length,'instances',bridges.length,'bridges',spans.length,'viaduct spans',estates.length,'estates');
