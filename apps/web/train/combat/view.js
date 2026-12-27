import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import url from './regalia.glb?url';
import {createArmMotion} from './arms.js';
import {forgeRifle,riflePose} from './rifle.js';
import {createFirstPerson} from './first-person.js';
import {bowPose,createArrow,placeArrow,prepareBow,rigBow} from './bow.js';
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

// One screen-sized pointer for the selected creature, including individuals
// drawn in an instanced flock. Only repaint when the health fraction changes.
function creatureBar(){
  const canvas=document.createElement('canvas');
  canvas.width=160;canvas.height=40;
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,sizeAttenuation:false,depthWrite:false,toneMapped:false}));
  sprite.center.set(.5,0);
  let last=-1;
  return {sprite,map,paint(target){
    const size=clamp(74/innerHeight,.064,.13);
    sprite.scale.set(size,size/4,1);
    const w=Math.round(144*clamp(target.health/target.max,0,1));
    if(w===last)return;
    last=w;
    ctx.clearRect(0,0,160,40);
    ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='#211c18';
    ctx.fillStyle='#ffdc8b';
    ctx.beginPath();ctx.moveTo(68,23);ctx.lineTo(80,38);ctx.lineTo(92,23);ctx.closePath();
    ctx.fill();ctx.stroke();
    ctx.fillStyle='#251f23';ctx.strokeStyle='#ffe0a2';
    ctx.beginPath();ctx.roundRect(3,3,154,18,9);ctx.fill();ctx.stroke();
    ctx.fillStyle='#ff8367';
    ctx.beginPath();ctx.roundRect(8,8,w,8,4);ctx.fill();
    map.needsUpdate=true;
  }};
}

function ribbon(scene,relative=false) {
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
  const v=vector(),matrix=new T.Matrix4();
  return {mesh,paint(holder,length,opacity) {
    if(!opacity || !holder.visible){count=0;mesh.visible=false;return;}
    holder.updateWorldMatrix(true,false);
    points.copyWithin(6,0,points.length-6);
    if(relative)matrix.copy(scene.matrixWorld).invert().multiply(holder.matrixWorld);
    else matrix.copy(holder.matrixWorld);
    v.set(0,length*.4,0).applyMatrix4(matrix).toArray(points,0);
    v.set(0,length,0).applyMatrix4(matrix).toArray(points,3);
    count=Math.min(9,count+1);
    geom.setDrawRange(0,(count-1)*6);
    geom.attributes.position.needsUpdate=true;
    mesh.material.opacity=.38*opacity;
    mesh.visible=count>1;
  }};
}

