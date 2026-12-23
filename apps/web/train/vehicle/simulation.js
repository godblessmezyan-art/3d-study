import {attach,control} from '../magic/reactions.js';
import {elements} from '../magic/spells.js';
import {angle,clamp,distance,idle,jobs,stations,steer,stride,vehicleModels as models} from './flight.js';
export {vehicleModels} from './flight.js';

export const weapons=Object.freeze({
  main:{damage:55,cooldown:1400,speed:125,range:350,energy:20,charge:310},
  secondary:{damage:12,cooldown:250,speed:165,range:240,energy:4,charge:0},
  enemy:{damage:28,cooldown:2200,speed:80,range:225,energy:0,charge:420}
});
const finitePoint=p=>p&&['x','y','z'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=1e7);
const pair=(a,b)=>[a,b].sort().join('\0');
const active=s=>s&&s.hull>0;
const roleOf=(s,p)=>s?.crew.find(c=>c.player===p)?.role;
const systems=['engine','weapons','shield'];
const validAxes=(input,keys)=>keys.every(k=>Number.isFinite(input?.[k])&&Math.abs(input[k])<=1);

// The trusted room supplies terrain, deployments, consent and NPC orders.
// A client can only submit intent. No coordinates, timers or damage enter via an intent.
export function createVehicleSimulation(ground=()=>-1000,trainAt=()=>null) {
  const ships=new Map(),aboard=new Map(),duels=new Set(),shots=[],walks=new Map();
  let now=0,serial=0;
  const shipFor=player=>ships.get(aboard.get(player));
  function canAttack(a,b) {
    if(a===b||!active(a)||!active(b))return false;
    if(a.npc==='wing')return b.npc==='raider';
    if(a.npc==='raider')return b.npc==='wing'||a.opponent===b.id;
    if(b.npc==='raider')return b.opponent===a.id;
    if(a.hostile)return !b.npc||b.npc==='escort';
    return !a.npc&&(b.hostile||(!b.npc&&duels.has(pair(a.id,b.id))));
  }
  function spawn(id,model,owner,position,yaw=0,npc=null) {
    if(typeof id!=='string'||!id||ships.has(id)||typeof owner!=='string'||!owner||
      !Object.hasOwn(models,model)||!finitePoint(position)||!Number.isFinite(yaw))return false;
    const def=models[model];
    ships.set(id,{id,vehicleId:id,model,owner,npc,position:{x:position.x,y:position.y,z:position.z},yaw:angle(yaw),
      pitch:0,roll:0,speed:0,controls:idle(),crew:[],hull:def.hull,shield:def.shield,shieldOn:true,
      energy:100,allocation:{engine:34,weapons:33,shield:33},damage:{engine:0,weapons:0,shield:0},
      cooldown:{main:0,secondary:0,enemy:0},lastInput:-Infinity,repairAt:0,aura:{},scanUntil:0});
    return true;
  }
  function board(player,id,position) {
    const s=ships.get(id);
    if(typeof player!=='string'||!player||aboard.has(player)||!active(s)||!finitePoint(position)||
      s.crew.length>=models[s.model].capacity||distance(position,s.position)>models[s.model].radius+3)return false;
    const x=[0,.86,-.86].find(v=>s.crew.every(o=>Math.hypot(o.x-v,o.z)>=.64));
    s.crew.push({player,role:'walk',x,z:0,yaw:0,speed:0});
    aboard.set(player,id);
    return true;
  }
  function leave(player) {
    const s=shipFor(player);
    if(!s)return false;
    s.crew=s.crew.filter(c=>c.player!==player);
    aboard.delete(player);walks.delete(player);
    if(!s.crew.some(c=>c.role==='captain'))s.controls=idle();
    return true;
  }
  function remove(id) {
    const s=ships.get(id);
    if(!s)return;
    for(const c of s.crew)leave(c.player);
    for(const other of ships.keys())duels.delete(pair(id,other));
    for(let i=shots.length-1;i>=0;i--)if([shots[i].target,shots[i].source].includes(id))shots.splice(i,1);
    ships.delete(id);
  }
  function assign(player,role) {
    const s=shipFor(player),c=s?.crew.find(c=>c.player===player);
    if(!active(s)||typeof role!=='string'||!Object.hasOwn(jobs,role)||!c)return false;
    const point=stations[role];
    if(point&&s.crew.some(o=>o!==c&&Math.hypot(o.x-point[0],o.z-point[1])<.6))return false;
    if(c.role==='captain'&&role!=='captain')s.controls=idle();
    walks.delete(player);
    if(point)Object.assign(c,{x:point[0],z:point[1],yaw:0});
    c.role=role;c.speed=0;return true;
  }
  function input(player,v) {
    const s=shipFor(player),role=roleOf(s,player);
    if(!active(s))return false;
    if(role==='walk'&&validAxes(v,['forward','right'])&&Number.isFinite(v.yaw)) {
      walks.set(player,{forward:v.forward,right:v.right,yaw:angle(v.yaw),at:now});
      return true;
    }
    if(role!=='captain'||now-s.lastInput<40||!validAxes(v,['throttle','turn','climb']))return false;
    s.controls={throttle:v.throttle,turn:v.turn,climb:v.climb};s.lastInput=now;return true;
  }
  function allocate(player,a) {
    const s=shipFor(player);
    if(!active(s)||!['captain','engineer'].includes(roleOf(s,player))||
      !systems.every(k=>Number.isInteger(a?.[k])&&a[k]>=0&&a[k]<=100)||
      a.engine+a.weapons+a.shield!==100)return false;
    s.allocation={engine:a.engine,weapons:a.weapons,shield:a.shield};return true;
  }
  function repair(player,system) {
    const s=shipFor(player),role=roleOf(s,player);
    if(!active(s)||!['captain','engineer'].includes(role)||now<s.repairAt||s.energy<15)return false;
    const max=models[s.model].hull;
    if(system==='hull'&&s.hull<max)s.hull=Math.min(max,s.hull+max*(role==='engineer'?.25:.13));
    else if(systems.includes(system)&&s.damage[system])s.damage[system]=Math.max(0,s.damage[system]-.42);
    else return false;
    s.energy-=15;s.repairAt=now+(role==='engineer'?3000:5000);return true;
  }
  function duel(a,b,allowed) {
    if(a===b||!ships.has(a)||!ships.has(b)||typeof allowed!=='boolean')return false;
    if(allowed)duels.add(pair(a,b));
    else {
      duels.delete(pair(a,b));
      for(let i=shots.length-1;i>=0;i--)if(pair(shots[i].source,shots[i].target)===pair(a,b))shots.splice(i,1);
    }
    return true;
  }
  function launch(s,target,kind,element,player) {
    const w=weapons[kind];
    if(!canAttack(s,target)||now<s.cooldown[kind]||s.energy<w.energy||s.disabled>now||
      distance(s.position,target.position)>w.range||shots.length>=128||s.docked)return false;
    const fireRate=(.72+s.allocation.weapons*.008)*(1-.45*s.damage.weapons);
    s.energy-=w.energy;s.cooldown[kind]=now+w.cooldown/fireRate;
    shots.push({id:++serial,source:s.id,target:target.id,player,kind,element,release:now+w.charge,
      position:{...s.position},travel:0});
    return true;
  }
  function fire(player,kind,targetId,element='fire') {
    const s=shipFor(player),role=roleOf(s,player);
    if(!['main','secondary'].includes(kind)||!['captain','gunner'].includes(role)||
      typeof element!=='string'||!Object.hasOwn(elements,element))return false;
    if(role==='captain'&&s.crew.some(c=>c.role==='gunner'))return false;
    return launch(s,ships.get(targetId),kind,element,player);
  }
  function impact(shot,s,t) {
    const reaction=attach(t.aura,shot.element,shot.player,now);
    const stun=control(t.aura,now,reaction?.root,t.model==='dragon');
    if(stun)t.disabled=now+stun;
    const w=weapons[shot.kind],max=models[t.model].hull;
    const raw=Math.round(w.damage*models[s.model].power*(1-.5*s.damage.weapons)+ (reaction?.bonus||0));
    const absorbed=t.shieldOn?Math.min(t.shield,raw):0,loss=raw-absorbed;
    t.shield-=absorbed;t.hull=Math.max(0,t.hull-loss);
    t.hit={at:now,raw,element:shot.element,reaction:reaction?.name,absorbed};
    if(loss>0) {
      // Resolve impact in the target's frame. Stern hits knock out thrust,
      // frontal hits damage the guns, broadside hits the shield generator.
      const dx=shot.position.x-t.position.x,dz=shot.position.z-t.position.z;
      const aft=dx*Math.sin(t.yaw)+dz*Math.cos(t.yaw);
      const local=Math.abs(aft)<.55*Math.hypot(dx,dz)?'shield':aft>0?'engine':'weapons';
      t.damage.engine=clamp(t.damage.engine+loss/max,0,1);
      t.damage[local]=clamp(t.damage[local]+loss*1.5/max,0,1);
    }
    if(!t.hull){t.downAt=now;t.speed=0;t.controls=idle();t.docked=null;}
  }
  function fly(shot,dt) {
    const s=ships.get(shot.source),t=ships.get(shot.target),w=weapons[shot.kind];
    if(!canAttack(s,t))return false;
    if(now<shot.release){shot.position={...s.position};return true;}
    const p=shot.position,d=distance(p,t.position),step=w.speed*dt;
    if(shot.travel>w.range*1.25)return false;
    if(d<=step+models[t.model].radius){impact(shot,s,t);return false;}
    for(const k of ['x','y','z'])p[k]+=(t.position[k]-p[k])*step/d;
    shot.travel+=step;
    return p.y>ground(p.x,p.z);
  }
  function move(s,dt) {
    const def=models[s.model];
    for(const c of s.crew) {
      const step=walks.get(c.player);
      if(!step||now-step.at>500)c.speed=0;
      else stride(c,step,dt,s.crew);
    }
    if(!def.speed||s.docked||s.stationary)return;
    if(!active(s)) {
      s.position.y=Math.max(ground(s.position.x,s.position.z)+3,s.position.y-dt*13);
      s.pitch*=1-dt*3;s.roll*=1-dt*3;return;
    }
    if(now-s.lastInput>500)s.controls=idle();
    const old=s.position;
    steer(s,s.disabled>now?idle():s.controls,dt);
    const p=s.position,floor=ground(p.x,p.z)+(def.radius>6?5:2.5);
    const train=trainAt();
    if(train&&distance(p,train)<def.radius+10) {
      const along=(p.x-train.x)*Math.sin(train.yaw)+(p.z-train.z)*Math.cos(train.yaw);
      const z=clamp(along,-8,8);
      const car={x:train.x+Math.sin(train.yaw)*z,y:train.y+1.7,z:train.z+Math.cos(train.yaw)*z};
      if(distance(p,car)<def.radius+2&&distance(p,car)<distance(old,car)){
        s.position=old;s.speed=0;return;
      }
    }
    if(p.y<floor-1&&p.y<old.y+1&&old.y<floor-1) {
      s.position=old;s.speed=0;
      old.y+=dt*10;
    } else p.y=clamp(p.y,floor,4900);
    for(const other of ships.values()) {
      if(other===s)continue;
      const min=def.radius+models[other.model].radius;
      if(distance(s.position,other.position)<min&&distance(old,other.position)>distance(s.position,other.position)) {
        s.position=old;s.speed=0;break;
      }
    }
    s.energy=clamp(s.energy+(6+s.allocation.weapons*.12)*dt,0,100);
    if(s.shieldOn&&(!s.hit||now-s.hit.at>2500)) {
      const regen=Math.min(def.shield-s.shield,s.allocation.shield*.12*(1-s.damage.shield)*dt,s.energy);
      s.shield+=regen;s.energy-=regen*.45;
    }
  }
  function advance(milliseconds) {
    if(!Number.isFinite(milliseconds)||milliseconds<0||milliseconds>1000)return false;
    let left=milliseconds;
    while(left>0) {
      const ms=Math.min(25,left),dt=ms/1000;left-=ms;now+=ms;
      for(const s of ships.values())move(s,dt);
      for(let i=shots.length-1;i>=0;i--)if(!fly(shots[i],dt))shots.splice(i,1);
    }
    return true;
  }
  const snapshot=()=>structuredClone({at:now,ships:[...ships.values()],shots});
  // Mutable references below stay in the hosting room. Only snapshots go over the wire.
  return {spawn,board,leave,assign,input,allocate,repair,duel,fire,advance,snapshot,remove,
    shipFor,ships,get now(){return now;},attack:(s,t)=>launch(s,t,'enemy',s.model==='dragon'?'fire':'storm',s.id)};
}
