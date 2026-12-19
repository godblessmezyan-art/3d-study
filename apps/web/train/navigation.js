import {closest, randomAt} from './atlas.js';
import {ground, WATER} from './land.js';
import {deck as lakeDeck,rooftop as lakeRoof} from './mere/plan.js';
import {deck as snowDeck,rooftop as snowRoof} from './frost/plan.js';
import {plainEdge} from './heritage/bounds.js';

const rooftop=(x,z)=>Math.max(lakeRoof(x,z),snowRoof(x,z));
export const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
const towards=(v,w,amount)=>v+clamp(w-v,-amount,amount);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

const offsets=[[0,0,240,0],[-314,-127,68,60],[240,-310,74,-41],[-80,354,92,33],[293,144,44,-73],[-400,82,43,-25]];
const islandCache=new WeakMap();
const TAU=2*Math.PI;
function coastline(s,id,r) {
  const phase=s.seed*TAU+id*2.31, n=id?96:192;
  return Array.from({length:n},(_,i)=>{
    const a=i*TAU/n, x=Math.sin(a), z=Math.cos(a);
    // Keep a broad flat foundation for the city while cutting coves into
    // the last strip. Smaller islets have a narrower, more weathered core.
    const cape=.72*Math.sin(3*a+phase)+.53*Math.cos(5*a-2*phase)
      +.32*Math.sin(9*a+phase)+.22*Math.cos(17*a+3*phase)+.13*Math.sin(33*a-phase)
      +.17*(randomAt(i,id,317)-.5);
    let radius=id?r*(.935+.18*Math.tanh(cape)):245+27*Math.tanh(cape);
    // Keep a clear channel between outlying islands and the city, including
    // on distant landmasses where the same coastline has a different phase.
    if(!id) for(const [dx,dz,size] of offsets) {
      const dot=x*dx+z*dz;
      if(dot<=0) continue;
      const d=Math.hypot(dx,dz);
      radius=Math.min(radius,(d-1.12*size-6)*d/dot);
    }
    const inner=id?radius*.78:213+Math.max(0,radius-236)*.36;
    const rise=(radius-inner)*(.16*Math.cos(5*a+phase)+.074*Math.sin(21*a)-.05);
    return {x:radius*x,z:radius*z,y:rise,k:inner/radius};
  });
}
export function islands(s) {
  if(s.kind!==1) return [];
  if(!islandCache.has(s)) {
    islandCache.set(s,offsets.map(([x,z,r,h],id)=>({
      x:x+s.x,z:z+s.z,y:s.y+h,r,rim:coastline(s,id,r)
    })));
  }
  return islandCache.get(s);
}
// Project into the same two triangles as levitation.js. A radial distance
// test alone would leave invisible platforms between adjacent promontories.
export function islandHeight(a,dx,dz) {
  const d2=dx*dx+dz*dz;
  if(d2>(a.r*1.14)**2) return null;
  if(d2<(a.r*.58)**2) return a.y;
  const ring=a.rim, n=ring.length;
  const i=Math.floor((Math.atan2(dx,dz)/TAU+1)*n)%n;
  const p=ring[i], q=ring[(i+1)%n];
  const det=p.x*q.z-p.z*q.x;
  const u=(dx*q.z-dz*q.x)/det, v=(p.x*dz-p.z*dx)/det;
  if(u+v>1+1e-6) return null;
  if(u/p.k+v/q.k<=1) return a.y;
  if(u/p.k+v>=1) return a.y+p.y*(u-p.k*(1-v))/(1-p.k)+q.y*v;
  return a.y+q.y*(v-q.k*(1-u/p.k))/(1-q.k);
}
export function surface(x,z,s=closest(x,z)) {
  const built=lakeDeck(x,z)??snowDeck(x,z);
  if(built!==null) return built;
  if(s.kind===1) for(const a of islands(s)) {
    const y=islandHeight(a,x-a.x,z-a.z);
    if(y!==null) return y;
  }
  return ground(x,z);
}
function clearance(x,z) {
  const s=closest(x,z), r=Math.hypot(s.x-x,s.z-z);
  let h=Math.max(WATER,surface(x,z,s),rooftop(x,z));
  const royal=s.id==='0,0';
  if (r<225 || royal && plainEdge({d:r,u:x-s.x,dawn:true})<0) {
    const apron=Math.hypot(x-s.port.x,z-s.port.z);
    const palace=royal && Math.hypot(x-s.x+223,z-s.z-108)<82;
    const crown=r<92 ? 174 : palace?110:r<155 ? 74 : royal && r<320?60:44;
    h=Math.max(h,s.y+crown*clamp((apron-19)/13,0,1));
  }
  return h;
}
// Survey the nearest sites first, sharing the same budget across physics substeps.
const landingSites=[];
for(let x=-64;x<=64;x+=4) for(let z=-64;z<=64;z+=4) {
  if(x*x+z*z<=64*64) landingSites.push({x,z,r2:x*x+z*z});
}
landingSites.sort((a,b)=>a.r2-b.r2);
const footprint=[[0,0],[0,10],[0,-13],[3.75,3],[2.65,3],[-2,3],[2,-6],[-2,-6],
  [-4,8],[4,8],[-1.14,7],[1.14,7],[-1.14,-7],[1.14,-7],[0,-3],[0,4]];

