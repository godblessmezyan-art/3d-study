import {createCombat} from './server.js';
import {arena} from './grounds.js';
import {playerSnapshot} from '../snapshots.js';
import {newProgress,ranks} from '../magic/growth.js';

export function rollOpponent(random=Math.random){
  const roll=Math.floor(random()*10),rank=roll%5,mage=roll>=5;
  const vocation=mage?'mage':'warrior';
  return {mage,rank,weapon:mage?'staff':'sword',title:ranks[rank].tier+(mage?'法师':'战士'),
    learn:{...newProgress(),xp:ranks[rank].xp,vocation,path:mage?'mage':'blade'}};
}

// A private, throwaway match. Both fighters use the same intent, movement,
// resource, hit and recovery checks as a room. No profiles or rewards.
export function sparring(world,handle,notice,rival=rollOpponent()){
  const fighter=(id,side)=>({id,rider:{},state:{mode:'field',grounded:true,
    x:arena.x,y:arena.y+1.65,z:arena.z+side*3.2,yaw:side>0?0:Math.PI,pitch:-.1,speed:0,outside:true}});
  const player=fighter('trainee',1),bot=fighter('knight',-1);
  const {rank,mage}=rival;
  bot.profile={learn:rival.learn};
  let now=0,state,botSeq=0,next=0,turn=0;
  const sim=createCombat({at:0},event=>{
    if(event.type!=='combat')return;
    state=structuredClone(event);
    if(['countdown','fight','result'].includes(state.phase))handle(state);
  },(peer,p)=>{peer.state=p;});
  function start(){
    world.motion.restore(player.state);
    sim.join(player);sim.join(bot);
    const weapon=world.adventure.inventory.weapon;
    if(weapon!=='sword')sim.intent(player,{seq:1,match:0,action:'equip',weapon});
    if(mage)sim.intent(bot,{seq:++botSeq,match:0,action:'equip',weapon:rival.weapon});
    sim.intent(player,{seq:2,match:0,action:'invite',target:bot.id});
    sim.intent(bot,{seq:++botSeq,match:state.match,action:'accept'});
    if(state.phase!=='countdown')throw Error('无法进入竞技场');
  }
  function move(){
    const p=playerSnapshot(world.motion);
    if(sim.move(player,p,p.revision))player.state=p;
  }
  function send(message){
    move();
    const error=sim.intent(player,message);
    if(error)notice(error);
  }
  function step(dt){
    if(!world.battle.weaponsReady||globalThis.document?.querySelector('dialog[open]'))return;
    const elapsed=Math.min(100,dt*1000);
    if(state.phase==='result'){
      // Let the last animations finish without advancing to the room reset.
      now=Math.min(state.until,now+elapsed);
      return;
    }
    now+=elapsed;
    move();
    sim.advance(now);
    if(state.phase!=='fight')return;
    const knight=state.fighters[1],p=bot.state;
    const dx=p.x-player.state.x,dz=p.z-player.state.z,d=Math.hypot(dx,dz);
    const yaw=Math.atan2(dx,dz);
    const frozen=knight.rootUntil>now||['hit','dodge'].includes(knight.action?.kind);
    const close=mage?3.7:1.42,far=mage?5.1:2.08;
    const edge=Math.hypot(p.x-arena.x,p.z-arena.z)>arena.radius-2;
    const speed=frozen?0:d>far?3+rank*.21:d<close&&!edge?-(mage?2.25:1.6):0;
    const side=frozen||edge||d>far+1?0:Math.sin(now*.002)*(.64+rank*.14);
    const advance=elapsed/1000;
    const q={...p,yaw,speed:Math.hypot(speed,side),
      x:p.x+advance*(side*Math.cos(yaw)-speed*Math.sin(yaw)),
      z:p.z-advance*(side*Math.sin(yaw)+speed*Math.cos(yaw))};
    if(sim.move(bot,q,knight.revision))bot.state=q;
    else p.yaw=yaw;
    if(frozen||knight.action||now<next||d>(mage?14:4.4))return;
    let action,spell;
    if(mage){
      if(d<2.7&&rank>1&&!(knight.cd.dodge>now))action='dodge';
      else if(knight.mana>=12){
        const rotation=['fire0','ice0','attack',rank>=2?'storm0':'ice0',rank>=3?'heavy':'fire0'];
        const choice=rotation[turn++%rotation.length];
        if(choice==='heavy'&&knight.mana>=34||choice==='attack'&&knight.mana>=20)action=choice;
        else {action='cast';spell=choice.endsWith('0')?choice:'storm0';}
      }else return;
    }else if(d>2.68){
      if(rank<2||knight.cd.tech>now)return;
      action='tech';
    }else{
      const rotation=['attack','block','heavy','attack',rank>1?'dodge':'attack','tech'];
      action=rotation[turn++%rotation.length];
      if(knight.cd[action]>now)action='attack';
    }
    sim.intent(bot,{match:state.match,seq:++botSeq,action,spell});
    next=now+(mage?1930:1640)-rank*145+(action==='heavy'?440:0);
  }
  return {id:player.id,title:rival.title,start,step,send,get now(){return now;},
    get opponent(){return {...bot.state,vocation:rival.learn.vocation};}};
}
