import {roads,structures,settlements,bridges,fields,mills,point,randomAt} from './plan.js';
import {fade} from '../survey.js';
import {WORLD_CONFIG} from '../world-config.js';

// Separate spatial indices keep the per-vertex path independent of the size
// of the kingdom. The range check also excludes distant repeating cultures.
const bins=new Map(),tiles=new Set(),size=WORLD_CONFIG.chunk.size;
const bin=(x,z)=>Math.floor(x/32)*1024+Math.floor(z/32);
function index(kind,item,x,z,rx,rz,detail=false){
  for(let i=Math.floor((x-rx)/32);i<=Math.floor((x+rx)/32);i++)
    for(let j=Math.floor((z-rz)/32);j<=Math.floor((z+rz)/32);j++){
      const k=i*1024+j;
      if(!bins.has(k))bins.set(k,{lots:[],ways:[],spans:[]});
      const b=bins.get(k);
      if(kind==='pad')b.pad=item;
      else b[kind].push(item);
      if(detail)tiles.add(Math.floor(i*32/size)*1024+Math.floor(j*32/size));
    }
}
const near=(x,z)=>Math.abs(x)<5700&&Math.abs(z)<5400?bins.get(bin(x,z)):undefined;
export const detailedTile=(i,j)=>Math.abs(i)<46&&Math.abs(j)<44&&tiles.has(i*1024+j);
for(const p of settlements)index('pad',p,p.x,p.z,p.radius+30,p.radius+30,true);
for(const p of [...structures,...mills])if(p.model!=='span'){
  const r=Math.hypot(p.rx,p.rz)*p.scale+9;
  index('lots',{...p,c:Math.cos(p.angle),s:Math.sin(p.angle)},p.x,p.z,r,r);
}
for(const b of bridges){
  const dx=b.ux*b.length/2,dz=b.uz*b.length/2;
  index('spans',b,b.x+dx,b.z+dz,Math.abs(dx)+12,Math.abs(dz)+12,true);
}
for(const {points,width,kind} of roads)if(kind!=='bridge'){
  for(let i=1;i<points.length;i++){
    const [x,z,y]=points[i-1],[u,v,h]=points[i];
    const dx=u-x,dz=v-z;
    index('ways',{x,z,y,dx,dz,dy:h-y,length2:dx*dx+dz*dz,width},
      x+dx/2,z+dz/2,Math.abs(dx)/2+13,Math.abs(dz)/2+13);
  }
}
function lane(b,x,z,height) {
  // Width controls the road paint, but the nearest centreline controls the
  // grade. Otherwise a wide trunk cuts a step into a narrower branch.
  let best=100,course=0,nearest=Infinity;
  for(const r of b.ways){
    const u=x-r.x,v=z-r.z,t=Math.max(0,Math.min(1,(u*r.dx+v*r.dz)/r.length2));
    const d=Math.sqrt((u-t*r.dx)**2+(v-t*r.dz)**2);
    best=Math.min(best,d-r.width);
    if(d<nearest){nearest=d;course=r.y+t*r.dy;}
  }
  return height===undefined?best:height+(course-height)*fade(8,-.1,best);
}
const edge=(p,x,z)=>Math.max(Math.abs(x-p.x),Math.abs(z-p.z))-p.radius;
const along=(b,x,z)=>(x-b.x)*b.ux+(z-b.z)*b.uz;
const across=(b,x,z)=>Math.abs((z-b.z)*b.ux-(x-b.x)*b.uz);
export function shape(x,z,h){
  const b=near(x,z);
  if(!b)return h;
  if(b.pad)h+=(b.pad.y-h)*fade(24,0,edge(b.pad,x,z));
  h=lane(b,x,z,h);
  for(const span of b.spans){
    const u=along(span,x,z),d=Math.min(u,span.length-u),v=across(span,x,z);
    if(d< -6 || v>=12)continue;
    const floor=d<=0?span.y:Math.min(h,span.y-Math.min(5,d*.83));
    // A road can turn along the bank at the end of a span. Feather the
    // abutment across a full grid step without pinching the uphill turn.
    const blend=d<=0?Math.min(1,(12-v)/Math.max(1,v*3.5)):fade(8,3,v);
    h+=(floor-h)*blend*fade(-6,0,d);
  }
  return h;
}
export function verge(x,z){
  const b=near(x,z);
  return b?lane(b,x,z):100;
}
export function deck(x,z){
  const b=near(x,z);
  if(b)for(const span of b.spans){
    const u=along(span,x,z);
    if(u>=0&&u<=span.length&&across(span,x,z)<=2.5)return span.y;
  }
  return null;
}
export function reserved(x,z,margin=0){
  const b=near(x,z);
  if(!b)return false;
  if(b.pad && edge(b.pad,x,z)<margin || lane(b,x,z)<margin)return true;
  return b.spans.some(s=>across(s,x,z)<3.2+margin &&
    along(s,x,z)>=-margin&&along(s,x,z)<=s.length+margin);
}
function hits(p,x,z,r){
  const u=x-p.x,v=z-p.z;
  return Math.abs(u*p.c-v*p.s)<p.rx*p.scale+r&&Math.abs(u*p.s+v*p.c)<p.rz*p.scale+r;
}
export function blocked(x,z,margin=0){
  const b=near(x,z);
  if(!b)return false;
  return b.lots.some(p=>hits(p,x,z,margin))||b.spans.some(s=>
    Math.abs(across(s,x,z)-2.35)<.53+margin&&along(s,x,z)>.5&&along(s,x,z)<s.length-.5);
}
export function rooftop(x,z){
  const b=near(x,z);
  let top=-Infinity;
  if(b){
    for(const p of b.lots)if(hits(p,x,z,1.5))top=Math.max(top,p.y+p.height*p.scale);
    for(const s of b.spans)if(across(s,x,z)<8&&along(s,x,z)>=-5&&along(s,x,z)<=s.length+5)
      top=Math.max(top,s.y+5);
  }
  return top;
}

// Street trees belong to the same terrain tile as their trunk. Keep sight
// lines along streets and reserve the whole train footprint before planting.
const gardens=new Map();
export const treesForTile=(i,j)=>gardens.get(i+','+j)??[];
for(const p of settlements){
  const plots=fields.filter(f=>f.owner===p.id).map(f=>({...f,c:Math.cos(f.angle),s:Math.sin(f.angle),scale:1}));
  for(let u=5-p.radius;u<p.radius-3;u+=7)for(let v=5-p.radius;v<p.radius-3;v+=7){
    const a=u+randomAt(p.x+u,p.z+v,413)*3-1.5,b=v+randomAt(p.x+u,p.z+v,414)*3-1.5;
    if(Math.abs(a)<11 && b>p.radius-32)continue;
    const [x,z]=point(p,a,b),n=randomAt(x,z,415),bin=near(x,z);
    if(n<.52||lane(bin,x,z)<2.85||bin.lots.some(t=>hits(t,x,z,3))||
      plots.some(t=>hits(t,x,z,1.6)))continue;
    const key=Math.floor(x/size)+','+Math.floor(z/size);
    const tree={x,z,y:p.y,rx:.34,rz:.34,c:1,s:0,scale:1,height:6+randomAt(x,z,416)*5};
    if(!gardens.has(key))gardens.set(key,[]);
    gardens.get(key).push(tree);
    index('lots',tree,x,z,6,6);
  }
}
