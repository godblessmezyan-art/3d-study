import {randomAt} from '../../atlas.js';
import {footprints} from './footprints.js';
import {home,levels,risers,bend,eastFace,streamZ,riverBank,boulevard,rings,viaduct} from './terraces.js';
import {layEstates} from './marches.js';
import {layPrecincts} from './palatine.js';

const {abs,sin,cos,hypot,PI}=Math;
const buildings=[],cells=new Map();
export const bridges=[];
export const spans=[];
const cell=(i,j)=>i*512+j;
function place(model,u,y,v,w,h,d,angle,tint=0xffffff){
  const x=home.x+u,z=home.z+v,c=cos(angle),s=sin(angle);
  const p={model,x,y,z,w,h,d,angle,c,s,tint};
  buildings.push(p);
  const dx=(abs(c)*w+abs(s)*d)/2+13,dz=(abs(c)*d+abs(s)*w)/2+13;
  for(let i=Math.floor((x-dx)/32);i<=Math.floor((x+dx)/32);i++){
    for(let j=Math.floor((z-dz)/32);j<=Math.floor((z+dz)/32);j++){
      const k=cell(i,j);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(p);
    }
  }
  return p;
}
// s runs uphill. Use the same tangent for terrace houses, walls and proxies.
function shelf(model,s,v,y,w,h,d,turn=0,tint){
  return place(model,bend(v)-s,y,v,w,h,d,eastFace(v)+turn,tint);
}
const focal=[
  // model, contour, lateral offset, tier, frontage, height, depth, yaw
  ['citadel',928,0,4,201,389,120,-.065],
  ['duomo',767,0,3,106,184,53,0],
  ['senate',643,370,2,120,106,74,0],
  ['transept',774,-329,3,91,151,75,.08],
  ['abbey',923,370,4,153,135,101,.025],
  ['chateau',922,-411,4,138,157,84,-.08],
  ['manor',641,-95,2,60,47,51,0],
  ['manor',640,95,2,60,47,51,0],
  ['sanctum',509,457,1,67,93,65,-.2],
  ['village',511,-509,1,71,32,59,.12],
];
for(const sign of [-1,1]){
  focal.push(['spire',885,sign*121,4,26,228,24,0],
    ['basilica',928,sign*259,4,69,179,74,sign*.11],
    [sign>0?'minster':'choir',773,sign*443,3,71,126,67,-.05],
    ['mage',764,sign*99,3,29,104,29,0],
    ['spire',633,sign*222,2,22,100,22,0],
    ['tower',492,sign*112,1,26,77,26,0]);
}
for(const [model,s,v,t,w,h,d,turn] of focal){
  const sink=model==='citadel'?h*.158:.45;
  shelf(model,s,v,levels[t]-sink,w,h,d,turn);
}
const outsideDen=(s,v,r)=>hypot(bend(v)-s+411,v+296)>94+r;
const finishes=[0xfff6ed,0xe6e8f7,0xffe2bf,0xfff8f0,0xf9d8bf,0xe6f5fc];
for(const [i,lip] of risers.entries()){
  const y=levels[i+1],lane=lip+67;
  if(i<2)shelf('gate',lip+51,0,y-.5,48,45,25);
  for(const sign of [-1,1]){
    const water=streamZ(lane)*sign;
    bridges.push(place('bridge',bend(water)-lane,y-21*.86034+.1,water,78,21,20,PI/2));
    const limit=[610,573,520,470][i]-(sign<0?16:0);
    // Ramparts stop at the streams. Build each bay from a single imported
    // curtain wall, cut to the chord between the actual tower footings.
    const face=lip+21;
    for(const [start,end] of [[40,140],[215,limit]]){
      const count=Math.round((end-start)/37);
      for(let k=0;k<=count;k++){
        const v=sign*(start+k*(end-start)/count);
        if(outsideDen(face,v,14)){
          const high=k===0 || k===count;
          const tall=high?48+i*5:24+15*randomAt(k,i,205);
          shelf(high&&k===0?'mage':'tower',face,v,y-(high?6:1),high?17:12,tall,high?17:12);
        }
        if(!k)continue;
        const prev=v-sign*(end-start)/count;
        const center=(v+prev)/2,dx=bend(v)-bend(prev);
        if(!outsideDen(face,center,22))continue;
        const len=hypot(v-prev,dx);
        place('wall',bend(prev)+dx/2-face,y-3,center,len+.5,13+i,7,eastFace(center));
      }
    }
    // Staggered frontages on both sides of the contour road. Leave the
    // imperial axis, the two watercourses and the precincts of the monuments open.
    const rows=i===3?[48,96,127]:[42,89,110];
    for(const [row,offset] of rows.entries()){
      const s=lip+offset;
      let v=32+randomAt(i,row,129)*12;
      for(let k=0;v<limit-13;k++){
        const rand=n=>randomAt(k+500*sign,10*i+row,538+n);
        const w=11+rand(0)*8;
        v+=w/2;
        const z=sign*v;
        v+=w/2+2+rand(1)*2;
        if(abs(abs(z)-176)<48 || !outsideDen(s,z,16) || abs(abs(z)-362)<13)continue;
        if(hypot(bend(z)-s+593,z-266)<32)continue; // 王都外卫
        if(focal.some(([,b,a,,width,,depth])=>abs(z-a)<width*.5+20 && abs(s-b)<depth*.64+18))continue;
        const n=rand(2),model=n<.095?'mage':n<.3?'guild':n<.43?'croft':n<.68?'manor':'villa';
        const height=model==='mage'?41+rand(3)*31:18+i*2+row*3+13*rand(3);
        shelf(model,s+(rand(4)-.5)*2,z,y-.42,w,height,13+rand(5)*3,
          (row===0?PI:0)+(rand(6)-.5)*.14,finishes[Math.floor(rand(7)*finishes.length)]);
      }
    }
  }
}
// Extend the old gates out into the reclaimed lowlands. Two staggered
// frontages between each pair of boulevards share a rear garden strip.
const courts=[
  ['palace',493,1.765,75,47,43],
  ['palace',551,4.588,76,52,41],
  ['manor',435,2.079,47,34,39],
  ['choir',609,1.452,62,77,43],
  ['village',493,4.179,54,24,43],
  ['manor',435,4.868,48,33,38],
];
for(const [model,r,a,w,h,d] of courts){
  const p=place(model,r*cos(a),home.y-.35,r*sin(a),w,h,d,-PI/2-a);
  p.plain=true;
}
for(const [i,ring] of rings.slice(0,-1).entries()){
  for(const side of [-1,1]){
    const r=ring+(side===1?43:15);
    for(let a=1.215,j=0;a<5.11;j++){
      const rand=n=>randomAt(107*j+side,i+110,150+n);
      const w=13+rand(0)*10;
      a+=(w/2+2)/r;
      const angle=a;
      a+=(w/2+1+rand(1)*4)/r;
      const u=r*cos(angle),v=r*sin(angle);
      if(u>132 || bend(v)-u>387 || boulevard(u,v)<w/2+6 || !outsideDen(bend(v)-u,v,19))continue;
      // Keep the valley highway clear between the bends at x=-387 and -283.
      if(Math.hypot(Math.max(0,abs(home.x+u+335)-52),home.z+v-366)<Math.hypot(w,18)/2+4)continue;
      if(courts.some(([,q,b,width])=>Math.abs(q-r)<41&&Math.abs(b-angle)*r<width/2+w/2+4))continue;
      const roll=rand(2);
      const model=roll<.055?'mage':roll<.26?'croft':roll<.5?'guild':roll<.77?'villa':'manor';
      const h=model==='mage'?39+rand(3)*22:14+rand(3)*16+(3-i)*1.4;
      const p=place(model,u,home.y-.31,v,w,h,14+rand(4)*4,side*PI/2-angle,
        finishes[Math.floor(rand(5)*finishes.length)]);
      p.plain=true;
    }
  }
}
// Port curtain and the two clock courts on the north shore. Keep the
// old village road and the eastern train approach unobstructed.
for(const sign of [-1,1]){
  const z=-470;
  const y=home.y-.32;
  for(let i=0;i<3;i++){
    place('wall',228,y,z+sign*(50+46*i),47,18,7,PI/2);
    place(i===2?'mage':'tower',228,y,z+sign*(73+46*i),17,i===2?80:47,16,PI/2);
  }
  place('spire',170,y,z+sign*36,26,91,24,PI/2);
  for(let i=0;i<5;i++){
    const v=z+sign*(66+i*21);
    place(i%2?'villa':'manor',171,y,v,18,32+randomAt(i,sign,35)*17,21,PI/2);
    place(i%2?'guild':'croft',210,y,v-3,17,25+randomAt(i,sign,25)*9,13,-PI/2);
  }
}
place('gate',228,home.y-.4,-470,55,62,26,PI/2);
// Five contiguous arch bays over the southern ravine, from the senate
// gate to the upper terrace. The deck spans 80.6% of each GLB's bounds.
const {start,finish,v:crossing,y:deck,count}=viaduct;
const span=(finish-start)/count;
for(let i=0;i<count;i++){
  const h=[106,88,68,64,42][i];
  spans.push(place('bridge',start+(i+.5)*span,deck-h*.86034,crossing,span/.805,h,26,0));
}
// Tethered traffic over the western quays, clear of the eastern runway.
for(const [u,v,y,w] of [[-333,291,81,25],[-490,-124,135,19],[-635,419,149,28],[-814,-290,222,16]])
  place('aerostat',u,y,v,w,w*1.48,w,.7+v);
