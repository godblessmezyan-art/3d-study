import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { generate } from '../apps/web/train/terrain-worker.js';
import { createLife } from '../apps/web/train/life.js';
import { capitals } from '../apps/web/train/atlas.js';
import { SIZE, WATER } from '../apps/web/train/land.js';
import { seamMask } from '../apps/web/train/geology/seams.js';
import { createWater } from '../apps/web/train/water.js';
import { createFlora } from '../apps/web/train/flora.js';
import { bazaar, planFor, royalTrees } from '../apps/web/train/heritage/plan.js';
import { localPoint } from '../apps/web/train/heritage/wards.js';
import { riseAt } from '../apps/web/train/heritage/hill.js';

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');

// The edge winding follows the worker, clockwise beginning at the NW corner.
// (-924, 0) previously left a .915m gap between the 4m and 8m grids.
let samples=0;
for(const [x,z] of [[-8,0],[0,-1],[4,6],[-17,3],[741,0]]) {
  const tiles=[0,1,2,3].map(l=>generate(x,z,l));
  function edge(level,i) {
    const n=SIZE/(2<<level), k=i%n;
    const idx=[k,n+k*(n+1),(n+1)**2-1-k,(n-k)*(n+1)][Math.floor(i/n)%4];
    return tiles[level].positions[idx*3+1];
  }
  for(let l=0;l<3;l++) {
    const n=SIZE/(2<<l);
    for(let j=l+1;j<=3;j++) {
      const ratio=2**(j-l);
      for(let i=0;i<4*n;i++) {
        const a=Math.floor(i/ratio), f=i/ratio-a;
        const h=edge(j,a)*(1-f)+edge(j,a+1)*f;
        const bottom=tiles[l].positions[((n+1)**2+i)*3+1];
        assert.ok(bottom<=h-.99,'mixed LOD seam '+[x,z,l,j,i]);
        samples++;
      }
    }
  }
}

