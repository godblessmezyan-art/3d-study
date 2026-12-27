import data from './survey.json' with {type:'json'};
import {WORLD_ID,randomAt} from '../atlas.js';
import {chunkOf,stableEntityId} from '../world-config.js';
import {createSurvey,fade} from '../survey.js';
import {routes as lakeRoutes,bridge as lakeBridge} from '../mere/plan.js';

export const {town,village,post,bridge,ferry}=data;
export const district='0,0/jade';
export const clearing={x:post.x+42,z:post.z-6,y:post.y+1};
export const overlook={x:clearing.x,z:clearing.z,y:80,yaw:Math.PI};
export const settlements=[
  {...town,name:'翡翠溪贸易镇'}, {...village,name:'金穗村'}, {...post,name:'南岭驿站'},
];
export function identify(type,key,x,z) {
  return stableEntityId({regionId:district,chunkId:chunkOf(x,z).id,entityType:type,localOrdinal:key});
}
export const roads=[],structures=[],fields=[],buildings=[];
function road(key,points,kind='road',width=2.45) {
  const [x,z]=points[0];
  roads.push({key,id:identify(kind,key,x,z),kind,width,points});
}
for(const [key,points] of Object.entries(data.roads))
  road(key,points,'road',key==='highway'?3.15:key==='bank'?1.85:2.45);

// Reuse the actual junctions. The lake bridge is level all the way across.
// The road and ferry graph includes existing links, but only new roads cut terrain.
const lake=lakeRoutes[1],spur=lakeRoutes[5];
road('island',lakeRoutes[0],'existing');
road('causeway',Array.from({length:1+(lakeBridge.end-lakeBridge.start)/lakeBridge.span},
  (_,i)=>[lakeBridge.start+lakeBridge.span*i,lakeBridge.z,lakeBridge.y]),'existing');
road('lakeGate',lake.slice(0,2),'existing');
road('hamlet',lake.slice(1,6),'existing');
road('millLane',spur.slice(0,2),'existing');
road('mill',spur.slice(1,-1),'existing');

function asset(key,model,x,z,y,angle=0,scale=1) {
  const part={id:identify(model,key,x,z),model,x,z,y,angle,scale};
  structures.push(part);
  return part;
}
export const bridges=[];
function viaduct(key,start,end) {
  const [x,z,y]=start,dx=end[0]-x,dz=end[1]-z;
  const n=Math.hypot(dx,dz)/12;
  if(!Number.isInteger(n)) throw Error('Invalid span count');
  const angle=-Math.atan2(dz,dx);
  for(let i=0;i<n;i++) asset(key+i,'span',x+dx*(i+.5)/n,z+dz*(i+.5)/n,y,angle);
  bridges.push({x,z,y,dx,dz,length:n*12});
  road(key,Array.from({length:n+1},(_,i)=>[x+dx*i/n,z+dz*i/n,y]),'bridge',2.5);
}
viaduct('millBridge',data.roads.lake.at(-1),data.roads.meadow[0]);
viaduct('jadeBridge',data.roads.upstream.at(-1),data.roads.ramp[0]);
export const piers=[ferry.left+6.5,ferry.right-6.5].map((x,i)=>
  asset('dock'+i,'jetty',x,ferry.z,ferry.y));
export const terminals=piers.map((p,i)=>[p.x+(i?-5:5),p.z,p.y]);
road('townPier',[data.roads.quay.at(-1),terminals[0]],'pier',1.5);
road('eastPier',[data.roads.bank[0],terminals[1]],'pier',1.5);
road('ferry',terminals,'ferry',0);

// Front doors face local +Z in the existing Blender kit. Stable address keys
// retain their meaning when a different street or accessory is added.
const dimensions={inn:[11,7.3,20],guilder:[6.8,5.9,16],baker:[5.6,5.1,13],
  stable:[7.2,4.7,11],croft:[6.1,5.5,13],windmill:[4,4,22]};
function lot(site,key,model,dx,dz,y,side,scale=1) {
  const x=site.x+dx,z=site.z+dz,address=site.type+'/'+key;
  const [rx,rz,height]=dimensions[model];
  const angle=(side===1?0:Math.PI)+(randomAt(x,z,66)-.5)*.105;
  const p=asset(address,model,x,z,y,angle,scale);
  Object.assign(p,{owner:site.type,rx,rz,height,finish:randomAt(x,z,29)>.55});
  buildings.push(p);
  return p;
}
const townLevel=(u,v)=>town.y+Math.max(0,-u-10)*1.5/64-Math.max(0,u-8)*1.4/26+
  Math.max(0,-v-10)*.09+Math.max(0,v-12)*.075;
