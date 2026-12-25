import {chunkOf} from '../world-config.js';
import {createVitals} from '../vitals.js';
import {births,sanctuary} from './habitat.js';
import {nightAt} from './frontier.js';
import {caravan} from '../adventure/encounters.js';
import {creature} from './registry.js';
import {detour} from './path.js';

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const limit=22;
const ground=(x,z,y)=>({mode:'field',grounded:true,x,y,z,yaw:0});
export function entity(home,world,now,def=creature(home.species)) {
  const {x,z}=home;
  const p=ground(x,z,world.height(x,z));
  if(def.id==='whale')p.y=Math.max(p.y+40,233);
  else if(!world.footing(p)||sanctuary(x,z))return;
  const f={id:home.id,home,def,beast:true,peer:{state:p},state:'rest',since:now,updated:now,
    threat:new Map(),credit:new Map(),cycle:0,ready:now,phase:1};
  createVitals(f);
  f.health=def.hp;
  return f;
}
function set(f,state,now) {
  if(f.state===state)return;
  f.state=state;f.since=now;f.path=null;
}
function packet(f) {
  const {id,home,health,state,since,phase,warning,flash,def}=f;
  return {id,species:def.id,military:f.military,label:def.name,pack:home.pack,fixed:home.fixed,health,max:def.hp,pose:{...f.peer.state},
    state,since,phase,warning,flash,mark:f.aura?.mark,rootUntil:f.rootUntil,danger:home.danger,target:f.target};
}

// Steer around trunks, corners, slopes and other pack members. Probe forward
// first, then fan out on both sides. Remember the chosen side around corners.
export function steer(f,goal,speed,dt,world,neighbours) {
  const p=f.peer.state;
  const allowed=(from,x,z)=>{
    if((!f.ambient&&sanctuary(x,z))||Math.hypot(x-f.home.x,z-f.home.z)>42)return;
    const next=ground(x,z,world.height(x,z));
    if(Math.abs(next.y-from.y)>.48+range(from,next)*.84||!world.clear(from,next,true))return;
    return next;
  };
  const route=f.state==='chase'||f.state==='return';
  if(route&&f.path) {
    const waypoint=detour(f,goal,allowed,f.updated);
    if(waypoint)goal=waypoint;
    else if(f.path)return;
  }
  const base=angle(p,goal),step=Math.min(range(p,goal),dt*speed);
  if(step<.01)return;
  for(const turn of [0,.5,-.5,1,-1,1.53,-1.53,2.16,-2.16]) {
    const a=base+turn*(f.side||1),x=p.x-step*Math.sin(a),z=p.z-step*Math.cos(a);
    const next=allowed(p,x,z);
    if(!next) {
      if(!turn&&route&&!f.path) {
        detour(f,goal,allowed,f.updated);
        if(f.path)return;
      }
      continue;
    }
    if(neighbours.some(b=>b!==f && b.health && range(b.peer.state,next)<1.15))continue;
    f.side=turn?Math.sign(turn)*(f.side||1):0;
    Object.assign(p,next,{yaw:a});
    return;
  }
}

function wander(f,now,dt,visitors,world,pack) {
  const {def,home}=f,p=f.peer.state,seed=home.seed,t=now*.001;
  if(def.temper==='migrate') {
    const a=t*.042+seed*6;
    const x=home.x+118*Math.sin(a),z=home.z+64*Math.sin(2*a);
    p.yaw=angle(p,{x,z});p.x=x;p.z=z;
    p.y=Math.max(234+11*Math.cos(a*3),world.height(x,z)+22);
    return set(f,'migrate',now);
  }
  if(f.state==='return'&&range(home,p)>1.2&&def.id!=='dragon') {
    steer(f,home,def.speed,dt,world,[]);return;
  }
  if(def.temper==='raid'&&home.landmark){
    const merchant=caravan(t);
    if(merchant.ambush){
      const goal={x:merchant.x,z:merchant.z+(home.z>326?1.35:-1.35)};
      if(range(p,goal)>.8){
        set(f,'chase',now);
        steer(f,goal,def.speed,dt,world,pack);
      }else{
        p.yaw=angle(p,merchant);
        set(f,now%2200<650?'attack':'alert',now);
      }
      return;
    }
    if(range(home,p)>8)return set(f,'return',now);
  }
  const near=visitors.find(v=>range(v,p)<(def.temper==='timid'?13:10));
  if(near) {
    if(def.temper==='timid') {
      set(f,'flee',now);
      steer(f,{x:2*p.x-near.x,z:2*p.z-near.z},def.speed,dt,world,[]);
    } else {
      set(f,'alert',now);p.yaw=angle(p,near);
    }
    return;
  }
  const clock=(t+seed*18)%24;
  const state=range(home,p)>12?'return':clock<4?'rest':clock<10?'forage':'patrol';
  set(f,state,now);
  if(def.id==='dragon')p.y=world.height(p.x,p.z)+2.6+1.25*Math.sin(t*1.54);
  if(state==='rest'||state==='forage')return;
  const r=def.id==='guard'?3:5;
  const goal=state==='return'?home:{x:home.x+r*Math.sin(t*.34+seed),z:home.z+r*Math.cos(t*.34+seed)};
  if(def.id==='dragon') {
    p.yaw=angle(p,goal);
    const amount=Math.min(1,dt*def.speed/Math.max(.1,range(p,goal)));
    p.x+=(goal.x-p.x)*amount;p.z+=(goal.z-p.z)*amount;
  } else steer(f,goal,Math.min(1.3,def.speed),dt,world,[]);
}

