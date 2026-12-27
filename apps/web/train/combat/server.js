import {createSorcery} from '../magic/server.js';
import {control} from '../magic/reactions.js';
import {spellFor} from '../magic/spells.js';
import {has,newProgress,resolve,gain,careerBonus,weaponDamage,vitalCaps} from '../magic/growth.js';
import {createVitals,healthRatio,sprintSpeed,cabinSprintSpeed,teaMultiplier} from '../vitals.js';
import {weaponFor,skill,looseArrow,magazine,reloadTime,rifleSpread,rifleDirection} from './armory.js';
import {stanceHeight,combatStance} from './stance.js';
import {rewindMs,recordPose,pastPose} from './lag.js';
import {aimScore} from './target.js';
import {modes,zone,inBounds,crossesFighter} from './zones.js';
import {createEcology} from '../ecology/simulation.js';
import {createRange} from '../ecology/dawn.js';
import {region} from '../land.js';
import {sanctuary} from '../ecology/habitat.js';
import {battlefield} from './world-server.js';
import {aislePoint,places,stand} from '../cabin.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const faces=(a,b,cos)=>-(b.x-a.x)*Math.sin(a.yaw)-(b.z-a.z)*Math.cos(a.yaw)>=distance(a,b)*cos;
const reset=f=>{
  f.ammo??=magazine;
  f.aimSince=null;f.heat=0;f.lastShot=-Infinity;f.history=[];
  f.vitals=createVitals(f,vitalCaps(f.learn));
  Object.assign(f,{rootUntil:0,buff:null,aura:null,travel:0,window:0,action:null,nock:undefined,ready:0,cd:{},windup:null,credit:0,breath:0,running:false});
};

