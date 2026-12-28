import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {createCompany} from '../characters/company.js';
import {createEcology} from './simulation.js';
import {creature} from './registry.js';
import {surface} from '../airspace.js';
import {WATER,region} from '../land.js';
import {createRange} from './dawn.js';
import {createField} from './field.js';
import {orbiting} from './orbits.js';
import {pasture} from './pasture.js';

const variants={spirit:'stag',patrol:'knight',swordsman:'rogue_hooded'};
const modelKey=species=>creature(species)?.model||variants[species]||species;
function equip(model,species,artist){
  const archer=species==='bowman';
  if(['skeleton','revenant','bowman'].includes(species)){
    const a=artist(true);
    if(archer){
      a.curve([[0,-.71,.1],[0,0,-.22],[0,.71,.1]],.036,0x885033);
      a.curve([[0,-.71,.1],[0,0,.11],[0,.71,.1]],.009,0xffd994);
      a.piece(new T.CylinderGeometry(.013,.013,1.2,5),0xd6b676,0,.035,-.27,Math.PI/2);
    }else{
      a.piece(new T.BoxGeometry(.106,1.02,.041),0xabb4bf,0,.53,0);
      a.piece(new T.ConeGeometry(.075,.21,4),0xe7eeff,0,1.13,0);
      a.piece(new T.BoxGeometry(.38,.066,.069),0xdaaa68,0,.12,0);
    }
    const hand=model.getObjectByName('handslotr')||model.getObjectByName('handr');
    hand?.add(a.finish());
  }
  const glow={ghost:0x478abc,spirit:0xe5b349,revenant:0x186787,sentinel:0x846721,fallen:0x7a1708};
  model.traverse(n=>{
    if(!n.isMesh)return;
    if(/Offhand|2H_|Crossbow|Throwable|Rectangle_Shield|Spike_Shield|Round_Shield/.test(n.name)||
       species==='bowman'&&n.name.includes('Helmet'))n.visible=false;
    if(glow[species]||species==='bandit'||species==='wildwolf'){
      n.material=n.material.clone();
      if(glow[species])n.material.emissive.setHex(glow[species]).multiplyScalar(species==='sentinel'?.22:.51);
      if(species==='bandit'||species==='fallen')n.material.color.setHex(0xb79384);
      if(species==='wildwolf')n.material.color.setHex(0xab8766);
      if(species==='ghost'){n.material.transparent=true;n.material.opacity=.73;n.material.depthWrite=false;}
    }
  });
  if(species==='sentinel')model.scale.setScalar(.72);
  if(species==='wildwolf')model.scale.setScalar(.8);
}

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

