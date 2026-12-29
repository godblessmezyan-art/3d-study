// Surveyed extensions of towns on the existing Saintlight road network.
// The gateway looks back along the connecting walk to the parent settlement.
// Positions are world metres, retained only while the underlying survey exists.
import {settlements} from '../../country/plan.js';
import {smooth,mix} from '../../geology/noise.js';

const survey=[
  // town X,Z / direction (quarter turns) / anchor building
  [324,3132,2,'palace'],[-2412,-2736,1,'citadel'],
  [-1332,2700,0,'manor'],[-2520,1692,3,'choir'],[2196,-1764,1,'palace'],
  [-468,-1620,1,'choir'],[-1584,-936,1,'manor'],
  [2448,3240,0,'mage'],[-72,-900,0,'villa'],[-3132,-3384,2,'tower'],
  [1296,-1872,1,'mage'],[1800,2088,2,'manor'],[-612,-3384,2,'tower'],
];
export const estates=[];
const bins=new Map();
const cell=(x,z)=>Math.floor(x/128)*128+Math.floor(z/128);
for(const [x,z,turn,model] of survey){
  const site=settlements.find(p=>p.x===x && p.z===z);
  if(!site)continue;
  const radius=site.type==='city'?94:site.type==='town'?82:64;
  const angle=turn*Math.PI/2,c=Math.round(Math.cos(angle)),s=Math.round(Math.sin(angle));
  const run=site.radius+radius+18;
  const p={site,model,radius,angle,c,s,x:x+run*c,z:z-run*s,y:site.y};
  estates.push(p);
  const r=radius+34;
  for(let i=Math.floor((p.x-r)/128);i<=Math.floor((p.x+r)/128);i++)
    for(let j=Math.floor((p.z-r)/128);j<=Math.floor((p.z+r)/128);j++)bins.set(i*128+j,p);
}
const near=(x,z)=>Math.abs(x)<3900&&Math.abs(z)<3900?bins.get(cell(x,z)):null;
export function estateGround(x,z,h){
  const p=near(x,z);
  if(!p)return h;
  const a=Math.abs(x-p.x),b=Math.abs(z-p.z),r=p.radius;
  const edge=Math.max(a,b,(a+b)*.62)-r;
  const approach=Math.max(Math.abs((x-p.x)*p.s+(z-p.z)*p.c)-5,
    (x-p.x)*p.c-(z-p.z)*p.s,-r-20-(x-p.x)*p.c+(z-p.z)*p.s);
  return mix(h,p.y,Math.max(smooth(22,0,edge),smooth(7,0,approach)));
}
export function estateLane(x,z){
  const p=near(x,z);
  if(!p)return 100;
  const u=(x-p.x)*p.c-(z-p.z)*p.s,v=(x-p.x)*p.s+(z-p.z)*p.c;
  const r=p.radius;
  return Math.min(Math.max(-r-18-u,u-12,Math.abs(v)-3.8),
    Math.max(Math.abs(u+6)-3,Math.abs(v)-r*.78),
    Math.max(Math.abs(Math.abs(v)-r*.46)-2.1,Math.abs(u)-r*.7));
}
export function layEstates(add){
  for(const {site,x,y,z,c,s,angle,radius:r,model} of estates){
    function lot(key,u,v,w,h,d,face=0){
      const sunk=key==='citadel'?h*.159:.38;
      const p=add(key,x+u*c+v*s,y-sunk,z+v*c-u*s,w,h,d,angle+face);
      p.estate=site.id;
    }
    const large=r>80,fortified=model==='choir'||r>86;
    const w=large?r*.7:26;
    lot(model,r*.46,0,w,model==='citadel'?94:large?62:36,large?r*.58:23,-Math.PI/2);
    if(fortified){
      lot('gate',-r+8,0,32,22,14,-Math.PI/2);
      for(const side of [-1,1]){
        const len=r*.66-15;
        lot('wall',-r+8,side*(16+len/2),len,9,4,Math.PI/2);
        lot('tower',-r+8,side*(16+len),10,28,10);
      }
    }
    for(const side of [-1,1]){
      const n=large?6:4;
      for(let k=0;k<n;k++){
        const u=-r*.64+k*(r*1.28/(n-1));
        if(Math.abs(u+6)<11)continue;
        const rand=(salt)=>Math.abs(Math.sin((x+salt)*.26+side*k*4.31+z));
        const key=rand(2)>.86?'villa':rand(7)>.64?'croft':'guild';
        if(u<0)lot(key,u,side*14,13,12+rand(15)*9,12,side>0?Math.PI:0);
        if(k===n-1 && !large)continue;
        lot(k===n-1?'mage':key,u,side*(r*.46+10),13,15+rand(5)*13,13,side>0?Math.PI:0);
      }
    }
  }
}