function warn(f,attack,target,now) {
  const p=f.peer.state,q=target.peer.state;
  const aimed=['leap','snare'].includes(attack.shape);
  p.yaw=angle(p,q);
  f.warning={...attack,x:aimed?q.x:p.x,z:aimed?q.z:p.z,yaw:p.yaw,
    due:now+attack.windup*(f.phase===2?.79:1)};
  set(f,'warn',now);
}
export function fight(f,now,dt,heroes,pack,world,hit) {
  const {def,home}=f,p=f.peer.state;
  if(!f.health||now<f.rootUntil)return;
  if(def.id==='dragon') {
    f.phase=f.health<=def.hp*.5?2:1;
    const air=now%10500<3600&&!f.warning;
    const desired=world.height(p.x,p.z)+(air?2.7+Math.sin(now*.002)*.45:.15);
    p.y+=Math.max(-dt*2.1,Math.min(dt*2.1,desired-p.y));
  }
  if(f.warning) {
    const a=f.warning;
    if(now<a.due)return;
    f.warning=null;
    if(a.shape==='leap') {
      const stop=Math.max(0,range(p,a)-1.1);
      steer(f,a,Math.min(stop,4.1),1,world,pack);
    }
    set(f,'attack',now);
    f.ready=now+a.recovery*(f.phase===2?.72:1);
    for(const hero of heroes) {
      const b=hero.peer.state,d=range(a,b);
      if(!hero.health||d>a.radius||!world.clear(p,b))continue;
      if(a.cos!=null && Math.cos(angle(a,b)-a.yaw)<a.cos)continue;
      hit(f,hero,{...a,push:a.heavy?.92:.28,damage:Math.round(a.damage*(f.phase===2?1.22:1))},p);
    }
    return;
  }
  if(now<f.ready) {
    if(now-f.since>480 && f.state==='attack')set(f,'rest',now);
    return;
  }
  const score=h=>(f.threat.get(h.id)||0)-range(p,h.peer.state)*2;
  const target=heroes.filter(h=>h.health>0).sort((a,b)=>score(b)-score(a))[0];
  if(!target)return;
  f.target=target.id;
  const q=target.peer.state,d=range(p,q);
  p.yaw=angle(p,q);
  const ability=def.skills[f.cycle%def.skills.length];
  if(def.temper==='counter' && f.state!=='block' && !f.counter && d<=ability.range) {
    set(f,'block',now);f.ready=now+1650;return;
  }
  if(d<=ability.range && world.clear(p,q)) {
    f.counter=false;f.cycle++;
    warn(f,ability,target,now);
    return;
  }
  set(f,'chase',now);
  const offset=def.temper==='flank' && d>5?Math.sin(home.seed*17)*2.8:0;
  const goal={x:q.x+offset,z:q.z};
  if(def.id==='dragon' && p.y-world.height(p.x,p.z)>1.5) {
    const k=Math.min(dt*def.speed/Math.max(.01,d),1);
    p.x+=(q.x-p.x)*k;p.z+=(q.z-p.z)*k;
  } else steer(f,goal,def.speed,dt,world,pack);
}