// Only the relay owns this clock. An offline participant freezes the whole
// encounter, including windups, projectiles, resource regeneration and expiry.
export function createCombat(room,emit,relocate,world=battlefield(room),local) {
  const fallen=room.fallen||new Map();
  const roster=new Map(),wild=local?.wild??(room.cabin?createEcology(world,fallen):null);
  const herd=local?.herd??(wild&&createRange((x,z)=>!world.footing({x,z,y:world.height(x,z,'field'),mode:'field',grounded:true},'field')));
  let nextBrain=0,nextWild=0,populated=false;
  function ecology() {
    if(!wild||now<nextBrain||local&&mode!=='hunt')return;
    nextBrain=now+(mode==='hunt'?50:110);
    const watch=[];
    for(const {peer} of roster.values()) {
      if(peer.rider.away)continue;
      if(peer.state?.mode==='field')watch.push(peer.state);
      else if(room.flight && !watch.includes(room.flight))watch.push(room.flight);
    }
    if(room.war) {
      const positions=[];
      for(const {peer} of roster.values())if(!peer.rider.away){
        const pos=room.air?.shipFor(peer.id)?.position??(peer.state?.mode==='field'?peer.state:room.flight);
        if(pos)positions.push(pos);
      }
      room.war.field(now,positions,world,wild.pack);
    }
    if(mode==='hunt'&&wild.pack[0]?.military&&phase==='fight'&&!room.war.active(wild.pack[0]))finish(null,'部队已撤离');
    wild.update(now,watch,room.cabin.hour,group(),phase==='fight'&&mode==='hunt'?strike:null);
    // The local view owns its own visibility budget, route clock and herd.
    if(local)return;
    const observers=watch.filter(p=>(p.mode==='field'||p.landed)&&region(p.x,p.z).dawn);
    const animals=herd.step(now*.001,observers,room.cabin.hour,false,fallen,wild.pack);
    if(now>=nextWild) {
      const entities=wild.list().concat(animals.map(wild.packet));
      const hidden=[...fallen.keys()].filter(id=>id.startsWith('orbit/')||id.startsWith('pasture/'));
      const visible=!!(entities.length||hidden.length);
      if(visible||populated)emit({type:'wild',at:now,entities,hidden});
      populated=visible;nextWild=now+175;
    }
  }
  let now=local?room.at:0,last=room.at,sent=-Infinity,match=0,phase='peace',mode,until,center,winner,reason;
  let members=[],shots=[],paused=false,serial=0,dirty=false;
  // Animal encounters use field collisions even in a village. They never
  // grant damage against a player, resident or a different hunt target.
  let space,lastAttack=0;
  const active=()=>['countdown','fight','result'].includes(phase);
  const engaged=p=>active() && members.includes(p.id);
  const group=()=>members.map(id=>roster.get(id));
  const crowded=(f,p)=>group().some(g=>g!==f && crossesFighter(f.peer.state,p,g.peer.state));
  const valid=(p,area)=>area==='free'||area==='hunt'&&center?.animal?world.footing(p,space):
    zone(p)===(area==='hunt'?'field':area) && world.footing(p);
  const clear=(a,b,walking=false)=>world.clear(a,b,walking,space);
  const inside=p=>inBounds(p,mode,center) && (mode!=='hunt'||center.animal||!sanctuary(p.x,p.z));
  const enemies=f=>mode==='hunt'?wild.pack.filter(g=>g.health).sort((a,b)=>
    distance(f.peer.state,a.peer.state)-distance(f.peer.state,b.peer.state)):group();
  const magic=createSorcery({room,world,roster,group,relocate,animate,reset,publish,
    clock:()=>now,mode:()=>mode,phase:()=>phase});
  function publish(event) {
    sent=now;
    dirty=false;
    const fighters=Array.from(roster.values(),f=>({
      id:f.id,seq:f.seq,weapon:f.weapon,ammo:f.weapon==='rifle'?f.ammo:undefined,drawn:f.drawn,action:f.action,nock:f.nock,revision:f.revision,free:f.free,
      health:f.health,stamina:f.stamina,exhausted:f.exhausted,mana:f.mana,caps:f.caps,cd:f.cd,ready:f.ready,
      score:f.score,direct:f.resumeDraw||undefined,rootUntil:f.rootUntil,receipts:f.receipts.length?f.receipts:undefined,
      learn:{...f.learn,visited:undefined},trial:f.trial,buff:f.buff,mark:f.aura?.mark,warp:f.warp,
      pose:engaged(f.peer)||f.warp||f.action?.spell?f.peer.state:undefined
    }));
    emit({type:'combat',at:now,match,phase,mode,space,members,center,until,paused,winner,reason,fighters,shots,event,magic:magic.entities,
      targets:mode==='hunt'?wild.pack.map(wild.packet):undefined});
  }
  function animate(f,kind,duration) {
    f.nock=undefined;
    f.action={kind,start:now,end:now+duration,serial:++serial};
    f.ready=Math.max(f.ready,now+duration);
    dirty=true;
  }
  function peace(disengage=false) {
    if(mode==='hunt')wild.stop(now);
    for(const f of group()) {
      const cooldowns=f.resumeDraw?f.cd:null;
      reset(f);
      if(cooldowns)f.cd=cooldowns;
      if(!disengage) {
        f.drawn=!!f.resumeDraw&&mode==='hunt'&&!!f.weapon;
        f.free=f.resumeDraw=false;
        if(mode==='free')f.nextFree=now+2500;
      } else f.drawn=f.free;
    }
    members=[];shots=[];paused=false;
    mode=space=center=until=winner=reason=undefined;
    phase='peace';
    dirty=true;
  }
  function finish(victor,why,event) {
    if(phase==='result')return;
    phase='result';winner=victor?.id;reason=why;until=now+(mode==='hunt'&&group().every(f=>f.resumeDraw&&f.health)?1050:4200);shots=[];
    if(victor&&mode!=='free'){victor.score++;gain(victor,35);}
    for(const f of group()){
      f.nock=undefined;
      f.windup=null;
      if(f.resumeDraw&&f.health)continue;
      animate(f,f.health<=0?'down':'sheathe',f.health<=0?2600:520);
      f.drawn=false;
    }
    publish(event);
  }
  function withdraw(f) {
    // Leave the other hunter in control of the encounter. A walking exit
    // keeps the weapon drawn and its cooldowns, but cancels pending attacks.
    members=members.filter(id=>id!==f.id);
    const event={kind:'withdraw',id:f.id},cd=f.cd;
    reset(f);
    f.cd=cd;
    f.resumeDraw=false;
    if(!members.length) {
      peace();
      match++;
    } else {
      shots=shots.filter(s=>s.owner!==f.id);
      for(const target of wild.pack) {
        if(target.aura?.burn?.owner===f.id)target.aura.burn=null;
        if(target.aura?.mark?.owner===f.id)target.aura.mark=null;
      }
      if(!group().some(g=>g.health))return finish(null,'讨伐失败',event);
    }
    publish(event);
  }
  function leave(peer,permanent) {
    if(members.includes(peer.id)) {
      if(permanent || phase==='invite')peace();
      else paused=true;
    }
    for(const f of roster.values()){
      if(paused||f.peer===peer)f.nock=undefined;
      if(paused||f.peer===peer)f.history=[];
      if(phase==='peace')f.free=false;
    }
    shots=shots.filter(s=>!s.attack.practice||s.owner!==peer.id);
    if(permanent){magic.prune(peer.id);roster.delete(peer.id);peer.profile?.close?.();}
    publish();
  }
  function join(peer) {
    if(!roster.has(peer.id)) {
      const f={peer,id:peer.id,learn:peer.profile?.learn||newProgress(),seq:0,receipts:[],revision:0,score:0,weapon:'sword',drawn:false,nextInvite:0,free:false,nextFree:0};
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
      const next={...p,x,z,y:world.height(x,z,space)};
      if(inside(next) && !crowded(f,next) && clear(p,next,true)){dest=next;break;}
    }
    if(dest===p)return;
    f.revision++;
    f.credit=0;
    relocate(f.peer,dest);
  }
  function move(peer,p,revision) {
    const f=roster.get(peer.id);
    combatStance(f,p,now);
    if(!f.drawn||f.weapon!=='rifle'||p.passing||p.dropping||p.mount||f.action?.kind==='reload')delete p.aiming;
    if(p.aiming)p.running=false;
    function accepted(){
      f.aimSince=p.aiming?(f.aimSince??now):null;
      return true;
    }
    if(p.mount && (f.drawn || engaged(peer) || phase==='invite'))return false;
    if(!engaged(peer)) {
      if(f.warp){
        if(revision!==f.warp)return false;
        f.warp=null;
      }
      magic.travel(f,p);
      if(magic.explore(f,p))dirty=true;
      if(f.drawn && (p.mode!==peer.state?.mode||p.passing||p.place||p.rest||p.dropping)){
        f.drawn=f.free=false;f.action=f.windup=null;f.nock=undefined;f.ready=0;dirty=true;
      }
      if(phase==='invite' && members.includes(peer.id) && zone(p)!==mode)peace();
      return accepted();
    }
    if(paused || revision!==f.revision)return false;
    const a=peer.state,d=distance(p,a);
    const frozen=phase!=='fight' || now<f.rootUntil || ['hit','dodge','down','revive'].includes(f.action?.kind);
    const outside=!inside(p);
    const leaving=outside && mode==='hunt' && !frozen && f.health>0 && d>0;
    // Validate the crossing as ordinary field movement, including at the
    // edge of a sanctuary. Only an accepted step can end participation.
    const passage=leaving?'field':space;
    if(p.mode!==(space||'field')||!p.grounded||p.passing||d>(frozen?.001:f.credit+.001)||
       (outside&&!leaving) || (d>0 && (crowded(f,p)||!world.footing(p,passage)||!world.clear(a,p,true,passage))) ||
       (!d && Math.abs(p.y-a.y)>.02)) {
      f.revision++;
      dirty=true;
      return false;
    }
    p.y=d?world.height(p.x,p.z,passage):a.y;
    f.credit=Math.max(0,f.credit-d);
    // Sprint consumption depends on accepted displacement, not the running bit.
    f.travel+=d;
    if(leaving)withdraw(f);
    return accepted();
  }
  function award(target) {
    const {def,home}=target,{coins,item,shards,relic}=def.loot;
    for(const hero of group()) {
      const points=target.credit.get(hero.id)||0;
      if(!points&&!hero.rescued)continue;
      if(def.id==='dragon')room.war?.complete(hero.peer,'boss',home);
      gain(hero,def.rank.includes('首领')?120:40);
      hero.receipts.push({owner:hero.id,match,source:target.id,species:def.id,at:Date.now(),
        points,item,shards,relic,first:coins,bounty:coins*2,
        coins:Math.round(coins*(.65+.15*home.danger+.4*points/def.hp))});
      // Only this fight needs replay on resume. A live pack can have multiple kills.
      hero.receipts=hero.receipts.filter(r=>r.match===match);
    }
  }
  function strike(f,target,attack,source) {
    if(phase!=='fight'||!target.health||(mode==='free'&&!f.free))return;
    if(attack.spell&&mode==='free'&&(zone(target.peer.state)==='safe'||zone(f.peer.state)==='safe'))return;
    if(target.action?.kind==='dodge' && now-target.action.start<390) {
      publish({kind:'miss',id:target.id});
      return;
    }
    const b=target.peer.state;
    const blocking=target.beast?target.state==='block':
      target.action?.kind==='block'&&target.action.end>now;
    const guard=blocking && faces(b,source,.22) && target.stamina>=8;
    const {reaction,bonus}=attack.spell&&!guard&&!attack.secondary?magic.hit(f,target,attack):{bonus:0};
    const raw=guard?(target.weapon==='shield'?0:Math.round(attack.damage*.16)):attack.damage+bonus;
    const damage=magic.resist(target,raw);
    const points=Math.min(damage,target.health);
    if(!guard&&attack.tech&&attack.root&&points){
      const hold=control(target.aura??={},now,attack.root,target.def?.rank.includes('首领'));
      if(hold)target.rootUntil=Math.max(target.rootUntil||0,now+hold);
    }
    target.health-=points;
    if(points&&!guard&&!attack.spell&&!attack.secondary&&!f.beast)gain(f,3);
    if(attack.leech&&f.health)magic.heal(f,Math.round(points*attack.leech));
    const event={kind:guard?'guard':'hit',id:target.id,owner:f.id,damage:points,spell:attack.spell,reaction,
      at:attack.spell?{x:b.x,y:b.y,z:b.z}:undefined};
    if(target.beast) {
      // Split the effective bonus before awarding a lethal hit. Total credit
      // stays equal to HP removed, even on overkill.
      const ally=reaction?.owners.length===2&&roster.get(reaction.owners[0]);
      const share=ally?Math.min(points,Math.ceil(Math.min(points,bonus)/2)):0;
      if(share)target.credit.set(ally.id,(target.credit.get(ally.id)||0)+share);
      wild.damage(target,f,points-share,now,guard);
      if(!guard&&target.health&&(attack.spell||attack.tech))magic.displace(target,f,attack,reaction);
      if(target.military) {
        room.war.wound(target,f.peer,points-share);
        if(share)room.war.credit(ally.peer,share);
      } else if(!target.health&&target.def.loot)award(target);
      publish({...event,beast:true});
      if(wild.pack.every(g=>!g.health))finish(null,target.def.animal?'狩猎成功':'讨伐成功');
      return reaction;
    }
    if(guard) {
      target.stamina-=8;
      target.breath=now+650;
    } else if(!attack.secondary&&damage&&!attack.rapid) {
      target.windup=null;
      if(!attack.spell&&!attack.tech&&attack.root)target.rootUntil=now+attack.root;
      animate(target,'hit',attack.heavy?510:300);
      const d=distance(b,source)||1;
      const sign=attack.pull?-1:1;
      shift(target,sign*(b.x-source.x)/d,sign*(b.z-source.z)/d,attack.pull?Math.min(attack.pull,Math.max(0,d-1)):attack.push);
    }
    publish(event);
    if(!target.health) {
      if(!f.beast)finish(f,'击倒');
      else if(group().some(g=>g.health))animate(target,'down',12000);
      else finish(null,'讨伐失败');
    }
  }

  function impact(f,foe,attack,source) {
    const reaction=strike(f,foe,attack,source);
    const radius=Math.max(attack.splash||0,attack.chain||0,reaction?.radius||0);
    if(!radius||phase!=='fight')return;
    const center=foe.peer.state;
    for(const other of enemies(f)){
      const b=other.peer.state;
      if(other===foe||other===f||distance(center,b)>radius||!clear(center,b))continue;
      strike(f,other,{spell:attack.spell,secondary:true,push:0,damage:Math.round((reaction?.bonus||attack.damage)*.65)},center);
      if(phase!=='fight')break;
    }
  }
  function release(f) {
    const attack=f.windup;
    f.windup=null;
    const a=f.peer.state;
    if(attack.spell){
      if(!f.drawn||!canDraw(f.peer)||f.peer.rider.away||magic.allowed(f,attack))return;
      if(attack.practice&&phase!=='peace'&&mode!=='free')return;
      magic.release(f,attack);
      if(attack.practice||!attack.damage)return;
    }
    if(attack.practice){
      if(!f.drawn||!canDraw(f.peer)||f.peer.rider.away)return;
    }else if(!f.drawn || (mode==='free'&&!f.free) || !inside(a) || !valid(a,mode))return;
    if(attack.lunge&&now>=f.rootUntil){
      let reach=attack.lunge;
      if(mode==='hunt')for(const enemy of enemies(f)){
        const b=enemy.peer.state;
        if(faces({...a,yaw:attack.yaw},b,attack.cos))reach=Math.min(reach,distance(a,b)-.9);
      }
      if(reach>0)shift(f,-Math.sin(attack.yaw),-Math.cos(attack.yaw),reach);
    }
    const origin=f.peer.state;
    if(attack.velocity) {
      const target=(mode==='hunt'?wild.pack.find(g=>g.id===attack.target):roster.get(attack.target))?.peer.state;
      // A steep shot at a bird or fish still has to travel the full 3D
      // distance. Preserve the established level-ground PvP and boss aim.
      const steep=mode==='hunt'&&center.animal;
      const rise=target?(target.y-a.y)/Math.max(steep?.01:.5,distance(target,a)):0;
      const horizontal=attack.manual?Math.cos(attack.pitch):steep?1/Math.hypot(1,rise):1;
      const slope=attack.manual?Math.sin(attack.pitch):steep?rise*horizontal:Math.max(-.5,Math.min(.5,rise));
      shots.push({owner:f.id,x:a.x,y:a.y+stanceHeight(a),z:a.z,dx:-Math.sin(attack.yaw)*horizontal,dz:-Math.cos(attack.yaw)*horizontal,
        slope,remaining:attack.range,attack,serial:++serial,kind:attack.spell||f.weapon,space:a.mode});
      dirty=true;
      return;
    }
    for(const foe of enemies(f)) {
      const b=foe.peer.state;
      const d=distance(origin,b);
      if(foe===f || (!foe.beast&&!valid(b,mode)) || Math.abs(origin.y-b.y)>1.45 || d>attack.range+(foe.def?.radius||0) ||
        !attack.radius&&(!faces({...origin,yaw:attack.yaw},b,attack.cos) ||
          attack.manual&&Math.abs(attack.pitch-Math.atan2(b.y-origin.y-.45,d))>.87) || !clear(origin,b))continue;
      impact(f,foe,attack,origin);
      if(!(attack.radius||attack.cleave)||phase!=='fight')break;
    }
  }
  function flight(s,dt) {
    const step=Math.min(s.remaining,s.attack.velocity*dt);
    const n=Math.ceil(step/.13);
    // Preserve flight time and sweep the same world geometry. Only the
    // opponent capsule is sampled in the shooter's delayed view.
    const delay=s.attack.rewind||0;
    const targets=s.attack.practice?[]:enemies(roster.get(s.owner)).filter(f=>f.id!==s.owner);
    const poses=targets.map(f=>delay?pastPose(f,match,now-delay):f.peer.state);
    for(let i=0;i<n;i++) {
      const next={x:s.x+s.dx*step/n,z:s.z+s.dz*step/n,y:s.y+s.slope*step/n};
      if(!world.clear(s,next,false,s.attack.practice?s.space:space))return false;
      Object.assign(s,next);
      if(s.attack.practice)continue;
      for(let j=0;j<targets.length;j++) {
        const foe=targets[j],b=poses[j],current=foe.peer.state;
        const height=s.y-b.y-stanceHeight(b);
        if(distance(s,b)<.48+(foe.def?.radius||0) &&
          (s.attack.manual?height>=(b.crouched?-1:-1.45)&&height<.32+(foe.def?.radius||0):Math.abs(height)<1) &&
          (foe.beast||valid(b,mode)) && clear(s,b) &&
          (b===current||valid(current,mode)&&clear(s,current))) {
          impact(roster.get(s.owner),foe,s.attack,{x:s.x-s.dx,z:s.z-s.dz});
          return false;
        }
      }
    }
    s.remaining-=step;
    return s.remaining>0;
  }
  function tick(dt) {
    if(phase==='fight'&&mode!=='hunt'&&members.some(id=>roster.get(id).peer.rtt!=null)){
      for(const id of members)recordPose(roster.get(id),match,now);
    }
    if(phase==='invite' && now>=until)peace();
    if(phase==='countdown' && now>=until) {
      phase='fight';until=now+modes[mode].duration;dirty=true;
    }
    if(phase==='fight' && mode!=='free' && now>=until) {
      const best=Math.max(...group().map(healthRatio));
      const leaders=group().filter(f=>healthRatio(f)===best);
      finish(mode!=='hunt'&&leaders.length===1?leaders[0]:null,'时间到');
    }
    if(phase==='result' && now>=until)peace();
    // One player leaving their switch on must not keep an idle traveller
    // locked out of the rest of the game. Both armed players may spar indefinitely.
    if(mode==='free'&&phase==='fight'&&now-lastAttack>=12000&&group().some(f=>!f.free)){
      peace(true);
      match++;
    }
    if(magic.prune())dirty=true;
    ecology();
    if(phase==='fight'){
      for(const target of mode==='hunt'?wild.pack:group()){
        const burn=target.aura?.burn;
        if(!burn||now<burn.next||!target.health)continue;
        burn.next=now+1000;
        if(!--burn.left)target.aura.burn=null;
        const caster=roster.get(burn.owner);
        if(caster)strike(caster,target,{spell:'fire0',secondary:true,damage:burn.damage,push:0},caster.peer.state);
        if(phase!=='fight')break;
      }
    }
    for(const f of roster.values()) {
      if(magic.tick(f))dirty=true;
      if(f.action && now>=f.action.end) {
        if(f.action.kind==='reload'&&f.weapon==='rifle')f.ammo=magazine;
        if(f.action.kind==='down') {
          reset(f);
          animate(f,'revive',1150);
        } else f.action=null;
        dirty=true;
      }
      const practice=phase==='peace'&&f.drawn;
      if(!practice&&(phase!=='fight'||!members.includes(f.id)))continue;
      if(!f.health)continue;
      const capped=f.exhausted||!f.stamina;
      const sprint=space==='walk'?cabinSprintSpeed:sprintSpeed;
      f.credit=Math.min(2.25,f.credit+dt*(capped?4.75:sprint*teaMultiplier));
      f.window+=dt;
      if(f.window>=.15){
        f.running=f.travel>(space==='walk'?2.6:4.8)*f.window;
        if(practice&&f.stamina<f.caps.stamina)dirty=true;
        if(f.running || now>=f.breath)f.vitals.update(f.window,false);
        f.window=f.travel=0;
      }
      if(f.mana<f.caps.mana){
        f.mana=Math.min(f.caps.mana,f.mana+dt*(6+f.learn.attributes.will*.4+careerBonus(f.learn).regen));
        if(practice&&(now-sent>=150||f.mana===f.caps.mana))dirty=true;
      }
      if(f.windup && now>=f.windup.due)release(f);
    }
    if(shots.length) {
      for(const s of [...shots]) {
        if(!flight(s,dt)){shots=shots.filter(other=>other!==s);dirty=true;}
        if(!shots.length)break;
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
    if(dirty || ((active()||shots.length) && now-sent>=(shots.length?45:150)))publish();
  }
  function canDraw({state:p,rider}) {
    return p && (p.mode==='walk'||p.mode==='field') && !p.passing && !p.dropping &&
      p.grounded && !p.place && !p.rest && !rider.place && !rider.rest;
  }
  function toggleFree(f,enabled) {
    if(typeof enabled!=='boolean'||enabled===f.free)return;
    const fighting=mode==='free'&&phase==='fight'&&engaged(f.peer);
    if(phase!=='peace'&&!fighting)return;
    if(!enabled) {
      f.nock=undefined;
      f.free=false;
      f.windup=null;
      for(const g of roster.values())if(g.aura){
        if(g.aura.burn?.owner===f.id)g.aura.burn=null;
        if(g.aura.mark?.owner===f.id)g.aura.mark=null;
      }
      shots=shots.filter(s=>s.owner!==f.id);
      if(fighting&&!group().some(g=>g.free)) {
        peace();
        match++;
      }
      return publish();
    }
    const p=f.peer.state;
    if(!f.weapon||!f.drawn||!canDraw(f.peer))return '请先站稳并拔出武器';
    if(now<f.nextFree)return '刚结束对战，请稍后再开启';
    if(!world.footing(p,p.mode))return '请移到可站立的空地';
    f.nock=undefined;
    f.free=true;
    publish();
  }
  // Toggling damage does not seize another player's camera. Only a nearby
  // attack starts a shared encounter. Targets need neither a weapon nor PvP enabled.
  function beginFree(f,ability) {
    const p=f.peer.state;
    if(!world.footing(p,p.mode))return false;
    const others=[];
    for(const g of roster.values()) {
      const {peer}=g,{state,rider}=peer;
      if(g===f||rider.away||rider.vehicleId||!state||state.passing||rider.rest||state.rest)continue;
      const seat=p.mode==='walk'&&places[rider.place];
      const next=seat?{...state,...aislePoint(seat.mode,seat.eye[2]),mode:'walk',place:null,grounded:true,speed:0}:state;
      if(ability.spell&&zone(next)==='safe')continue;
      if(next.mode!==p.mode||distance(p,next)>ability.range+1||!world.footing(next,p.mode))continue;
      if(seat) {
        if(distance(p,next)>ability.range||!faces(p,next,ability.cos)||!world.clear(p,next,false,'walk'))continue;
        stand(rider);
        g.revision++;
        relocate(peer,next);
      }
      others.push(g);
    }
    if(!others.length)return false;
    space=p.mode;
    mode='free';
    phase='fight';
    match++;
    members=[f,...others].map(g=>g.id);
    for(const member of group()) {
      member.nock=undefined;
      delete member.peer.state.mount;
      delete member.peer.state.mountYaw;
      member.drawn=!!member.weapon;
      member.credit=member.travel=member.window=0;
    }
    return true;
  }
  function intent(peer,m) {
    const f=roster.get(peer.id);
    const stopFree=mode==='free'&&phase==='fight'&&engaged(peer)&&m.action==='free'&&m.enabled===false;
    // Independent switches can cross the first attack in transit. Never
    // carry an attack or other action over a match boundary.
    const switching=mode==='free'&&phase==='fight'&&engaged(peer)&&m.action==='free'&&m.match===match-1;
    if(!f || (paused&&!stopFree) || peer.rider.away || !Number.isSafeInteger(m.seq) || m.seq<=f.seq ||
      m.seq>f.seq+1024 || (m.match!==match&&!switching))return;
    f.seq=m.seq;
    const action=m.action,a=peer.state;
    // Match each release to a live draw. A hit, cancellation or equipment
    // change invalidates it, even if the button stays down through recovery.
    let draw;
    if(m.nock!==undefined){
      if(!f.nock||m.nock!==f.nock.seq||action!=='cancelBow'&&action!==f.nock.kind)return;
      draw=f.nock;
      f.nock=undefined;
      dirty=true;
      if(action==='cancelBow')return publish();
    }
    if(a?.mount && !engaged(peer)&&!(action==='equip'&&m.stowed===true))return '请先收起地面载具';
    if(action==='free')return toggleFree(f,m.enabled);
    const joining=mode==='hunt'&&phase==='fight'&&!engaged(peer);
    function beginHunt(ability) {
      const direct=!!ability;
      if(!wild||!(phase==='peace'||joining)||!a||a.mode!=='field'||typeof m.target!=='string')return false;
      const target=joining?wild.pack.find(g=>g.id===m.target):
        wild.get(m.target)||room.war?.get(m.target)||(fallen.has(m.target)?null:herd.get(m.target,a,now,room.cabin.hour));
      const b=target?.peer.state,animal=target?.def?.animal;
      if(direct&&(!target||target.military||!Number.isFinite(aimScore(a,b,target.def.radius||0,ability))))return false;
      if(target?.military&&!room.war.canFight(peer,target))return false;
      const origin=joining?center:animal?b:target?.home;
      if(!target?.health || !f.weapon || !f.drawn ||
        !(animal?canDraw(peer)&&a.mode==='field'&&world.footing(a,'field'):valid(a,'hunt')&&!sanctuary(a.x,a.z)) ||
        distance(a,b)>modes.hunt.invite || !world.clear(a,b,false,animal?'field':undefined) ||
        distance(a,origin)>modes.hunt.leash)
        return false;
      if(!joining) {
        match++;phase='fight';mode='hunt';until=now+modes.hunt.duration;
        space=animal?'field':undefined;
        center={x:origin.x,z:origin.z,animal};wild.start(target,f,now);
      }
      for(const fighter of roster.values()){
        if(!joining)fighter.nock=undefined;
        fighter.free=false;
        if(fighter.windup?.practice)fighter.windup=null;
      }
      members.push(f.id);
      f.resumeDraw=direct;
      f.rescued=false;
      if(direct)f.credit=f.travel=f.window=0;
      else {reset(f);animate(f,'draw',440);}
      return true;
    }
    if(action==='hunt' && wild && (phase==='peace'||joining)) {
      const unit=room.war?.get(m.target);
      if(unit&&!room.war.canFight(peer,unit))return '请先应征，和平旅人不能攻击军团';
      if(!beginHunt())return '请拔出武器，在目标 30 米内的开阔地发起讨伐';
      return publish();
    }
    if(action==='invite' && phase==='peace' && now>=f.nextInvite) {
      f.nextInvite=now+2400;
      const foe=roster.get(m.target),b=foe?.peer.state,area=zone(a);
      if(!foe || foe===f || foe.peer.rider.away || b?.mount || !modes[area] || zone(b)!==area ||
        !f.weapon || !foe.weapon || distance(a,b)<1 || distance(a,b)>modes[area].invite ||
        !valid(a,area)||!valid(b,area)||!world.clear(a,b))return '请双方装备武器，在同一片空地相距 1 至 '+(modes[area]?.invite||12)+' 米站好';
      f.nock=foe.nock=undefined;
      f.free=foe.free=false;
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
      if(mode==='free')return toggleFree(f,false);
      if(mode==='hunt')return finish(null,'撤离战场');
      const remaining=group().filter(g=>g!==f);
      return finish(remaining.length===1?remaining[0]:null,'认输');
    }
    if(!joining && phase!=='peace' && (phase!=='fight'||!engaged(peer)))return;
    if(now<f.ready)return;
    if(['vocation','retrain','path','attribute','talent','learn','specialize','trial','portal'].includes(action)&&phase==='peace'&&canDraw(peer)){
      const error=magic.lesson(f,m);
      if(error)return error;
      return publish();
    }
    if(action==='equip') {
      if(!weaponFor(m.weapon) && !(phase==='peace' && m.weapon===null))return;
      if(m.weapon===f.weapon)return;
      const wasDrawn=f.drawn;
      f.weapon=m.weapon;
      f.aimSince=null;
      f.drawn=!!f.weapon && (engaged(peer)||canDraw(peer)&&!m.stowed);
      if(!f.drawn)f.free=false;
      if(f.drawn||wasDrawn)animate(f,f.drawn?'draw':'sheathe',450);
      return publish();
    }
    if((phase==='peace'||joining) && action==='draw' && f.weapon && canDraw(peer)) {
      f.drawn=typeof m.drawn==='boolean'?m.drawn:!f.drawn;
      if(!f.drawn)f.free=false;
      animate(f,f.drawn?'draw':'sheathe',490);
      return publish();
    }
    let practice=(phase==='peace'||joining&&(action==='nock'||!!m.target&&['attack','heavy','tech','cast'].includes(action)))&&f.drawn&&canDraw(peer);
    if(!practice&&(!engaged(peer)||!f.health||phase!=='fight' || !f.drawn || !inside(a) || !valid(a,mode)))return;
    if(action==='reload'){
      if(f.weapon!=='rifle'||f.ammo>=magazine)return;
      f.aimSince=null;
      animate(f,'reload',reloadTime);
      return publish();
    }
    if(action==='nock'){
      const kind=m.heavy===true?'heavy':'attack';
      // A fresh sequence supersedes a lost cancellation without inheriting
      // any draw time from the previous press.
      if(f.weapon!=='bow'||now<f.cd[kind]||f.stamina<skill(weaponFor('bow'),kind).cost)return;
      f.nock={kind,start:now,seq:f.seq};
      return publish();
    }
    if(action==='dodge'&&now<f.rootUntil)return;
    if(mode==='hunt' && !joining && action==='rescue') {
      const down=group().find(g=>!g.health&&distance(a,g.peer.state)<4.5&&world.clear(a,g.peer.state));
      if(!down || f.stamina<18)return '靠近倒地旅伴至 4.5 米内，救援需 18 精力';
      f.stamina-=18;f.rescued=true;animate(f,'block',950);
      reset(down);down.health=Math.round(down.caps.health*.55);animate(down,'revive',720);
      return publish();
    }
    function engage(ability) {
      if(!practice||!ability.damage)return;
      if(!f.free&&beginHunt(ability))practice=false;
      else if(f.free&&!joining&&(!ability.spell||zone(a)!=='safe')&&beginFree(f,ability))practice=false;
    }
    if(action==='cast'){
      const s=spellFor(m.spell);
      if(!has(f.learn,s))return '尚未习得此术';
      const error=magic.allowed(f,s);
      if(error)return error;
      const ability=resolve(f,s,now);
      if(now<f.cd[s.id])return '法术冷却中';
      if(f.mana<ability.mana)return '魔力不足';
      engage(ability);
      if(joining&&practice)return publish();
      if(mode==='free'&&ability.damage) {
        if(f.free)lastAttack=now;
        else practice=true;
      }
      f.cd[s.id]=now+ability.cooldown;
      f.mana-=ability.mana;
      animate(f,'cast',ability.period);
      Object.assign(f.action,{spell:s.id,windup:ability.windup});
      f.windup={...ability,practice,yaw:a.yaw,pitch:a.pitch,manual:m.manual===true,due:now+ability.windup,
        target:mode==='hunt'?enemies(f)[0]?.id:members.find(id=>id!==f.id)};
      return publish();
    }
    const weapon=weaponFor(f.weapon),ability=skill(weapon,action);
    if(!ability || now<f.cd[action] || f.stamina<ability.cost || f.mana<(ability.mana||0))return;
    const shot=f.weapon==='rifle'&&!!ability.damage;
    if(shot&&!f.ammo)return;
    const charge=draw?looseArrow(ability,action,now-draw.start):undefined;
    if(ability.damage)ability.damage=weaponDamage(f.learn,ability.damage);
    engage(ability);
    if(joining&&practice)return publish();
    if(mode==='free'&&ability.damage) {
      if(f.free)lastAttack=now;
      else practice=true;
    }
    if(shot){
      f.ammo--;
      const steady=a.aiming&&f.aimSince!=null?Math.min(1,(now-f.aimSince)/140):0;
      const heat=Math.max(0,f.heat-(now-f.lastShot)/870);
      const cone=rifleSpread(a,steady,heat);
      Object.assign(ability,rifleDirection(a,cone));
      if(!practice&&mode!=='hunt')ability.rewind=rewindMs(peer);
      f.heat=Math.min(1,heat+.44);
      f.lastShot=now;
    }
    f.cd[action]=now+ability.cooldown;
    f.stamina-=ability.cost;
    if(f.stamina<=0)f.exhausted=true;
    f.breath=now+740;
    f.mana-=ability.mana||0;
    animate(f,action,ability.period);
    if(draw)f.action.charge=charge;
    if(ability.windup)f.action.windup=ability.windup;
    // Practice projectiles can hit scenery, never a fighter, even if a fight
    // starts while the arrow is still travelling.
    if(!practice&&action==='dodge') {
      shift(f,Math.sin(a.yaw),Math.cos(a.yaw),1.52);
    } else if((!practice||f.weapon==='bow'||shot)&&(ability.windup||draw)) {
      f.windup={yaw:a.yaw,pitch:a.pitch,...ability,practice,rapid:shot&&action==='attack',manual:shot||m.manual===true,due:now+ability.windup,
        heavy:action==='heavy',tech:action==='tech',
        target:mode==='hunt'?enemies(f)[0]?.id:members.find(id=>id!==f.id)};
      if(draw)release(f);
    }
    const note=practice&&phase==='peace'&&ability.damage&&magic.practice(f);
    publish(note?{kind:'training',id:f.id,note}:undefined);
  }
  function canOpen(peer,message) {
    if(mode!=='free'||phase!=='fight'||paused||!engaged(peer)||!message.value)return false;
    return space==='walk'?message.action==='switch'&&['cabDoor','bedDoor'].includes(message.id):
      message.action==='entrance';
  }
  function canEmbark(peer) {
    const f=roster.get(peer.id);
    return f&&!f.drawn&&!f.trial&&!f.warp&&!f.windup&&!members.includes(peer.id);
  }
  function sortie(ids,xp) {
    for(const id of ids)if(roster.has(id))gain(roster.get(id),xp);
    publish();
  }
  return {advance,intent,join,leave,engaged,canOpen,move,canEmbark,sortie,time:()=>now};
}
