import {site} from '../atlas.js';
import {clusterType,createSurvey,fade} from '../survey.js';
import {biomes} from '../mere/profiles.js';

// The pass follows the low saddle north of the fortress. The last 30 metres
// fade into the old plain before the first city plots and the harbour.
export const capital=site(-1,-1);
export const district=capital.id+'/frostcrown';
export const cx=capital.x+20,cz=capital.z-442;
export const insideFrost=(x,z)=>Math.abs(x-cx)<225 && z>cz-196 && z<cz+212;
export const bridge={start:cx-30,end:cx+30,z:cz,y:113,span:12,width:5};
export const lake={x:cx,z:cz+48,y:103};
export const clearing={x:cx+48,z:cz+99,y:114};
export const overlook={x:cx+49,z:cz+100,y:163,yaw:.52};
const alpine=biomes.alpine;
const LandmarkCluster=clusterType(district,insideFrost);
export function layout(variant) {
  const cluster=(key,x,z)=>new LandmarkCluster(key,alpine,cx+x,cz+z,variant);
  const west=cluster('vigil',-67,-39);
  west.lot('abbey','abbey',0,0,134,18,12,44,0,west.variant?1:.94)
    .lot('hospice','refuge',-32,13,133,8,7,16,.34,west.variant?.79:.88);
  const crossing=cluster('causeway',0,0);
  for(let i=-2;i<=2;i++) crossing.lot('vault'+(i+2),'span',i*bridge.span,0,bridge.y,6,3,4);
  crossing.lot('watch','gate',54,30,115,8,4,19,0,crossing.variant?1:.95);
  const peak=cluster('meridian',-117,-96);
  peak.lot('observatory','observatory',0,0,172,10,10,32,0,peak.variant?1:.9);
  const station=cluster('post',76,73);
  station.lot('lodge','refuge',0,0,117,8,7,18,0,station.variant?1.13:1)
    .lot('woodstore','shed',16,4,117,5,4,9,-.23,station.variant?.85:1);
  const old=cluster('pilgrims',87,-58);
  old.lot('chapel','ruin',0,0,131,11,8,14,-.36,old.variant?.94:1.05)
    .lot('marker','pillar',-14,10,130,1.6,1.6,6,0,old.variant?.8:1);
  return [west,crossing,peak,station,old];
}
export const clusters=layout();
export const parts=clusters.flatMap(c=>c.parts);
export const abbey=parts.find(p=>p.model==='abbey');
const pads=parts.filter(p=>p.model!=='span');
const path=(...rows)=>rows.map(([x,z,y])=>[cx+x,cz+z,y]);
export const routes=[
  path([16,212,72],[18,190,77],[37,164,87],[50,137,100],[46,114,114],[48,99,114],
    [51,83,114],[48,64,114],[54,45,115],[54,30,115],[51,15,114],[42,3,113],[30,0,113]),
  path([51,83,114],[64,87,116],[76,86,117],[76,82,117]),
  path([76,86,117],[87,86,117],[92,82,117]),
  path([51,15,114],[64,0,117],[61,-18,122],[72,-34,127],[83,-44,131],[84,-49,131]),
  path([-30,0,113],[-40,2,114],[-53,13,118],[-69,13,124],[-79,5,129],[-76,-11,133],[-67,-18,134],[-67,-26,134]),
  path([-76,-11,133],[-89,-11,133],[-96,-19,133]),
  path([-89,-11,133],[-112,-10,135],[-129,-23,141],[-121,-40,148],[-101,-53,154],
    [-93,-66,160],[-101,-77,166],[-117,-80,172],[-117,-85,172])
];
export const survey=createSurvey(pads,routes,()=>alpine);
const mix=(a,b,t)=>a+(b-a)*t;

