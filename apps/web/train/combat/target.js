import {stanceHeight} from './stance.js';
// Lower scores are closer to the reticle. The relay repeats the test using
// the actual creature and resolved ability before opening an encounter.
export function aimScore(a,b,radius,ability) {
  const dx=a.x-b.x,dz=a.z-b.z,d=Math.hypot(dx,dz),dy=b.y-a.y+stanceHeight(b)-stanceHeight(a);
  const forward=dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw);
  if(ability.velocity) {
    const pitch=a.pitch||0,along=forward*Math.cos(pitch)+(dy-.45)*Math.sin(pitch);
    const side=Math.abs(dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw));
    const rise=Math.abs((dy-.45)*Math.cos(pitch)-forward*Math.sin(pitch));
    if(along<0||along>ability.range+radius||side>radius+.5||rise>radius+1)return Infinity;
    return side+rise*.4+along*.045;
  }
  if(d>ability.range+(ability.lunge||0)+radius||Math.abs(dy)>1.45)return Infinity;
  if(!ability.radius&&(forward<d*ability.cos||Math.abs((a.pitch||0)-Math.atan2(dy-.45,d))>.87))return Infinity;
  return d-forward+.28*d;
}

// Ground poses use eye height, orbit poses already describe the centre
// of the rendered animal. Keep reticle, reach and projectile tests aligned.
export function hurtbox(def,pose){
  const orbit=def.aquatic||def.flying&&['batch','pasture'].includes(def.render);
  const radius=def.radius??.55;
  // Seated guests expose their upper body above the table.
  if(def.id==='merchant')return {x:pose.x,y:pose.y-.32,z:pose.z,radius,half:.55};
  if(def.npc&&pose.seat)return {x:pose.x,y:pose.y-.35,z:pose.z,radius,half:.35};
  const height=orbit?0:def.npc?1.65:Math.max(.41,(def.marker??2.15)-.35);
  const y=orbit?pose.y:pose.y-1.65+height*.5;
  const half=orbit?Math.max(.24,radius*.68):Math.max(.25,height*.5);
  return {x:pose.x,y,z:pose.z,radius,half};
}
export function creatureAim(a,pose,def,ability){
  const box=hurtbox(def,pose);
  // aimScore uses an eye reference and subtracts .45 for the reticle.
  const eye=a.y+stanceHeight(a);
  let y=box.y+.45;
  if(!ability.velocity){
    if(Math.abs(box.y-eye)>box.half+1.45)return Infinity;
    y=eye+Math.max(-1.45,Math.min(1.45,y-eye));
  }
  return aimScore(a,{...box,y},box.radius,ability);
}
