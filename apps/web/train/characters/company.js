import * as T from 'three';
import {instantiate,wardrobe} from './actors.js';

// Only replace foot soldiers and adventurers. Town occupations, mounted
// cavalry, non-human enemies and distant instance batches keep their own rigs.
const cast=new Map(Object.entries({
  watch:['armored-knight','sword'],patrol:['female-knight','sword'],
  guard:['armored-knight','sword'],fallen:['armored-knight','great'],
  bandit:['barbarian','sword'],swordsman:['leather-armor-warrior','sword'],
  hunter:['hooded-rogue','bow'],traveler:['leather-armor-warrior'],
  soldier:['leather-armor-warrior','sword'],knight:['female-knight','sword'],
  archer:['hooded-rogue','bow'],mage:['druid','staff']
}));
const motions={dead:'Fall',attack:'Strike',hit:'Hit',warn:'Threat',block:'Threat',
  flee:'Run',chase:'Run',patrol:'Stride',return:'Stride',migrate:'Stride'};
const townsfolk=[['leather-armor-warrior'],['hooded-rogue'],['female-knight'],['druid']];
function civilian(id){
  let seed=0;
  for(let i=0;i<id.length;i++)seed=(seed*31+id.charCodeAt(i))|0;
  return townsfolk[seed&3];
}

function outfit(actor,role,weapon,tint){
  const hand=actor.bones.RightHand;
  if(weapon){
    // Cancel the imported hand's bind basis once, not its animated swing.
    const socket=new T.Group();
    socket.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion())).invert();
    socket.scale.setScalar(1/hand.getWorldScale(new T.Vector3()).x);
    socket.position.set(0,6,0);
    hand.add(socket);
    actor.arm=gear=>{
      const mesh=gear?.scene.getObjectByName('GEO-'+weapon);
      if(!mesh)return;
      const item=mesh.clone();
      item.rotation.x=weapon==='bow'?0:weapon==='staff'?-.15:-1.14;
      item.rotation.z=-.16;
      item.castShadow=true;
      socket.add(item);
      actor.arm=null;
    };
  }
  if(tint||role==='fallen'){
    actor.body.traverse(n=>{
      if(!n.isSkinnedMesh)return;
      const source=n.material;
      actor.uniform=n.material=source.clone();
      n.material.onBeforeCompile=source.onBeforeCompile;
      if(tint)n.material.color.lerp(tint,.44);
      else{
        n.material.color.setHex(0xb79384);
        n.material.emissive.setHex(0x490b05);
      }
    });
  }
}

// Called by ecology, settlements and war in the same world frame. The original
// renderer remains responsible for targeting, routes, health, telegraphs and LOD.
export function createCompany(scene,store=wardrobe()){
  const active=new Map();
  let dt,observer,ox,oz,low,budget,civilians;
  function remove(id,a){
    a.uniform?.dispose();
    a.dispose();
    active.delete(id);
  }
  function begin(step,p,x,z,coarse){
    dt=step;observer=p;ox=x;oz=z;low=coarse;budget=low?5:12;
    civilians=low?2:5;
    for(const [id,a] of active){
      if(a.body.visible)a.absent=0;
      else if((a.absent+=step)>1.5){remove(id,a);continue;}
      a.body.visible=false;
    }
  }
  function show(id,role,pose,state,tint){
    const civilianRole=role==='resident';
    const spec=civilianRole?civilian(id):cast.get(role);
    if(!spec||!observer)return false;
    const d=Math.hypot(pose.x-observer.x,pose.z-observer.z,pose.y-observer.y);
    if(d>(low?23:43)||civilianRole&&(!civilians||d>(low?10:18)))return false;
    const [key,weapon]=spec;
    let a=active.get(id);
    if(a?.body.visible)return true;
    if(!budget)return false;
    if(a&&(a.role!==role||a.tint!==tint)){remove(id,a);a=null;}
    if(!a){
      const asset=store.get(key);
      if(!asset)return false;
      a=instantiate(asset,key);
      a.role=role;a.tint=tint;a.absent=0;
      outfit(a,role,weapon,tint);
      active.set(id,a);
      scene.add(a.body);
    }
    budget--;
    if(civilianRole)civilians--;
    a.arm?.(store.get('gear'));
    a.body.visible=true;
    a.body.position.set(pose.x-ox,pose.y,pose.z-oz);
    a.body.rotation.y=pose.yaw;
    const clip=motions[state]||'Idle';
    a.play(clip,dt,clip==='Strike'?2.6:clip==='Hit'?2:1);
    return true;
  }
  return {show,begin,
    stats:()=>[...active].filter(([,a])=>a.body.visible).map(([id,a])=>({id,role:a.role,model:a.id,clip:a.clip,ready:!a.arm})),
    dispose(){
      for(const [id,a] of active)remove(id,a);
      store.dispose();
    }};
}
