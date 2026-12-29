// Contour survey in metres relative to the landing field. The post road
// stays in the saddle between the palace court and the western precincts.
import {smooth,mix,noise} from '../../geology/noise.js';
import {capitals,randomAt} from '../../atlas.js';
import {roads,settlements} from '../../country/plan.js';

const {abs,max,min,hypot,cos,sin,PI}=Math;
// centre / half-extents / grade / landmark and its frontage, height and depth / yaw
const sites=[
  [-1500,-248,247,211,143,'chateau',287,327,207,-.01],
  [-1506,561,263,198,108,'senate',276,224,159,.055],
  [-880,776,275,121,48,'rotunda',146,184,142,.032],
  [-843,-734,201,101,58,'sanctum',129,172,121,-.048],
  [-294,-798,149,100,21,'minster',124,136,104,-.035],
  [-349,758,160,76,22,'court',111,80,109,.025],
  [-297,889,69,49,21,'clock',46,104,44,.015],
  [-1577,-887,215,217,74,'transept',185,181,157,.14],
  [-843,1168,226,186,48,'dome',136,152,109,-.12],
  [-1528,1089,273,234,77,'bailey',274,170,230,-.07],
  [-405,-1025,79,106,25,'dome',91,114,64,-.01],
  [-1522,-1383,216,157,42,'court',190,95,148,-.11],
  [-974,-1428,229,126,38,'senate',154,138,117,.05],
  [-144,-1418,91,83,19,'sanctum',116,89,85,-.07],
  [-222,1272,155,118,27,'chateau',125,128,90,.085],
  [-1020,1633,288,132,26,'bailey',185,128,149,.06],
];
export const precincts=sites.map(([x,z,a,b,y,key,w,h,d,angle])=>({
  x,z,a,b,y,key,w,h,d,angle,c:cos(angle),s:sin(angle)
}));
const cells=new Map();
const bin=(u,v)=>Math.floor(u/128)*128+Math.floor(v/128);
for(const p of precincts){
  const r=hypot(p.a,p.b)+103;
  for(let i=Math.floor((p.x-r)/128);i<=Math.floor((p.x+r)/128);i++)
    for(let j=Math.floor((p.z-r)/128);j<=Math.floor((p.z+r)/128);j++){
      const k=i*128+j;
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(p);
    }
}
const local=(p,u,v)=>[(u-p.x)*p.c-(v-p.z)*p.s,(v-p.z)*p.c+(u-p.x)*p.s];
const spacing=57;
export function precinctLane(u,v){
  const neighbours=cells.get(bin(u,v));
  if(!neighbours)return 100;
  let lane=100;
  for(const p of neighbours){
    const [x,z]=local(p,u,v),a=abs(x),b=abs(z);
    const boundary=max(a-p.a,b-p.b);
    if(boundary>38)continue;
    const promenade=abs(boundary+36)-4;
    const avenue=max(abs(z)-5,-x-p.a-3);
    const court=max(abs(x+p.a*.18)-p.d*.5-6,b-p.w*.5-6);
    const cross=abs((x+p.a+spacing/2-36+spacing)%spacing-spacing/2)-3.8;
    lane=min(lane,max(boundary-32,min(promenade,avenue,max(cross,-court))));
  }
  return lane;
}
// Grade passes before raising the outer ridge. The road surface itself is
// only a few metres wide, so cutting it into a finished peak leaves a slot.
// This 16 m field reserves a much wider valley around the surveyed routes.
const stride=192,passes=new Uint8Array(stride*288).fill(128);
function reservePass(x,z,radius){
  const s=(x-capitals[0].x)/16+164,t=(z-capitals[0].z)/16+144;
  const reach=8+radius/16;
  if(s< -reach || s>stride+reach || t< -reach || t>288+reach)return;
  for(let i=max(0,Math.floor(s-reach));i<=min(stride-1,s+reach);i++)
    for(let j=max(0,Math.floor(t-reach));j<=min(287,t+reach);j++){
      const k=i+stride*j;
      passes[k]=min(passes[k],max(0,Math.sqrt((s-i)**2+(t-j)**2)*16-radius));
    }
}
for(const p of settlements)reservePass(p.x,p.z,p.radius*1.4);
for(const {points} of roads)for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[a,b]=points[i],n=max(1,Math.ceil(hypot(a-x,b-z)/16));
  for(let j=0;j<=n;j++)reservePass(mix(x,a,j/n),mix(z,b,j/n),0);
}
function valleyWeight(u,v){
  const s=u/16+164,t=v/16+144,i=Math.floor(s),j=Math.floor(t),k=i+j*stride;
  const a=mix(passes[k],passes[k+1],s-i);
  const b=mix(passes[k+stride],passes[k+stride+1],s-i);
  return smooth(17,128,mix(a,b,t-j));
}
export function precinctGround(u,v,h){
  if(u>240 || u< -2580 || abs(v)>2220)return h;
  // A broken watershed beyond the outer precincts. No conical ridge
  // between the harbour, the river and the silhouette of the royal court.
  const back=u< -1760?-u+noise(u,v,312,659)*101:0;
  const lateral=abs(v)>1660?abs(v)+noise(u,v,330,124)*99:0;
  const crest=max(smooth(1870,2110,back)*smooth(2470,2190,back),
    smooth(1770,1930,lateral)*smooth(2110,1970,lateral)*smooth(160,-700,u));
  if(crest>0){
    const folds=1-abs(noise(u,v,182,380));
    const cracks=1-abs(noise(u,v,53,29));
    const pass=valleyWeight(u,v)*smooth(152,310,hypot(u+2125,v-1888));
    h+=crest*pass*(33+155*folds**3+68*cracks**3+23*noise(u,v,90,717));
  }
  const neighbours=cells.get(bin(u,v));
  if(!neighbours)return h;
  let weight=0,height=0,fall=0;
  for(const p of neighbours){
    const [x,z]=local(p,u,v);
    const dx=max(0,abs(x)-p.a),dz=max(0,abs(z)-p.b);
    const edge=hypot(dx,dz);
    if(!edge)return p.y;
    const f=smooth(92,0,edge);
    if(f>0){
      // Weight by distance to the nearest flat so the overlapping slopes
      // still meet each foundation without a step.
      const k=f/(edge*edge);
      fall=max(fall,f);
      weight+=k;
      height+=p.y*k;
    }
  }
  return weight?mix(h,height/weight,fall):h;
}

