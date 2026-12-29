import {mix,smooth} from '../geology/noise.js';
import {randomAt} from '../atlas.js';
import {bell,grade,lane,terraces,relief,start,summit,within} from './grade.js';
import {footprints as local} from './footprints.js';
import {footprints as stone} from '../heritage/highcity/footprints.js';

const {abs,cos,sin,PI}=Math;
const east=PI/2;
export const fountain={s:16,z:-.87};
export const vineRows=[22,54,93,148,209];
export const cloister={s:502.5,z:61,span:6,count:5};
export const plots=[], fronts=[];
const roofCells=new Map();
function add(model,s,z,w,h,d,angle=0,y=relief(s,z)-.24,ivory=false,crown=0){
  const x=start-s;
  const plot={model,x,y,z,w,h,d,angle,ivory};
  plots.push(plot);
  const a=abs(cos(angle))*w/2+abs(sin(angle))*d/2+6;
  const b=abs(sin(angle))*w/2+abs(cos(angle))*d/2+6;
  for(let i=Math.floor((x-a)/16);i<=Math.floor((x+a)/16);i++)
    for(let j=Math.floor((z-b)/16);j<=Math.floor((z+b)/16);j++){
      const key=i+128*j;
      roofCells.set(key,Math.max(roofCells.get(key)??0,bell.y+y+h+crown+4));
    }
}
export function bellRoof(x,z){
  if(!within(x,z))return -Infinity;
  const key=Math.floor((x-bell.x)/16)+128*Math.floor((z-bell.z)/16);
  return roofCells.get(key)??-Infinity;
}

// The east apron and its runway stay at the atlas elevation. Narrow lots
// alternate with cross streets high enough to see over the valley roofs.
const homes=['gables','tavern','tudor','croft','guild','cottage','villa','manor'];
for(const side of [1,-1]){
  let s=-7;
  for(let i=0;s<239;i++){
    const k=i+(side===1?0:41),r=randomAt(k,9);
    const model=(side===1?['tudor','gables','tavern','gables','tudor']:['tavern','gables','tudor','tavern','guild'])[i]??
      homes[Math.floor(randomAt(k,33)*6)];
    const w=i<5?[10.8,9.5,10.5,9.2,9.8][i]:7.5+4*r;
    const h=(side===1?[12,14,12.6,13.7,13.35]:[13,15,16.3,14.6,13.7])[i]??
      (model==='gables'?14:model==='tudor'?10.7:11.5)+3.6*randomAt(k,19);
    const depth=8.7+randomAt(k,8)*2;
    const setback=4.87+randomAt(k,25)*.76+(side<0&&i===3?-.52:0);
    const mid=s+w/2;
    add(model,mid,side*(setback+depth/2),w,h,depth,side>0?PI:0,grade(mid)-.44);
    fronts.push({side,s:mid,w,h,edge:setback,model,i});
    s+=w+(i%5===4?5.2:.12);
  }
  for(let row=0;row<3;row++)for(let i=0;i<19;i++){
    const r=randomAt(i,side*32+row,237);
    if(r<.13)continue;
    const z=side*(27+row*17+r*3+row*3*sin(i*.7+side)),u=8+i*12+r*2;
    add(homes[Math.floor(r*8)],u,z,9+r*2,9+r*7,9+r*2,(side>0?PI:0)+.24*(r-.5)+(row===2&&i%4===1?east:0),grade(u)-.45);
  }
  for(const s of [34,83,129,185,219])add('stall',s,side*4.27,3.25,3.12,2.55,side>0?PI:0,grade(s)-.025);
}
add('cart',13,-2.98,1.78,2.25,4.9,east,.045);
add('carriage',26,-3.08,2.08,2.67,5.3,-east,.03);
add('cart',40,-3.51,1.87,2.17,4.71,-east);
add('cart',99,-3.39,1.88,2.18,4.68,-east);
add('sails',126,89,19,24,17,.72);
add('gate',247,0,28,21,13,east,grade(247)-.47,true);
add('bridge',298,0,47,21,16,0,28-21*.86034);
for(const side of [1,-1]){
  for(let i=0;i<5;i++){
    add('wall',246,side*(26+24*i),24.2,11,5,east,7.6);
    if(i%2===0)add('tower',246,side*(38+24*i),12,24,12,0,7.6);
  }
}
// Hillside borough on wide shelves to the left of the pilgrim road.
for(const {s,z,count,y} of terraces){
  if(s===330)continue;
  for(let i=0;i<count;i++){
    const v=z+(i-(count-1)/2)*14;
    const tower=i===1 && [344,368,388,409].includes(s);
    const rise=tower?(s===368?43:s===388?39:35):14+randomAt(s,i)*7;
    const angle=((i+s)%3?east:0)+.24*sin(i*23+s);
    const home=homes[Math.floor(randomAt(i,s,214)*6)];
    add(tower?'tower':home,s,v,tower?9:12.7,rise,tower?9:12,angle,y-.45);
  }
  add('wall',s-10,z,14*count+2,10,5,east,y-9.3);
}
add('minster',330,49,25,42,20,east,62.8);
add('gate',482,69,26,31,14,east,summit-.3,true);