const farmLevel=(u,v)=>village.y+Math.min(0,u+20)/28+v*.032;
function lane(site,key,coords,level,width=1.85) {
  road(key,coords.map(([u,v])=>[site.x+u,site.z+v,level(u,v)]),'street',width);
}
function frontage(site,key,offsets,v,side,level,models) {
  for(const [i,u] of offsets.entries()) {
    const seed=randomAt(site.x+u,site.z+v,803);
    const model=models[i]??(seed<.36?'baker':seed<.76?'croft':'guilder');
    const dz=v-side*(model==='inn'?11.8:10.2+seed*1.2);
    const row=lot(site,key+i,model,u,dz,level(u,(v+dz)/2),side,.82+seed*.13);
    const end=dz+side*(row.rz*row.scale+.6);
    lane(site,key+i,[[u,v],[u,end]],level,1.35);
  }
}
lane(town,'market',[[-74,0],[-46,0],[-18,0],[0,0],[18,0],[34,0]],townLevel,3.2);
for(const side of [1,-1]) {
  const k=side>0?'north':'south';
  const v=-side*21;
  lane(town,k,[[0,0],[0,v]],townLevel,2.45);
  lane(town,k+'Row',[[-58,v],[-30,v],[0,v],[16,v]],townLevel);
  frontage(town,k+'Front',[-58,-42,-25,-11,14,27],0,side,townLevel,
    side>0?['stable','guilder','baker','guilder','guilder']:['croft','baker','guilder','croft','baker']);
  frontage(town,k+'Back',[-47,-26,-11,10],v,side,townLevel,
    side>0?['inn','guilder','croft','stable']:['stable','croft','guilder','baker']);
}
lane(village,'wheatLane',[[-48,0],[-24,0],[0,0],[24,0],[46,0]],farmLevel,2.45);
for(const side of [1,-1]) {
  const k=side>0?'upper':'lower';
  frontage(village,k,[-34,-18,12,29],0,side,farmLevel,['stable','croft',null,'croft']);
  lane(village,k+'Track',[[0,0],[0,side*24],[0,side*48]],farmLevel,1.6);
  for(const [i,u] of [-36,-14,15,37].entries()) {
    const x=village.x+u,z=village.z+side*(31+2*(i%2));
    fields.push({id:identify('field',k+i,x,z),model:'grain',x,z,y:farmLevel(u,z-village.z),
      angle:(randomAt(x,z,88)-.5)*.08,rx:9.7,rz:12,scale:1,crop:(i+(side===1?1:0))%4});
  }
}
// Retain the surveyed field pad and the road easement on its east side.
export const pasture=fields.find(f=>f.x===village.x-14 && f.z<village.z);
export function penPoint(u,v) {
  const c=Math.cos(pasture.angle),s=Math.sin(pasture.angle);
  return {x:pasture.x+u*c+v*s,z:pasture.z+v*c-u*s};
}
export function penFence(x,z,margin=0) {
  const dx=x-pasture.x,dz=z-pasture.z;
  if(Math.abs(dx)>11+margin || Math.abs(dz)>13+margin)return false;
  const c=Math.cos(pasture.angle),s=Math.sin(pasture.angle);
  const u=dx*c-dz*s,v=dz*c+dx*s,r=.29+margin;
  if(Math.abs(v)<=11+r && Math.abs(Math.abs(u)-9)<r && (u<0 || Math.abs(v)>1.55-r))return true;
  if(Math.abs(u)<=9+r && Math.abs(Math.abs(v)-11)<r)return true;
  return Math.abs(u+7.85)<.69+margin && Math.abs(v)<2.1+margin;
}
lot(village,'mill','windmill',46,-9,farmLevel(46,-9),1);
lane(village,'millYard',[[46,0],[46,-4]],farmLevel);
lot(post,'inn','inn',15,-11,post.y,1,.88);
lane(post,'postYard',[[0,0],[15,0],[15,-4]],()=>post.y,2);
// The west-facing coach steps open onto a footpath outside the landing skids.
const join=data.roads.west.find(([,z])=>z>=post.z+22);
road('stationPath',[[clearing.x-6,clearing.z-3,clearing.y],[clearing.x-9,clearing.z+6,clearing.y],
  [clearing.x-10,clearing.z+18,clearing.y-.15],join],'street',1.65);
for(const s of settlements) {
  s.id=identify('settlement',s.type,s.x,s.z);
  s.lots=buildings.filter(p=>p.owner===s.type);
}
export const stalls=[-1,1].flatMap(i=>[-1,1].map(j=>{
  const x=town.x+i*5,z=town.z+j*6;
  return {id:identify('stall',i+','+j,x,z),x,z};
}));
for(const [key,r] of Object.entries(data.roads)) {
  if(!['highway','upstream','meadow','bank'].includes(key)) continue;
  for(let i=3;i<r.length-2;i+=5) {
    const [x,z]=r[i],[u,v]=r[i+1],d=(i%2?1:-1)*(key==='highway'?3.9:3.25)/Math.hypot(u-x,v-z);
    const p=asset(key+i,'post',x+(z-v)*d,z+(u-x)*d,null);
    p.roadHeight=r[i][2];
  }
}
for(const [x,z] of [[-8,4],[-8,-4],[8,4],[8,-4],[-33,4],[-52,-4]])
  asset('plaza'+x+','+z,'post',town.x+x,town.z+z,null);

