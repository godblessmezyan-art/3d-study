import {createVitals,sprintSpeed,teaMultiplier} from '../vitals.js';
import {weaponFor,skill} from './armory.js';
import {modes,zone,inBounds,crossesFighter} from './zones.js';
import {createEcology} from '../ecology/simulation.js';
import {sanctuary} from '../ecology/habitat.js';
import {battlefield} from './world-server.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const faces=(a,b,cos)=>-(b.x-a.x)*Math.sin(a.yaw)-(b.z-a.z)*Math.cos(a.yaw)>=distance(a,b)*cos;
const reset=f=>{
  f.vitals=createVitals(f);
  Object.assign(f,{mana:100,rootUntil:0,travel:0,window:0,action:null,ready:0,cd:{},windup:null,credit:0,breath:0,running:false});
};

// Only the relay owns this clock. An offline participant freezes the whole
// encounter, including windups, projectiles, resource regeneration and expiry.
export function createCombat(room,emit,relocate,world=battlefield(room)) {
  const roster=new Map(),wild=room.cabin?createEcology(world,room.fallen):null;
  let nextBrain=0,nextWild=0,populated=false;
  function ecology() {
    if(!wild||now<nextBrain)return;
    nextBrain=now+(mode==='hunt'?50:110);
    const watch=[];
    for(const {peer} of roster.values()) {
      if(peer.rider.away)continue;
      if(peer.state?.mode==='field')watch.push(peer.state);
      else if(room.flight && !watch.includes(room.flight))watch.push(room.flight);
    }
    wild.update(now,watch,room.cabin.hour,group(),phase==='fight'&&mode==='hunt'?strike:null);
    if(now>=nextWild) {
      const entities=wild.list();
      if(entities.length||populated)emit({type:'wild',at:now,entities});
      populated=!!entities.length;nextWild=now+175;
    }
  }
  let now=0,last=room.at,sent=-Infinity,match=0,phase='peace',mode,until,center,winner,reason;
  let members=[],shots=[],paused=false,serial=0,dirty=false;
  const active=()=>['countdown','fight','result'].includes(phase);
  const engaged=p=>active() && members.includes(p.id);
  const group=()=>members.map(id=>roster.get(id));
  const crowded=(f,p)=>group().some(g=>g!==f && crossesFighter(f.peer.state,p,g.peer.state));
  const valid=(p,area)=>zone(p)===(area==='hunt'?'field':area) && world.footing(p);
  const inside=p=>inBounds(p,mode,center) && (mode!=='hunt'||!sanctuary(p.x,p.z));
  const enemies=f=>mode==='hunt'?wild.pack.filter(g=>g.health).sort((a,b)=>
    distance(f.peer.state,a.peer.state)-distance(f.peer.state,b.peer.state)):group();
  function publish(event) {
    sent=now;
    dirty=false;
    const fighters=Array.from(roster.values(),f=>({
      id:f.id,seq:f.seq,weapon:f.weapon,drawn:f.drawn,action:f.action,revision:f.revision,
      health:f.health,stamina:f.stamina,exhausted:f.exhausted,mana:f.mana,cd:f.cd,ready:f.ready,
      score:f.score,rootUntil:f.rootUntil,receipts:f.receipts.length?f.receipts:undefined,
      pose:engaged(f.peer)?f.peer.state:undefined
    }));
    emit({type:'combat',at:now,match,phase,mode,members,center,until,paused,winner,reason,fighters,shots,event,
      targets:mode==='hunt'?wild.pack.map(wild.packet):undefined});
  }
  function animate(f,kind,duration) {
    f.action={kind,start:now,end:now+duration,serial:++serial};
    f.ready=Math.max(f.ready,now+duration);
    dirty=true;
  }
  function peace() {
    if(mode==='hunt')wild.stop(now);
    for(const f of group()) {
      reset(f);
      f.drawn=false;
    }
    members=[];shots=[];paused=false;
    mode=center=until=winner=reason=undefined;
    phase='peace';
    dirty=true;
  }
  function finish(victor,why) {
    if(phase==='result')return;
    phase='result';winner=victor?.id;reason=why;until=now+4200;shots=[];
    if(victor)victor.score++;
    for(const f of group()){
      f.windup=null;
      animate(f,f.health<=0?'down':'sheathe',f.health<=0?2600:520);
      f.drawn=false;
    }
    publish();
  }
  function leave(peer,permanent) {
    if(members.includes(peer.id)) {
      if(permanent || phase==='invite')peace();
      else paused=true;
    }
    if(permanent)roster.delete(peer.id);
    publish();
  }
  function join(peer) {
    if(!roster.has(peer.id)) {
      const f={peer,id:peer.id,seq:0,receipts:[],revision:0,score:0,weapon:'sword',drawn:false,nextInvite:0};
      reset(f);
      roster.set(peer.id,f);
    }
    if(paused)paused=group().some(f=>f.peer.rider.away);
    publish();
  }

  // Correct both the relay pose and the actual movement body. Old packets in
  // flight cannot undo a dodge or knockback before it reaches the client.
  function shift(f,dx,dz,amount) {
    const p=f.peer.state;
    let dest=p;
    for(let d=amount;d>.05;d-=.12) {
      const x=p.x+dx*d,z=p.z+dz*d;
      const next={...p,x,z,y:world.height(x,z)};
      if(inside(next) && !crowded(f,next) && world.clear(p,next,true)){dest=next;break;}
    }
    if(dest===p)return;
    f.revision++;
    f.credit=0;
    relocate(f.peer,dest);
  }
  function move(peer,p,revision) {
    const f=roster.get(peer.id);
    if(!engaged(peer)) {
      if(p.mode!=='field' && f.drawn){f.drawn=false;f.action=null;dirty=true;}
      if(phase==='invite' && members.includes(peer.id) && zone(p)!==mode)peace();
      return true;
    }
    if(paused || revision!==f.revision)return false;
    const a=peer.state,d=distance(p,a);
    const frozen=phase!=='fight' || now<f.rootUntil || ['hit','dodge','down','revive'].includes(f.action?.kind);
    if(p.mode!=='field'||!p.grounded||d>(frozen?.001:f.credit+.001)||
       !inside(p) || (d>0 && (crowded(f,p)||!world.footing(p)||!world.clear(a,p,true))) ||
       (!d && Math.abs(p.y-a.y)>.02)) {
      f.revision++;
      dirty=true;
      return false;
    }
    p.y=d?world.height(p.x,p.z):a.y;
    f.credit=Math.max(0,f.credit-d);
    // Sprint consumption depends on accepted displacement, not the running bit.
    f.travel+=d;
    return true;
  }
  function award(target) {
    const {def,home}=target,{coins,item,shards,relic}=def.loot;
    for(const hero of group()) {
      const points=target.credit.get(hero.id)||0;
      if(!points&&!hero.rescued)continue;
      hero.receipts.push({owner:hero.id,match,source:target.id,species:def.id,at:Date.now(),
        points,item,shards,relic,first:coins,bounty:coins*2,
        coins:Math.round(coins*(.65+.15*home.danger+.4*points/def.hp))});
      // Only this fight needs replay on resume. A live pack can have multiple kills.
      hero.receipts=hero.receipts.filter(r=>r.match===match);
    }
  }
  function strike(f,target,attack,source) {
    if(phase!=='fight'||!target.health)return;
    if(target.action?.kind==='dodge' && now-target.action.start<390) {
      publish({kind:'miss',id:target.id});
      return;
    }
    const b=target.peer.state;
    const blocking=target.beast?target.state==='block':
      target.action?.kind==='block'&&target.action.end>now;
    const guard=blocking && faces(b,source,.22) && target.stamina>=8;
    const damage=guard?(target.weapon==='shield'?0:Math.round(attack.damage*.16)):attack.damage;
    const points=Math.min(damage,target.health);
    target.health-=points;
    if(target.beast) {
      wild.damage(target,f,points,now,guard);
      if(!target.health)award(target);
      publish({kind:guard?'guard':'hit',id:target.id,beast:true,damage:points});
      if(wild.pack.every(g=>!g.health))finish(null,'讨伐成功');
      return;
    }
    if(guard) {
      target.stamina-=8;
      target.breath=now+650;
    } else {
      target.windup=null;
      if(attack.root)target.rootUntil=now+attack.root;
      animate(target,'hit',attack.heavy?510:300);
      const d=distance(b,source)||1;
      shift(target,(b.x-source.x)/d,(b.z-source.z)/d,attack.push);
    }
    publish({kind:guard?'guard':'hit',id:target.id,damage});
    if(!target.health) {
      if(!f.beast)finish(f,'击倒');
      else if(group().some(g=>g.health))animate(target,'down',12000);
      else finish(null,'讨伐失败');
    }
  }

  function release(f) {
    const attack=f.windup;
    f.windup=null;
    const a=f.peer.state;
    if(!f.drawn || !inside(a) || !valid(a,mode))return;
    if(attack.velocity) {
      const target=(mode==='hunt'?wild.get(attack.target):roster.get(attack.target))?.peer.state;
      const slope=target?Math.max(-.5,Math.min(.5,(target.y-a.y)/Math.max(.5,distance(target,a)))):0;
      shots.push({owner:f.id,x:a.x,y:a.y,z:a.z,dx:-Math.sin(attack.yaw),dz:-Math.cos(attack.yaw),
        slope,remaining:attack.range,attack,serial:++serial,kind:f.weapon});
      dirty=true;
      return;
    }
    for(const foe of enemies(f)) {
      const b=foe.peer.state;
      if(foe===f || (!foe.beast&&!valid(b,mode)) || Math.abs(a.y-b.y)>1.45 || distance(a,b)>attack.range+(foe.def?.radius||0) ||
        !faces({...a,yaw:attack.yaw},b,attack.cos) || !world.clear(a,b))continue;
      strike(f,foe,attack,a);
      break;
    }
  }
  function flight(s,dt) {
    const step=Math.min(s.remaining,s.attack.velocity*dt);
    const n=Math.ceil(step/.13);
    for(let i=0;i<n;i++) {
      const next={x:s.x+s.dx*step/n,z:s.z+s.dz*step/n,y:s.y+s.slope*step/n};
      if(!world.clear(s,next))return false;
      Object.assign(s,next);
      for(const foe of enemies(roster.get(s.owner))) {
        const b=foe.peer.state;
        if(foe.id!==s.owner && distance(s,b)<.48+(foe.def?.radius||0) && Math.abs(s.y-b.y)<1 && (foe.beast?world.clear(s,b):valid(b,mode))) {
          strike(roster.get(s.owner),foe,s.attack,{x:s.x-s.dx,z:s.z-s.dz});
          return false;
        }
      }
    }
    s.remaining-=step;
    return s.remaining>0;
  }
  function tick(dt) {
    if(phase==='invite' && now>=until)peace();
    if(phase==='countdown' && now>=until) {
      phase='fight';until=now+modes[mode].duration;dirty=true;
    }
    if(phase==='fight' && now>=until) {
      const best=Math.max(...group().map(f=>f.health));
      const leaders=group().filter(f=>f.health===best);
      finish(mode!=='hunt'&&leaders.length===1?leaders[0]:null,'时间到');
    }
    if(phase==='result' && now>=until)peace();
    ecology();
    for(const f of roster.values()) {
      if(f.action && now>=f.action.end) {
        if(f.action.kind==='down') {
          reset(f);
          animate(f,'revive',1150);
        } else f.action=null;
        dirty=true;
      }
      if(phase!=='fight'||!members.includes(f.id))continue;
      if(!f.health)continue;
      const capped=f.exhausted||!f.stamina;
      f.credit=Math.min(2.25,f.credit+dt*(capped?4.75:sprintSpeed*teaMultiplier));
      f.window+=dt;
      if(f.window>=.15){
        f.running=f.travel>4.8*f.window;
        if(f.running || now>=f.breath)f.vitals.update(f.window,false);
        f.window=f.travel=0;
      }
      f.mana=Math.min(100,f.mana+dt*6);
      if(f.windup && now>=f.windup.due)release(f);
    }
    if(phase==='fight' && shots.length) {
      for(const s of [...shots]) {
        if(!flight(s,dt)){shots=shots.filter(other=>other!==s);dirty=true;}
        if(phase!=='fight')break;
      }
    }
  }
  function advance(stamp) {
    let ms=Math.max(0,stamp-last);
    last=stamp;
    if(paused)return;
    // Bound integration steps without making attack speed depend on message volume.
    while(ms>0) {
      const step=active()?Math.min(ms,40):ms;
      ms-=step;now+=step;
      tick(step/1000);
    }
    if(dirty || (active() && now-sent>=(shots.length?45:150)))publish();
  }
  function intent(peer,m) {
    const f=roster.get(peer.id);
    if(!f || paused || peer.rider.away || !Number.isSafeInteger(m.seq) || m.seq<=f.seq ||
      m.seq>f.seq+1024 || m.match!==match)return;
    f.seq=m.seq;
    const action=m.action,a=peer.state;
    const joining=mode==='hunt'&&phase==='fight'&&!engaged(peer);
    if(action==='hunt' && wild && (phase==='peace'||joining)) {
      const target=wild.get(m.target),b=target?.peer.state;
      if(!target?.health || !target.def.loot || !f.weapon || !f.drawn || !valid(a,'hunt') ||
        sanctuary(a.x,a.z) || distance(a,b)>modes.hunt.invite || !world.clear(a,b) ||
        distance(a,joining?center:target.home)>modes.hunt.leash || (joining&&!wild.pack.includes(target)))
        return '请拔出武器，在目标 30 米内的开阔地发起讨伐';
      if(!joining) {
        match++;phase='fight';mode='hunt';until=now+modes.hunt.duration;
        center={x:target.home.x,z:target.home.z};wild.start(target,f,now);
      }
      members.push(f.id);
      reset(f);f.rescued=false;animate(f,'draw',440);
      return publish();
    }
    if(action==='invite' && phase==='peace' && now>=f.nextInvite) {
      f.nextInvite=now+2400;
      const foe=roster.get(m.target),b=foe?.peer.state,area=zone(a);
      if(!foe || foe===f || foe.peer.rider.away || !modes[area] || zone(b)!==area ||
        !f.weapon || !foe.weapon || distance(a,b)<1 || distance(a,b)>modes[area].invite ||
        !valid(a,area)||!valid(b,area)||!world.clear(a,b))return '请双方装备武器，在同一片空地相距 1 至 '+(modes[area]?.invite||12)+' 米站好';
      phase='invite';mode=area;members=[f.id,foe.id];match++;until=now+15000;
      return publish();
    }
    if(phase==='invite' && members.includes(f.id)) {
      if(action==='decline'){peace();return publish();}
      if(action==='accept' && f.id!==members[0]) {
        const b=roster.get(members[0]).peer.state;
        if(distance(a,b)<1 || distance(a,b)>modes[mode].invite || !valid(a,mode) || !valid(b,mode) || !world.clear(a,b)) {
          peace();return publish();
        }
        phase='countdown';until=now+3000;
        center={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
        for(const member of group()) {
          reset(member);
          member.travel=member.window=0;
          member.drawn=true;
          animate(member,'draw',520);
        }
        return publish();
      }
    }
    if(action==='yield' && engaged(peer) && phase!=='result') {
      if(mode==='hunt')return finish(null,'撤离战场');
      const remaining=group().filter(g=>g!==f);
      return finish(remaining.length===1?remaining[0]:null,'认输');
    }
    if(!joining && phase!=='peace' && (phase!=='fight'||!engaged(peer)))return;
    if(now<f.ready)return;
    if(action==='equip') {
      if(!weaponFor(m.weapon) && !(phase==='peace' && m.weapon===null))return;
      if(m.weapon===f.weapon)return;
      f.weapon=m.weapon;
      f.drawn=!!f.weapon && a?.mode==='field';
      animate(f,f.drawn?'draw':'sheathe',450);
      return publish();
    }
    if((phase==='peace'||joining) && action==='draw' && f.weapon && a?.mode==='field') {
      f.drawn=!f.drawn;
      animate(f,f.drawn?'draw':'sheathe',490);
      return publish();
    }
    if(!engaged(peer)||!f.health||phase!=='fight' || !f.drawn || !inside(a) || !valid(a,mode))return;
    if(action==='dodge'&&now<f.rootUntil)return;
    if(mode==='hunt' && action==='rescue') {
      const down=group().find(g=>!g.health&&distance(a,g.peer.state)<4.5&&world.clear(a,g.peer.state));
      if(!down || f.stamina<18)return '靠近倒地旅伴至 4.5 米内，救援需 18 精力';
      f.stamina-=18;f.rescued=true;animate(f,'block',950);
      reset(down);down.health=55;animate(down,'revive',720);
      return publish();
    }
    const weapon=weaponFor(f.weapon),ability=skill(weapon,action);
    if(!ability || now<f.cd[action] || f.stamina<ability.cost || f.mana<(ability.mana||0))return;
    f.cd[action]=now+ability.cooldown;
    f.stamina-=ability.cost;
    if(f.stamina<=0)f.exhausted=true;
    f.breath=now+740;
    f.mana-=ability.mana||0;
    animate(f,action,ability.period);
    if(action==='dodge') {
      shift(f,Math.sin(a.yaw),Math.cos(a.yaw),1.52);
    } else if(ability.windup) {
      f.windup={...ability,yaw:a.yaw,due:now+ability.windup,heavy:action==='heavy',
        target:mode==='hunt'?enemies(f)[0]?.id:members.find(id=>id!==f.id)};
    }
    publish();
  }
  return {advance,intent,join,leave,engaged,move,time:()=>now};
}