// A long glacial trough pinched between two spurs at the crossing. Negative
// distance denotes ice. The ice sheet terminates under the raised banks.
export function shore(u,v){
  const bend=5*Math.sin(v*.045)+3*Math.sin(v*.091);
  const r=Math.hypot((u-bend)*1.68,(v-8)*.92);
  const lobes=17*Math.cos(v*.049+.38)+5*Math.sin(.18*u+.084*v)+2*Math.cos(.39*v-.2*u);
  return (r-79+lobes+24*fade(36,0,Math.abs(v))+12*fade(23,45,u))*.65;
}
// Only the glacial basin can carry this perched sheet. Terrain below
// its altitude in the neighbouring valley must stay uncovered.
export function iceDepth(u,v,h){
  return shore(u,v)<8 ? lake.y-h : -Infinity;
}
export function shape(x,z,h,rough=0) {
  const u=x-cx,v=z-cz;
  const weight=fade(225,153,Math.abs(u))*fade(-196,-130,v)*fade(212,182,v);
  if(!weight)return h;
  const {edge,verge,course,floor}=survey(x,z);
  const ridge=fade(109,15,Math.hypot(u+125,v+95));
  const crest=fade(83,17,Math.hypot(u-139,v+74));
  const basin=fade(166,86,Math.hypot(u,v));
  const apron=fade(72,20,Math.hypot(u-64,v-82));
  const rim=fade(72,121,Math.abs(u+6*Math.sin(v*.075)));
  let y=mix(h,119+rim*26+rough*2.1+4*Math.cos(.074*u-.031*v),Math.max(basin,apron));
  y=mix(y,174+rough*3.2+7*Math.cos(u*.12+v*.07),ridge);
  y=mix(y,184+rough*4+10*Math.sin(v*.12-u*.09),crest);
  const d=shore(u,v)+rough*1.5;
  const beach=lake.y-6+12*fade(-6,5,d)+rough*1.1;
  y=mix(y,beach,fade(23,-1,d));
  y=mix(y,clearing.y,fade(29,16,Math.hypot(x-clearing.x,z-clearing.z)));
  y=mix(y,course,fade(9,2.35,verge));
  y=mix(y,floor,fade(10,2.5,edge));
  // Bridge foundations meet the rock at both ends. Keep the central channel
  // below the ice even where road earthworks reach into the gorge.
  const abutment=fade(12,4,Math.abs(v))*fade(39,31,Math.abs(u));
  y=mix(y,mix(96,bridge.y,fade(20,28,Math.abs(u))),abutment);
  return mix(h,y,weight);
}
export function reserved(x,z,margin=0){
  if(!insideFrost(x,z))return false;
  if(shore(x-cx,z-cz)<3+margin || Math.abs(x-cx)<31+margin && Math.abs(z-cz)<4+margin)return true;
  if(Math.hypot(x-clearing.x,z-clearing.z)<16+margin)return true;
  const {edge,verge}=survey(x,z);
  return edge<margin+.6 || verge<margin+.3;
}
export function deck(x,z){
  return x>=bridge.start && x<=bridge.end && Math.abs(z-cz)<=2.5?bridge.y:null;
}
export function blocked(x,z){
  if(!insideFrost(x,z))return false;
  if(deck(x,z)!==null)return Math.abs(z-cz)>1.72;
  if(shore(x-cx,z-cz)<1)return true;
  for(const p of pads) {
    const u=x-p.x,v=z-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);
    if(p.model==='gate' && Math.abs(u)<3.2*p.scale)continue;
    if(p.model==='ruin' && Math.abs(u*c-v*s)<3*p.scale)continue;
    if(Math.abs(u*c-v*s)<p.rx*p.scale+.24 && Math.abs(u*s+v*c)<p.rz*p.scale+.24)return true;
  }
  return false;
}
export function rooftop(x,z){
  if(!insideFrost(x,z))return -Infinity;
  let y=-Infinity;
  for(const p of parts)if(Math.abs(x-p.x)<p.rx*1.2+8 && Math.abs(z-p.z)<p.rz*1.2+8)
    y=Math.max(y,p.y+p.height);
  return y;
}
export function standDensity(x,z,h){
  const valley=fade(88,49,Math.abs(x-cx))*fade(-53,0,z-cz);
  const belt=.86+.37*Math.sin(.061*x+.042*z)+.18*Math.cos(.09*z-.021*x);
  return alpine.nature*.01*fade(174,128,h)*(1-.68*valley)*belt;
}
