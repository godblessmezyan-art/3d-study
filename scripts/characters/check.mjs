import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {T,lab,samples,sha,unpack,readRig,addon} from './glb.mjs';
const {clone}=await addon('utils/SkeletonUtils');

function hashes({doc,bin}){
  return doc.images.map(i=>{
    const {byteOffset=0,byteLength}=doc.bufferViews[i.bufferView];
    return sha(bin.subarray(byteOffset,byteOffset+byteLength));
  }).sort();
}

const results=[];
for(const [id,source] of Object.entries(samples)){
  const file=resolve(lab,'exports',id+'-game');
  const bytes=readFileSync(file+'.glb'),src=readFileSync(resolve(lab,'inbox',id+'.glb'));
  const report=JSON.parse(readFileSync(file+'.json','utf8'));
  assert.equal(report.output.sha256,sha(bytes));
  assert.equal(source.sha256,sha(src));
  const parsed=unpack(bytes),{doc}=parsed;
  assert.deepEqual(hashes(parsed),hashes(unpack(src)));
  assert.equal(doc.meshes.length,1);
  assert.equal(doc.meshes[0].primitives.length,1);
  assert.equal(doc.skins[0].joints.length,24);
  assert.equal(doc.images.length,3);
  const mat=doc.materials[0];
  assert(mat.pbrMetallicRoughness.baseColorTexture&&mat.normalTexture&&mat.pbrMetallicRoughness.metallicRoughnessTexture);
  const {scene,animations}=await readRig(bytes);
  const copy=clone(scene),mixer=new T.AnimationMixer(copy);
  assert.deepEqual(animations.map(c=>c.name).sort(),['Fall','Hit','Idle','Run','Stride','Strike','Threat']);
  let mesh;
  copy.traverse(o=>{if(o.isSkinnedMesh)mesh=o});
  assert(mesh && mesh.skeleton.bones.every(b=>b!==scene.getObjectByName(b.name)));
  const {position:p,skinWeight:w,skinIndex:j}=mesh.geometry.attributes;
  const ix=mesh.geometry.index.array;
  assert(ix.length/3<=55002);
  for(let i=0;i<w.count;i++){
    let sum=0;
    for(let k=0;k<4;k++){
      assert(j.getComponent(i,k)<24 && w.getComponent(i,k)>=0);
      sum+=w.getComponent(i,k);
    }
    assert(Math.abs(1-sum)<1e-4,'Unnormalized weights');
  }
  const a=new T.Vector3(),b=new T.Vector3();
  const points=Array.from({length:p.count},()=>new T.Vector3());
  const other=i=>ix[i%3===2?i-2:i+1];
  const lengths=Float32Array.from(ix,(n,i)=>a.fromBufferAttribute(p,n).distanceTo(b.fromBufferAttribute(p,other(i))));
  const poses={};
  for(const clip of animations){
    assert(clip.validate() && clip.duration>0);
    const action=mixer.clipAction(clip);
    action.clampWhenFinished=true;
    action.setLoop(T.LoopOnce,1).play();
    let stretch=0,low=Infinity,high=-Infinity,movement=0;
    const prev=new T.Vector3();
    for(const t of [0,.25,.5,.75,1]){
      mixer.setTime(t*clip.duration);
      copy.updateMatrixWorld(true);
      const hand=copy.getObjectByName('RightHand').getWorldPosition(a);
      if(t)movement+=hand.distanceTo(prev);
      prev.copy(hand);
      let floor=Infinity,top=-Infinity;
      for(let i=0;i<p.count;i++){
        const point=mesh.getVertexPosition(i,points[i]).applyMatrix4(mesh.matrixWorld);
        floor=Math.min(floor,point.y);
        top=Math.max(top,point.y);
      }
      for(let i=0;i<ix.length;i++)
        stretch=Math.max(stretch,points[ix[i]].distanceTo(points[other(i)])-lengths[i]);
      assert(top<3 && top>.15 && floor>-.25 && floor<.55,id+' '+clip.name+' bounds '+floor+' '+top);
      low=Math.min(low,floor); high=Math.max(high,floor);
    }
    assert(movement>.001 && stretch<.3,id+' '+clip.name+' deformation');
    poses[clip.name]={minY:+low.toFixed(4),maxFloor:+high.toFixed(4),maxStretch:+stretch.toFixed(4)};
    mixer.stopAllAction();
  }
  results.push({id,triangles:ix.length/3,bytes:bytes.length,poses});
  console.log(id,ix.length/3,bytes.length,'floor',Math.min(...Object.values(poses).map(x=>x.minY)),
    'max stretch',Math.max(...Object.values(poses).map(x=>x.maxStretch)));
}
writeFileSync(resolve(lab,'exports','checks.json'),JSON.stringify(results,null,2)+'\n');
console.log('Verified',results.length,'skins, 42 clips, 210 sampled poses');
