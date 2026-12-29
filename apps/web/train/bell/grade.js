import {site} from '../atlas.js';
import {mix,noise,smooth} from '../geology/noise.js';

export const bell=site(-2,0);
// Distance s from the flower market looking west, +z to the left.
export const start=136, summit=226;
export const vista={x:bell.x+start,z:bell.z,yaw:Math.PI/2,pitch:.16,fov:50};
export const bellDock={...bell.port,yaw:Math.PI/2,landed:true};
export const localS=x=>bell.x+start-x;
export const within=(x,z,extra=0)=>Math.abs(x-bell.x+174)<528+extra && Math.abs(z-bell.z)<330+extra;
export const reservedBell=(x,z,m)=>within(x,z,m)&&localS(x)>-40-m&&localS(x)<601+m&&Math.abs(z-bell.z)<(localS(x)>245?174:102)+m;

// The road follows the contour around the south shoulder. A level stone
// bridge carries the first rise across a tributary of the ravine.
export const lane=s=>92*smooth(319,411,s)-23*smooth(421,481,s);
export const grade=s=>s<48?0:s<248?(s-48)*.068:s<280?13.6+(s-248)*.45:
  s<316?28:s<480?28+(s-316)*(summit-28)/164:summit;
export const bridgeAt=(s,z)=>s>=280&&s<=316&&Math.abs(z)<4.7;
export function bellDeck(x,z){
  if(!within(x,z))return null;
  return bridgeAt(localS(x),z-bell.z)?bell.y+28.08:null;
}

export const terraces=[[265,48,5,24],[305,66,5,48],[348,-17,3,70],[344,89,4,81],
  [389,146,4,126],[432,146,3,155],[330,49,2,63],
  [364,78,2,98],[368,3,3,96],[326,22,1,54],[388,19,3,120],[409,46,3,143],[430,47,3,169],[412,114,1,161]].map(([s,z,count,y])=>({s,z,count,y}));

export function relief(s,z){
  const road=grade(s),v=Math.abs(z-lane(s));
  if(s<215)return road;
  const rough=noise(s,z,22,21)*10+noise(s,z,8,78)*4+noise(s,z,4,30)*1.6;
  const hills=smooth(236,426,s);
  const shoulder=smooth(10,96,z);
  const background=106+shoulder*54-16*smooth(-10,-110,z)+noise(s,z,72,91)*30;
  let h=mix(Math.min(road,13.6),background,hills)+rough*smooth(215,312,s);
  // Fractured limestone scarp. The narrow joint field runs down the
  // face, independent of the lower wooded slopes.
  const joints=6*Math.sin(z*.23)+3*Math.cos(z*.57)+2*Math.sin(z*1.21);
  const lip=459+Math.sin(z*.087)*5+Math.cos(z*.05)*4+joints*.72;
  const taper=40*smooth(484,426,s)*smooth(15,-36,z);
  const edge=Math.max(lip-s,s-600,Math.abs(z-46)-88+joints*.46+taper);
  const wall=smooth(49,-11,edge);
  h=mix(h,summit,wall);
  if(s>=480&&s<=585&&z>=-33&&z<=122)h=summit;
  const apron=smooth(252,380,s);
  h=mix(road,h,smooth(7,28+8*apron,v)*smooth(224,272,s));
  h-=20*smooth(280,296,s)*smooth(316,300,s)*smooth(54,18,Math.abs(z));
  // Blend the cuts between adjoining shelves. A higher shelf must never
  // raise the ground inside a lower house, regardless of iteration order.
  if(s>234&&s<461&&v>7){
    let weight=0, sum=0, influence=0;
    for(const p of terraces){
      const edge=Math.max(Math.abs(s-p.s)-8,Math.abs(z-p.z)-7*p.count);
      if(edge<=0)return mix(h,p.y,smooth(7,12,v));
      if(edge>=15)continue;
      const amount=smooth(15,0,edge),w=amount/(edge*edge);
      sum+=w*p.y;weight+=w;influence=Math.max(influence,amount);
    }
    if(weight)h=mix(h,sum/weight,influence*smooth(7,12,v));
  }
  return h;
}
export function bellGround(x,z,base){
  if(!within(x,z))return base;
  const s=localS(x),v=z-bell.z;
  const blend=smooth(-82,-35,s)*smooth(834,612,s)*smooth(330,164,Math.abs(v));
  return mix(base,bell.y+relief(s,v),blend);
}
