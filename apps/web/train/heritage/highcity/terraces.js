// Same local survey for the mountain mesh, river strips, train and pedestrians.
// +X faces the lake. Courses bow out along the contours at either end.
import {capitals} from '../../atlas.js';
import {mix,smooth,noise} from '../../geology/noise.js';
import {estateLane} from './marches.js';
import {spokes} from '../plan.js';
import {sites} from '../../ecology/sites.js';
import {plainRadius} from '../bounds.js';
import {precinctGround,precinctLane,precincts} from './palatine.js';

export const home=capitals[0];
const ledge=sites.find(p=>p.species==='titan');
export const levels=[14,23,41,68,109];
export const risers=[438,570,702,834];
export const bend=v=>.00056*v*v;
export const eastFace=v=>Math.PI/2+Math.atan(.00112*v);
export const streamZ=s=>176+6*Math.sin(s*.039)+3*Math.sin(s*.012);
export const streamRadius=s=>13+3*Math.sin(s*.06)+9*Math.exp(-(((s-414)/17)**2));
export const inRange=(u,v)=>u<286 && u> -1150 && Math.abs(v)<790;
export const viaduct={start:-1242,finish:-687,v:547,y:108,count:5};
export const outerDistrict=(u,v)=>u< -1005 || Math.abs(v)>654 || u< -670 && Math.abs(v)>506;
export function withinCapital(x,z){
  const u=x-home.x,v=z-home.z,s=bend(v)-u;
  return Math.hypot(u,v)<plainRadius || u<250 && s<1000 && Math.abs(v)<656-Math.max(0,s-518)*.354 ||
    u>=viaduct.start && u<=-540 && Math.abs(v-viaduct.v)<35 ||
    precincts.some(p=>Math.abs(u-p.x)<p.a+60 && Math.abs(v-p.z)<p.b+60);
}
export function riverBank(x,z){
  const u=x-home.x,v=z-home.z;
  if(u> -340 || u< -990 || Math.abs(v)>225)return 100;
  const s=bend(v)-u;
  return Math.max(403-s,s-983,Math.abs(Math.abs(v)-streamZ(s))-streamRadius(s));
}
export function stepHeight(s,v){
  const t=Math.max(0,Math.min(3,Math.floor((s-372)/132)));
  // Broad central ramps between the two gate towers. The side cliffs
  // fall much more abruptly, with an uneven lip outside the watercourses.
  const ramp=1-smooth(7,29,Math.abs(v));
  const offset=(1-ramp)*smooth(30,60,Math.abs(Math.abs(v)-176))*Math.sin(.071*v)*3;
  const half=14+(t===3?15:26)*ramp;
  return mix(levels[t],levels[t+1],smooth(-half,half,s-risers[t]+offset));
}
export function mountain(x,z,h){
  const u=x-home.x,v=z-home.z;
  h=precinctGround(u,v,h);
  // Lay out the quay north of the lake. Feather the reclaimed bank
  // before the existing shore and stay below the regional post road.
  if(v< -217 && v> -696 && u>95 && u<294){
    const north=smooth(-217,-321,v)*smooth(-696,-639,v)*smooth(95,154,u)*smooth(294,239,u);
    h=mix(h,home.y,north);
  }
  if(!inRange(u,v))return h;
  const s=bend(v)-u;
  if(s>1140)return h;
  const d=Math.hypot(u,v);
  if(d<=370)return h;
  // Cut a single basin from the lakeside plain to the palace foothills.
  // The old radial massif ran through both lateral approaches. Limit the
  // new watershed to the back and sides, clear of the regional roads.
  const end=Math.abs(v)-(656-Math.max(0,s-518)*.354);
  const strength=smooth(370,381,d)*smooth(219,155,u)*smooth(1118,1005,s)*smooth(75,6,end)*smooth(683,643,Math.abs(v));
  if(!strength)return h;
  let floor=s<398?home.y:stepHeight(s,v);
  if(s>399 && s<986 && Math.abs(v)<220){
    const bank=Math.abs(Math.abs(v)-streamZ(s))-streamRadius(s);
    const channel=smooth(7,-5,bank)*smooth(399,415,s)*smooth(986,955,s);
    floor-=channel*(17+7*Math.sin(s*.024));
  }
  // Retain the titan encounter on a wooded spur at its new elevation.
  const tor=smooth(91,38,Math.hypot(x-ledge.x,z-ledge.z));
  if(tor>0){
    const folds=1-Math.abs(noise(u,v,86,381));
    const crags=1-Math.abs(noise(u,v,27,173));
    const rock=119*folds**3+57*crags**3+30*noise(u,v,109,31)+9*noise(u,v,8,37);
    floor=mix(floor,ledge.y+rock*.05,tor);
  }
  const terrain=mix(h,floor,strength);
  // Fan out the eastern landing of the long bridge into a walkable ramp.
  if(u> -735 && u< -565 && Math.abs(v-viaduct.v)<27){
    const rise=mix(viaduct.y,levels[3],smooth(viaduct.finish,-590,u));
    const approach=smooth(-735,-694,u)*smooth(27,9,Math.abs(v-viaduct.v));
    return mix(terrain,rise,approach);
  }
  return terrain;
}

// Carry the five inland highways through the new boroughs. Minor
// avenues divide the larger sectors between the original gate bearings.
const rays=[...spokes.slice(2,7),1.29,1.91,2.52,3.71,4.35,4.99].map(a=>[Math.cos(a),Math.sin(a)]);
export const rings=[406,464,522,580,638];
const spacing=rings[1]-rings[0];
export function boulevard(u,v){
  let distance=100;
  for(const [x,z] of rays)if(x*u+z*v>0)distance=Math.min(distance,Math.abs(z*u-x*v));
  return distance;
}
// Distance from the roadway shoulders for the terrain worker's existing
// path texture and vegetation masks. Keep the two ravines unpaved.
export function avenue(x,z){
  const u=x-home.x,v=z-home.z;
  if(v< -300 && v> -647 && u>127 && u<241)
    return Math.min(Math.abs(u-150)-3,Math.abs(u-196)-4,Math.abs(v+470)-5);
  if(Math.abs(v-viaduct.v)<9 && u>viaduct.start-28 && u<viaduct.finish+75)
    return Math.abs(v-viaduct.v)-5;
  if(!inRange(u,v) || Math.abs(v)>642 || u< -985){
    const lane=estateLane(x,z);
    return u<120 && u> -2030 && Math.abs(v)<1900?Math.min(lane,precinctLane(u,v)):lane;
  }
  const s=bend(v)-u;
  if(s>992 || Math.abs(v)>642 || Math.hypot(u+411,v+296)<88)return 100;
  if(Math.abs(Math.abs(v)-streamZ(s))<streamRadius(s)+5 && s>399)return 100;
  if(s<416){
    const r=Math.hypot(u,v);
    if(r<381 || r>642 || u>147)return 100;
    const ring=Math.abs((r-rings[0]+spacing/2)%spacing-spacing/2);
    return Math.min(ring-3.8,boulevard(u,v)-4.6);
  }
  if(Math.abs(v)>650-Math.max(0,s-518)*.333)return 100;
  // Split around the nave, then rejoin for the last climb into the
  // citadel forecourt. Keep the loop clear right round the buttresses.
  const cloister=Math.abs(Math.max(Math.abs(s-767)-32,Math.abs(v)-64))-2.3;
  const axis=Math.max(Math.abs(v)-5,s-865,32-Math.abs(s-767));
  const cross=Math.abs((s-438)%132-67)-4.5;
  return Math.min(axis,cloister,s>712?Math.max(cross,75-Math.abs(v)):cross);
}
