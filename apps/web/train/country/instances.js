import * as T from 'three';
import {structures,fields,randomAt} from './plan.js';
import {houseFinish} from './frontages.js';

const grain=[0xf1bd53,0x96a942,0xe49a39,0xc6b04e];
const packs=[structures.filter(p=>!p.east),structures.filter(p=>p.east),fields];
const stamp=new T.Object3D(),color=new T.Color();

// Reuse the already decoded district meshes. One moving instance buffer per
// primitive and LOD, never one scene graph or material per village.
export function countryInstances(root,pack) {
  const lots=packs[pack],batches=[];
  let lastX=Infinity,lastZ=Infinity,lastY=Infinity,lastLow;
  function install(key,parts,fine=false){
    const rows=lots.filter(p=>(p.model??'grain')===key);
    if(!rows.length)return;
    const meshes=parts.map(({geometry,material})=>{
      const m=new T.InstancedMesh(geometry,material,rows.length);
      m.name='country/'+key+(fine?'/fine':'');
      m.count=0;
      m.setColorAt(0,color.setScalar(1));
      if(fine)m.layers.set(1);
      root.add(m);
      return m;
    });
    const limit=fine?85:key==='post'||key==='lamp'?215:key==='stall'?310:key==='chapel'?810:640;
    batches.push({rows,meshes,fine,limit,key});
  }
  function distance(p){
    let d=Infinity;
    for(const a of lots)d=Math.min(d,(a.x-p.x)**2+(a.z-p.z)**2);
    return Math.sqrt(d);
  }
  function update(p,low){
    if((p.x-lastX)**2+(p.z-lastZ)**2+(p.y-lastY)**2<36 && low===lastLow)return;
    lastX=p.x;lastZ=p.z;lastY=p.y;lastLow=low;
    for(const {rows,meshes,fine,limit,key} of batches){
      let count=0,nearest=Infinity;
      const range=limit*(low?.73:1);
      for(const a of rows){
        const d=(p.x-a.x)**2+(p.z-a.z)**2+(p.y-a.y)**2;
        if(d>range*range)continue;
        nearest=Math.min(nearest,d);
        stamp.position.set(a.x,a.y+(key==='grain'?.05:0),a.z);
        stamp.rotation.y=a.angle;
        if(key==='grain')stamp.scale.set(a.rx*2,.74,a.rz*2);
        else stamp.scale.setScalar(a.scale);
        stamp.updateMatrix();
        const n=randomAt(a.x,a.z,744),finish=houseFinish(a);
        for(const mesh of meshes){
          mesh.setMatrixAt(count,stamp.matrix);
          color.setScalar(.94+n*.1);
          if(key==='grain')color.setHex(grain[a.crop]);
          else if(finish && (mesh.material.name==='Clay'||mesh.material.name==='Slate'))color.setRGB(...finish.roof);
          else if(finish && mesh.material.vertexColors)color.setRGB(...finish.wall);
          else if(mesh.material.name==='Clay')color.setRGB(.78+n*.54,.62+n*.55,.61+n*.59);
          else if(a.finish&&mesh.material.name==='Slate')color.setRGB(.73,1.22,1.22);
          mesh.setColorAt(count,color);
        }
        count++;
      }
      for(const mesh of meshes){
        mesh.count=count;mesh.visible=count>0;
        if(!count)continue;
        mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
        mesh.boundingSphere=null;
        mesh.castShadow=!low&&!fine&&key!=='grain'&&nearest<145**2;
        mesh.receiveShadow=!low&&nearest<210**2;
      }
    }
  }
  function release(){
    for(const b of batches)for(const m of b.meshes){m.removeFromParent();m.dispose();}
    batches.length=0;
    lastX=Infinity;
  }
  return {install,update,release,distance};
}
