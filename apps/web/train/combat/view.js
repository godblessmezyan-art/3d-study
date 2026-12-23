import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import url from './regalia.glb?url';
import {createTraveler} from '../traveler.js';
import {inBounds,crossesFighter} from './zones.js';
import {skill,weaponFor} from './armory.js';
import {creature} from '../ecology/registry.js';
import {cabinClear} from '../cabin.js';

const smooth=t=>T.MathUtils.smoothstep(t,0,1);
const pi=Math.PI,tau=2*pi;
const vector=()=>new T.Vector3();
const clamp=T.MathUtils.clamp;
const dispose=obj=>obj.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});

function ribbon(scene) {
  const geom=new T.BufferGeometry(),points=new Float32Array(9*6),indices=[];
  for(let i=0;i<16;i+=2)indices.push(i,i+1,i+2,i+1,i+3,i+2);
  geom.setAttribute('position',new T.BufferAttribute(points,3));
  geom.setIndex(indices);
  const mesh=new T.Mesh(geom,new T.MeshBasicMaterial({color:0xffd288,transparent:true,
    opacity:.42,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));
  mesh.frustumCulled=false;
  mesh.visible=false;
  scene.add(mesh);
  let count=0;
  const v=vector();
  return {mesh,paint(holder,length,opacity) {
    if(!opacity || !holder.visible){count=0;mesh.visible=false;return;}
    holder.updateWorldMatrix(true,false);
    points.copyWithin(6,0,points.length-6);
    v.set(0,length*.4,0).applyMatrix4(holder.matrixWorld).toArray(points,0);
    v.set(0,length,0).applyMatrix4(holder.matrixWorld).toArray(points,3);
    count=Math.min(9,count+1);
    geom.setDrawRange(0,(count-1)*6);
    geom.attributes.position.needsUpdate=true;
    mesh.material.opacity=.38*opacity;
    mesh.visible=count>1;
  }};
}

function rig(scene,traveler,asset) {
  const {root,model,limbs}=traveler;
  const grips=limbs.map(l=>{
    const holder=new T.Group();
    holder.position.y=-.28;
    l.elbow.add(holder);
    return {holder,trail:ribbon(scene)};
  });
  const q=new T.Quaternion(),relative=new T.Quaternion();
  let equipped=null;
  function pose(f,now,visible) {
    const a=f?.action,kind=a?.kind;
    const t=a?clamp((now-a.start)/(a.end-a.start),0,1):0;
    const w=weaponFor(f?.weapon);
    const drawing=kind==='draw',stowing=kind==='sheathe';
    const wield=visible && w && (f.drawn || stowing && t<.96);
    if(wield && w.key!==equipped && asset()) {
      equipped=w.key;
      for(const {holder} of grips) {
        holder.clear();
        holder.add(asset().getObjectByName('GEO-'+equipped).clone());
      }
    }
    const down=visible && kind==='down'?smooth(t*3.6):visible && kind==='revive'?1-smooth(t):0;
    const recoil=visible && kind==='hit'?Math.sin(pi*t):0;
    const dodge=visible && kind==='dodge'?Math.sin(pi*t):0;
    const guard=kind==='block'?smooth(t*7)*smooth((1-t)*7):0;
    const draw=drawing?smooth(t):stowing?1-smooth(t):1;
    const heavy=kind==='heavy',attacking=wield && (heavy || kind==='attack');
    const impact=attacking?skill(w,kind).windup/(a.end-a.start):.4;
    const prep=attacking?smooth(t/impact):0;
    const swing=attacking?smooth((t-impact+.11)/.27):0;
    const weight=attacking?smooth(t*9)*smooth((1-t)*3):0;
    const ranged=w?.velocity;
    const thrust=w?.key==='spear'||w?.key==='shield';
    const slash=ranged||thrust?0:weight*(swing*2-1);
    model.rotation.y=wield?slash*.84-guard*.31:0;
    model.rotation.z=-down*1.52;
    model.position.x=0;
    if(visible && (wield||down||recoil)) {
      model.rotation.x=.32*recoil-.52*dodge-.13*weight;
      model.position.y=.22*down-.21*dodge-.075*guard;
    }
    for(const [i,{holder,trail}] of grips.entries()) {
      const {arm,elbow,knee,hip,side}=limbs[i];
      const weaponHand=w?.key==='dual' || i===(w?.key==='shield'?0:1);
      holder.visible=!!(wield && weaponHand);
      arm.rotation.y=0;
      if(wield) {
        const reach=weaponHand||['great','bow','spear'].includes(w.key);
        const extend=weight*(ranged?prep:Math.sin(pi*swing));
        arm.rotation.x=reach?.45+.45*guard+.87*extend+.92*weight*(1-swing)*(heavy?1:.36):.32;
        arm.rotation.z=side*(.19+.15*(1-draw)-.28*guard+.36*weight*(1-swing));
        arm.rotation.y=weaponHand?.6*slash+.42*guard:-.22;
        elbow.rotation.x=reach?.78+.28*guard-.61*extend:.47;
        if(w.key==='bow' && !weaponHand)elbow.rotation.x=1.3+prep*weight;
        knee.rotation.x-=.44*dodge;
        hip.rotation.x+=.36*dodge;
        // Convert root-relative blade orientation into the animated wrist frame.
        let pitch=-.6-1.66*(1-draw)+.36*guard-weight*.85*prep;
        let yaw=.32+slash*1.32,roll=-side*.31+guard*.97;
        if(thrust)pitch=-.97-.6*weight;
        if(w.key==='shield'){pitch=0;roll=0;yaw=pi+.32*(1-guard);}
        if(w.key==='bow'){pitch=0;roll=-.16;yaw=1.42;}
        if(w.key==='staff')pitch=-.18-weight*1.08;
        if(heavy && !thrust && !ranged)pitch+=1.37*weight*(1-swing);
        root.getWorldQuaternion(q);
        q.multiply(relative.setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')));
        elbow.getWorldQuaternion(relative);
        holder.quaternion.copy(relative.invert().multiply(q));
      }
      trail.paint(holder,({dual:.76,great:1.58,spear:1.64})[w?.key]||1.18,
        attacking&&!ranged && w.key!=='shield' && t>impact-.15 && t<impact+.42?weight:0);
    }
  }
  return {pose,grips,clear(){
    for(const {holder,trail} of grips){holder.removeFromParent();trail.mesh.removeFromParent();dispose(trail.mesh);}
  }};
}
export function createBattleView(scene,remote,blocked,options,car) {
  const local=createTraveler(),fx=new T.Group();
  scene.add(local.root,fx);
  local.root.visible=false;
  let weapons=null,disposed=false,frame={},impact=null;
  const mine=rig(scene,local,()=>weapons),other=rig(scene,remote,()=>weapons);
  const marker=new T.Mesh(new T.OctahedronGeometry(.105),new T.MeshBasicMaterial({color:0xffce72,wireframe:true}));
  const sparks=Array.from({length:17},()=>new T.Mesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xffd588,transparent:true,depthWrite:false})));
  // Contact patches keep the feet grounded with shadow maps disabled on phones.
  const patches=[local,remote].map(()=>{
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 v; void main(){gl_FragColor=vec4(.07,.025,.015,.38*(1.-smoothstep(.02,.5,length(v-.5))));}'
    });
    const mesh=new T.Mesh(new T.PlaneGeometry(1.18,.84),mat);
    mesh.rotation.x=-pi/2;fx.add(mesh);
    return mesh;
  });
  const missiles=new Map();
  const halo=new T.Mesh(new T.TorusGeometry(.24,.014,6,32),new T.MeshBasicMaterial({color:0xffdf83}));
  halo.rotation.x=pi/2;
  fx.add(halo,marker,...sparks);
  let loading=false,retryAt=0;
  function load() {
    if(weapons||loading||disposed||performance.now()<retryAt)return;
    loading=true;
    new GLTFLoader().load(url,gltf=>{
      loading=false;
      if(disposed)dispose(gltf.scene);
      else weapons=gltf.scene;
    },undefined,error=>{
      loading=false;
      retryAt=performance.now()+5000;
      console.warn('Weapon models will retry when needed',error);
    });
  }
  function camera(p,motion) {
    const {field,active,mine:f}=frame;
    const a=f?.action,fall=a?.kind==='down'||a?.kind==='revive';
    const show=!!(field && (active||f?.drawn||a?.kind==='sheathe' && a.end>frame.now));
    local.root.visible=show;
    if(!show)return;
    const yaw=p.yaw,s=Math.sin(yaw),c=Math.cos(yaw);
    // Sweep the shoulder camera back until the first wall or tree.
    let range=0;
    const side=frame.cabin?.65:innerWidth<innerHeight?1.24:1.38;
    const eye=motion.eye,localSin=Math.sin(eye.yaw),localCos=Math.cos(eye.yaw);
    const maxRange=frame.cabin?1.62:3;
    for(let i=1;i<=12;i++) {
      const d=maxRange*i/12;
      if(frame.cabin) {
        if(!cabinClear(eye.x+d*localSin+side*localCos*i/12,
          eye.z+d*localCos-side*localSin*i/12,frame.fixtures,false))break;
      } else if(blocked(p.x+d*s+side*c*i/12,p.z+d*c-side*s*i/12))break;
      range=d;
    }
    const slide=side*range/maxRange;
    p.x+=range*s+slide*c;
    p.z+=range*c-slide*s;
    p.y+=range*.22+(fall&&!frame.cabin?.48:0);
    if(frame.cabin)p.fov+=9;
    const target=frame.target||frame.foe;
    const origin=frame.cabin?eye:p;
    const distance=target?.pose?Math.hypot(target.pose.x-origin.x,target.pose.z-origin.z)+
      (frame.cabin?range:0):5;
    p.yaw+=Math.atan2(slide,distance)*(frame.cabin?.79:1.11);
    p.pitch=clamp(p.pitch,-.8,.46)-(frame.cabin?.11:.15);
    if(active && frame.mode==='hunt') {
      const tall=['dragon','titan','elder'].includes(target?.species);
      const portrait=innerWidth<innerHeight;
      p.pitch+=tall?(portrait?.255:.127):portrait?.105:0;
      p.fov+=tall?9:3;
    }
    if(impact?.self&&!options.reduced) {
      const v=Math.max(0,1-(performance.now()-impact.at)/270);
      p.yaw+=Math.sin(v*15)*v*.031;
      p.fov+=v*4;
    }
    if(range<.65)local.root.visible=false;
  }
  function draw(dt,motion,ox,oz) {
    const {mine:f,foe,field,now,shots=[],locked,active}=frame;
    const b=motion.body,parent=frame.cabin?car:scene;
    if(local.root.parent!==parent)parent.add(local.root,fx);
    const p=frame.cabin?b:motion.location();
    if(frame.cabin)ox=oz=0;
    if(field && (f?.drawn||foe?.drawn))load();
    if(local.root.visible) {
      local.root.position.set(p.x-ox,p.y-(frame.cabin?1.61:1.65),p.z-oz);
      local.root.rotation.y=p.yaw;
      local.update(dt,b);
    }
    mine.pose(f,now,local.root.visible);
    other.pose(foe,now,field && remote.root.visible);
    for(const [i,patch] of patches.entries()){
      const actor=i?remote:local;
      patch.visible=!!(field && actor.root.visible && (active||f?.drawn||foe?.drawn));
      patch.position.copy(actor.root.position);
      patch.position.y+=.105;
    }
    halo.visible=!!(frame.crown&&local.root.visible);
    if(halo.visible) {
      halo.position.copy(local.root.position);
      halo.position.y+=2.12+Math.sin(now*.004)*.04;
      halo.material.color.setHex(frame.crown==='烬翼之冠'?0xff7540:frame.crown==='群星之冕'?0x9effff:0xffdf83);
    }
    const animal=frame.mode==='hunt'?frame.target:null;
    marker.visible=!!(locked&&active&&(animal?animal.health:remote.root.visible));
    if(marker.visible) {
      if(animal) {
        const height=creature(animal.species)?.marker||2.2;
        marker.position.set(animal.pose.x-ox,animal.pose.y-1.65+height,animal.pose.z-oz);
      } else {
        marker.position.copy(remote.root.position);
        marker.position.y+=2.19;
      }
      marker.position.y+=.04*Math.sin(now*.005);
      marker.rotation.y=now*.004;
    }
    const progress=impact?(performance.now()-impact.at)/440:1;
    for(const [i,spark] of sparks.entries()) {
      spark.visible=!!(field && progress<1);
      if(!spark.visible)continue;
      const r=progress*(.47+i%4*.19),theta=i*tau/17;
      spark.position.copy(impact.pos);
      spark.position.x+=r*Math.cos(theta);
      spark.position.y+=1.15+r*Math.sin(theta)-progress**2*.53;
      spark.position.z+=r*.48*Math.sin(3*theta);
      spark.rotation.z=theta;
      spark.scale.set(.125,.024,.024).multiplyScalar(1-progress);
      spark.material.color.setHex(impact.guard?0x90e9ff:i%3?0xffd27b:0xff6138);
      spark.material.opacity=1-progress;
    }
    for(const s of shots) {
      if(!missiles.has(s.serial)) {
        const arrow=s.kind==='bow';
        const m=new T.Mesh(new T.OctahedronGeometry(arrow?.049:.17,1),new T.MeshBasicMaterial({color:arrow?0xffdc80:0x4bffec}));
        m.scale.z=arrow?8:1.7;
        missiles.set(s.serial,m);fx.add(m);
      }
      const m=missiles.get(s.serial);
      m.position.set(s.x-ox,s.y-.5,s.z-oz);
      m.rotation.y=Math.atan2(s.dx,s.dz);
    }
    for(const [id,m] of missiles)if(!shots.some(s=>s.serial===id)) {
      missiles.delete(id);m.removeFromParent();dispose(m);
    }
  }
  return {camera,draw,loadWeapons:load,get weaponsReady(){return !!weapons;},set frame(value){frame=value;},
    restricted(from,to) {
      const {mode,foe,center}=frame;
      return !inBounds({...to,mode:'field',grounded:true},mode,center) ||
        (foe?.pose && crossesFighter(from,to,foe.pose));
    },
    impact(hit,self) {
      if(hit.kind!=='miss')impact={self,at:performance.now(),guard:hit.kind==='guard',pos:(self?local:remote).root.position.clone()};
    },
    stats:()=>({loaded:!!weapons,local:local.root.visible,weapon:mine.grips[1].holder.children[0]?.name,
      peer:other.grips.find(g=>g.holder.visible)?.holder.children[0]?.name,
      action:frame.foe?.action?.kind,sparks:sparks[0].visible,locked:marker.visible}),
    dispose() {
      disposed=true;mine.clear();other.clear();
      local.dispose();dispose(fx);if(weapons)dispose(weapons);
      fx.removeFromParent();local.root.removeFromParent();
    }};
}
