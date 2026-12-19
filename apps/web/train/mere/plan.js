import {randomAt,site} from '../atlas.js';
import {biomes} from './profiles.js';

export const district=site(0,0).id+'/silvermere';
export const inside=(x,z)=>x>=-40 && x<=350 && z>=-294 && z<=42;
export const bridge={start:26,end:98,z:-104,y:3.6,span:12,width:5};
export const jetty={x:81.5,z:-194,y:1.65,halfLength:6.5,halfWidth:1.5};
export const clearing={x:206,z:-98,y:27};
export const overlook={x:-45,z:-2,y:68,yaw:Math.atan2(-45-clearing.x,-2-clearing.z)};
const blend=(a,b,f)=>a+(b-a)*f;
const clamp=t=>Math.max(0,Math.min(1,t));
export function fade(a,b,x) {
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}

// One variant per cluster, selected independently of camera, LOD and load order.
// The survey fixes hydraulic and road anchors. Only dry lots can change size.
export class LandmarkCluster {
  constructor(key,profile,x,z,variant=randomAt(x,z,837)>.5?1:0) {
    this.id=district+'/'+key;
    this.profile=profile;
    this.x=x; this.z=z; this.variant=variant;
    this.parts=[];
  }
  lot(key,model,dx,dz,y,rx,rz,height,angle=0,scale=1) {
    const x=this.x+dx,z=this.z+dz;
    const [min,max]=this.profile.height;
    if(y<min || y>max || !inside(x,z)) throw Error('Invalid lot '+key);
    this.parts.push({id:this.id+'/'+key,model,x,z,y,rx,rz,height,angle,scale,
      finish:this.variant,style:this.profile.style});
    return this;
  }
}
export function layout(variant) {
  const island=new LandmarkCluster('rotunda',biomes.lake,6,-104,variant);
  island.lot('pavilion','pavilion',0,0,3.6,9,9,24,0,island.variant?1:.94);
  const {start,end,span,width,y}=bridge;
  for(let i=0;i<(end-start)/span;i++)
    island.lot('arch-'+i,'span',start+(i+.5)*span-island.x,bridge.z-island.z,y,span/2,width/2,4);
  const estate=new LandmarkCluster('manor',biomes.lake,118,-178,variant);
  estate.lot('hall','manor',0,0,9,17,10.4,30,-Math.PI/2,estate.variant?1:.94)
    .lot('boathouse','croft',-22,-17,3.3,5,4,9,-.22,.82);
  const mill=new LandmarkCluster('race',biomes.lake,136,-55,variant);
  mill.lot('mill','mill',0,0,6,8.1,5.2,16)
    .lot('wheel','wheel',0,7.25,8.2,4.1,1.1,4)
    .lot('store','croft',mill.variant?21:19,-6,10,5,4,9,.18,.85);
  const hamlet=new LandmarkCluster('hamlet',biomes.rural,152,-105,variant);
  const lots=[[-23,-14,12,.2],[-18,13,13,3.45],[0,-21,17,.38],[5,8,17,2.9],
    [22,-16,20,-.35],[24,17,20,3.6],[-8,26,12.6,-.15],[-6,-39,15,.69]];
  const [min,max]=hamlet.profile.settlement;
  const count=Math.min(lots.length,max,min+Math.round(hamlet.profile.civilization/15)+hamlet.variant);
  for(let i=0;i<count;i++) {
    const [x,z,h,a]=lots[i],big=i!==6 && (i+hamlet.variant)%3===1;
    const shop=i===(hamlet.variant?2:3)||i===6;
    hamlet.lot('plot-'+i,shop?'baker':big?'guilder':'croft',x,z,h,big?7:6,big?6:5,big?15:13,a,.86+randomAt(x,z,12)*.22);
  }
  const inn=new LandmarkCluster('pass',biomes.hills,205,-154,variant);
  inn.lot('inn','inn',0,0,34,11,7,19,-.18,inn.variant?1:.92)
    .lot('stable','stable',inn.variant?23:22,4,35,7,4.8,10,-.54);
  const peak=new LandmarkCluster('eyrie',biomes.hills,268,-208,variant);
  peak.lot('belvedere','eyrie',0,0,83,7,7,19,Math.PI/8,peak.variant?.95:.86);
  return [island,estate,mill,hamlet,inn,peak];
}
export const clusters=layout();
export const parts=clusters.flatMap(c=>c.parts);
const pads=parts.filter(p=>!['span','wheel'].includes(p.model));
// Only the surveyed district opts into the new biome scheme. Lake, farm
// and upland meet at the mill leat, the last houses and the pass.
export function ecology(x,z,h) {
  if(!inside(x,z)) return null;
  if(h>biomes.lake.height[1] || x>190 || z<-204) return biomes.hills;
  if(x<117 || h<biomes.rural.height[0] || Math.abs(z-stream(x).z)<18) return biomes.lake;
  return biomes.rural;
}
export const routes=[
  [[6,-104,3.6],[26,-104,3.6]], // the bridge itself is open underneath
  [[98,-104,3.6],[111,-102,6],[124,-104,10],[143,-110,15],[161,-111,18],[183,-103,22],[201,-113,26],[190,-131,30],[203,-142,34],[227,-139,35]],
  [[111,-102,6],[115,-125,9],[104,-145,8],[99,-165,8],[99,-178,8],[96,-190,3.4]],
  [[99,-178,8],[108,-178,9]],
  [[96,-190,3.4],[91,-189,3.1],[88,-194,1.65]],
  [[111,-102,6],[113,-87,8],[123,-73,9],[136,-64,6.7],[136,-60,6]],
  [[157,-90,17],[161,-79,14],[158,-68,11],[147,-65,8.6],[136,-64,6.7]],
  [[143,-110,15],[140,-132,14],[129,-143,12],[104,-145,8]],
  [[201,-113,26],[221,-113,30],[244,-127,36],[254,-149,43],[242,-168,49],[215,-183,54],
   [210,-200,60],[229,-219,66],[249,-236,73],[278,-236,78],[283,-218,81],[268,-208,83]],
  [[203,-142,34],[204,-148,34]],
  [[161,-111,18],[164,-104,17]],
  [[124,-104,10],[128,-113,12]],[[124,-104,10],[133,-98,13]],
  [[143,-110,15],[151,-120,17]],[[161,-111,18],[172,-115,20]],
  [[183,-103,22],[175,-94,20]],[[161,-79,14],[150,-78,12.6]],
  [[140,-132,14],[144,-139,15]],[[227,-139,35],[228,-146,35]]
];
// Catmull-Rom survey line, indexed once in 16 m bins in each worker.
const grid=new Map();
const bin=(x,z)=>Math.floor(x/16)*128+Math.floor(z/16);
function index(item,x0,z0,x1,z1) {
  for(let i=Math.floor(x0/16);i<=Math.floor(x1/16);i++)
    for(let j=Math.floor(z0/16);j<=Math.floor(z1/16);j++) {
      const k=i*128+j;
      if(!grid.has(k)) grid.set(k,[]);
      grid.get(k).push(item);
    }
}
for(const p of pads) {
  const {x,z,rx,rz,angle}=p, r=Math.hypot(rx,rz)+12;
  index({...p,c:Math.cos(angle),s:Math.sin(angle)},x-r,z-r,x+r,z+r);
}
for(const path of routes) for(let i=1;i<path.length;i++) {
  const a=path[i-2]||path[i-1],b=path[i-1],c=path[i],d=path[i+1]||c;
  let [x,z,y]=b;
  for(let j=1;j<=6;j++) {
    const t=j/6;
    const [u,v,h]=b.map((k,l)=>k+.5*t*(c[l]-a[l]+t*(2*a[l]-5*k+4*c[l]-d[l]+t*(3*(k-c[l])+d[l]-a[l]))));
    const roads=ecology(x,z,y).roads;
    const width=path.length<=3?1.6:roads==='switchbacks'?1.85:roads==='causeway'?2.25:2.1;
    index({x,z,y,dx:u-x,dz:v-z,dy:h-y,len:(u-x)**2+(v-z)**2,width},
      Math.min(x,u)-9,Math.min(z,v)-9,Math.max(x,u)+9,Math.max(z,v)+9);
    x=u;z=v;y=h;
  }
}
export function survey(x,z) {
  let verge=100,course=0,edge=100,floor=0,weight=0;
  const nearby=grid.get(bin(x,z));
  if(nearby) for(const p of nearby) {
    const u=x-p.x,v=z-p.z;
    if(p.model) {
      const h=Math.max(Math.abs(u*p.c-v*p.s)-p.rx*p.scale,Math.abs(u*p.s+v*p.c)-p.rz*p.scale);
      edge=Math.min(edge,h);
      // Overlapping aprons share the earthwork. Avoid nearest-lot cliffs
      // between two buildings of different elevations.
      const w=fade(10,0,h)**2/(.04+Math.max(0,h-.9)**2);
      floor+=p.y*w;
      weight+=w;
    } else {
      const t=clamp((u*p.dx+v*p.dz)/p.len);
      const h=Math.sqrt((u-t*p.dx)**2+(v-t*p.dz)**2)-p.width;
      if(h<verge) { verge=h;course=p.y+p.dy*t; }
    }
  }
  return {verge,course,edge,floor:weight?floor/weight:0};
}
// The same cross-section drives the cut, the millrace mesh and plant exclusion.
export const drops=[176,206,238];
export function stream(x) {
  const sway=fade(145,172,x);
  const z=-44+Math.sin((x-136)*.066)*(1.3+6*sway)+3*Math.cos(x*.13)*sway;
  const width=5.6+2*fade(128,90,x)+2.6*sway+1.35*Math.sin(x*.14)+1.24*sway*Math.sin(x*.62);
  const y=-1.72+6.5*fade(90,128,x)+.037*Math.max(0,x-128)+
    17*fade(172,180,x)+25*fade(202,210,x)+28*fade(234,242,x);
  return {z,y,width};
}
export function shape(x,z,h,rough) {
  const {edge,verge,course,floor}=survey(x,z);
  if(x<58) {
    const d=Math.hypot(x-6,(z+104)*1.06)+rough*2.3+1.45*Math.sin(.4*z+.2*x);
    h=Math.max(h,blend(3.6+rough*.52,-12,fade(16,32,d)));
    if(x>12) h=blend(h,3.6,fade(8,3,Math.abs(z+104))*fade(32,26,x));
  } else {
    // A gentler alluvial shelf behind the shore. Retain low undulations
    // between homesteads and soften the earthworks under the hairpins.
    const shelf=fade(84,107,x)*fade(209,159,x)*fade(-216,-172,z)*fade(-45,-91,z);
    h=blend(h,7+(x-108)*.218+rough*2.7,.88*shelf);
    const peak=Math.hypot(x-268,(z+208)*1.1);
    h=blend(h,85-.43*peak+rough*4,fade(84,20,peak));
    if(x>=82 && x<=330) {
      const r=stream(x),d=Math.abs(z-r.z),wide=fade(142,186,x);
      const ledge=fade(53+rough*8,11,d)*fade(330,260,x)*wide;
      h=blend(h,r.y+4+Math.min(d,36)*.23+rough*6,ledge);
      const bank=fade(r.width+9,r.width-1,d)*fade(82,97,x)*fade(313,281,x);
      h=blend(h,r.y-1.4+3.5*fade(r.width-2,r.width+2,d)+rough*.5,bank);
    }
  }
  const d=Math.hypot(x-clearing.x,z-clearing.z);
  h=blend(h,clearing.y,fade(24,15,d));
  h=blend(h,course,fade(6.3,.3,verge));
  h=blend(h,floor,fade(9,1.1,edge)*fade(-1.1,1,verge+fade(2,0,edge)*2.8));
  // Scour basin on the east abutment. The last arch clears water at its crown.
  if(x>82 && x<96) h-=2.8*fade(82,91,x)*fade(96,92,x)*fade(10,3,Math.abs(z-bridge.z));
  // The mill has a retaining wall on the stream side. Recut the race after
  // benching the mill lot so its paddles meet water instead of buried soil.
  if(x>108 && x<163 && z>-51 && z<-32) {
    const r=stream(x);
    h=blend(h,r.y-1.84+rough*.23,fade(-50,-48,z)*fade(7,4,Math.abs(z-r.z))*fade(108,120,x)*fade(163,151,x));
  }
  if(x>256 && x<320 && z>-86 && z<0) {
    const r=stream(x);
    h=blend(h,r.y+4+rough,fade(270,285,x)*fade(314,290,x)*fade(38,16,Math.abs(z-r.z)));
  }
  if(x>81 && x<93 && Math.abs(z-jetty.z)<4)
    h=blend(h,jetty.y,fade(81,87,x)*fade(93,88,x)*fade(4,1.6,Math.abs(z-jetty.z)));
  return h;
}
export function reserved(x,z,margin=0) {
  if(!inside(x,z)) return false;
  if(margin>=1 && Math.hypot(x-clearing.x,z-clearing.z)<13+margin) return true;
  if(Math.abs(z-jetty.z)<jetty.halfWidth+margin && Math.abs(x-jetty.x)<jetty.halfLength+margin) return true;
  const {edge,verge}=survey(x,z);
  if(edge<margin || verge<margin || (x>22 && x<101 && Math.abs(z+104)<3+margin)) return true;
  const r=stream(x);
  return x>85 && x<290 && Math.abs(z-r.z)<r.width+margin;
}
// Sheltered alluvial terraces bloom in drifts. Steep rock and traffic remain bare.
export function garden(x,z) {
  if(!inside(x,z)) return 0;
  const island=fade(19,14,Math.hypot(x-6,z+104))*fade(8.1,9.2,Math.hypot(x-6,z+104));
  const terrace=fade(38,19,Math.hypot((x-107)*1.3,z+155));
  const bank=fade(46,18,Math.hypot(x-121,z+66));
  const meadow=fade(57,23,Math.hypot((x-154)*.72,z+8));
  const curve=.51+.23*Math.sin(.47*z+.14*x+1.86*Math.cos(.17*x))+.23*Math.cos(.31*x-.23*z);
  return Math.max(island,terrace,bank,meadow)*fade(.17,.72,curve);
}