function rig(scene,traveler,asset,options) {
  const {model,limbs}=traveler;
  const motion=createArmMotion(traveler);
  const grips=limbs.map(l=>{
    const holder=new T.Group();
    l.wrist.add(holder);
    return {holder,trail:ribbon(scene)};
  });
  let equipped=null,bowRig;
  function pose(f,now,visible,aim=0) {
    const a=f?.action,kind=a?.kind;
    const t=a?clamp((now-a.start)/(a.end-a.start),0,1):0;
    const w=weaponFor(f?.weapon);
    const drawing=kind==='draw',stowing=kind==='sheathe';
    const wield=visible && w && (f.drawn || stowing && t<.96);
    if(wield && w.key!==equipped && asset()) {
      equipped=w.key;
      bowRig?.dispose();
      bowRig=null;
      for(const {holder} of grips) {
        holder.clear();
        holder.add(asset().getObjectByName('GEO-'+equipped).clone());
      }
      if(equipped==='bow')bowRig=rigBow(grips[1].holder.children[0]);
    }
    const down=visible && kind==='down'?smooth(t*3.6):visible && kind==='revive'?1-smooth(t):0;
    const recoil=visible && kind==='hit'?Math.sin(pi*t):0;
    const dodge=visible && kind==='dodge'?Math.sin(pi*t):0;
    const guard=kind==='block'?smooth(t*7)*smooth((1-t)*7):0;
    const draw=drawing?smooth(t):stowing?1-smooth(t):1;
    const heavy=kind==='heavy'||kind==='cast'||kind==='tech',attacking=wield && (heavy || kind==='attack')&&(w.key!=='bow'||kind==='cast');
    const archery=wield&&w.key==='bow'&&bowPose(f,now);
    bowRig?.pose(archery);
    const impact=attacking?(a.windup||skill(w,kind).windup)/(a.end-a.start):.4;
    const weight=attacking?smooth(t*9)*smooth((1-t)*3):0;
    if(wield)motion.pose(w.key,t,impact,attacking,heavy,guard,draw,archery,aim);
    else motion.rest();
    model.rotation.z=-down*1.52;
    model.position.x=0;
    if(visible && (wield||down||recoil)) {
      model.rotation.x=.32*recoil-.52*dodge;
      if(down||dodge||guard)model.position.y=.22*down-.21*dodge-.075*guard;
    }
    for(const [i,{holder,trail}] of grips.entries()) {
      const {knee,hip}=limbs[i];
      const weaponHand=w?.key==='dual' || i===(w?.key==='shield'?0:1);
      holder.visible=!!(wield && weaponHand);
      if(holder.visible&&equipped==='rifle')riflePose(holder.children[0],a,now,options.reduced);
      if(wield&&dodge) {
        knee.rotation.x-=.44*dodge;
        hip.rotation.x+=.36*dodge;
      }
      trail.paint(holder,({dual:.76,great:1.58,spear:1.64})[w?.key]||1.18,
        attacking&&!w.velocity && w.key!=='shield' && t>impact-.15 && t<impact+.42?weight:0);
    }
  }
  return {pose,grips,clear(){
    bowRig?.dispose();
    for(const {holder,trail} of grips){holder.removeFromParent();trail.mesh.removeFromParent();dispose(trail.mesh);}
  }};
}
export function createBattleView(scene,remote,blocked,options,car) {
  const local=createTraveler(),fx=new T.Group();
  scene.add(local.root,fx);
  local.root.visible=false;
  let weapons=null,disposed=false,frame={},impact=null;
  const mine=rig(scene,local,()=>weapons,options),other=rig(scene,remote,()=>weapons,options);
  let hands,first=false;
  const marker=new T.Mesh(new T.OctahedronGeometry(.105),new T.MeshBasicMaterial({color:0xffce72,wireframe:true}));
  const bar=creatureBar();
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false}),17);
  const spark=new T.Object3D(),tint=new T.Color();
  sparks.frustumCulled=false;
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const waves=[local,remote].map(()=>{
    const mesh=new T.Mesh(new T.RingGeometry(.966,1,48),
      new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false}));
    mesh.rotation.x=-pi/2;
    return mesh;
  });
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
  fx.add(halo,marker,bar.sprite,sparks,...waves);
  let loading=false,retryAt=0;
  function load() {
    if(weapons||loading||disposed||performance.now()<retryAt)return;
    loading=true;
    new GLTFLoader().load(url,gltf=>{
      loading=false;
      if(disposed)dispose(gltf.scene);
      else {
        weapons=gltf.scene;
        weapons.add(forgeRifle());
        prepareBow(weapons.getObjectByName('GEO-bow'));
      }
    },undefined,error=>{
      loading=false;
      retryAt=performance.now()+5000;
      console.warn('Weapon models will retry when needed',error);
    });
  }
  function camera(p,motion) {
    const {field,active,mine:f}=frame;
    const a=f?.action,fall=a?.kind==='down'||a?.kind==='revive';
    const show=!!(!motion.body.mount && field && (active||f?.drawn||a?.kind==='sheathe' && a.end>frame.now));
    first=show&&(frame.first||motion.body.aiming)&&!fall&&!frame.result;
    local.root.visible=show&&!first;
    if(!show)return;
    if(first){
      p.fov=options.desktop?.fov??(innerWidth<innerHeight?84:76);
      if(motion.body.zoomPower>1)p.fov=2*Math.atan(Math.tan(p.fov*Math.PI/360)/motion.body.zoomPower)*180/Math.PI;
      return;
    }
    const yaw=p.yaw,s=Math.sin(yaw),c=Math.cos(yaw);
    // Sweep the shoulder camera back until the first wall or tree.
    let range=0;
    const side=(frame.cabin?.65:innerWidth<innerHeight?1.24:1.38)*(f?.weapon==='bow'?-1:1);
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
    if((f?.weapon==='bow'||f?.weapon==='rifle')&&!fall){
      // Converge the shoulder camera on the projectile ray at target depth.
      // Both perspectives can then use the same yaw and pitch for firing.
      const origin=frame.cabin?motion.body:motion.location();
      const aim=(frame.preview||target)?.pose;
      const depth=aim?Math.hypot(aim.x-origin.x,aim.z-origin.z,aim.y-origin.y-.48):frame.cabin?4:12;
      const forward=range+depth*Math.cos(p.pitch);
      p.yaw+=Math.atan2(slide,forward);
      p.pitch=Math.atan2(depth*Math.sin(p.pitch)-range*.22,Math.hypot(forward,slide));
      if(range<.65)local.root.visible=false;
      return;
    }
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
  function draw(dt,motion,ox,oz,camera) {
    const {mine:f,foe,field,now,shots=[],locked,active}=frame;
    const b=motion.body,parent=frame.cabin?car:scene;
    if(local.root.parent!==parent)parent.add(local.root,fx);
    const p=frame.cabin?b:motion.location();
    if(frame.cabin)ox=oz=0;
    if(field&&f?.drawn||remote.root.visible&&foe?.drawn)load();
    if(first&&weapons&&!hands)hands=createFirstPerson(scene,()=>weapons,ribbon);
    hands?.pose(camera,f,now,dt,b,options.reduced,first);
    if(first||local.root.visible)local.root.position.set(p.x-ox,p.y-(frame.cabin?1.61:1.65),p.z-oz);
    if(local.root.visible) {
      local.root.rotation.y=p.yaw;
      local.update(dt,b);
    }
    mine.pose(f,now,local.root.visible,b.scopeBlend);
    other.pose(foe,now,remote.root.visible,remote.aiming?1:0);
    for(const [i,patch] of patches.entries()){
      const actor=i?remote:local;
      const fighter=i?foe:f,a=fighter?.action,wave=waves[i];
      const radial=a?.kind==='tech'&&(fighter.weapon==='great'||fighter.weapon==='staff');
      const elapsed=radial?(now-a.start-a.windup)/420:1;
      wave.visible=elapsed>=0&&elapsed<1&&(i?actor.root.visible:first||actor.root.visible);
      if(wave.visible){
        const pull=fighter.weapon==='staff';
        wave.position.copy(actor.root.position);
        wave.position.y+=.13;
        wave.material.color.setHex(pull?0x75fff3:0xffc879);
        wave.material.opacity=.86*(1-elapsed);
        wave.scale.setScalar(pull?6-5.6*smooth(elapsed):.5+3.1*smooth(elapsed));
      }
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
    const animal=frame.preview||(frame.mode==='hunt'?frame.target:null);
    const highlight=!!frame.preview||!!(locked&&active&&(animal?animal.health:remote.root.visible));
    bar.sprite.visible=highlight&&!!animal&&!animal.military;
    marker.visible=highlight&&!bar.sprite.visible;
    if(highlight) {
      if(animal) {
        const height=creature(animal.species)?.marker||2.2;
        const pointer=bar.sprite.visible?bar.sprite:marker;
        pointer.position.set(animal.pose.x-ox,animal.pose.y-1.65+height,animal.pose.z-oz);
        if(bar.sprite.visible)bar.paint(animal);
      } else {
        marker.position.copy(remote.root.position);
        marker.position.y+=2.19;
      }
      marker.position.y+=.04*Math.sin(now*.005);
      marker.rotation.y=now*.004;
    }
    const progress=impact?(performance.now()-impact.at)/440:1;
    sparks.visible=!!(field&&progress<1);
    if(sparks.visible){
      sparks.position.copy(impact.pos);
      sparks.position.y+=1.15-progress**2*.53;
      sparks.count=options.particleLimit??sparks.instanceMatrix.count;
      for(let i=0;i<sparks.count;i++) {
        const r=progress*(.47+i%4*.19),theta=i*tau/sparks.count;
        spark.position.set(r*Math.cos(theta),r*Math.sin(theta),r*.48*Math.sin(3*theta));
        spark.rotation.z=theta;
        spark.scale.set(.125,.024,.024).multiplyScalar(1-progress);
        spark.updateMatrix();
        sparks.setMatrixAt(i,spark.matrix);
        sparks.setColorAt(i,tint.setHex(impact.guard?0x90e9ff:i%3?0xffd27b:0xff6138));
      }
      sparks.instanceMatrix.needsUpdate=sparks.instanceColor.needsUpdate=true;
      sparks.material.opacity=1-progress;
    }
    const inView=s=>!s.attack?.spell&&(!s.space||frame.cabin===(s.space==='walk'));
    for(const s of shots) {
      if(!inView(s))continue;
      if(!missiles.has(s.serial)) {
        const m=s.kind==='bow'?createArrow(s.attack.tech,!options.reduced):new T.Mesh(new T.OctahedronGeometry(s.attack.heavy?.29:.135,1),
          new T.MeshBasicMaterial({color:s.attack.tech?0x7affcd:s.attack.heavy?0xae94ff:0x4bffec}));
        if(s.kind!=='bow')m.scale.z=1.7;
        if(s.kind==='rifle')m.scale.set(.115,.115,1.25);
        missiles.set(s.serial,m);fx.add(m);
      }
      const m=missiles.get(s.serial);
      const d=Math.min(s.remaining,Math.min(90,now-frame.at)*s.attack.velocity/1000);
      m.position.set(s.x+d*s.dx-ox,s.y+d*s.slope-(s.attack.manual?0:.5),s.z+d*s.dz-oz);
      m.rotation.set(-Math.atan2(s.slope,Math.hypot(s.dx,s.dz)),Math.atan2(s.dx,s.dz),0,'YXZ');
      if(s.kind==='bow')placeArrow(m,s.attack.range-s.remaining+d,first&&f.id===s.owner,s.attack.manual);
    }
    for(const [id,m] of missiles)if(!shots.some(s=>s.serial===id&&inView(s))) {
      missiles.delete(id);m.removeFromParent();dispose(m);
    }
  }
  function joints(actor) {
    const {arm,elbow,wrist}=actor.limbs[1];
    const point=node=>actor.root.worldToLocal(node.getWorldPosition(vector())).toArray();
    return {shoulder:point(arm),elbow:point(elbow),hand:point(wrist)};
  }
  return {camera,draw,loadWeapons:load,get weaponsReady(){return !!weapons;},set frame(value){frame=value;},
    get opponent(){return frame.opponent;},
    get inArena(){return frame.active&&frame.mode==='arena';},
    restricted(from,to) {
      const {mode,foe,center}=frame;
      // Walking out of a hunt withdraws the player. Duels still have walls.
      return (mode!=='hunt' && !inBounds({...to,mode:'field',grounded:true},mode,center)) ||
        (foe?.pose && crossesFighter(from,to,foe.pose));
    },
    impact(hit,self) {
      if(hit.kind!=='miss')impact={self,at:performance.now(),guard:hit.kind==='guard',pos:(self?local:remote).root.position.clone()};
    },
    stats:()=>({arm:hands?.root.visible?{hand:hands.arms[1].grip.position.toArray(),
      elbow:vector().set(0,-.22,0).applyQuaternion(hands.arms[1].sleeve.quaternion).add(hands.arms[1].grip.position).toArray()}:joints(local),
      peerArm:joints(remote),loaded:!!weapons,first:!!hands?.root.visible,local:local.root.visible,
      weapon:(hands?.root.visible?hands.arms:mine.grips).find(g=>g.holder.visible&&g.holder.children.length)?.holder.children[0]?.name,
      peer:other.grips.find(g=>g.holder.visible)?.holder.children[0]?.name,
      action:frame.foe?.action?.kind,sparks:sparks.visible,locked:!!frame.locked&&(marker.visible||bar.sprite.visible)}),
    dispose() {
      disposed=true;mine.clear();other.clear();hands?.dispose();sparks.dispose();bar.map.dispose();
      local.dispose();dispose(fx);if(weapons)dispose(weapons);
      fx.removeFromParent();local.root.removeFromParent();
    }};
}
