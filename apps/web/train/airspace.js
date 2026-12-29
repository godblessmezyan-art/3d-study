import {bellDeck} from './bell/grade.js';
import {bellRoof} from './bell/plan.js';
import {academy,onDeck} from './magic/campus.js';
import {closest, randomAt} from './atlas.js';
import {ground, WATER, caves} from './land.js';
import {deck as lakeDeck,rooftop as lakeRoof} from './mere/plan.js';
import {deck as snowDeck,rooftop as snowRoof} from './frost/plan.js';
import {plainEdge} from './heritage/bounds.js';
import {highDeck,highRoof} from './heritage/highcity/plan.js';
import {deck as valleyDeck, rooftop as valleyRoof} from './valley/plan.js';
import {bridgeDeck,roof} from './saints/plan.js';
import {rooftop as eastRoof} from './marches/plan.js';
import {rooftop as countryRoof,deck as countryDeck} from './country/terrain.js';

import {arenaRoof} from './combat/grounds.js';
import {outpostRoof} from './war/outposts.js';
export const rooftop=(x,z)=>Math.max(bellRoof(x,z),highRoof(x,z),outpostRoof(x,z)?ground(x,z)+13:-Infinity,Math.abs(x-academy.x)<28&&Math.abs(z-academy.z)<22?academy.y+academy.height:-Infinity,arenaRoof(x,z),lakeRoof(x,z),snowRoof(x,z),valleyRoof(x,z),roof(x,z),eastRoof(x,z),countryRoof(x,z),caves.roof(x,z));
export const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

const offsets=[[0,0,240,0],[-314,-127,68,60],[240,-310,74,-41],[-80,354,92,33],[293,144,44,-73],[-400,82,43,-25]];
const islandCache=new WeakMap();
const TAU=2*Math.PI;
function coastline(s,id,r) {
  const phase=s.seed*TAU+id*2.31, n=id?96:192;
  return Array.from({length:n},(_,i)=>{
    const a=i*TAU/n, x=Math.sin(a), z=Math.cos(a);
    // Keep a broad flat foundation for the city while cutting coves into
    // the last strip. Smaller islets have a narrower, more weathered core.
    const cape=.72*Math.sin(3*a+phase)+.53*Math.cos(5*a-2*phase)
      +.32*Math.sin(9*a+phase)+.22*Math.cos(17*a+3*phase)+.13*Math.sin(33*a-phase)
      +.17*(randomAt(i,id,317)-.5);
    let radius=id?r*(.935+.18*Math.tanh(cape)):245+27*Math.tanh(cape);
    // Keep a clear channel between outlying islands and the city, including
    // on distant landmasses where the same coastline has a different phase.
    if(!id) for(const [dx,dz,size] of offsets) {
      const dot=x*dx+z*dz;
      if(dot<=0) continue;
      const d=Math.hypot(dx,dz);
      radius=Math.min(radius,(d-1.12*size-6)*d/dot);
    }
    const inner=id?radius*.78:213+Math.max(0,radius-236)*.36;
    const rise=(radius-inner)*(.16*Math.cos(5*a+phase)+.074*Math.sin(21*a)-.05);
    return {x:radius*x,z:radius*z,y:rise,k:inner/radius};
  });
}
export function islands(s) {
  if(s.kind!==1) return [];
  if(!islandCache.has(s)) {
    islandCache.set(s,offsets.map(([x,z,r,h],id)=>({
      x:x+s.x,z:z+s.z,y:s.y+h,r,rim:coastline(s,id,r)
    })));
  }
  return islandCache.get(s);
}
// Project into the same two triangles as levitation.js. A radial distance
// test alone would leave invisible platforms between adjacent promontories.
export function islandHeight(a,dx,dz) {
  const d2=dx*dx+dz*dz;
  if(d2>(a.r*1.14)**2) return null;
  if(d2<(a.r*.58)**2) return a.y;
  const ring=a.rim, n=ring.length;
  const i=Math.floor((Math.atan2(dx,dz)/TAU+1)*n)%n;
  const p=ring[i], q=ring[(i+1)%n];
  const det=p.x*q.z-p.z*q.x;
  const u=(dx*q.z-dz*q.x)/det, v=(p.x*dz-p.z*dx)/det;
  if(u+v>1+1e-6) return null;
  if(u/p.k+v/q.k<=1) return a.y;
  if(u/p.k+v>=1) return a.y+p.y*(u-p.k*(1-v))/(1-p.k)+q.y*v;
  return a.y+q.y*(v-q.k*(1-u/p.k))/(1-q.k);
}
export function surface(x,z,s=closest(x,z)) {
  if(onDeck(x,z))return academy.y;
  const built=bellDeck(x,z)??highDeck(x,z)??bridgeDeck(x,z)??valleyDeck(x,z)??lakeDeck(x,z)??snowDeck(x,z)??countryDeck(x,z);
  if(built!==null) return built;
  if(s.kind===1) for(const a of islands(s)) {
    const y=islandHeight(a,x-a.x,z-a.z);
    if(y!==null) return y;
  }
  return ground(x,z);
}
export function clearance(x,z) {
  const s=closest(x,z), r=Math.hypot(s.x-x,s.z-z);
  let h=Math.max(WATER,surface(x,z,s),rooftop(x,z));
  const royal=s.id==='0,0';
  if (r<225 || royal && plainEdge({d:r,u:x-s.x,dawn:true})<0) {
    // The open runway continues to the east bank. Avoid a false wall of
    // clearance on takeoff from any spot along it.
    const apron=Math.hypot(Math.min(0,x-s.port.x),z-s.port.z);
    const palace=royal && Math.hypot(x-s.x+223,z-s.z-108)<82;
    const crown=r<92 ? 174 : palace?110:r<155 ? 74 : royal && r<320?60:44;
    h=Math.max(h,s.y+crown*clamp((apron-19)/13,0,1));
  }
  return h;
}