export function createEcology(world,fallen=new Map()) {
  const live=new Map(),loaded=new Map();
  let night,pack=[],nextSurvey=0,queue=[],turn=0,watch=[],region='';
  function refresh(now) {
    const cells=new Map();
    for(const p of watch) {
      const {cx,cz}=chunkOf(p.x,p.z);
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++) {
        const i=cx+dx,j=cz+dz;
        cells.set(i+','+j,[i,j]);
      }
    }
    for(const [key,entry] of loaded)if(!cells.has(key)||now>=entry.until)loaded.delete(key);
    for(const [key,time] of fallen)if(now>=time)fallen.delete(key);
    for(const [id,f] of live) {
      if(pack.includes(f))continue;
      if(!f.health && now-f.since>3800 || !cells.has(f.home.homeChunk))live.delete(id);
    }
    const priority=key=>watch.some(p=>chunkOf(p.x,p.z).id===key)?0:loaded.has(key)?2:1;
    queue=[...cells].sort(([a],[b])=>priority(a)-priority(b));
    nextSurvey=now+1700;
  }
  function update(now,visitors,hour,heroes=[],hit) {
    watch=visitors;
    if(night!==nightAt(hour)){
      night=nightAt(hour);loaded.clear();nextSurvey=0;queue=[];
      for(const [id,f] of live)if(!night&&f.home.nocturnal&&!pack.includes(f))live.delete(id);
    }
    const focus=watch.map(p=>chunkOf(p.x,p.z).id).join('|');
    if(focus!==region||now>=nextSurvey&&(!queue.length||now-nextSurvey>19000))refresh(now);
    region=focus;
    // At most one new chunk and four ambient brains per step.
    if(queue.length) {
      const [key,[i,j]]=queue.shift();
      if(!loaded.has(key))loaded.set(key,{until:now+19000,homes:births(i,j,hour,now/1000)});
      for(const home of loaded.get(key).homes) {
        if(live.has(home.id)||fallen.has(home.id)||live.size>=limit||pack.some(f=>f.home.pack===home.pack))continue;
        if(!home.fixed&&!home.landmark && live.size>=limit-6)continue;
        if(!watch.some(p=>range(p,home)<(home.species==='whale'?250:home.fixed?160:105) &&
          (p.mode==='field'||home.species==='whale'||p.landed||home.fixed||home.landmark)))continue;
        const f=entity(home,world,now);
        if(f)live.set(f.id,f);
      }
    }
    const ambient=[...live.values()].filter(f=>f.health&&!pack.includes(f) &&
      watch.some(p=>range(f.home,p)<(f.def.id==='whale'?260:135)));
    for(let i=0;i<Math.min(4,ambient.length);i++){
      const f=ambient[turn++%ambient.length],dt=Math.min(.55,(now-f.updated)/1000);
      if(f.def.model&&dt<.48&&!watch.some(p=>range(f.peer.state,p)<46))continue;
      f.updated=now;
      wander(f,now,dt,watch,world,ambient);
      if(!night&&f.home.nocturnal)live.delete(f.id);
    }
    if(hit)for(const f of pack) {
      const dt=Math.min(.18,(now-f.updated)/1000);f.updated=now;
      fight(f,now,dt,heroes,pack,world,hit);
    }
  }
  function start(target,hero,now) {
    pack=target.military?[target]:[...live.values()].filter(f=>f.health && f.home.pack===target.home.pack);
    for(const f of pack) {
      f.threat.set(hero.id,4);f.ready=now+850;f.updated=now;f.cycle=0;
      set(f,'alert',now);
    }
  }
  function damage(f,hero,points,now,guard) {
    const id=hero.id;
    f.flash=now;
    if(points>0)f.credit.set(id,(f.credit.get(id)||0)+points);
    for(const ally of pack)ally.threat.set(id,(ally.threat.get(id)||0)+points*(ally===f?1:.45));
    if(guard){f.counter=true;f.ready=now;set(f,'chase',now);}
    if(!f.health) {
      set(f,'dead',now);f.warning=null;
      if(f.def.flying)f.peer.state.y=world.height(f.peer.state.x,f.peer.state.z);
      if(!f.military)fallen.set(f.id,now+f.def.respawn);
      return;
    }
    if(!guard && !f.warning && f.def.rank==='敌对') {
      set(f,'hit',now);f.ready=Math.max(f.ready,now+210);
    }
  }
  function stop(now) {
    for(const f of pack)if(f.health){
      f.aura=null;f.rootUntil=0;if(!f.military)f.health=f.def.hp;f.updated=now;f.warning=null;f.phase=1;f.target=null;f.counter=false;
      f.threat.clear();f.credit.clear();set(f,'return',now);
    }
    pack=[];
  }
  return {update,start,stop,damage,get:id=>live.get(id),get pack(){return pack;},
    list:()=>[...live.values()].map(packet),packet,
    stats:()=>({active:live.size,cells:loaded.size,cooldowns:fallen.size})};
}
