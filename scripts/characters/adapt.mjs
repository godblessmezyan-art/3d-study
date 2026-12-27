/** Bake the project's CC0 melee actions onto the sampled Grab3D skeletons.
 *  The donor supplies motion only. No donor rig, materials or geometry are copied.
 */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {T,root,lab,samples,sha,readRig,unpack,pack} from './glb.mjs';

const donorFile='apps/web/train/ecology/models/knight.glb';
const donorBytes=readFileSync(resolve(root,donorFile));
const donorHash='6006a55c0856790b2d1e795ded9e5a258c7b7261fd434974b62b4d24e1234231';
assert.equal(sha(donorBytes),donorHash,'Recheck action source and rest pose before retargeting');
const donor=await readRig(donorBytes);
const actions=['Idle','Threat','Strike','Hit','Fall'];
const pairs=[['Hips','hips'],['Spine02','spine'],['Spine','chest'],['Head','head']];
for(const [side,short] of [['Left','l'],['Right','r']]){
  for(const [bone,source,child,sourceChild] of [
    ['Arm','upperarm','ForeArm','lowerarm'],['ForeArm','lowerarm','Hand','wrist'],
    ['UpLeg','upperleg'],['Leg','lowerleg'],['Foot','foot'],['ToeBase','toes']
  ])pairs.push([side+bone,source+short,child&&side+child,sourceChild&&sourceChild+short]);
}
const position=o=>o.getWorldPosition(new T.Vector3());
const rotation=o=>o.getWorldQuaternion(new T.Quaternion()).normalize();
const direction=(a,b)=>position(b).sub(position(a)).normalize();

function bake(scene,append){
  let skin;
  scene.traverse(o=>{if(o.isSkinnedMesh)skin=o;});
  assert.equal(skin.skeleton.bones.length,24);
  const links=pairs.map(([dst,src,child,other])=>{
    const to=scene.getObjectByName(dst),from=donor.scene.getObjectByName(src);
    assert(to?.isBone && from?.isBone,dst);
    // Transport the animated world rotation through both bind frames. The arms
    // require a separate A-to-T correction. Hands inherit the target wrist roll.
    const bind=rotation(from).invert();
    if(child)bind.multiply(new T.Quaternion().setFromUnitVectors(
      direction(to,scene.getObjectByName(child)),direction(from,donor.scene.getObjectByName(other))));
    return {to,from,offset:bind.multiply(rotation(to))};
  });
  const hip=links[0],origin=position(hip.from),rest=position(hip.to);
  const mixer=new T.AnimationMixer(donor.scene);
  for(const name of actions){
    const clip=T.AnimationClip.findByName(donor.animations,name);
    const count=Math.round(clip.duration*24)+1;
    const times=Array.from({length:count},(_,i)=>i*clip.duration/(count-1));
    const tracks=links.map(()=>[]),translations=[];
    const action=mixer.clipAction(clip);
    action.clampWhenFinished=true;
    action.reset().setLoop(T.LoopOnce,1).play();
    for(const t of times){
      mixer.setTime(t);
      donor.scene.updateMatrixWorld(true);
      const p=position(hip.from).sub(origin).multiplyScalar(1.25).add(rest);
      hip.to.position.copy(hip.to.parent.worldToLocal(p));
      links.forEach(({to,from,offset},i)=>{
        const world=rotation(from).multiply(offset);
        // The donor wears broad shoulder plates. Relax the elbows for the
        // human proportions, leaving the striking hand's swing unmodified.
        if(/Arm$/.test(to.name)){
          const side=to.name.startsWith('Left')?1:-1;
          const restAngle=to.name.endsWith('ForeArm')?.46:.64;
          const blend=({Idle:1,Hit:.77,Threat:side===-1?.64:0,Strike:side===1?.57:0})[name]??0;
          world.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),restAngle*side*blend));
        }
        const local=rotation(to.parent).invert().multiply(world).normalize();
        const list=tracks[i];
        if(list.length && local.dot(new T.Quaternion().fromArray(list,list.length-4))<0)
          local.set(-local.x,-local.y,-local.z,-local.w);
        to.quaternion.copy(local);
        list.push(...local.toArray());
      });
      // Different leg lengths and armour silhouettes make donor root heights unsafe.
      // Ground the target using the actual deformed mesh, including the fall.
      scene.updateMatrixWorld(true);
      let floor=Infinity;
      const v=new T.Vector3();
      for(let j=0;j<skin.geometry.attributes.position.count;j+=3){
        skin.getVertexPosition(j,v).applyMatrix4(skin.matrixWorld);
        floor=Math.min(floor,v.y);
      }
      const grounded=position(hip.to);
      grounded.y-=floor;
      hip.to.position.copy(hip.to.parent.worldToLocal(grounded));
      translations.push(...hip.to.position.toArray());
    }
    mixer.stopAllAction();
    append(name,times,[[hip.to.name,'translation',translations],
      ...links.map(({to},i)=>[to.name,'rotation',tracks[i]])]);
  }
}

