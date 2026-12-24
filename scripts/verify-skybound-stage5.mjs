import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {generate} from '../apps/web/train/terrain-worker.js';
import {createFlora} from '../apps/web/train/flora.js';
import {boulders} from '../apps/web/train/geology/boulders.js';
import {dawnLight} from '../apps/web/train/heritage/daylight.js';
import {structures} from '../apps/web/train/marches/plan.js';
import {crownSprays} from '../apps/web/train/marches/grove.js';

const web=createRequire(new URL('../apps/web/package.json',import.meta.url));
const T=web('three');
const addon=path=>import(pathToFileURL(web.resolve('three/addons/'+path)));
const {GLTFLoader}=await addon('loaders/GLTFLoader.js');
const {MeshoptDecoder}=await addon('libs/meshopt_decoder.module.js');

// Return to exactly the same roots and buffers after climbing above a
// mixed river-bank tile. Neither view distance nor rendering order can
// alter the worker samples used by collision and shoreline checks.
// The imported scans are shared indexed LODs. Protect the collider envelope
// and mobile triangle budget when rebaking from the original .blend files.
assert.equal(boulders.length,2);
for(const levels of boulders) {
  assert.equal(levels.length,3);
  for(const [lod,[positions,tint,indices]] of levels.entries()) {
    assert.equal(positions.length,tint.length);
    assert.ok(tint.every(c=>Number.isInteger(c) && c>=0 && c<=255));
    assert.ok(indices.every(i=>Number.isInteger(i) && i>=0 && i<positions.length/3));
    assert.ok(indices.length%3===0 && indices.length>0 && indices.length/3<=[224,72,20][lod]);
    for(let i=0;i<positions.length;i+=3) {
      const [x,y,z]=positions.slice(i,i+3).map(v=>v/10000);
      assert.ok(Math.hypot(x,z)<.66 && Math.abs(y)<.5);
    }
  }
}
const flora=createFlora(),cx=13,cz=1;
function patch(lod,low=false) {
  const group=new T.Group();
  flora.add(group,{...generate(cx,cz,lod),cx,cz,lod,coverLod:lod},low);
  return group;
}
const near=patch(0);
const counts=mesh=>(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)*mesh.count/3;
let full=0,high=0;
for(const name of ['trees','broad','reeds','rocks']) {
  const mesh=near.getObjectByName(name);
  assert.ok(mesh?.count,name);
  const transforms=mesh.instanceMatrix.array.slice(),geometry=mesh.geometry;
  const {x,y,z}=mesh.boundingSphere.center;
  flora.focus(near,x,y,z);
  if(name==='rocks') {
    assert.equal(near.children.filter(o=>o.name===name).length,1);
    assert.equal(mesh.count,generate(cx,cz,0).rocks.length/6);
    assert.ok(mesh.geometry.attributes.color.normalized);
    assert.ok(mesh.geometry.index.count/3<=224);
  }
  full+=counts(mesh);
  flora.focus(near,x,y+340,z);
  if(name==='rocks')assert.ok(mesh.geometry.index.count/3<=20);
  high+=counts(mesh);
  assert.ok(counts(mesh)<(geometry.index?.count??geometry.attributes.position.count)*mesh.count/3);
  if(['rocks','reeds'].includes(name)) assert.equal(mesh.castShadow,false);
  flora.focus(near,x,y,z);
  assert.equal(mesh.castShadow,true);
  assert.equal(mesh.geometry,geometry);
  assert.deepEqual(mesh.instanceMatrix.array,transforms);
}
assert.ok(high<.3*full);
const groups=[near];
for(const low of [false,true]) {
  const a=patch(2,low),b=patch(2,low);
  groups.push(a,b);
  const trees=a.getObjectByName('trees'),n=trees.count;
  const focus=d=>flora.focus(a,64+d,0,64);
  focus(low?478:600);
  assert.ok(trees.count>0 && trees.count<n);
  focus(730);
  assert.equal(trees.visible,false);
  focus(335);
  assert.equal(trees.count,n);
  assert.equal(trees.visible,true);
  assert.deepEqual(trees.instanceMatrix.array,b.getObjectByName('trees').instanceMatrix.array);
  assert.deepEqual(trees.instanceColor.array,b.getObjectByName('trees').instanceColor.array);
}
for(const group of groups) for(const mesh of group.children) mesh.dispose();
flora.dispose();

// Crossing the last landmark light boundary must not re-link the coach.
const lighting=dawnLight(),finish=new T.MeshStandardMaterial();
const atmosphere={solar:{value:new T.Vector3(1,1,0)},night:{value:0},storm:{value:0}};
lighting.bind(finish,.5);
lighting.update(1,atmosphere,true);
const {version,envMap}=finish;
assert.ok(envMap);
lighting.update(0,atmosphere,true);
assert.equal(finish.envMapIntensity,0);
assert.equal(finish.envMap,envMap);
assert.equal(finish.version,version);
lighting.update(1,atmosphere,false);
assert.equal(finish.envMap,null);
lighting.dispose();
finish.dispose();

// Read the shipped GLB, including quantized attributes and the fine
// terrace boughs. The new detail must stay inside the original plant lot.
const bytes=await readFile(new URL('../apps/web/train/marches/eastroad.glb',import.meta.url));
const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
let sprays=0;
const material=new T.MeshLambertMaterial(),matrix=new T.Matrix4();
for(const key of ['fir','parterre']) {
  const rows=structures.filter(p=>p.model===key);
  const source=scene.getObjectByName('GEO-'+key);
  const branches=key==='fir'?scene.getObjectByName('GEO-fir_fine'):null;
  if(key==='fir')assert.ok(branches);
  const mesh=crownSprays(source,rows,branches,material);
  assert.ok(mesh.count>0 && mesh.instanceMatrix.array.every(Number.isFinite));
  for(let i=0;i<mesh.count;i++){
    const row=rows[i%rows.length];
    mesh.getMatrixAt(i,matrix);
    const [x,y,z]=matrix.elements.slice(12,15);
    assert.ok(y>row.y && y<row.y+13*row.scale);
    assert.ok(Math.hypot(x-row.x,z-row.z)<5*row.scale);
  }
  sprays+=mesh.count;
  mesh.dispose();
  mesh.geometry.dispose();
}
material.dispose();
assert.ok(sprays*2<32000);
console.log({stage:5,bankTriangles:{full,high},sprays});