export const orchard=[
  [-6,-110,10],[-7,-101,6],[11,-117,8],[16,-93,4.5],
  [102,-158,9],[101,-186,6],[112,-153,7],[104,-120,11],[97,-135,8],
  [106,-88,8],[111,-78,10],[130,-85,6],[147,-118,5],[162,-88,8],
  [184,-123,9],[186,-92,7],[194,-145,11],[233,-142,8],[214,-165,13]
];
export function blocked(x,z) {
  if(!inside(x,z)) return false;
  if(x>bridge.start && x<bridge.end && Math.abs(Math.abs(z-bridge.z)-2.32)<.47) return true;
  if(x>96 && x<281 && z>-72 && z<-16) {
    const r=stream(x);
    if(Math.abs(z-r.z)<r.width-1.85) return true;
  }
  for(const p of pads) {
    const u=x-p.x,v=z-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);
    if(p.model==='pavilion'||p.model==='eyrie'){
      const peak=p.model==='eyrie',n=peak?6:8,r=(peak?4.7:6.45)*p.scale;
      if(Math.abs(Math.hypot(u,v)-r)<1.1) {
        const a=Math.atan2(v,u)+p.angle;
        const bay=Math.round(a*n/(2*Math.PI)),local=a-bay*2*Math.PI/n;
        if(Math.abs(r*Math.cos(Math.PI/n)-Math.hypot(u,v)*Math.cos(local))<.62 &&
           (bay%2 || Math.abs(local)>Math.PI/n-.14)) return true;
      }
      continue;
    }
    if(Math.abs(u*c-v*s)<p.rx*p.scale+.23 && Math.abs(u*s+v*c)<p.rz*p.scale+.23) return true;
  }
  return Math.abs(x-136)<4.4 && Math.abs(z+47.75)<2;
}
export function deck(x,z) {
  if(!inside(x,z)) return null;
  if(x>=bridge.start && x<=bridge.end && Math.abs(z-bridge.z)<=bridge.width/2) return bridge.y;
  if(Math.abs(x-jetty.x)<=jetty.halfLength && Math.abs(z-jetty.z)<=jetty.halfWidth) return jetty.y;
  for(const p of pavilions) {
    const peak=p.model==='eyrie',n=peak?6:8;
    const u=x-p.x,v=z-p.z,a=Math.atan2(v,u)+p.angle;
    const r=Math.hypot(u,v)*Math.cos(a-Math.round(a*n/(2*Math.PI))*2*Math.PI/n)/Math.cos(Math.PI/n)/p.scale;
    const inset=(peak?6.2:7.95)-r;
    if(inset>=0) return p.y+p.scale*.15*(inset>=.9?3:inset>=.45?2:1);
  }
  return null;
}
const pavilions=pads.filter(p=>p.model==='pavilion'||p.model==='eyrie');
export function rooftop(x,z) {
  if(!inside(x,z)) return -Infinity;
  let y=-Infinity;
  for(const p of parts) if(Math.abs(x-p.x)<p.rx+p.rz+7 && Math.abs(z-p.z)<p.rx+p.rz+7)
    y=Math.max(y,p.y+p.height);
  return y;
}