export function layPrecincts(place){
  const shades=[0xfff1db,0xe0ebff,0xffe3c1,0xf3faff,0xf9d1ae];
  for(const [id,p] of precincts.entries()){
    const {x,z,a,b,c,s,w,h,d,key,y,angle}=p;
    const add=(model,u,v,width,height,depth,yaw=PI/2,tint)=>{
      const lot=place(model,x+c*u+s*v,y-(model==='bailey'?1.7:.43),z+c*v-s*u,width,height,depth,yaw+angle,tint);
      lot.precinct=true;
      return lot;
    };
    const center=-a*.18;
    add(key,center,0,w,h,d).landmark=true;
    const grand=a>195;
    const keep=grand||key==='sanctum'||key==='minster';
    if(keep){
      const gateX=a-11;
      add('gate',gateX,0,grand?55:34,grand?51:32,grand?21:16);
      for(const side of [-1,1]){
        const opening=grand?27:17,span=b-opening-12;
        const count=Math.ceil(span/48);
        for(let k=1;k<=count;k++){
          const end=opening+k*span/count;
          add('wall',gateX,side*(end-span/count*.5),span/count+.6,grand?21:13,7);
          if(k%2===0||k===count)add('tower',gateX,side*end,grand?19:13,grand?65:38,grand?19:13);
        }
      }
    }
    // The high pinnacles are freestanding at the four corners of the
    // royal gardens. Slate roofs and pale lanterns frame the dome below.
    if(id<2)for(const sign of [-1,1]){
      add('spire',-a+38,sign*(b-43),38,id===0?355:230,39).landmark=true;
      add('clock',a-64,sign*(b-42),32,id===0?150:123,33).landmark=true;
    }
    // Street fronts facing alternating sides of the same lane. Leave
    // the processional road, corner towers and main forecourt open.
    for(let road=-a+36;road<=a-30;road+=spacing)for(const facing of [-1,1]){
      const u=road+facing*16;
      if(u>a-35 || abs(u)>a-17)continue;
      for(const side of [-1,1]){
        for(let j=0,v=18;v<b-19;j++){
          const rand=n=>randomAt(100*id+Math.round(road),j*31*side+facing,725+n);
          const width=15+rand(0)*9;
          const mid=v+width/2;
          v+=width+3+rand(2)*4;
          if(mid>b-14 || abs(mid-b+36)<width/2+5)continue;
          if(abs(u-center)<d/2+20 && mid<w/2+width/2+11)continue;
          if(u>center && mid<35 && grand)continue;
          if(id<2 && (u< -a+78 || u>a-102) && mid>b-85)continue;
          const r=rand(4);
          const model=r<.08?'clock':r<.28?'manor':r<.55?'guild':r<.8?'villa':'croft';
          const high=model==='clock'?42+rand(6)*32:(grand?24:17)+rand(7)*18;
          add(model,u,side*mid,width,high,16+rand(8)*3,-facing*PI/2,shades[Math.floor(rand(5)*5)]);
        }
      }
    }
  }
}
