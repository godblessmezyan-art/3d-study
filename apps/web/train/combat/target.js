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
