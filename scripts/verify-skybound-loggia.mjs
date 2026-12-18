// Cross-check the walkable ground floor against the physical mesh.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loggiaKit} from '../apps/web/train/heritage/loggia.js';

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const {loggia:g}=loggiaKit();
const {position,color,normal,uv}=g.attributes;
assert.ok(g.index.count/3<21000);
for(const a of [position,color,normal,uv]) {
  assert.equal(a.count,position.count);
  assert.ok(a.array.every(Number.isFinite));
}
const v=new T.Vector3();
for(let i=0;i<normal.count;i++) assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<.0001);
const mesh=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide}));
const hits=(origin,direction)=>new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...direction)).intersectObject(mesh).length;
for(const z of [-4.2,0,4.2]) for(const y of [.5,1.8,3.1]) {
  assert.equal(hits([-8,y,z],[1,0,0]),0,'obstructed arch');
  assert.ok(hits([-8,8,z],[1,0,0])>0,'missing upper storey');
}
for(const z of [-6.3,-2.1,2.1,6.3]) {
  assert.ok(hits([-8,1.8,z],[1,0,0])>=4,'missing column');
}
for(const x of [-1,0,1]) assert.equal(hits([x,1.8,-8],[0,0,1]),0,'obstructed side doorway');
console.log('Loggia',position.count,'vertices',g.index.count/3,'triangles. Ground-floor entrances clear.');
g.dispose();
mesh.material.dispose();