// The choir stretches south of the nave, leaving the northern sky open.
function sanctuary(model,s,z,w,h,d,angle=east){
  add(model,s,z,w,h,d,angle,summit-.65,true);
}
sanctuary('duomo',524,0,61,78,66,east-.19);
add('spire',511,0,17,96,17,east,summit-.65,true,18);
sanctuary('minster',548,49,42,64,41);
// A continuous east wing above the forecourt, clear of the gate at z=69.
sanctuary('abbey',521,74,84,60,30);
sanctuary('transept',515,47,39,57,26,east-.09);
sanctuary('spire',544,45,12,79,12);
sanctuary('choir',540,83,61,74,54);
sanctuary('chateau',569,42,66,49,24);
for(const [s,z,h] of [[503,-25,55],[503,25,71],[508,99,65],[556,110,76],[565,-24,58]])
  sanctuary('tower',s,z,14,h,14);
for(const z of [-32,116])sanctuary('wall',534,z,94,17,6,0);
for(const [a,b] of [[-33,51],[84,117]])sanctuary('wall',486,(a+b)/2,b-a,13,6);
sanctuary('wall',582,42,151,18,6);

export function bellBlocks(block){
  for(const {model,x,z,w,d,angle,y} of plots){
    if(model==='bridge'){
      for(const side of [-1,1])block(x,z+side*d*.29,w*.41,.65);
      continue;
    }
    if(y>summit+1)continue;
    for(const [u,v,a,b] of local[model]??stone[model]){
      block(x+u*w*cos(angle)+v*d*sin(angle),z-u*w*sin(angle)+v*d*cos(angle),w*a,d*b,angle);
    }
  }
  for(const {side,s,w,i} of fronts){
    if(i>10)continue;
    if(side>0)block(start-s,3.55,w*(i%3===1?.36:i%3===2?.42:.265),.99,0,true);
    else block(start-s-2.78,-4.58,.95,.35,0,true);
  }
  const {s,z,span,count}=cloister;
  for(let i=0;i<=count;i++)block(start-s,z+i*span,.79,.79);
  block(start-506.55,z+span*count/2,.48,span*count/2);
  for(let s=316;s<480;s++){
    const z=lane(s),dz=lane(s+1)-z;
    for(const a of [-1,1])block(start-s-.5,z+dz*.5+a*3.42,.5*Math.hypot(1,dz),.24,Math.atan(dz));
  }
  block(start-fountain.s,fountain.z,1.04,1.04);
}

// The same poses are used for talk targets, server combat and rendering.
export function marketPose(t,i){
  const vendor=i>=10 && i%4===2;
  const fixed=i===1||i===2||i===3||vendor;
  const u=t*(i===1?.024:.047)+i*3.81;
  const s=i===1?10:i===2?10.2:i===3?21:vendor?[8,24,29,51,67,91][(i-10)/4]:
    i<10?14+3*i+7*sin(u):69+51*sin(u*.54);
  const side=i%2?1:-1;
  const track=side*(1.11+.38*sin(i*17));
  const z=i===1?-1.94:i===2?-2.83:i===3?2.02:vendor?1.97:side<0?mix(.87,track,smooth(19,24,s)):track;
  const yaw=fixed?(i===1?-east+.25:z>0?PI:0)+sin(t*.74+i)*.24:cos(i<10?u:u*.54)>0?-east:east;
  return {guard:i===1||i===7,px:start-s,pz:z,py:0,lift:grade(s)+.08,yaw,step:t*5.8+i,stride:fixed?0:1,vendor};
}
