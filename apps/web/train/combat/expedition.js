import {createCombat} from './server.js';
import {battlefield} from './world-server.js';
import {playerSnapshot} from '../snapshots.js';

// Local game time shares the clock used by roaming and scripted animals.
// Only the solo player lives here. A connected room always uses its relay.
export function expedition(world,handle,notice) {
  const local=world.wild.offline;
  const room={at:performance.now(),fallen:local.fallen,cabin:local};
  const player={id:'explorer',rider:{},state:playerSnapshot(world.motion)};
  let state,starting=true;
  const sim=createCombat(room,event=>{
    if(event.type!=='combat')return;
    state=structuredClone(event);
    if(!starting)handle(state);
  },(peer,p)=>{peer.state=p;},battlefield(room,local.blocked),local);
  function move(){
    const p=playerSnapshot(world.motion);
    if(sim.move(player,p,p.revision))player.state=p;
  }
  function send(message){
    move();
    const error=sim.intent(player,message);
    if(error)notice(error);
  }
  function start(weapon,draw=true){
    sim.join(player);
    starting=false;
    if(!draw&&weapon==='sword')handle(state);
    else send({seq:1,match:0,action:weapon==='sword'?'draw':'equip',weapon,stowed:!draw});
  }
  function step(){
    move();
    sim.advance(performance.now());
  }
  return {id:player.id,start,send,step,get now(){return sim.time();},
    dispose(){if(local.wild.pack.length)local.wild.stop(sim.time());}};
}
