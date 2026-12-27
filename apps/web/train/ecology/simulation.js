import {chunkOf} from '../world-config.js';
import {baseCaps,createVitals} from '../vitals.js';
import {births,sanctuary} from './habitat.js';
import {nightAt} from './frontier.js';
import {caravan} from '../adventure/encounters.js';
import {creature} from './registry.js';
import {detour} from './path.js';

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const limit=22;
export const fleeRadius=28;
const ground=(x,z,y)=>({mode:'field',grounded:true,x,y,z,yaw:0});
export function entity(home,world,now,def=creature(home.species)) {
  const {x,z}=home;
  const p=ground(x,z,world.height(x,z));
  if(def.id==='whale')p.y=Math.max(p.y+40,233);
  else if(!world.footing(p)||sanctuary(x,z))return;
  return body(home,p,now,def);
}
// Every live creature (including a promoted route or a combat unit) owns
// one authoritative body. The packet is the read-only view of that body.
export function body(home,p,now,def) {
  const f={id:home.id,home,def,beast:true,peer:{state:p},state:'rest',since:now,updated:now,
    threat:new Map(),credit:new Map(),cycle:0,ready:now,phase:1};
  createVitals(f,{...baseCaps,health:def.hp});
  return f;
}
export function animal(home,pose,now) {
  const f=body({pack:home.id,danger:1,seed:0,...home},pose,now,creature(home.species));
  f.ambient=true;
  return f;
}
function set(f,state,now) {
  if(f.state===state)return;
  f.state=state;f.since=now;f.path=null;
}
function packet(f) {
  const {id,home,health,state,since,phase,warning,flash,def}=f;
  return {id,species:def.id,index:f.index,military:f.military,label:def.name,pack:home.pack,fixed:home.fixed,health,max:def.hp,pose:{...f.peer.state},
    state,since,phase,warning,flash,mark:f.aura?.mark,rootUntil:f.rootUntil,danger:home.danger,target:f.target};
}

function stepTo(f,from,x,z,world) {
  if(range({x,z},f.home)>84&&range(from,f.home)<=range({x,z},f.home))return;
  const next=ground(x,z,world.height(x,z,'field'));
  if(Math.abs(next.y-from.y)>.48+range(from,next)*.84||!world.clear(from,next,true,'field'))return;
  return next;
}
// Spawn points and moving actors can briefly overlap. Always allow separation.
function crowded(f,next,neighbours) {
  return neighbours.some(b=>{
    if(b===f||!b.health)return false;
    const q=b.peer.state,d=range(q,next);
    return d<1.15&&d<=range(q,f.peer.state);
  });
}

// Steer around trunks, corners, slopes and other pack members. Keep the
// chosen side through brief gaps and avoid stepping backwards on patrol.
export function steer(f,goal,speed,dt,world,neighbours) {
  const p=f.peer.state;
  const allowed=(from,x,z)=>stepTo(f,from,x,z,world);
  const route=f.state==='chase'||f.state==='return';
  if(route&&f.path) {
    const waypoint=detour(f,goal,allowed,f.updated);
    if(waypoint)goal=waypoint;
    else if(f.path)return;
  }
  const base=angle(p,goal),step=Math.min(range(p,goal),dt*speed);
  if(step<.01)return;
  for(const turn of [0,.5,-.5,1,-1,1.53,-1.53]) {
    const a=base+turn*(f.side||1),x=p.x-step*Math.sin(a),z=p.z-step*Math.cos(a);
    const next=allowed(p,x,z);
    if(!next) {
      if(!turn&&route&&!f.path) {
        detour(f,goal,allowed,f.updated);
        if(f.path)return;
      }
      continue;
    }
    if(crowded(f,next,neighbours))continue;
    if(turn)f.side=Math.sign(turn)*(f.side||1);
    Object.assign(p,next,{yaw:a});
    return;
  }
}

function unsafeReturn(p,home,q,radius) {
  const x=home.x-p.x,z=home.z-p.z;
  const u=Math.max(0,Math.min(1,((q.x-p.x)*x+(q.z-p.z)*z)/(x*x+z*z||1)));
  const roam=home.species==='deer'?10:home.species==='stag'?5:6.7;
  return Math.hypot(p.x+u*x-q.x,p.z+u*z-q.z)<radius+2 || range(home,q)<radius+roam;
}

// When home is occupied, alternate grazing with short walks around the
// refuge. Skip a blocked patch rather than wandering back toward danger.
function graze(f,margin,speed,dt,world,neighbours) {
  const {escape,updated:now}=f,p=f.peer.state,t=(now-escape.safe)*.001;
  if(f.anchor||t<3)return set(f,'alert',now);
  if(t>=6&&margin>1){
    const a=f.home.seed*6+Math.floor((t-6)/7)*2.4;
    const goal={x:escape.x+1.5*Math.cos(a),z:escape.z+1.5*Math.sin(a)};
    const gap=range(p,goal);
    if(gap>.25&&range(goal,f.home)<=fleeRadius){
      const k=Math.min(1,Math.min(.85,speed*.3)*dt/gap);
      const next=stepTo(f,p,p.x+(goal.x-p.x)*k,p.z+(goal.z-p.z)*k,world);
      if(next&&!crowded(f,next,neighbours)){
        Object.assign(p,next,{yaw:angle(p,goal)});
        return set(f,'patrol',now);
      }
    }
  }
  set(f,'forage',now);
}