layPrecincts(place);
layEstates((model,x,y,z,...dims)=>place(model,x-home.x,y,z-home.z,...dims));
export const highCity=buildings;
function nearby(x,z){
  if(abs(x)>3900||abs(z)>3900)return;
  return cells.get(cell(Math.floor(x/32),Math.floor(z/32)));
}
function local(p,x,z){
  const dx=x-p.x,dz=z-p.z;
  return [dx*p.c-dz*p.s,dx*p.s+dz*p.c];
}
export function highBlocked(x,z,margin=0){
  if(riverBank(x,z)<margin+3 && highDeck(x,z)===null)return true;
  return nearby(x,z)?.some(p=>{
    const [a,b]=local(p,x,z);
    if(p.model==='bridge')return abs(a)<p.w*.41+margin && abs(abs(b)-p.d*.29)<1.04+margin;
    return footprints[p.model].some(([u,v,w,d])=>abs(a-p.w*u)<p.w*w+.24+margin && abs(b-p.d*v)<p.d*d+.24+margin);
  })??false;
}
export function highRoof(x,z){
  let roof=-Infinity;
  const plots=nearby(x,z);
  if(plots)for(const p of plots){
    const [a,b]=local(p,x,z);
    if(abs(a)<p.w*.5+10 && abs(b)<p.d*.5+10)roof=Math.max(roof,p.y+p.h+4);
  }
  return roof;
}
export function highDeck(x,z){
  if(Math.abs(z-home.z-crossing)<7 && x-home.x>=start && x-home.x<=finish)return deck;
  if(abs(x-home.x+680)>350 || abs(z-home.z)>225)return null;
  for(const p of bridges){
    if(abs(x-p.x)<=p.d*.27 && abs(z-p.z)<=p.w*.41)return p.y+p.h*.86034;
  }
  return null;
}