// Exercise actual neighbours in both edge directions. In the aerial camera
// the unstitched edge at (-768,-264) had 19.0966 m of exposed skirt.
const neighbours=[[0,-1],[1,0],[0,1],[-1,0]];
function edgeVertex(n,side,k) {
  return [k,n+k*(n+1),(n+1)**2-1-k,(n-k)*(n+1)][side];
}
function triangleHeight(tile,x,z) {
  const step=2<<tile.lod,n=SIZE/step;
  const i=Math.min(n-1,Math.floor(x/step)),j=Math.min(n-1,Math.floor(z/step));
  const a=x/step-i,b=z/step-j;
  const h=(u,v)=>tile.positions[3*((j+v)*(n+1)+i+u)+1];
  return a+b<=1 ? h(0,0)*(1-a-b)+h(1,0)*a+h(0,1)*b
    : h(1,1)*(a+b-1)+h(1,0)*(1-b)+h(0,1)*(1-a);
}
const water=createWater({userData:{atmosphere:{storm:{value:0}}}},null);
const reedSeams=[0,0], reedRoots={submerged:0,exposed:0};
let stitched=0,rootChecks=0,shorelines=0,maxError=0,maxCorrection=0;
// Retain the agricultural terrace and sample the steep new watershed
// behind the palace. The two gate roads now run across a level plain.
for(const [cx,cz] of [[-6,-3],[-5,-4],[-2,-2],[-1,0],[-11,-4],[-11,2],[-21,-7],[-20,11]]) for(let lod=0;lod<3;lod++) {
  const raw={...generate(cx,cz,lod),cx,cz,lod},n=SIZE/(2<<lod);
  const wanted=new Map([[cx+','+cz,raw]]);
  assert.equal(seamMask(raw,wanted),0);
  // Neighbours with the same or finer level must not invalidate this tile.
  for(const [side,[dx,dz]] of neighbours.entries()) {
    const key=(cx+dx)+','+(cz+dz);
    wanted.set(key,{lod:Math.max(0,lod-1)});
    assert.equal(seamMask(raw,wanted),0);
    wanted.set(key,{lod:lod+1});
    assert.equal(seamMask(raw,wanted),1<<(side*2));
    wanted.set(key,{lod});
  }
  for(let level=lod+1;level<=3;level++) {
    const ratio=2**(level-lod),m=n/ratio;
    for(const [dx,dz] of neighbours) wanted.set((cx+dx)+','+(cz+dz),{lod:level});
    const tile={...generate(cx,cz,lod,seamMask(raw,wanted)),cx,cz,lod};
    for(const [side,[dx,dz]] of neighbours.entries()) {
      const other=generate(cx+dx,cz+dz,level);
      for(let k=0;k<n;k++) {
        const v=edgeVertex(n,side,k),t=k/ratio,offset=Math.floor(t),f=t-offset;
        const a=edgeVertex(m,side^2,m-offset),b=edgeVertex(m,side^2,m-offset-1);
        const lerp=(attr,stride,c)=>other[attr][a*stride+c]*(1-f)+other[attr][b*stride+c]*f;
        const y=lerp('positions',3,1),h=tile.positions[v*3+1];
        maxError=Math.max(maxError,Math.abs(y-h));
        maxCorrection=Math.max(maxCorrection,Math.abs(raw.positions[v*3+1]-h));
        assert.equal(h,Math.fround(y),'mixed edge height');
        assert.ok(tile.positions[3*((n+1)**2+side*n+k)+1]<=h-.99,'skirt clearance');
        for(let c=0;c<3;c++) {
          assert.equal(tile.normals[3*v+c],Math.fround(lerp('normals',3,c)));
          assert.equal(tile.colors[3*v+c],Math.round(lerp('colors',3,c)));
          if(c<2) assert.equal(tile.deposits[2*v+c],Math.round(lerp('deposits',2,c)));
        }
        stitched++;
      }
    }
    assert.equal(tile.reeds.length%6,0,'incomplete reed instance');
    if(!tile.wet || lod>=2) assert.equal(tile.reeds.length,0,'reeds outside near wet tiles');
    if(!tile.wet || lod>0) assert.equal(tile.shingle.length,0,'gravel outside near shore');
    for(const data of [tile.trees,tile.broad,tile.stonepine,tile.rocks,tile.grass,tile.shrubs,tile.reeds,tile.shingle]) {
      for(let p=0;p<data.length;p+=6) {
        const x=data[p],z=data[p+2],y=triangleHeight(tile,x,z);
        const displaced=Math.abs(y-triangleHeight(raw,x,z))>=.001;
        assert.ok(Math.abs(data[p+1]-y)<.0005,'floating plant or rock');
        if(displaced) rootChecks++;
        if(data===tile.reeds) {
          assert.ok(x>=0 && x<=SIZE && z>=0 && z<=SIZE,'reed outside tile');
          assert.ok(y>=WATER-.37-.001 && y<=WATER+1.18+.001,'reed outside shore band');
          reedRoots[y<WATER?'submerged':'exposed']++;
          if(displaced) reedSeams[lod]++;
        }
      }
    }
    if(tile.wet) {
      const group=new T.Group();
      water.add(group,tile);
      const mesh=group.children[0];
      if(mesh) {
        assert.equal(mesh.geometry.attributes.position.array.buffer,tile.positions.buffer);
        for(let p=0;p<mesh.geometry.index.count;p+=3) {
          const bed=k=>tile.positions[3*mesh.geometry.index.getX(p+k)+1];
          assert.ok(Math.min(bed(0),bed(1),bed(2))<=WATER+.1);
        }
        shorelines++;
      }
      water.remove(group);
    }
  }
}
// Distant cliffs use the finer terrain lattice without a matching increase
// in tree density. Their dry terrain must still occlude the reflected sky.
const coast=new T.Group(), summit=new T.Group();
water.add(coast,{...generate(-1,0,0),cx:-1,cz:0,lod:0});
const atlas=coast.children[0].material.uniforms.relief.value;
const rim=generate(-4,3,1,0,3);
assert.equal(rim.wet,false);
assert.ok(generate(-4,3,1).trees.length);
for(const k of ['trees','broad','stonepine','rocks','grass','shrubs','reeds']) assert.equal(rim[k].length,0);
water.add(summit,{...rim,cx:-4,cz:3,lod:1});
const cell=(24+2)*256+256-32+4;
const peak=rim.positions[3*(8*33+16)+1];
assert.ok(peak>10);
assert.equal(atlas.image.data[cell],Math.min(255,Math.round(peak-WATER)));
water.remove(summit);
assert.equal(atlas.image.data[cell],0);
water.remove(coast);
assert.ok(!atlas.image.data.some(Boolean));
water.dispose();
assert.ok(maxCorrection>19 && maxError<.00004 && rootChecks>0 && shorelines>0);
assert.ok(reedRoots.submerged>0 && reedRoots.exposed>0,'sample both sides of the waterline');
assert.ok(reedSeams.every(n=>n>0),'sample displaced reed roots at both wet LODs');
console.log({stitched,rootChecks,shorelines,reedRoots,reedSeams,maxError,maxCorrection});

