import {attach,control} from './reactions.js';
import {gain,study,equipped,careerBonus} from './growth.js';
import {elements} from './spells.js';
import {academy,stationAt,stations} from './campus.js';
import {manifest,lift} from './entities.js';
import {chunkOf} from '../world-config.js';
import {zone} from '../combat/zones.js';
import {healthRatio} from '../vitals.js';
import {fleeRadius} from '../ecology/simulation.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heal=(f,amount)=>{if(f.health)f.health=Math.min(f.caps.health,f.health+amount);};
const order=Object.keys(elements);

export function createSorcery({room,world,roster,group,relocate,animate,reset,publish,clock,mode,phase}){
  const entities=room.magic=[];
  const anchor=f=>entities.find(e=>e.owner===f.id&&e.kind==='anchor');
  function explore(f,p) {
    if(!p.grounded||p.mode!=='field'||p.dropping||p.rest)return;
    const id=chunkOf(p.x,p.z).id;
    if(f.lastCell===id)return;
    f.lastCell=id;
    const visited=f.learn.visited;
    if(visited.length>=256||visited.includes(id)||!world.footing(p,'field'))return;
    visited.push(id);
    gain(f,10);
    return true;
  }
  function warp(f,p) {
    const next={...f.peer.state,x:p.x,z:p.z,y:world.height(p.x,p.z,'field'),speed:0};
    if(!world.footing(next,'field'))return '目的地已被遮挡';
    f.revision++;
    f.warp=f.revision;
    relocate(f.peer,next);
  }
  function lesson(f,m) {
    const now=clock(),p=f.peer.state,place=stationAt(p);
    if(typeof m.key!=='string'&&m.action!=='trial')return '请选择项目';
    if(!world.footing(p,'field')||f.free)return '请在和平状态下站稳';
    if(m.action==='trial'){
      if(place!=='trial')return '请进入试炼阵';
      const index=f.learn.trials%order.length;
      f.trial={end:now+24000,steps:[0,1,2,3].map(i=>order[(i+index)%order.length]),count:0};
    } else if(m.action==='portal'){
      if(place!=='gate'||!Object.hasOwn(stations,m.key)||m.key==='gate'||now<f.cd.portal)return '请在传送大厅启动传送阵';
      const [x,z]=stations[m.key];
      f.cd.portal=now+1500;
      return warp(f,{x:academy.x+x+1.4,z:academy.z+z});
    } else return study(f,m.action,m.key,place);
  }
  function practice(f,s) {
    const station=stationAt(f.peer.state),now=clock();
    if(station==='range'||s&&station==='trial'){
      gain(f,4,s);
      if(!s)return '武技修习 · +4 经验';
      if(station==='trial'&&f.trial?.end>now&&s.damage){
        const t=f.trial;
        t.count=t.steps[t.count]===s.element?t.count+1:0;
        if(t.count===t.steps.length) {
          f.learn.trials++;
          gain(f,85);
          f.trial=null;
          return '试炼通过 · +85 经验';
        }
      }
      return '修习 '+s.name+' · +4 经验';
    }
  }
  function allowed(f,s) {
    const p=f.peer.state;
    if(p.mode!=='field'||lift(entities,f.id,clock()))return '请在户外地面施法';
    if(!world.footing(p,'field'))return '请先站稳';
    if(s.world){
      if(phase()!=='peace'&&!(mode()==='hunt'&&s.id==='ward'))return '交战中只能布置讨伐守护阵';
      if(s.id==='recall'&&!anchor(f))return '请先刻下锚点';
      if(['soar','bridge'].includes(s.id)&&zone(p)==='safe')return '请到野外开阔地带';
    }
    if(s.damage&&mode()==='free'&&zone(p)==='safe')return '安全区不能用魔法对战';
  }
  function release(f,s) {
    const p=f.peer.state,now=clock();
    let note;
    if(s.world){
      gain(f,0,s);
      if(s.id==='recall')note=warp(f,anchor(f));
      else {
        const prior=entities.findIndex(e=>e.kind===s.id&&e.owner===f.id);
        if(prior>=0)entities.splice(prior,1);
        entities.push(manifest(f,s,now));
      }
    } else {
      if(phase()==='peace')note=practice(f,s);
      if(s.shield||s.boost||s.veil)f.buff={end:now+s.duration,shield:s.shield,boost:s.boost,veil:s.veil,element:s.element};
      if(s.cleanse)f.rootUntil=0;
      if(s.charge)f.mana=Math.min(f.caps.mana,f.mana+s.charge);
      if(s.heal) {
        const friends=(mode()==='hunt'?group():[f]).filter(g=>dist(p,g.peer.state)<=s.range&&
          (g===f||world.clear(p,g.peer.state))).sort((a,b)=>healthRatio(a)-healthRatio(b));
        const down=friends.find(g=>!g.health);
        if(s.revive&&down) {
          reset(down);down.health=Math.round(down.caps.health*s.revive/100);animate(down,'revive',720);f.rescued=true;
          note='复苏 · 旅伴重返战场';
        } else for(const g of friends)if(g.health){
          if(g!==f&&g.health<g.caps.health)f.rescued=true;
          heal(g,s.heal);
          if(!s.radius)break;
        }
      }
      if(phase()==='fight'&&!s.damage)gain(f,1,s);
    }
    publish({kind:'spell',id:f.id,spell:s.id,note,travelHeal:phase()==='peace'?s.heal:0,at:{x:p.x,y:p.y,z:p.z}});
  }
  function displace(target,caster,s,reaction){
    if(target.def.rank.includes('首领')||target.routed||target.def.animal&&target.def.flying)return;
    const p=target.peer.state,a=caster.peer.state,d=dist(p,a);
    if(d<.1)return;
    const pull=reaction?.name==='暗影旋涡'?3.2:s.pull;
    const amount=pull?-Math.min(pull,Math.max(0,d-1)):reaction?.name==='超载'?2.5:s.push;
    if(!amount)return;
    for(let step=Math.abs(amount);step>.1;step-=.3){
      const k=step*Math.sign(amount)/d,x=p.x+k*(p.x-a.x),z=p.z+k*(p.z-a.z);
      const next={...p,x,z,y:world.height(x,z)};
      if(target.def.animal&&(dist(next,target.home)>fleeRadius||target.anchor&&dist(next,target.anchor)>fleeRadius))continue;
      if(dist(next,target.home)>36||!world.clear(p,next,true))continue;
      Object.assign(p,next);
      target.path=null;
      break;
    }
  }
  function resist(target,damage) {
    if(target.beast)return damage;
    const now=clock(),p=target.peer.state,b=target.buff;
    damage*=1-careerBonus(target.learn).guard/100;
    if(equipped(target,'knight'))damage*=.88;
    if(target.learn.talents.includes('bark'))damage*=.94;
    if(mode()==='hunt'&&entities.some(e=>e.kind==='ward'&&dist(p,e)<=6&&Math.abs(p.y-e.y)<5))damage*=.65;
    if(b?.end>now) {
      damage*=b.veil||1;
      const absorb=Math.min(b.shield||0,damage);
      if(absorb){b.shield-=absorb;damage-=absorb;}
    }
    return Math.round(damage);
  }
  function hit(f,target,s) {
    const now=clock(),state=target.aura??={};
    const reaction=attach(state,s.element,f.id,now);
    const root=control(state,now,Math.max(s.root||0,reaction?.root||0),target.def?.rank.includes('首领'));
    if(root)target.rootUntil=Math.max(target.rootUntil||0,now+root);
    if(s.burn)state.burn={next:now+1000,left:s.burn,damage:s.burnDamage,owner:f.id};
    gain(f,3,s);
    if(reaction)for(const id of reaction.owners){
      const contributor=roster.get(id);
      if(!contributor)continue;
      gain(contributor,8);
      if(reaction.heal)heal(contributor,reaction.heal);
    }
    return {reaction,bonus:reaction?reaction.bonus+(f.learn.talents.includes('echo')?6:0):0};
  }
  function tick(f) {
    const now=clock();
    if(f.trial&&(now>=f.trial.end||stationAt(f.peer.state)!=='trial')){f.trial=null;return true;}
    if(f.buff&&now>=f.buff.end){f.buff=null;return true;}
  }
  function prune(owner) {
    let changed=false;
    for(let i=entities.length-1;i>=0;i--)if(entities[i].end<=clock()||entities[i].owner===owner){
      entities.splice(i,1);changed=true;
    }
    return changed;
  }
  function travel(f,p){
    if(!entities.length||p.mode!=='field')return;
    const rise=lift(entities,f.id,clock());
    if(rise&&p.grounded)p.y=world.height(p.x,p.z,'field')+rise;
  }
  return {explore,lesson,practice,allowed,release,hit,resist,displace,heal,tick,prune,entities,travel};
}
