// Both the renderer and the relay use the same frame of reference.
// A rider's ship may have a different world position, heading and altitude.
export function travelerPose(p) {
  if (!p || p.mode==='view' || ![p.x,p.y,p.z].every(Number.isFinite)) return null;
  if (p.mode==='field') return {x:p.x,y:p.y,z:p.z,yaw:p.yaw||0,outside:true};
  const dx=p.x-(p.trainX||0), dz=p.z-(p.trainZ||0), angle=p.trainYaw||0;
  const c=Math.cos(angle), s=Math.sin(angle);
  return {x:dx*c-dz*s,y:p.y-(p.trainY||0),z:dx*s+dz*c,yaw:(p.yaw||0)-angle,outside:false};
}

export function withinReach(a,b) {
  return !!(a && b && a.outside===b.outside &&
    Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z) < (a.outside?3.4:2.35));
}

export const gestures = {wave:'挥手',highfive:'击掌',cheer:'举杯'};
export const hands = ['石头','剪刀','布'];
export const inviteSeconds = 8;
