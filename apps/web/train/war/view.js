import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import url from './legions.glb?url';
import {posts,range,nations,occupiedTowns as towns,sentries} from './atlas.js';
import {citizen} from '../ecology/people.js';
import {surface} from '../airspace.js';

function silhouette(){
  const g=mergeGeometries([new T.CylinderGeometry(.26,.34,1.44,6).translate(0,.82,0),
    new T.SphereGeometry(.23,6,4).translate(0,1.69,0),new T.CylinderGeometry(.031,.031,2.14,4).translate(.39,1.13,0)]);
  const data=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<data.length;i+=3)data[i]=data[i+2]=1;
  g.setAttribute('color',new T.BufferAttribute(data,3));
  return g;
}
const gold=new T.Color(3,1.7,.6),arcane=new T.Color(1,2,4);
function material(clock,flag) {
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.25,roughness:.61,side:flag?T.DoubleSide:T.FrontSide});
  mat.customProgramCacheKey=()=>flag?'warFlag':'warUniform';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.march=clock;
    shader.vertexShader='uniform float march;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vColor.rgb = (color.r>.94 && color.b>.94 && color.g<.04) ? instanceColor*1.6 : color.rgb;
    `).replace('#include <begin_vertex>',`#include <begin_vertex>
      ${flag?'transformed.z += max(0.,position.x)*.112*sin(march*3.5+position.x*3.6-position.y*.34);':`
        #ifdef MARCHING
        float stride=sin(march*8.0+float(gl_InstanceID)*1.4);
        transformed.z+=sign(position.x)*stride*.13*max(0.,1.-position.y*1.25);
        #endif
      `}
    `);
  };
  return mat;
}
function crest(n) {
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#14202d';ctx.beginPath();ctx.arc(64,64,60,0,2*Math.PI);ctx.fill();
  ctx.lineWidth=5;ctx.strokeStyle=n.color;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=n.color;ctx.font='76px Georgia, serif';ctx.fillText(n.crest,64,65);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.SpriteMaterial({map,depthWrite:false});
}
const dyes=Object.values(nations).map(n=>new T.Color(n.dye));
export function createWarView(scene,audio,options) {
  const root=new T.Group(),clock={value:0},batches=new Map(),display=new Map(),badges=[],emblems=new Map();
  const standard=material(clock,true),uniform=material(clock,false);
  const marching=material(clock,false);
  marching.defines={MARCHING:1};
  const shadow=new T.MeshBasicMaterial({transparent:true,color:0x102128,opacity:.33,depthWrite:false});
  const dummy=new T.Object3D(),loader=new GLTFLoader();
  const glow=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  let loading=false,loaded=false,disposed=false,active=0,frameTime=.016,next=0,detail=0;
  scene.add(root);
  function pool(key,g,mat=uniform) {
    const mesh=new T.InstancedMesh(g,mat,32);
    mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,dyes[0]);root.add(mesh);batches.set(key,mesh);
  }
  function load(){
    if(loading||loaded||performance.now()<next)return;
    loading=true;
    loader.load(url,asset=>{
      asset.scene.traverse(m=>{
        if(!m.isMesh)return;
        m.material.dispose();
        if(disposed){m.geometry.dispose();return;}
        const key=m.name.slice(4);
        const unit=['knight','soldier','archer','mage','cavalry','golem'].includes(key);
        pool(key,m.geometry,key==='standard'?standard:unit?marching:uniform);
      });
      if(disposed)return;
      pool('shade',new T.CircleGeometry(.47,12).rotateX(-Math.PI/2),shadow);
      pool('far',silhouette());
      pool('bolt',new T.IcosahedronGeometry(.09,1),glow);
      loaded=true;
    },undefined,()=>{loading=false;next=performance.now()+5000;});
  }
  function put(key,n,x,y,z,yaw=0,tilt=0,scale=1){
    const b=batches.get(key);
    if(!b||b.count>=32)return;
    dummy.position.set(x,y,z);dummy.rotation.set(tilt,yaw,0,'YXZ');
    dummy.scale.setScalar(scale);dummy.updateMatrix();
    b.setMatrixAt(b.count,dummy.matrix);b.setColorAt(b.count++,typeof n==='number'?dyes[n]:n);
  }
  function flag(i,n,p){
    const y=surface(p.x,p.z);
    put('standard',n,p.x,y,p.z);
    if(!emblems.has(n))emblems.set(n,crest(nations[n]));
    if(!badges[i]){
      badges[i]=new T.Sprite(emblems.get(n));root.add(badges[i]);badges[i].scale.setScalar(1.05);
    }
    const b=badges[i];b.material=emblems.get(n);b.visible=true;
    b.position.set(p.x+1.05,y+4.02,p.z+.21);
  }
  const view={frame:null,me:null,units:[],
    candidates(p){
      if(!loaded)return [];
      return view.units.filter(f=>f.health&&range(p,f.pose)<30).sort((a,b)=>range(p,a.pose)-range(p,b.pose));
    },
    nearest(p,targets){
      return view.candidates(p).find(f=>!targets||targets.some(t=>t.id===f.id));
    },
    stats:()=>({loaded,active,detail,pools:batches.size}),
    draw(dt,time,p,camera,ox,oz,low,wild){
      frameTime+=.045*(dt-frameTime);
      const nearby=posts.filter(q=>range(p,q)<260),s=view.frame;
      const occupied=s?towns.filter(t=>s.lands[t.post].owner!==0&&Math.abs(t.x-p.x)<90&&Math.abs(t.z-p.z)<90):[];
      root.visible=nearby.length+occupied.length>0;
      if(!root.visible){display.clear();active=detail=0;return;}
      if(!loaded){load();return;}
      root.position.set(-ox,0,-oz);
      const fast=frameTime<.033&&!low;
      clock.value=options.reduced?0:Math.floor(time*(fast?40:15))/(fast?40:15);
      for(const b of batches.values())b.count=0;
      for(const b of badges)b.visible=false;
      let i=0;
      for(const q of occupied){
        const n=s.lands[q.post].owner;
        flag(i++,n,q);
      }
      for(const v of sentries(p,wild?.animalTime??time,s)){
        const y=surface(v.x,v.z);
        if(wild?.resident(citizen({...v,y,role:'guard'})))continue;
        if(!wild?.portray?.('npc/'+v.id,v.model,{...v,y,yaw:v.yaw+Math.PI},
          v.id.startsWith('post/')?'patrol':'rest',dyes[v.nation])){
          put(range(p,v)>65?'far':v.model,v.nation,v.x,y,v.z,v.yaw);
        }
      }
      for(const q of nearby){
        const l=s?.lands[q.id],n=l?.owner??q.home;
        flag(i++,n,q);
        if(q.model)put(q.model,n,q.x,surface(q.x,q.z-13),q.z-13);
        if(range(p,q)<205&&(q.model==='port'||q.id===s?.war?.post)){
          const a=clock.value*.23;
          put('cutter',n,q.x+Math.sin(a)*32,surface(q.x,q.z)+26+Math.sin(a*2)*2,q.z+Math.cos(a)*32,a-Math.PI/2);
        }
      }
      const visible=view.units.filter(u=>range(p,u.pose)<(low?94:145)).sort((a,b)=>range(p,a.pose)-range(p,b.pose));
      const live=new Set();
      active=detail=0;
      for(const u of visible){
        const q=u.pose,d=range(p,q),hero=u.nation!==view.me?.side;
        if(d>58&&active>=(fast?14:8))continue;
        const f=display.get(u.id)||{x:q.x,y:q.y,z:q.z,yaw:q.yaw};
        live.add(u.id);display.set(u.id,f);
        const k=1-Math.exp(-dt*14);
        for(const key of ['x','y','z'])f[key]+=(q[key]-f[key])*k;
        f.yaw+=Math.atan2(Math.sin(q.yaw-f.yaw),Math.cos(q.yaw-f.yaw))*k;
        const high=d<(fast?66:35)&&(detail<(fast?14:8)||hero&&!view.me?.peace&&d<15);
        if(high)detail++;
        if(d<58)put('shade',0,f.x,f.y-1.614,f.z);
        const attack=u.state==='attack',move=['patrol','chase','return'].includes(u.state);
        const phase=clock.value*10+active++;
        const swing=u.state==='hit'?.24:attack?-.3:u.state==='warn'?.15:0;
        if(!high||!wild?.portray?.(u.id,u.model,{x:f.x,y:f.y-1.65,z:f.z,yaw:f.yaw},
          u.health?u.state:'dead',dyes[u.nation])){
          put(high?u.model:'far',u.nation,f.x,f.y-1.65+(move?.047*Math.abs(Math.sin(phase)):0),f.z,f.yaw,u.health?swing:1.42);
        }
        if(attack&&f.prev!=='attack')f.cast=time;
        if(u.flash&&f.flash!==u.flash&&d<52){
          f.flash=u.flash;
          const ear=new T.Vector3(f.x-ox,f.y,f.z-oz).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
          audio.effect('spell',{...ear,element:u.model==='mage'?'storm':'fire'});
        }
        if(attack&&time-f.cast<.4){
          const t=visible.find(v=>v.id===u.aim)?.pose;
          if(t)for(let j=0;j<5;j++){
            const r=Math.max(0,(time-f.cast)*2.5-j*.04);
            put('bolt',u.model==='mage'?arcane:gold,
              f.x+(t.x-f.x)*r,f.y-.2+(t.y-f.y)*r,f.z+(t.z-f.z)*r,0,0,1-j*.14);
          }
        }
        f.prev=u.state;
      }
      for(const key of display.keys())if(!live.has(key))display.delete(key);
      for(const b of batches.values()){
        b.visible=b.count>0;
        if(!b.visible)continue;
        b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true;
      }
    },
    dispose(){
      disposed=true;root.removeFromParent();
      for(const b of batches.values()){b.geometry.dispose();b.dispose();}
      for(const m of emblems.values()){m.map.dispose();m.dispose();}
      standard.dispose();uniform.dispose();marching.dispose();shadow.dispose();glow.dispose();
    }
  };
  return view;
}
