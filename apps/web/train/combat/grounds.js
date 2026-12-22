export const arena={key:'arena',name:'日冕骑士竞技场',x:160,z:44,y:21,height:11,
  stop:{x:156.25,z:82,yaw:0},radius:15};
export const arenaDistance=(x,z)=>Math.hypot(x-arena.x,z-arena.z);
// A graded approach on the south axis extends under the full train.
function verge(x,z) {
  return Math.min(arenaDistance(x,z)-23,Math.hypot(x-158,Math.max(0,Math.abs(z-74)-19))-11);
}
export const reserved=(x,z,margin=0)=>verge(x,z)<margin+1;
export function gradeArena(x,z,y) {
  if(x<120 || x>200 || z<4 || z>120)return y;
  const k=Math.min(1,Math.max(0,verge(x,z)/12));
  return arena.y+(y-arena.y)*k*k*(3-2*k);
}
export const bays=24;
export const sector=i=>(i+.5)*Math.PI*2/bays;
export const pillars=Array.from({length:bays},(_,i)=>({
  x:18.4*Math.sin(sector(i)),z:18.4*Math.cos(sector(i)),statue:i%6===2
}));
export function arenaBlocked(x,z,margin=0) {
  const r=arenaDistance(x,z);
  if(r>22+margin || r<15-margin)return false;
  const u=x-arena.x,v=z-arena.z;
  if(r>16.2-margin && r<18+margin && Math.min(Math.abs(u),Math.abs(v))>2.3-margin)return true;
  return pillars.some(p=>Math.hypot(u-p.x,v-p.z)<(p.statue?1.28:.88)+margin);
}
export const arenaRoof=(x,z)=>arenaDistance(x,z)<=21?arena.y+arena.height:-Infinity;