export function createWildView(scene,audio,blocked,artist,collision=blocked) {
  const company=createCompany(scene);
  const field=createField(scene,artist),range=createRange(blocked,f=>local.restore(f));
  let visitors=[],nearby=[],animalTime=0,engaged;
  const routes=new Map(),hidden=new Set(),wounds=new Map();
  const fallen=new Map();
  const animal=id=>routes.get(id)||((online?hidden:fallen).has(id)?{health:0}:undefined);
  const active=new Map(),pool=new Map(),cache=new Map(),retryAt=new Map(),loader=new GLTFLoader(),zones=new Map();
  let entries=[],next=0,online=false,disposed=false,listener,paused=false,localAt=0,remoteAt=0;
  const height=(x,z)=>surface(x,z)+1.65;
  // The local fighter uses these exact actors, including the animals already
  // wandering onscreen when a weapon is drawn. Never spawn a second herd.
  const local=createEcology({height,footing:p=>p.y>WATER+1.65&&!blocked(p.x,p.z),
    clear:(a,b)=>b.y>WATER+1.65&&!blocked(b.x,b.z)&&!blocked((a.x+b.x)/2,(a.z+b.z)/2)},fallen);
  const offline={wild:local,herd:range,fallen,blocked:collision,hour:12,
    residents:()=>nearby.filter(f=>f.id.startsWith('npc/'))};
  const group=new T.Group();
  scene.add(group);
  const clock=()=>remoteAt+(paused?0:performance.now()-localAt);
  function sync({entities,at,hidden:dead,wounds:injured}) {
    if(injured){
      wounds.clear();
      for(const [id,hp] of injured)wounds.set(id,hp);
    }
    if(dead){
      hidden.clear();
      for(const id of dead)hidden.add(id);
    }
    entries=entities;online=true;remoteAt=at;localAt=performance.now();
  }
  function connect(e,solo=false) {
    if(!solo&&(!online||paused!==e.paused))sync({entities:online?entries:[],at:e.at});
    paused=e.paused;
    engaged=e.targets?.find(f=>f.id.startsWith('dawn/'))?.id;
    routes.clear();
    if(e.targets) {
      const merged=new Map(entries.map(t=>[t.id,t]));
      for(const t of e.targets)if(!t.military){
        if(/^(orbit|pasture|npc)\//.test(t.id)){
          routes.set(t.id,t);
          if(!t.health)hidden.add(t.id);
          else if(t.health<t.max)wounds.set(t.id,t.health);
        }
        else merged.set(t.id,t);
      }
      if(solo)entries=[...merged.values()];
      else sync({entities:[...merged.values()],at:e.at});
    }
  }
  function borrow(kind) {
    const species=modelKey(kind);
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
    const spare=pool.get(kind)?.pop();
    if(spare)return spare;
    const model=clone(asset.scene),mixer=new T.AnimationMixer(model),fine=[];
    equip(model,kind,artist);
    model.traverse(n=>{
      if(!n.isMesh)return;
      n.frustumCulled=false;n.castShadow=true;n.receiveShadow=true;
      if(n.name.includes('detail')||n.parent.name.includes('detail')||/Cape|Cloak|Badge_Shield/.test(n.name))fine.push(n);
    });
    const clips=Object.fromEntries(asset.animations.map(a=>[a.name,mixer.clipAction(a)]));
    const shadow=new T.Mesh(new T.CircleGeometry(1,30),new T.MeshBasicMaterial({
      color:0x221622,transparent:true,opacity:.3,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    shadow.scale.setScalar((creature(kind)?.radius??.4)*.95);
    return {model,species:kind,clips,mixer,fine,shadow};
  }
  function sound(f,kind) {
    if(!listener)return;
    const p=f.pose,dx=p.x-listener.x,dz=p.z-listener.z,c=Math.cos(listener.yaw),s=Math.sin(listener.yaw);
    audio.effect('wild',{x:dx*c-dz*s,z:dx*s+dz*c,y:p.y-listener.y,hz:pitch[f.species]??175,kind});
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
    const f=routes.get(hit.id)||entries.find(t=>t.id===hit.id);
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
  function draw(dt,p,ox,oz,hour,observer,low) {
    company.begin(paused?0:dt,p,ox,oz,low);
    motes.count=0;
    listener=p;
    const stamp=performance.now();
    offline.hour=hour;
    if(!online&&stamp>=next) {
      next=stamp+130;
      if(!local.pack.length)local.update(stamp,[observer],hour);
      entries=local.list();
    }
    const now=online?clock():stamp;
    visitors=[];animalTime=now*.001;
    const actors=entries.filter(f=>!f.id.startsWith('dawn/'));
    nearby=actors.slice();
    const scripted=q=>{
      if(routes.has(q.id))return routes.get(q.id);
      if((online?hidden:fallen).has(q.id))return;
      q.max=creature(q.species).hp;
      q.health=(online?wounds.get(q.id):local.wounds.get(q.id)?.health)??q.max;
      return q;
    };
    // In third person the camera may be several metres behind the player.
    // Use the same survey origin as the relay, including at chunk boundaries.
    const focus=observer.mode==='field'?observer:p;
    for(const q of pasture(focus,animalTime,hour)){
      if(q.id==='pasture/caravan'&&routes.has(q.id))continue;
      const f=scripted(q);
      if(!f)continue;
      if(f.id==='pasture/caravan'){
        if(blocked(f.pose.x,f.pose.z,.2))continue;
        actors.push(f);
      }
      nearby.push(f);
    }
    for(const f of routes.values())if(f.id.startsWith('npc/')){
      nearby.push(f);
      if(creature(f.species).render==='rig')actors.push(f);
    }
    const donkey=routes.get('pasture/caravan');
    if(donkey){actors.push(donkey);nearby.push(donkey);}
    const inRange=region(focus.x,focus.z).dawn&&focus.y-surface(focus.x,focus.z)<155;
    if(inRange||routes.size||engaged){
      const priority=f=>f.id===engaged?-1:distance(focus,f.pose);
      const remote=online?entries.filter(f=>f.id.startsWith('dawn/')&&distance(focus,f.pose)<(low?72:100))
        .sort((a,b)=>priority(a)-priority(b)).slice(0,low?11:19):null;
      const frame=range.update(animalTime,focus,hour,entries,low,remote,fallen,local.pack);
      frame.draws=frame.draws.filter(f=>{
        if(!f.id.startsWith('road/'))return true;
        f.id='npc/'+f.id;
        return !routes.has(f.id)&&!!scripted(f);
      });
      frame.orbits=[];
      for(const q of orbiting(frame.cells,focus,animalTime,frame.night,low)){
        const f=scripted(q);
        if(f)frame.orbits.push(f);
      }
      // A locked target can outlive its time of day or the current LOD.
      for(const f of routes.values())if(f.id.startsWith('orbit/')&&!frame.orbits.includes(f))frame.orbits.push(f);
      field.draw(animalTime,p,ox,oz,frame,low);
      visitors=frame.visitors;
      nearby.push(...frame.draws,...frame.orbits);
      for(const f of frame.draws)if(!field.isSmall(f.species))actors.push(f);
    }else field.hide();
    const seen=new Set(),warning=new Set();
    for(const f of actors) {
      const {id,pose:q,species,state}=f,d=distance(p,q);
      if(!f.local&&!creature(species))continue;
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
      const floor=f.local||creature(species)?.model?surface(a.x,a.z):a.y-1.65;
      a.model.position.set(a.x-ox,floor+(species==='ghost'?.43+.19*Math.sin(now*.003):0),a.z-oz);
      a.model.rotation.y=a.yaw+(species==='cat'?Math.PI/2:0);
      a.model.visible=!!a.uniform||!company.show(id,species,{x:a.x,y:floor,z:a.z,yaw:a.yaw},state);
      const far=d>(species==='whale'?100:43);
      if(a.far!==far){
        a.far=far;
        for(const n of a.fine)n.visible=!far;
        a.model.traverse(n=>{if(n.isMesh)n.castShadow=!far;});
      }
      a.shadow.visible=species!=='whale'&&!far;
      if(a.shadow.visible)a.shadow.position.set(a.x-ox,surface(a.x,a.z)+.045,a.z-oz);
      const name=species==='bowman'&&state==='attack'?'Shoot':species==='bowman'&&state==='warn'?'Aim':
        state==='hit'&&a.clips.Hit?'Hit':state==='flee'&&a.clips.Run?'Run':
        species==='frog'&&clipName(state)==='Stride'?'Jump':clipName(state);
      if(name!==a.clip){
        const action=a.clips[name]||a.clips.Idle;
        a.action?.fadeOut(.14);
        action.reset().fadeIn(.14);
        action.clampWhenFinished=name==='Fall'||name==='Strike';
        action.setLoop(action.clampWhenFinished?T.LoopOnce:T.LoopRepeat,Infinity).play();
        a.action=action;a.clip=name;
        if(!f.local&&d<42&&['Strike','Threat','Fall'].includes(name))sound(f,state);
      }
      if(stamp>a.soundAt && d<(species==='whale'?135:25)&&f.health){
        a.soundAt=stamp+15000;sound(f,state);
      }
      a.timer+=paused?0:dt;
      if(a.model.visible&&(!far||a.timer>.18)) {
        a.mixer.update(a.timer*(state==='flee'||state==='chase'?1.6:1));
        a.timer=0;
      }
      a.model.rotation.z=state==='dead'&&!a.clips.Fall?1.4:now-f.flash<185?.11*Math.sin((now-f.flash)*.028):0;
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
  function candidates(p,targets) {
    // Keep existing hunts easy to find. Among animals, favour the one under
    // the reticle; the player can cycle through every individual nearby.
    const score=f=>{
      const d=distance(p,f.pose),def=creature(f.species);
      if(!def.animal)return d-40;
      const yaw=Math.atan2(p.x-f.pose.x,p.z-f.pose.z);
      return d+10*(1-Math.cos(yaw-p.yaw))+Math.min(10,Math.abs(f.pose.y-p.y)*.3);
    };
    const all=targets?[...new Map([...nearby,...targets].map(f=>[f.id,f])).values()]:nearby;
    return all.filter(f=>!f.military&&f.health&&creature(f.species)&&distance(p,f.pose)<=30)
      .sort((a,b)=>score(a)-score(b));
  }
  function modelReady(id){
    const render=creature(id)?.render;
    return render==='resident'||render==='pasture'||(render==='batch'?field.ready(id):!!cache.get(modelKey(id)));
  }
  function migration() {
    const whale=entries.find(t=>t.species==='whale'&&t.fixed);
    return whale&&active.get(whale.id);
  }
  return {offline,candidates,nearest:(p,targets)=>candidates(p,targets)[0],impact,draw,sync,connect,migration,modelReady,
    portray:company.show,characters:company.stats,
    dressResident(v,moving){
      if(v.vendor||v.seat||v.pushing||v.load||v.room||v.lantern||v.id==null)return false;
      const role=v.role==='guard'?'watch':v.species||(!v.role||v.role==='shopper'?'resident':null);
      if(!role)return false;
      return company.show('npc/'+v.id,role,{x:v.x,y:v.y,z:v.z,yaw:(v.yaw||0)+Math.PI},moving?'patrol':'rest');
    },
    resident(q){
      if(routes.has(q.id)||(online?hidden:fallen).has(q.id))return true;
      if(listener&&distance(q.pose,listener)<42){
        q.max=creature(q.species).hp;
        q.health=(online?wounds.get(q.id):local.wounds.get(q.id)?.health)??q.max;
        nearby.push(q);
      }
      return false;
    },
    get online(){return online;},
    danger:p=>local.danger(p),
    get combatResidents(){
      const out=[];
      for(const f of routes.values()){
        if(creature(f.species).render!=='resident')continue;
        const fall=f.health?0:(animalTime*1000-f.since)/720;
        if(fall>1)continue;
        if(company.show(f.id,f.species,{...f.pose,y:f.pose.y-1.65},fall?'dead':f.state))continue;
        const step=animalTime*11,moving=['chase','flee','return'].includes(f.state);
        out.push({...f.pose,sip:0,y:f.pose.y-1.65+(f.pose.seat?.61-f.pose.seat:0),yaw:f.pose.yaw+Math.PI,index:920,dye:f.species==='watch'?2:4,
          role:f.species==='merchant'?'vendor':f.species==='watch'?'guard':'shopper',
          fighting:true,step,stride:moving?1:0,recoil:fall?Math.min(1.45,fall*2.1):animalTime*1000-f.flash<180?.23:f.state==='attack'?-.18:0});
      }
      return out;
    },
    animal,get animalTime(){return animalTime;},
    get visitors(){return visitors;},
    surroundings:()=>[...field.stats(),...visitors.map(v=>({...v,species:v.line.split(' · ')[0]})),
      ...[...active.values()].map(a=>({species:a.species,x:a.x,y:a.y-1.65,z:a.z,state:a.clip}))],
    disconnect(){online=paused=false;entries=[];nearby=[];engaged=null;routes.clear();hidden.clear();wounds.clear();},
    stats:()=>[...active].map(([id,a])=>({id,species:a.species,clip:a.clip,far:a.far,details:a.fine.length})),
    dispose(){
      disposed=true;company.dispose();field.dispose();motes.dispose();group.removeFromParent();release(group);
      for(const asset of cache.values())if(asset)release(asset.scene);
      for(const list of pool.values())for(const a of list){release(a.model);release(a.shadow);}
    }};
}