// Flee before considering the home leash. After reaching safety, keep watch
// until the route home is clear, even when a player camps on the birthplace.
export function flee(f,threats,speed,dt,world,neighbours=[],radius=7) {
  const p=f.peer.state,now=f.updated;
  let near,d=Infinity;
  for(const q of threats){
    const gap=range(p,q);
    if(gap<d){near=q;d=gap;}
  }
  if(d>=radius+(f.escape&&f.escape.safe==null?4:0)){
    if(!f.escape)return false;
    if(f.escape.safe==null)f.escape={safe:now,x:p.x,z:p.z};
    if(near&&(now-f.escape.safe<1400||threats.some(q=>unsafeReturn(p,f.home,q,radius)))){
      graze(f,d-radius,speed,dt,world,neighbours);
      return true;
    }
    f.escape=null;
    return false;
  }
  if(!f.escape||f.escape.safe!=null){
    f.escape={best:d,progress:now};f.goal=null;
  }
  const escape=f.escape;
  if(d>escape.best+.35){escape.best=d;escape.progress=now;}
  const step=dt*speed;
  if(step<.001){set(f,'flee',now);return true;}
  // Score a small fan by the worst clearance from any threat. Heading
  // continuity breaks ties between opposite players and along walls.
  const away=d>.001?angle(near,p):escape.yaw??(f.home.seed||0)*2*Math.PI;
  const options=[];
  for(const turn of [0,.5,-.5,1,-1,Math.PI/2,-Math.PI/2,1.95,-1.95,2.3,-2.3]){
    const yaw=away+turn,x=p.x-step*Math.sin(yaw),z=p.z-step*Math.cos(yaw);
    const next={x,z};
    if(range(next,f.home)>fleeRadius||f.anchor&&range(next,f.anchor)>fleeRadius||crowded(f,next,neighbours))continue;
    let clearance=Infinity;
    for(const q of threats)clearance=Math.min(clearance,range(q,next));
    // Sliding sideways can open an escape route, but in an enclosed corner
    // stop retracing the same steps. Retry a clear outward step each tick.
    const alignment=Math.cos(yaw-(escape.yaw??away));
    const reverse=alignment<-.15;
    if((now-escape.progress>900||reverse&&now<escape.turnUntil)&&clearance<=d+.15*step)continue;
    const score=clearance+.45*step*alignment;
    options.push({x,z,yaw,score,reverse});
  }
  for(const {x,z,yaw,reverse} of options.sort((a,b)=>b.score-a.score)){
    const next=stepTo(f,p,x,z,world);
    if(!next)continue;
    if(reverse)escape.turnUntil=now+1100;
    if(p.seat)delete p.seat;
    Object.assign(p,next,{yaw});escape.yaw=yaw;
    set(f,'flee',now);
    return true;
  }
  set(f,'alert',now);
  return true;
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
  if(def.temper==='timid'&&flee(f,visitors,def.speed,dt,world,pack,13))return;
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
  const near=visitors.find(v=>range(v,p)<10);
  if(near) {
    set(f,'alert',now);p.yaw=angle(p,near);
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
  // A passive animal has no attack rotation. Flyers break their high orbit
  // and descend into bow range, swimmers stay in their own basin.
  if(def.temper==='timid'||def.animal&&!def.skills.length||def.temper==='defend'&&!f.provoked){
    const threats=heroes.filter(h=>h.health).map(h=>h.peer.state);
    if(def.hover&&!f.holdAltitude){
      const y=world.height(p.x,p.z,'field')+def.hover;
      p.y+=Math.max(-32*dt,Math.min(32*dt,y-p.y));
      set(f,'migrate',now);
    }
    if(f.routed&&(def.flying||def.aquatic)||def.id==='whale'){
      // Keep fish in their surveyed basin and birds above the terrain.
      const q=threats.sort((a,b)=>range(p,a)-range(p,b))[0];
      if(q&&f.provoked&&now-f.flash<2200){
        const yaw=angle(q,p),step=dt*(def.aquatic?1.8:4.5);
        const x=p.x-step*Math.sin(yaw),z=p.z-step*Math.cos(yaw);
        if(!def.aquatic||world.height(x,z,'field')<=p.y+1.17)Object.assign(p,{x,z,yaw});
        set(f,'flee',now);
      }else set(f,def.flying?'migrate':'swim',now);
    }else if(now>=f.ready){
      const panic=f.provoked&&now-f.flash<1800;
      if(!flee(f,threats,def.speed,dt,f.terrain||world,pack,panic?34:def.id==='stag'?13:7))set(f,'alert',now);
    }
    return;
  }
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
      if(!hero.health||d>a.radius||Math.abs(p.y-b.y)>5||!world.clear(p,b,false,'field'))continue;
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
  if(d<=ability.range && Math.abs(p.y-q.y)<=5 && world.clear(p,q,false,'field')) {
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
  const live=new Map(),loaded=new Map(),wounds=new Map();
  // Retain wounds across streaming, day/night and explicit withdrawal.
  // Only life and expiry are retained, never a whole unloaded simulation.
  function restore(f){
    const w=f&&wounds.get(f.id);
    if(w)f.health=Math.min(f.health,w.health);
    return f;
  }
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
    for(const [id,w] of wounds)if(now>=w.until&&!pack.some(f=>f.id===id))wounds.delete(id);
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
        const f=restore(entity(home,world,now));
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
      if(!f.health)continue;
      const nearby=heroes.filter(h=>h.health&&range(h.peer.state,f.peer.state)<48&&
        (!f.def.npc||f.threat.has(h.id)));
      if(!f.warning&&now-f.updated<160&&!nearby.some(h=>range(h.peer.state,f.peer.state)<32))continue;
      const dt=Math.min(.18,(now-f.updated)/1000);f.updated=now;
      if(!nearby.length||!f.def.animal&&range(f.peer.state,f.home)>78&&f.state!=='flee'){
        f.warning=null;f.target=null;
        if(f.health&&!f.routed){
          set(f,'return',now);
          if(range(f.peer.state,f.home)>1)steer(f,f.home,f.def.speed,dt,world,pack);
        }
        continue;
      }
      fight(f,now,dt,nearby,pack,world,hit);
    }
  }
  function start(target,hero,now,assist=false) {
    const recruits=[target];
    if(!target.military&&!target.def.animal&&!target.def.npc){
      for(const f of live.values())if(f!==target&&f.health&&
        (f.home.pack===target.home.pack||f.def===target.def&&f.def.pack>1&&range(f.peer.state,target.peer.state)<16))recruits.push(f);
    }
    for(const f of recruits){
      if(!pack.includes(f)){
        restore(f);
        pack.push(f);
        if(f.def.animal)f.anchor={x:f.peer.state.x,z:f.peer.state.z};
        f.ready=now+850;f.updated=now;f.cycle=0;
        set(f,'alert',now);
      }
      if(assist)f.provoked=true;
      if(!f.def.npc||assist)f.threat.set(hero.id,4);
    }
  }
  function danger(p){
    for(const f of live.values())if(f.health&&!f.def.animal&&!pack.includes(f)&&
      range(f.peer.state,p)<(f.def.temper==='range'?16:12)&&Math.abs(f.peer.state.y-p.y)<5&&
      world.clear(p,f.peer.state,false,'field'))return f;
  }
  function damage(f,hero,points,now,guard) {
    const id=hero.id;
    f.flash=now;
    if(points>0)f.credit.set(id,(f.credit.get(id)||0)+points);
    f.provoked=true;
    for(const ally of pack)if(ally===f||ally.home.pack===f.home.pack||ally.def===f.def&&range(ally.peer.state,f.peer.state)<18){
      ally.threat.set(id,(ally.threat.get(id)||0)+points*(ally===f?1:.45));
    }
    if(!f.military&&points){
      if(f.health)wounds.set(f.id,{health:f.health,until:now+f.def.respawn});
      else wounds.delete(f.id);
    }
    if(guard){f.counter=true;f.ready=now;set(f,'chase',now);}
    if(!f.health) {
      set(f,'dead',now);f.warning=null;
      if(f.def.flying&&!f.routed)f.peer.state.y=world.height(f.peer.state.x,f.peer.state.z);
      if(!f.military)fallen.set(f.id,now+f.def.respawn);
      return;
    }
    if(!guard && !f.warning && (f.def.rank==='敌对'||f.def.animal||f.def.npc)) {
      set(f,'hit',now);f.ready=Math.max(f.ready,now+210);
    }
  }
  function retire(f,now){
    if(!f.health)return;
    f.anchor=null;f.provoked=f.holdAltitude=false;
    f.aura=null;f.rootUntil=0;f.updated=now;f.warning=null;f.target=null;f.counter=false;
    f.threat.clear();set(f,'return',now);
  }
  function stop(now) {
    for(const f of pack)retire(f,now);
    pack=[];
  }
  function prune(now,heroes){
    pack=pack.filter(f=>{
      if(!f.health)return now-f.since<3800;
      if(f.def.guard&&f.provoked&&!f.threat.size){
        retire(f,now);
        return false;
      }
      if(heroes.some(h=>range(f.peer.state,h.peer.state)<52)){f.lost=null;return true;}
      f.lost??=now;
      if(now-f.lost<5500)return true;
      retire(f,now);
      return false;
    });
  }
  return {update,start,stop,damage,danger,prune,restore,wounds,get:id=>live.get(id),get pack(){return pack;},
    list:()=>[...live.values()].map(packet),packet,
    stats:()=>({active:live.size,cells:loaded.size,cooldowns:fallen.size})};
}
