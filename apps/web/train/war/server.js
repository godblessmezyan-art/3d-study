import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {surface} from '../airspace.js';
import {WORLD_ID} from '../atlas.js';
import {campaign,citizen,order,tick,contribute} from './campaign.js';
import {places,range} from './atlas.js';
import {finishMission} from './strategy.js';
import {createField} from './field.js';

export function restore(saved) {
  const s=campaign();
  if(!saved)return s;
  if(saved.version>2)throw new Error('Unsupported campaign version');
  if(saved.war&&(!places.has(saved.war.post)||!s.states[saved.war.attack?.id]||!s.states[saved.war.defend?.id]))
    throw new Error('Invalid saved war');
  for(const k of ['serial','time','war','last','next','event','round'])if(saved[k]!=null)s[k]=saved[k];
  for(const k of ['relations','states','lands'])for(const id in s[k])Object.assign(s[k][id],saved[k]?.[id]);
  for(const [key,record] of Object.entries(saved.players||{})){
    const c=citizen(s,key);
    Object.assign(c,record,{rep:{...c.rep,...record.rep},wanted:{...c.wanted,...record.wanted}});
  }
  return s;
}
export function createWar(room,id,send) {
  const dir=join(process.env.SKYBOUND_PROFILES||join(homedir(),'.skybound','profiles',WORLD_ID),'campaigns',WORLD_ID);
  const file=join(dir,'room-'+id+'.json');
  let s,readonly=false;
  try {s=restore(JSON.parse(readFileSync(file,'utf8')));}
  catch(e){if(e.code!=='ENOENT'){readonly=true;console.error('Cannot load campaign',e.message);}}
  s??=campaign();
  const front=createField(s);
  let stamp=room.at,elapsed=0,next=0,visible=false;
  const owner=p=>citizen(s,p.profile.id);
  function flush(){
    if(readonly)return;
    try {
      mkdirSync(dir,{recursive:true,mode:0o700});
      writeFileSync(file+'.tmp',JSON.stringify(s),{mode:0o600});
      renameSync(file+'.tmp',file);
    } catch(e){readonly=true;console.error('Cannot save campaign',e.code);}
  }
  function publish() {
    const {players,...frame}=s;
    for(const p of room.players)if(!p.rider.away&&p.socket?.bufferedAmount<65536)
      send(p,{type:'war',frame,me:owner(p),readonly});
  }
  function advance(now) {
    const dt=now-stamp;
    stamp=now;
    if(readonly||!room.players.size||[...room.players].every(p=>p.rider.away))return;
    elapsed+=dt;
    let changed=false;
    while(elapsed>=1000) {
      elapsed-=1000;
      const before=s.war;
      tick(s,room.cabin.hour,front.local);
      changed=true;
      if(before&&!s.war)room.air?.ceaseFire?.();
      if(s.time%10===0||before!==s.war)flush();
    }
    if(changed)publish();
    if(now>=next) {
      next=now+200;
      const units=front.units(room.combat.time());
      if(units.length||visible)for(const p of room.players)if(p.socket?.bufferedAmount<65536)
        send(p,{type:'army',units});
      visible=units.length>0;
    }
  }
  function intent(p,m) {
    const now=performance.now();
    if(now<(p.commandAt||0))return;
    p.commandAt=now+80;
    if(room.combat.engaged(p))return '请先撤离战斗';
    if(readonly)return '军情存档不可用';
    if(['supply','report'].includes(m.action)){
      const q=p.state;
      if(q?.mode!=='field'||!q.grounded||p.rider.vehicleId||Math.abs(q.y-surface(q.x,q.z)-1.65)>.45)return '需要在目标附近地面站稳';
    }
    const error=order(s,p.profile.id,m,p.state,room.cabin.hour);
    if(error)return error;
    if(m.action==='peace')room.air?.ceaseFire(p.id);
    flush();publish();
  }
  // Anyone may attack a live unit. Only service against the opposing
  // army during a contested battle earns national contribution.
  const canFight=(p,f)=>!readonly&&front.active(f);
  function credit(p,points,unit){
    if(unit&&s.war?.phase==='争夺'&&!owner(p).peace&&owner(p).side!=null&&owner(p).side!==unit.force.id)
      contribute(s,owner(p),Math.ceil(points*.45));
  }
  function wound(f,p,points) {
    if(readonly||!front.active(f))return;
    front.damage(f,f.force.hp[f.slot]!=null?f.force.hp[f.slot]-f.health:f.def.hp-f.health,room.combat.time());
    credit(p,points,f);
  }
  function fleet(player,position) {
    const p=[...room.players].find(p=>p.id===player),w=s.war;
    if(readonly||!p||!w||range(places.get(w.post),position)>420)return;
    const c=owner(p);
    if(c.peace||c.side==null||c.sortie===w.id)return;
    const enemy=c.side===w.attack.id?w.defend:w.attack;
    return {war:w.id,nation:c.side,ally:s.states[c.side].model,enemy:s.states[enemy.id].model};
  }
  function complete(p,kind,position,job) {
    if(readonly)return;
    const c=owner(p);
    if(kind==='fleet') {
      if(!s.war||job?.war!==s.war.id||c.side!==job.nation||c.peace||c.sortie===job.war)return;
      c.sortie=job.war;
      contribute(s,c,38);
    } else if(range(position,s.event)>480||!finishMission(s,c,kind))return;
    flush();publish();
  }
  return {advance,publish,flush,complete,fleet,intent,wound,canFight,credit,get state(){return s;},field:(...args)=>{if(!readonly)front.field(...args);},active:front.active,get:front.get};
}
