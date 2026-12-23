import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {createEcology} from './simulation.js';
import {creature} from './registry.js';
import {surface} from '../airspace.js';
import {WATER} from '../land.js';

const files=import.meta.glob('./models/*.glb',{query:'?url',import:'default',eager:true});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const pitch={titan:47,dragon:68,whale:154,elder:91,wolf:296,guard:235,stag:360};
const clipName=s=>s==='dead'?'Fall':['chase','patrol','return','flee','migrate'].includes(s)?'Stride':
  s==='attack'?'Strike':s==='warn'||s==='block'?'Threat':s==='forage'?'Graze':'Idle';
function release(root) {
  root.traverse(n=>{
    if(n.isMesh){n.geometry.dispose();n.material.dispose();}
    n.skeleton?.dispose();
  });
}

export function createWildView(scene,audio,blocked) {
  const active=new Map(),pool=new Map(),cache=new Map(),retryAt=new Map(),loader=new GLTFLoader(),zones=new Map();
  let entries=[],next=0,online=false,disposed=false,listener,paused=false,localAt=0,remoteAt=0;
  const height=(x,z)=>surface(x,z)+1.65;
  // Offline ecology is visual only. All combat, loot and ownership require the relay.
  const local=createEcology({height,footing:p=>p.y>WATER+1.65&&!blocked(p.x,p.z),
    clear:(a,b)=>b.y>WATER+1.65&&!blocked(b.x,b.z)&&!blocked((a.x+b.x)/2,(a.z+b.z)/2)});
  const group=new T.Group();
  scene.add(group);
  const clock=()=>remoteAt+(paused?0:performance.now()-localAt);
  function sync({entities,at}) {
    entries=entities;online=true;remoteAt=at;localAt=performance.now();
  }
  function connect(e) {
    if(!online)sync({entities:[],at:e.at});
    paused=e.paused;
    if(e.targets) {
      const merged=new Map(entries.map(t=>[t.id,t]));
      for(const t of e.targets)if(!t.military)merged.set(t.id,t);
      sync({entities:[...merged.values()],at:e.at});
    }
  }
  function borrow(species) {
    if(!cache.has(species)&&performance.now()>=(retryAt.get(species)||0)){
      cache.set(species,null);
      loader.load(files['./models/'+species+'.glb'],asset=>{
        if(disposed)release(asset.scene);
        else {
          asset.scene.traverse(n=>{
            if(n.material?.name.startsWith('Starlight')) {
              n.material.emissive.setHex(species==='dragon'||species==='titan'?0xff5213:species==='stag'?0xffce42:0x28e6cb);
              n.material.emissiveIntensity=.84;
            }
          });
          cache.set(species,asset);
        }
      },undefined,error=>{
        cache.delete(species);
        retryAt.set(species,performance.now()+5000);
        console.warn('Creature model will retry when nearby',species,error);
      });
    }
    const asset=cache.get(species);
    if(!asset)return;
    const spare=pool.get(species)?.pop();
    if(spare)return spare;
    const model=clone(asset.scene),mixer=new T.AnimationMixer(model),fine=[];
    model.traverse(n=>{
      if(!n.isMesh)return;
      n.frustumCulled=false;n.castShadow=true;n.receiveShadow=true;
      if(n.name.includes('detail')||n.parent.name.includes('detail'))fine.push(n);
    });
    const clips=Object.fromEntries(asset.animations.map(a=>[a.name,mixer.clipAction(a)]));
    const shadow=new T.Mesh(new T.CircleGeometry(1,30),new T.MeshBasicMaterial({
      color:0x221622,transparent:true,opacity:.3,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    shadow.scale.setScalar(creature(species).radius*.95);
    return {model,species,clips,mixer,fine,shadow};
  }
  function sound(f,kind) {
    if(!listener)return;
    const p=f.pose,dx=p.x-listener.x,dz=p.z-listener.z,c=Math.cos(listener.yaw),s=Math.sin(listener.yaw);
    audio.effect('wild',{x:dx*c-dz*s,z:dx*s+dz*c,y:p.y-listener.y,hz:pitch[f.species],kind});
  }
  function floorMark(w) {
    const half=w.cos==null?Math.PI:Math.acos(w.cos),start=Math.PI/2-half;
    const arc=new T.Group();
    for(const [inner,color,opacity] of [[0,0xff441d,.18],[.955,0xffb43d,.97],[.86,0xff5728,.69]]) {
      const geometry=new T.RingGeometry(inner,inner===.86?.875:1,64,1,start,2*half);
      const m=new T.Mesh(geometry,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity,depthWrite:false}));
      m.rotation.x=-Math.PI/2;
      arc.add(m);
    }
    return arc;
  }
  const sparks=Array.from({length:28},()=>{
    const m=new T.Mesh(new T.OctahedronGeometry(.12,0),new T.MeshBasicMaterial({color:0xffc174}));
    m.visible=false;group.add(m);return m;
  });
  let spark=0;
  function impact(hit) {
    const f=entries.find(t=>t.id===hit.id);
    if(!f)return;
    sound(f,'hit');
    for(let i=0;i<12;i++){
      const m=sparks[spark++%sparks.length],a=i*2.4;
      m.material.color.setHex(hit.kind==='guard'?0x7befff:i%2?0xff7931:0xffec9c);
      m.userData={time:performance.now(),pose:f.pose,a,delta:creature(f.species).radius,up:i%5};
    }
  }
  // Reuse one instanced batch for warning releases, in the same world frame
  // as the server's last telegraph. Ground waves and breath never inflict damage here.
  const motes=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({transparent:true,opacity:.82,depthWrite:false}),144);
  const temp=new T.Object3D(),tint=new T.Color();
  motes.frustumCulled=false;motes.count=0;group.add(motes);
  function discharge(w,species,t,ox,oz) {
    const roots=species==='elder',flame=species==='dragon',breath=w.shape==='cone';
    const n=breath?84:32,theta=w.cos==null?Math.PI:Math.acos(w.cos);
    const floor=surface(w.x,w.z);
    for(let i=0;i<n&&motes.count<144;i++) {
      const u=i/n,a=w.yaw+theta*(breath?.88*Math.sin(i*2.4):2*u-1);
      const p=breath?t*1.7-.7*u:t;
      if(p<0||p>1)continue;
      const r=breath?3+(w.radius-3)*p:roots?w.radius*(.4+.5*Math.abs(Math.sin(i*2.1))):w.radius*p;
      const x=w.x-r*Math.sin(a),z=w.z-r*Math.cos(a);
      const h=breath?2.2-p*1.55+p*Math.sin(i*1.38):.1+Math.sin(p*Math.PI)*(.28+.18*Math.sin(i));
      const size=(breath?.18+.65*p:roots?.115:.16)*Math.sin(p*Math.PI);
      temp.position.set(x-ox,floor+h,z-oz);
      temp.rotation.set(breath?-.24:roots?.33:.1,a,0,'YXZ');
      temp.scale.set(size,roots?size*9:size,breath?size*2.8:size*1.3);
      temp.updateMatrix();
      motes.setMatrixAt(motes.count,temp.matrix);
      const color=roots?(i%2?0x56d884:0xbacc56):flame?(i%3===0?0xff3916:0xffac31):i%2?0xffd681:0xb27857;
      motes.setColorAt(motes.count++,tint.setHex(color));
    }
  }
  function draw(dt,p,ox,oz,hour,observer) {
    motes.count=0;
    listener=p;
    const stamp=performance.now();
    if(!online&&stamp>=next) {
      next=stamp+130;local.update(stamp,[observer],hour);entries=local.list();
    }
    const now=online?clock():stamp;
    const seen=new Set(),warning=new Set();
    for(const f of entries) {
      const {id,pose:q,species,state}=f,d=distance(p,q);
      if(d>(species==='whale'?285:142))continue;
      seen.add(id);
      let a=active.get(id);
      if(!a) {
        a=borrow(species);
        if(!a)continue;
        active.set(id,a);group.add(a.model,a.shadow);
        Object.assign(a,{x:q.x,y:q.y,z:q.z,yaw:q.yaw,timer:0,soundAt:stamp+9500});
      }
      const k=1-Math.exp(-dt*(state==='attack'?25:10));
      for(const axis of ['x','y','z'])a[axis]+=(q[axis]-a[axis])*k;
      a.yaw+=Math.atan2(Math.sin(q.yaw-a.yaw),Math.cos(q.yaw-a.yaw))*k;
      a.model.position.set(a.x-ox,a.y-1.65,a.z-oz);
      a.model.rotation.y=a.yaw;
      const far=d>(species==='whale'?100:43);
      if(a.far!==far){
        a.far=far;
        for(const n of a.fine)n.visible=!far;
        a.model.traverse(n=>{if(n.isMesh)n.castShadow=!far;});
      }
      a.shadow.visible=species!=='whale'&&!far;
      if(a.shadow.visible)a.shadow.position.set(a.x-ox,surface(a.x,a.z)+.045,a.z-oz);
      const name=clipName(state);
      if(name!==a.clip){
        const action=a.clips[name]||a.clips.Idle;
        a.action?.fadeOut(.14);
        action.reset().fadeIn(.14);
        action.clampWhenFinished=name==='Fall'||name==='Strike';
        action.setLoop(action.clampWhenFinished?T.LoopOnce:T.LoopRepeat,Infinity).play();
        a.action=action;a.clip=name;
        if(d<42&&['Strike','Threat','Fall'].includes(name))sound(f,state);
      }
      if(stamp>a.soundAt && d<(species==='whale'?135:25)&&f.health){
        a.soundAt=stamp+15000;sound(f,state);
      }
      a.timer+=paused?0:dt;
      if(!far||a.timer>.18) {
        a.mixer.update(a.timer*(state==='flee'||state==='chase'?1.6:1));
        a.timer=0;
      }
      a.model.rotation.z=now-f.flash<185?.11*Math.sin((now-f.flash)*.028):0;
      const w=f.warning;
      if(w)a.cast=w;
      if(a.cast&&state==='attack'&&now-a.cast.due<600)discharge(a.cast,species,Math.max(0,(now-a.cast.due)/600),ox,oz);
      if(!w||w.due<=now)continue;
      warning.add(id);
      if(!zones.has(id)) {
        const arc=floorMark(w);zones.set(id,arc);group.add(arc);
      }
      const arc=zones.get(id);
      arc.position.set(w.x-ox,surface(w.x,w.z)+.11,w.z-oz);
      arc.rotation.y=w.yaw;
      arc.scale.setScalar(w.radius);
      arc.children[0].material.opacity=.14+.26*(1-(w.due-now)/w.windup);
      arc.children[2].scale.setScalar(Math.max(.01,1-(w.due-now)/w.windup));
    }
    if(motes.count) {
      motes.instanceMatrix.needsUpdate=true;
      motes.instanceColor.needsUpdate=true;
    }
    for(const [id,m] of zones)if(!warning.has(id)){
      m.removeFromParent();release(m);zones.delete(id);
    }
    for(const [id,a] of active)if(!seen.has(id)){
      active.delete(id);a.model.removeFromParent();a.shadow.removeFromParent();
      a.mixer.stopAllAction();a.clip=a.action=a.cast=null;
      if(!pool.has(a.species))pool.set(a.species,[]);
      pool.get(a.species).push(a);
    }
    for(const m of sparks) {
      const {time,pose,a,up,delta}=m.userData,t=(stamp-time)/420;
      m.visible=t<1;
      if(!m.visible)continue;
      const r=.48*delta+t*1.6;
      m.position.set(pose.x-ox+Math.sin(a)*r,pose.y-.42+up*t-2*t*t,pose.z-oz+Math.cos(a)*r);
      m.scale.set(1-t,(1-t)*2,1-t);
    }
  }
  function nearest(p,targets=entries) {
    return (targets||entries).filter(f=>!f.military&&f.health&&creature(f.species).loot&&distance(p,f.pose)<=30)
      .sort((a,b)=>distance(a.pose,p)-distance(b.pose,p))[0];
  }
  function migration() {
    const whale=entries.find(t=>t.species==='whale'&&t.fixed);
    return whale&&active.get(whale.id);
  }
  return {nearest,impact,draw,sync,connect,migration,modelReady:species=>!!cache.get(species),
    disconnect(){online=paused=false;entries=[];},
    stats:()=>[...active].map(([id,a])=>({id,species:a.species,clip:a.clip,far:a.far,details:a.fine.length})),
    dispose(){
      disposed=true;motes.dispose();group.removeFromParent();release(group);
      for(const asset of cache.values())if(asset)release(asset.scene);
      for(const list of pool.values())for(const a of list){release(a.model);release(a.shadow);}
    }};
}