// Smooth the auto-rig across UV seams on the mantle, sash and fur collar.
// Restrict edits to these two known, hash-checked meshes, in bind coordinates.
function adjustMantle(id,doc,bin){
  if(!['druid','barbarian'].includes(id))return;
  const p=doc.meshes[0].primitives[0];
  function array(index,format,Type){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
    assert.equal(a.componentType,format);
    assert(!v.byteStride&&!a.byteOffset);
    return new Type(bin.buffer,bin.byteOffset+(v.byteOffset||0),v.byteLength/Type.BYTES_PER_ELEMENT);
  }
  const pos=array(p.attributes.POSITION,5126,Float32Array);
  const joints=array(p.attributes.JOINTS_0,5121,Uint8Array);
  const weights=array(p.attributes.WEIGHTS_0,5126,Float32Array);
  const ix=doc.accessors[p.indices].componentType===5123?
    array(p.indices,5123,Uint16Array):array(p.indices,5125,Uint32Array);
  const nodes=new Map(),vertices=[];
  const lower=id==='druid'?.55:.99;
  const spine=doc.skins[0].joints.findIndex(j=>doc.nodes[j].name==='Spine');
  assert(spine>=0);
  for(let i=0;i<pos.length/3;i++){
    const [x,y,z]=pos.subarray(i*3,i*3+3);
    if(y<lower||y>1.75||Math.abs(x)>.47)continue;
    const key=x+','+y+','+z;
    let v=nodes.get(key);
    if(!v){
      const amount=Math.min(1,(y-lower)*7,(1.75-y)*7,(.47-Math.abs(x))*8);
      v={adj:new Set(),w:new Float32Array(24),amount,x,y};
      for(let j=4*i;j<4*i+4;j++)v.w[joints[j]]+=weights[j];
      nodes.set(key,v);
    }
    vertices[i]=v;
  }
  for(let j=0;j<ix.length;j++){
    const a=vertices[ix[j]],b=vertices[ix[j%3===2?j-2:j+1]];
    if(a&&b){a.adj.add(b);b.adj.add(a);}
  }
  if(id==='druid'){
    // Above the cloak seam, the staff and the antlers are disjoint islands.
    const staff=new Set([...nodes.values()].filter(v=>v.y>1.4&&v.x>.2));
    for(const v of staff){
      v.rigid=true;
      v.w.fill(0);v.w[spine]=1;
      for(const n of v.adj)if(n.y>1.35)staff.add(n);
    }
  }
  for(let pass=0;pass<12;pass++){
    for(const v of nodes.values()){
      if(v.rigid||!v.adj.size)continue;
      const t=.65*v.amount;
      v.next=v.w.map(n=>n*(1-t));
      for(const n of v.adj)for(let i=0;i<24;i++)v.next[i]+=t*n.w[i]/v.adj.size;
    }
    for(const v of nodes.values())if(v.next)v.w=v.next;
  }
  vertices.forEach((v,i)=>{
    const top=Array.from(v.w.keys()).sort((a,b)=>v.w[b]-v.w[a]).slice(0,4);
    const sum=top.reduce((s,n)=>s+v.w[n],0);
    top.forEach((n,j)=>{
      joints[4*i+j]=v.w[n]?n:0;
      weights[4*i+j]=v.w[n]/sum;
    });
  });
}

async function adapt(id){
  const file=resolve(lab,'exports',id);
  const bytes=readFileSync(file+'-55000.glb');
  const audit=JSON.parse(readFileSync(file+'-55000.json','utf8'));
  assert.equal(audit.source.sha256,samples[id].sha256);
  assert.equal(audit.output.sha256,sha(bytes));
  const {doc,bin}=unpack(bytes);
  adjustMantle(id,doc,bin);
  const graph=doc.scenes[doc.scene??0];
  graph.nodes=[doc.nodes.push({name:'Facing',rotation:[0,1,0,0],children:graph.nodes})-1];
  // glTF skins get their transform from joints. Keep the skin at scene root
  // so no reader can apply the armature's centimetre scale a second time.
  const skinIndex=doc.nodes.findIndex(n=>n.skin===0);
  const parent=doc.nodes.find(n=>n.children?.includes(skinIndex));
  assert(parent && doc.nodes[skinIndex].mesh===0);
  parent.children=parent.children.filter(i=>i!==skinIndex);
  graph.nodes.push(skinIndex);
  for(const a of doc.animations)a.name=({run:'Run',walk:'Stride'})[a.name];
  assert.deepEqual(doc.animations.map(a=>a.name).sort(),['Run','Stride']);
  const {scene}=await readRig(pack(doc,bin));
  const parts=[bin];
  let offset=bin.length;
  function accessor(data,width){
    assert(data.every(Number.isFinite));
    const chunk=Buffer.from(Float32Array.from(data).buffer);
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:chunk.length})-1;
    offset+=chunk.length;
    parts.push(chunk);
    const info={bufferView,componentType:5126,count:data.length/width,type:width===1?'SCALAR':'VEC'+width};
    if(width===1)Object.assign(info,{min:[0],max:[Math.fround(data.at(-1))]});
    return doc.accessors.push(info)-1;
  }
  bake(scene,(name,times,tracks)=>{
    const input=accessor(times,1),samplers=[],channels=[];
    for(const [bone,path,data] of tracks){
      const node=doc.nodes.findIndex(n=>n.name===bone);
      assert(node>=0);
      const output=accessor(data,path==='rotation'?4:3);
      const sampler=samplers.push({input,output,interpolation:'LINEAR'})-1;
      channels.push({sampler,target:{node,path}});
    }
    doc.animations.push({name,samplers,channels});
  });
  doc.buffers[0].byteLength=offset;
  const game=pack(doc,Buffer.concat(parts));
  const report={...audit,intermediate:audit.output,donor:{file:donorFile,sha256:donorHash,
    author:'Kay Lousberg',license:'CC0-1.0',source:'docs/revival-sources.json#Knight',actions},
    output:{...audit.output,sha256:sha(game),bytes:game.length,animations:doc.animations.map(a=>a.name)}};
  writeFileSync(file+'-game.glb',game);
  writeFileSync(file+'-game.json',JSON.stringify(report,null,2)+'\n');
  console.log(id,game.length,report.output.animations.join(' '));
}
for(const id of Object.keys(samples))await adapt(id);