const pads=[...buildings,...fields,{...clearing,model:'landing',angle:0,scale:1,rx:11,rz:16}];
const paths=roads.filter(r=>r.kind==='road'||r.kind==='street').map(r=>Object.assign([...r.points],{halfWidth:r.width}));
export const survey=createSurvey(pads,paths,()=>({}));
export function inside(x,z) {
  return x>=-414 && x<=village.x+70 && z>=-100 && z<=town.z+60 && (z>280 || x>78);
}
const across=(b,x,z)=>[(x-b.x)*b.dx/b.length+(z-b.z)*b.dz/b.length,
  (z-b.z)*b.dx/b.length-(x-b.x)*b.dz/b.length];
export function deck(x,z) {
  if(!inside(x,z)) return null;
  for(const b of bridges) {
    const [u,v]=across(b,x,z);
    if(u>=0 && u<=b.length && Math.abs(v)<=2.5) return b.y;
  }
  for(const p of piers) if(Math.abs(x-p.x)<=6.5 && Math.abs(z-p.z)<=1.5) return p.y;
  return null;
}
export function shape(x,z,h) {
  if(!inside(x,z)) return h;
  const {edge,floor,verge,course}=survey(x,z);
  h+=(course-h)*fade(6,.15,verge);
  h+=(floor-h)*fade(7,.65,edge)*fade(-1.6,.05,verge+fade(2,0,edge)*3);
  // Pin the abutments and gently expose the arches. Never fill the millrace.
  for(const b of bridges) {
    const [u,v]=across(b,x,z),d=Math.min(u,b.length-u);
    if(Math.abs(v)>7 || d< -7) continue;
    const blend=fade(7,2.7,Math.abs(v));
    if(d<=0) h+=(b.y-h)*blend*fade(-7,0,d);
    else h+=(Math.min(h,b.y-Math.min(5.25,d*.88))-h)*blend;
  }
  if(Math.abs(z-ferry.z)<7) {
    const d=Math.min(x-ferry.left,ferry.right-x);
    h+=(ferry.y-h)*fade(7,1.65,Math.abs(z-ferry.z))*fade(-6,0,d)*fade(5,0,d);
  }
  return h;
}

export function reserved(x,z,margin=0) {
  if(!inside(x,z)) return false;
  if(Math.abs(x-town.x)<10+margin && Math.abs(z-town.z)<9+margin) return true;
  for(const b of bridges) {
    const [u,v]=across(b,x,z);
    if(u>=-margin && u<=b.length+margin && Math.abs(v)<3.1+margin) return true;
  }
  for(const p of piers) if(Math.abs(x-p.x)<=6.5+margin && Math.abs(z-p.z)<=1.5+margin) return true;
  const {edge,verge}=survey(x,z);
  return edge<margin || verge<margin;
}
export function blocked(x,z,margin=0,overCounter=false) {
  if(!inside(x,z)) return false;
  if(penFence(x,z,margin))return true;
  if(!overCounter&&stalls.some(p=>Math.abs(x-p.x)<2+margin && Math.abs(z-p.z)<1.2+margin)) return true;
  if(structures.some(p=>p.model==='post' && (x-p.x)**2+(z-p.z)**2<(.28+margin)**2)) return true;
  for(const b of bridges) {
    const [u,v]=across(b,x,z);
    if(u>=0 && u<=b.length && Math.abs(Math.abs(v)-2.3)<.53+margin) return true;
  }
  for(const p of buildings) {
    const u=x-p.x,v=z-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);
    if(Math.abs(u*c-v*s)<p.rx*p.scale+margin && Math.abs(v*c+u*s)<p.rz*p.scale+margin) return true;
  }
  return false;
}
export function rooftop(x,z) {
  if(!inside(x,z)) return -Infinity;
  let h=-Infinity;
  if(Math.abs(x-pasture.x)<17 && Math.abs(z-pasture.z)<19)h=pasture.y+2.5;
  for(const p of buildings) if(Math.abs(x-p.x)<p.rx+8 && Math.abs(z-p.z)<p.rz+8)
    h=Math.max(h,p.y+p.height);
  for(const p of structures) if(p.model==='post' && Math.abs(x-p.x)<6 && Math.abs(z-p.z)<6)
    h=Math.max(h,(p.roadHeight??town.y)+6);
  if(Math.abs(x-town.x)<14 && Math.abs(z-town.z)<12) h=Math.max(h,town.y+6);
  for(const b of bridges) {
    const [u,v]=across(b,x,z);
    if(u>=-6 && u<=b.length+6 && Math.abs(v)<9) h=Math.max(h,b.y+5);
  }
  return h;
}
export const currentSurvey=data.world===WORLD_ID;
