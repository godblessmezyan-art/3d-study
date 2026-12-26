import {roads,structures,settlements,bridges,fields,mills,point,randomAt} from './plan.js';
import {fade} from '../survey.js';
import {WORLD_CONFIG} from '../world-config.js';
import {grade,terraceDeck,drains} from './terraces.js';
import {yards} from './yards.js';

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
const terraces=new Set();
export const terraceTile=(i,j)=>Math.abs(i)<46&&Math.abs(j)<44&&terraces.has(i*1024+j);
for(const p of settlements){
  index('pad',p,p.x,p.z,p.radius+30,p.radius+30,true);
  if(!p.terrace)continue;
  for(let i=Math.floor((p.x-p.radius)/size);i<=Math.floor((p.x+p.radius)/size);i++)
    for(let j=Math.floor((p.z-p.radius)/size);j<=Math.floor((p.z+p.radius)/size);j++)
      terraces.add(i*1024+j);
}
for(const p of [...structures,...mills])if(p.model!=='span'){
  const r=Math.hypot(p.rx,p.rz)*p.scale+9;
  index('lots',{...p,c:Math.cos(p.angle),s:Math.sin(p.angle)},p.x,p.z,r,r);
}
for(const p of settlements)if(p.terrace){
  for(const {u,v,w,d,h,angle} of yards[p.terrace]){
    const [x,z,y]=point(p,u,v),r=Math.max(w,d)/2+3;
    index('lots',{x,z,y:terraceDeck(p,x,z)??y,rx:w/2,rz:d/2,scale:1,height:h,
      c:Math.cos(angle),s:Math.sin(angle)},x,z,r,r);
  }
}
for(const b of bridges){
  const dx=b.ux*b.length/2,dz=b.uz*b.length/2;
  index('spans',b,b.x+dx,b.z+dz,Math.abs(dx)+12,Math.abs(dz)+12,true);
}
for(const {points,width,kind} of roads)if(kind!=='bridge'){
  for(let i=1;i<points.length;i++){
    const [x,z,y]=points[i-1],[u,v,h]=points[i];
    const dx=u-x,dz=v-z;
    index('ways',{x,z,y,dx,dz,dy:h-y,length2:dx*dx+dz*dz,width,street:kind==='street'},
      x+dx/2,z+dz/2,Math.abs(dx)/2+13,Math.abs(dz)/2+13);
  }
}
function lane(b,x,z,height) {
  // Width controls the road paint, but the nearest centreline controls the
  // grade. Otherwise a wide trunk cuts a step into a narrower branch.
  let best=100,course=0,nearest=Infinity;
  for(const r of b.ways){
    // The stepped streets already follow the benches. Only grade the
    // through roads here, but include every path in the surface paint.
    if(height!==undefined&&b.pad?.terrace&&r.street)continue;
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
  if(b.pad?.terrace)h=grade(b.pad,x,z,h);
  else if(b.pad)h+=(b.pad.y-h)*fade(24,0,edge(b.pad,x,z));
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
  if(b?.pad?.terrace)return terraceDeck(b.pad,x,z);
  if(b)for(const span of b.spans){
    const u=along(span,x,z);
    if(u>=0&&u<=span.length&&across(span,x,z)<=2.5)return span.y;
  }
  return null;
}
export function reserved(x,z,margin=0,grass=false){
  const b=near(x,z);
  if(!b)return false;
  if(b.pad?.terrace&&(terraceDeck(b.pad,x,z)!==null||
    b.lots.some(t=>t.willow&&hits(t,x,z,margin))))return true;
  if(b.pad && edge(b.pad,x,z)<margin){
    const p=b.pad;
    if(!grass||!p.terrace)return true;
    // Let grass return to the banks. Protect the plaza, chapel court,
    // train clearance and every building and crop footprint.
    const u=Math.abs(x-p.x),v=Math.abs(z-p.z);
    if(p.terrace==='maple'&&Math.abs(p.x-x+35)<7&&Math.abs(p.z-z+32)<7)return true;
    if(p.terrace==='hill'&&drains.some(d=>x-p.x>d.a-1&&x-p.x<d.b+1&&Math.abs(z-p.z-d.v)<.82))return true;
    if(u<11&&(v<11||v>p.radius-36)||b.lots.some(t=>hits(t,x,z,1))||
      terracePlots.get(p).some(t=>hits(t,x,z,1.1)))return true;
  }
  if(lane(b,x,z)<margin)return true;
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
    if(b.pad?.terrace){
      const floor=terraceDeck(b.pad,x,z);
      if(floor!==null)top=floor+1.25;
    }
    for(const p of b.lots)if(hits(p,x,z,1.5))top=Math.max(top,p.y+p.height*p.scale);
    for(const s of b.spans)if(across(s,x,z)<8&&along(s,x,z)>=-5&&along(s,x,z)<=s.length+5)
      top=Math.max(top,s.y+5);
  }
  return top;
}

// Street trees belong to the same terrain tile as their trunk. Keep sight
// lines along streets and reserve the whole train footprint before planting.
const gardens=new Map(),terracePlots=new Map(),terraceTrees=[];
// The terrain and flight clearance must share the interpolated trunk base,
// including at the transition from a level bench to the original relief.
export function settleTrees(ground){
  for(const t of terraceTrees)t.y=ground(t.x,t.z);
}
export const treesForTile=(i,j)=>gardens.get(i+','+j)??[];
function plant(p,x,z,y,height,willow=false){
  const key=Math.floor(x/size)+','+Math.floor(z/size);
  const tree={x,z,y,rx:.34,rz:.34,c:1,s:0,scale:1,height};
  if(p.terrace){
    tree.terraced=true;
    if(willow)tree.willow=true;
    terraceTrees.push(tree);
  }
  if(!gardens.has(key))gardens.set(key,[]);
  gardens.get(key).push(tree);
  index('lots',tree,x,z,6,6);
}
for(const p of settlements){
  const plots=fields.filter(f=>f.owner===p.id).map(f=>({...f,c:Math.cos(f.angle),s:Math.sin(f.angle),scale:1}));
  if(p.terrace)terracePlots.set(p,plots);
  if(p.terrace==='maple'){
    for(const [u,v,h] of [[-80,35,8.6],[-78,59,10.2],[-82,64,6.9]])
      plant(p,...point(p,u,v),h,true);
  }
  if(p.terrace==='hill'){
    for(const [u,v,h] of [[44,6,7.8],[45,13,6.4],[42,16,5.6],[-9,-13,6.2]])
      plant(p,...point(p,u,v),h);
  }
  for(let u=5-p.radius;u<p.radius-3;u+=7)for(let v=5-p.radius;v<p.radius-3;v+=7){
    const a=u+randomAt(p.x+u,p.z+v,413)*3-1.5,b=v+randomAt(p.x+u,p.z+v,414)*3-1.5;
    if(Math.abs(a)<11 && b>p.radius-32)continue;
    if(p.terrace==='hill'&&drains.some(d=>Math.abs(b-d.v)<1.8&&a>=d.a-1&&a<=d.b+1))continue;
    const [x,z,y]=point(p,a,b),n=randomAt(x,z,415),bin=near(x,z);
    const grove=p.terrace==='maple'&&(Math.abs(b)>49||Math.abs(Math.abs(b)-20)<5);
    if(n<(grove?.13:.52)||lane(bin,x,z)<2.85||bin.lots.some(t=>hits(t,x,z,3))||
      plots.some(t=>hits(t,x,z,1.6)))continue;
    plant(p,x,z,y,6+randomAt(x,z,416)*(grove?10:5));
  }
}