export function createFlightControl(notify) {
  const t={x:0,y:80,z:0,yaw:0,speed:0,target:0,climb:0,roll:0,drift:0,landed:false,
    destination:null,landing:false,heading:0,altitude:0,odometer:0};
  let yawRate=0,stage='',requested=t.y;
  let survey=0, budget=0, site=null;
  const keys=new Set();
  const clear=()=>keys.clear();
  function cancelGuidance() {
    requested=t.y;
    t.destination=null;
    t.landing=false;
    stage='';
    survey=0;
    site=null;
  }
  const stop=()=>{
    clear();
    cancelGuidance();
    t.target=0;
  };
  function launch() {
    if(t.landed) {
      t.landed=false;
      requested=t.y+23;
    }
  }
  function speed(v) {
    if(t.destination || t.landing) stop();
    if(v) launch();
    t.target=clamp(v,-15,80);
  }
  function navigate(s) {
    stop();
    launch();
    t.destination=s;
    stage='rise';
  }
  function overlook({x,y,z,yaw}) {
    stop();
    Object.assign(t,{x,z,y:Math.max(y,clearance(x,z)+32),
      speed:0,climb:0,roll:0,drift:0,yaw,landed:false});
    yawRate=0;
    requested=t.y;
  }
  function approach(s) {
    overlook({x:s.x+395,z:s.z+48,y:s.y+(s.kind===2?91:s.kind===1?35:s.kind===6?39:66),yaw:0});
  }
  function canLand(x,z) {
    if(Number.isFinite(rooftop(x,z))) return false;
    const s=closest(x,z), h=surface(x,z,s);
    if(h<WATER+.1 || plainEdge({d:distance(s,{x,z}),u:x-s.x,dawn:s.id==='0,0'})<15) return false;
    const cos=Math.cos(t.yaw), sin=Math.sin(t.yaw);
    for(const [l,f] of footprint) {
      const u=x+cos*l+sin*f, v=z+cos*f-sin*l;
      const y=surface(u,v,s);
      if(y<WATER+.05 || Math.abs(y-h)>1.15 || control.blocked?.(u,v)) return false;
    }
    return true;
  }
  function guideLanding(dt) {
    // Search only after braking. Keep heading fixed so the surveyed footprint
    // is still the footprint of the skids and the door on arrival.
    while(!site && budget>0 && survey<landingSites.length) {
      const offset=landingSites[survey++];
      budget--;
      const x=t.x+offset.x, z=t.z+offset.z;
      if(!canLand(x,z)) continue;
      site={x,z};
      const count=Math.ceil(Math.sqrt(offset.r2)/4);
      for(let i=0;i<=count && count;i++) {
        requested=Math.max(requested,clearance(t.x+offset.x*i/count,t.z+offset.z*i/count)+32);
      }
    }
    if(!site) {
      if(survey===landingSites.length) {
        stop();
        notify('附近没有安全降落点，请换到平地或在地图选择空港');
      }
      return false;
    }
    const remaining=distance(t,site);
    if(remaining>0) {
      if(t.y<requested-1) return false;
      const step=Math.min(remaining,dt*Math.min(10,Math.sqrt(12*remaining)));
      if(step<remaining) {
        t.x+=(site.x-t.x)*step/remaining;
        t.z+=(site.z-t.z)*step/remaining;
      } else {t.x=site.x;t.z=site.z;}
      t.odometer+=step;
      return false;
    }
    // Nearby terrain workers can reveal new obstacles during the approach.
    if(!canLand(t.x,t.z)) {
      stop();
      notify('降落点有障碍，已悬停');
      return false;
    }
    requested=surface(t.x,t.z);
    return true;
  }
  function land() {
    stop();
    if(t.landed) return launch();
    const s=closest(t.x,t.z);
    if(distance(t,s.port)<305) return navigate(s);
    t.landing=true;
    notify('正在减速，寻找平坦的降落点');
  }
  const axis=(pos,neg)=>Number(keys.has(pos))-Number(keys.has(neg));
  function step(dt) {
    const turn=axis('KeyA','KeyD'), lift=axis('KeyQ','KeyE'), strafe=axis('KeyX','KeyZ');
    const accel=axis('KeyW','KeyS');
    if (t.landed && !accel && lift<=0 && !strafe) return;
    if(turn || lift || strafe || accel) {
      if(t.destination || t.landing) cancelGuidance();
      if(lift>0 || accel || strafe) launch();
      if(accel) t.target=clamp(t.target+accel*dt*21,-15,80);
      if(lift) requested=clamp(t.y+lift*30,-3,550);
    }
    let yawGoal=turn*.64;
    const dest=t.destination;
    if(dest) {
      const {port}=dest, d=distance(t,port);
      const bearing=Math.atan2(t.x-port.x,t.z-port.z);
      const delta=wrap(bearing-t.yaw);
      yawGoal=clamp(delta*2.1,-1.16,1.16);
      if(stage==='rise') {
        requested=Math.max(requested,clearance(t.x,t.z)+28, d>400 ? 236 : dest.y+78);
        if(t.y>=requested-3 && Math.abs(delta)<.08) stage='travel';
      }
      if(stage==='travel') {
        t.target=Math.min(80,Math.sqrt(17*d),d*1.35)*Math.max(0,Math.cos(delta));
        if(d<.75) { stage='dock';t.target=0; }
      }
      if(stage==='dock') {
        yawGoal=clamp(wrap(Math.PI/2-t.yaw)*2.1,-1.15,1.15);
        requested=port.y;
        t.x=towards(t.x,port.x,dt*12);t.z=towards(t.z,port.z,dt*12);
        t.speed=0;
      }
    }
    yawRate=towards(yawRate,yawGoal,dt*3.1);
    t.yaw=wrap(t.yaw+yawRate*dt);
    t.speed=towards(t.speed,t.target,dt*(Math.abs(t.target)>Math.abs(t.speed)?9:14));
    t.drift=towards(t.drift,strafe*14,dt*20);
    t.roll=towards(t.roll,yawRate*clamp(t.speed/240,-.07,.14),dt*.24);
    if(t.landed) return;
    const vx=-Math.sin(t.yaw)*t.speed+Math.cos(t.yaw)*t.drift;
    const vz=-Math.cos(t.yaw)*t.speed-Math.sin(t.yaw)*t.drift;
    t.x+=vx*dt;t.z+=vz*dt;
    t.odometer+=Math.hypot(vx,vz)*dt;
    const descending=(dest && stage==='dock') ||
      (t.landing && !t.speed && !t.drift && !yawRate && guideLanding(dt));
    let floor=clearance(t.x,t.z);
    if(!descending) {
      for(const delay of [.45,1,1.65,2.4,3.25,4.1]) {
        floor=Math.max(floor,clearance(t.x+vx*delay,t.z+vz*delay)-delay*10);
      }
      floor+=Math.abs(t.speed)>1?19:4;
    }
    const goal=Math.max(floor,requested);
    const climb=clamp((goal-t.y)*1.7,-27,47);
    t.climb=towards(t.climb,climb,dt*62);
    if(lift) requested=clamp(t.y,-3,550);
    const y=t.y+t.climb*dt;
    t.y=Math.max(descending ? requested : clearance(t.x,t.z)+1,y);
    if(descending && !t.speed && !t.drift && t.y<=requested+.12 &&
      (!dest || (distance(t,dest.port)<.01 && Math.abs(wrap(t.yaw-Math.PI/2))<.03))) {
      t.y=requested; t.landed=true; t.climb=0;t.speed=0;t.drift=0;
      if(dest) {t.x=dest.port.x;t.z=dest.port.z;t.yaw=Math.PI/2;}
      stop();
      notify((dest ? '已停靠 · '+dest.capital : '已着陆')+'　可开门下车');
    }
  }
  function update(dt) {
    budget=20;
    const n=Math.max(1,Math.ceil(dt/.04));
    for(let i=0;i<n;i++) step(dt/n);
    t.altitude=Math.max(0,t.y-Math.max(WATER,surface(t.x,t.z)));
    t.heading=Math.round((360-t.yaw*180/Math.PI)%360)%360;
  }
  const control={train:t,update,speed,land,navigate,approach,overlook,stop,clear,keys,launch,blocked:null};
  return control;
}