// Use the actual instancing path so a quality setting that silently keeps
// the high-detail geometry cannot pass the per-clump triangle budget.
const flora=createFlora(), reedTriangles=[], reedBudgets=[126,60,30];
for(const lod of [0,1]) {
  // The west bank has both exposed gravel and sheltered reed beds.
  const tile={...generate(-2,0,lod),cx:-2,cz:0,lod};
  assert.ok(tile.reeds.length>0,'empty Dawn shore fixture');
  for(const low of [false,true]) {
    const group=new T.Group();
    flora.add(group,tile,low);
    for(const name of ['flowers','shingle']){
      const detail=group.children.filter(m=>m.name===name);
      assert.equal(detail.length>0,!low && lod===0,name+' quality band');
      for(const mesh of detail){
        assert.ok(mesh.count>0 && !mesh.castShadow && mesh.layers.mask===2);
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      }
    }
    const beds=group.children.filter(mesh=>mesh.name==='reeds');
    assert.equal(beds.length,1,'one instanced reed bed per tile');
    const [bed]=beds, level=lod+Number(low);
    assert.ok(bed.isInstancedMesh && bed.count>0 && bed.count<=tile.reeds.length/6);
    if(low) assert.ok(!bed.castShadow);
    const triangles=bed.geometry.index.count/3;
    assert.ok(triangles>0 && triangles<=reedBudgets[level],`reed LOD ${level}: ${triangles} triangles`);
    if(reedTriangles[level]!==undefined) assert.equal(triangles,reedTriangles[level]);
    reedTriangles[level]=triangles;
    for(const mesh of group.children) mesh.dispose();
  }
}
const avenue=new T.Group();
flora.avenue(avenue,royalTrees(capitals[0]),false,true);
const shrubs=avenue.children.find(m=>m.name==='shrubs');
const transform=new T.Matrix4();
for(let i=0;i<shrubs.count;i++) {
  shrubs.getMatrixAt(i,transform);
  const [x,y,z]=transform.elements.slice(12,15);
  const grade=Math.hypot(x,z)<134?riseAt(x,z)+.139:0;
  assert.ok(Math.abs(y-grade)<.00001,'shrub detached from slope');
}
avenue.children.forEach(mesh=>mesh.dispose());
flora.dispose();
assert.ok(reedTriangles[0]>reedTriangles[1] && reedTriangles[1]>reedTriangles[2]);
console.log({reedTriangles});

const scene=new T.Scene(), life=createLife(scene);
const camera=new T.PerspectiveCamera(66,1.8,.03,3900);
const resources=new Set(), released=new Set();
let detailed=0, economy=0, ships=0;
for(const site of capitals) {
  const {x,y,z}=site.port, ox=Math.round(x/256)*256,oz=Math.round(z/256)*256;
  camera.position.set(x-ox,y+1.6,z-oz);
  function draw(low,yaw) {
    camera.rotation.y=yaw;
    life.update(x,z,ox,oz,0,0,low,site,camera);
    let triangles=0,contacts=0;
    scene.traverseVisible(mesh=>{
      if(!mesh.isInstancedMesh || !/^(resident|trader)-/.test(mesh.name)) return;
      assert.ok(mesh.frustumCulled && mesh.count>0 && mesh.count<=mesh.instanceMatrix.count);
      assert.ok(Number.isFinite(mesh.boundingSphere.radius));
      if(mesh.name.endsWith('-far')) assert.ok(!mesh.castShadow);
      if(mesh.name.startsWith('trader')) ships+=mesh.count;
      if(mesh.name==='resident-contact') {
        assert.ok(!mesh.material.depthWrite && !mesh.castShadow);
        const matrix=new T.Matrix4();
        mesh.getMatrixAt(0,matrix);
        assert.ok(Math.abs(matrix.elements[13]-.281)<.001);
        contacts+=mesh.count;
      }
      const g=mesh.geometry;
      triangles+=(g.index?.count??g.attributes.position.count)*mesh.count/3;
    });
    assert.ok(life.near({x:site.x+175,y:site.y,z:site.z-8})?.line);
    assert.ok(contacts>0);
    return triangles;
  }
  const front=draw(false,Math.PI/2), back=draw(false,-Math.PI/2), low=draw(true,Math.PI/2);
  assert.ok(front>0 && front<52000 && back<front && low<front);
  detailed=Math.max(detailed,front);
  economy=Math.max(economy,low);
}
assert.ok(ships>0);
const home=capitals[0];
for(const low of [false,true]) for(const night of [0,1]) {
  life.update(home.x+93,home.z,0,0,22,night,low,home);
  const greetings=new Set();
  for(const {x,z,side,bed} of bazaar){
    const trader=life.near({x:home.x+x-1.17,y:home.y+bed+1.72,z:home.z+side*6.14});
    assert.equal(Boolean(trader?.vendor),!night);
    if(!night){
      assert.ok(Math.abs(trader.z-home.z-z+side*.27)<1e-6);
      assert.ok(Math.abs(trader.y-home.y-bed-.12)<1e-6);
      greetings.add(trader.line);
    }
  }
  assert.equal(greetings.size,night?0:6);
  for(const booth of planFor(home).booths){
    const {x,z}=localPoint(booth,2.42,-.56);
    const p={x:home.x+x,y:home.y+1.65,z:home.z+z};
    life.update(p.x,p.z,-512,256,9,night,low,home);
    const seller=life.near(p);
    assert.equal(Boolean(seller?.vendor),!night);
    if(!night) assert.ok(seller.line.includes(booth.ware));
    scene.traverseVisible(mesh=>{
      if(mesh.isInstancedMesh && mesh.name.startsWith('resident-'))
        assert.ok(mesh.count<=mesh.instanceMatrix.count && mesh.instanceMatrix.array.every(Number.isFinite));
    });
  }
}
scene.traverse(mesh=>{
  for(const obj of [mesh.isInstancedMesh?mesh:null,mesh.geometry,mesh.material]) {
    if(!obj || resources.has(obj)) continue;
    resources.add(obj);
    obj.addEventListener('dispose',()=>released.add(obj));
  }
});
life.dispose();
assert.equal(scene.children.length,0);
assert.equal(released.size,resources.size);
console.log({mixedLODSamples:samples,ports:capitals.length,peakTriangles:{detailed,economy},released:released.size});
