import {places,fixtures,inRange,occupied,interactCabin,newCabin,newRider,advanceClock,dawn} from './cabin.js';
import {snapshotBuffer,flightKeys,flightSnapshot,hoverFlight,playerSnapshot} from './snapshots.js';
import {vista} from './bell/grade.js';

const $=id=>document.getElementById(id);
const ease=x=>x*x*(3-2*x);
const smooth=x=>ease(Math.min(1,Math.max(0,x)));

export function createCabinLife({client,world,move,drive,audio,pose,settings,notice,releaseInput}) {
  let cabin=newCabin(),me=newRider('local','desk');
  cabin.people.push(me);
  cabin.pilot=me.id;
  const flights=snapshotBuffer(flightKeys);
  let pending=null,shared=false,wakePending=false,restStart=0,wakeStart=-Infinity;
  let wasResting=false,lastClock=0;
  const active=()=>client.connected && shared;
  const pilot=()=>!shared || cabin.pilot===me.id;
  const locked=()=>world()?.motion.body.mode==='field' || !!me.vehicleId || (shared && (!client.connected || cabin.people.some(p=>p.field||p.vehicleId)));
  const canDrive=()=>pilot() && !locked();
  const other=()=>cabin.people.find(p=>p!==me && !p.away);
  const taken=id=>occupied(cabin,id,me.id);

  function sendState(immediate=false) {
    if(!active() || !world() || me.vehicleId)return;
    client.sendState(playerSnapshot(world().motion),pilot()?flightSnapshot(drive.train):undefined,immediate);
  }
  function applyFixtures(previous={},gates={}) {
    const scene=world();
    if(!scene)return;
    for(const [key,open] of Object.entries(cabin.entrances)) {
      if(gates[key]===open)continue;
      scene.rooms.setDoor(key,open);
      if(key in gates && scene.rooms.room?.key===key)audio.effect('entrance',open);
    }
    for(const id of Object.keys(fixtures)) {
      const value=cabin.fixtures[id];
      if(value===previous[id])continue;
      scene.setFixture(id,value);
      if(id in previous)audio.effect(id,value);
    }
  }
  function restChanged() {
    const resting=!!me.rest;
    if(wasResting===resting)return;
    wasResting=resting;
    releaseInput();
    const now=performance.now();
    $('train').classList.toggle('resting',resting);
    $('sleep-message').textContent='';
    if(resting) {
      restStart=now;
      wakeStart=-Infinity;
      audio.effect('bed');
    } else {
      wakeStart=now;
      pose.rest=0;
      if(world()?.motion.body.mode!=='field')move('walk');
      audio.effect('wake');
    }
  }
  function arrive() {
    const dest=pending;
    pending=null;
    if(!dest || dest.id!==me.place)return;
    move(dest.mode,false,dest.id);
    audio.effect(dest.mode==='bed'?'bed':'seat');
    dest.done?.();
  }
  function command(action,id,value) {
    const c={action,id,value};
    if(active()) {
      sendState(true);
      client.interact(c);
    } else if(shared) {
      if(action==='stand' && me.rest) {
        me.rest=null;
        wakePending=true;
        restChanged();
      } else notice('正在重连，请稍后再试');
    } else {
      const previous={...cabin.fixtures},gates={...cabin.entrances};
      const error=interactCabin(cabin,me,playerSnapshot(world().motion),c);
      if(error){pending=null;return notice(error);}
      applyFixtures(previous,gates);
      if(action==='take')arrive();
      restChanged();
    }
  }
  function leave() {
    pending=null;
    if(me.place || me.rest)command('stand');
  }
  function disembark() {
    if(shared && !active())return notice('正在重连，请稍后再试');
    leave();
    if(!drive.train.landed)drive.adopt(hoverFlight(flightSnapshot(drive.train)));
    move('field');
    sendState(true);
  }
  function faceMarket(slot=0) {
    const {motion}=world();
    motion.restore({...vista,z:vista.z+slot*1.5});
    motion.eye.fov=motion.body.fov=vista.fov;
  }
  function meetTrain() {
    drive.train.stowed=false;
    move('field',true);
    const {motion}=world();
    motion.eye.yaw=motion.body.yaw=Math.PI/2;
    sendState(true);
    notice('列车已停靠洛铃堡东港 · 点「上车」或按 E');
  }
  function summon() {
    if(!drive.train.stowed || !world().motion.onFoot || me.rest || pending)return;
    if(shared)return command('summon');
    meetTrain();
  }
  function visit(id,mode=places[id].mode,done) {
    if(me.rest || (shared && !active()))return;
    if(taken(id))return notice(places[id].label+'已被占用');
    if(me.place===id){move(mode,false,id);done?.();return;}
    const {body}=world().motion;
    const near=inRange(body,id) && !world().motion.transitioning && body.grounded;
    if(!near) {
      leave();
      const [x,,z]=places[id].eye;
      move('walk',false,null,{z:mode==='bed'?6.75:mode==='cab'?-7.42:z,yaw:mode==='cab'?0:-Math.sign(x)*1.45});
    }
    pending={id,mode,done,sent:near};
    if(near)command('take',id);
  }
  function handle(event) {
    if(event.type==='status') {
      pending=null;
      flights.reset();
      return;
    }
    if(event.type==='room') {
      if(!client.room || !client.connected) {
        shared=false;
        me.id='local';
        me.away=false;
        cabin.people=[me];
        cabin.pilot=me.id;
        if(!client.room)restChanged();
      }
      return;
    }
    if(event.type==='flight') {
      if(!pilot())flights.push(event.flight,event.at);
      return;
    }
    if(event.type==='denied') {
      pending=null;
      return notice(event.reason);
    }
    if(event.type==='wake-request') {
      $('sleep-message').textContent=event.name+' 轻声唤你起床';
      audio.effect('call');
      return;
    }
    const welcome=event.type==='welcome',wasPilot=pilot(),old=cabin;
    shared=true;
    cabin=event.cabin;
    me=cabin.people.find(p=>p.id===client.id);
    lastClock=performance.now();
    if(welcome)drive.train.stowed=!!event.flight?.stowed;
    if(event.action==='summon'){
      drive.train.stowed=false;
      if(event.actor===me.id)meetTrain();
      else notice('旅伴已召唤列车 · 可从旅途菜单回车旁');
    }
    applyFixtures(welcome?{}:old.fixtures,welcome?{}:old.entrances);
    if(welcome || wasPilot!==pilot() || event.action==='disembark'||event.action==='sortie') {
      flights.reset();
      if(event.flight) {
        // A passenger can already be falling when the pilot's final frame
        // arrives. Keep the world pose across that last correction.
        const motion=world()?.motion;
        const outside=!welcome && motion?.body.mode==='field' && !motion.transitioning;
        const position=outside && playerSnapshot(motion);
        drive.adopt(event.flight);
        if(position)motion.restore(position,true);
      }
      else if(!pilot())drive.stop();
    }
    if(welcome) {
      pending=null;
      const mode=places[me.place]?.mode || (me.field?'field':event.state?.mode==='door'?'door':'walk');
      move(mode,true,me.place,mode==='walk' && !event.resumed?{z:1.7,yaw:.14}:null);
      if(mode==='field' && drive.train.stowed)faceMarket(event.slot);
      if(event.resumed && event.state)world().motion.restore(event.state);
      if(wakePending && me.rest)command('stand');
      wakePending=false;
      sendState(true);
    }
    if(event.actor===me.id && ['combatStand','sortie'].includes(event.action)) {
      pending=null;
      move('walk',true);
    }
    if(event.actor===me.id && event.action==='take') {
      if(pending?.id===me.place)arrive();
      else if(!pending)command('stand');
    }
    restChanged();
  }

  function update(dt,hour,cycle,ready) {
    const now=performance.now();
    if(ready && canDrive())drive.update(dt);
    else if(active() && !pilot() && !locked()) {
      const s=flights.sample(now);
      if(s)Object.assign(drive.train,s,{heading:Math.round(360-s.yaw*180/Math.PI)%360});
    }
    if(pending && !pending.sent && !world().motion.transitioning) {
      pending.sent=true;
      command('take',pending.id);
    }
    if(!shared) {
      cabin.hour=hour;
      cabin.cycle=cycle;
      if(advanceClock(cabin,dt))restChanged();
    }
    const elapsed=active()?Math.min(2.5,(now-lastClock)/1000):0;
    const left=(dawn-cabin.hour+24)%24||24;
    const result=(cabin.hour+(cabin.remaining?left*Math.min(1,elapsed/cabin.remaining):elapsed*cabin.cycle/150))%24;
    const up=(now-wakeStart)/1000;
    if(me.rest || up<=2 || !$('eyelids').hidden) {
      const down=(now-restStart)/1000;
      const closed=me.rest?smooth((down-.45)/1.35):1-smooth(up/1.18);
      pose.rest=me.rest?smooth(down/1.28):1-smooth(up/1.13);
      pose.quiet=me.rest?smooth(down/1.8):1-smooth(up/1.55);
      const lids=$('eyelids');
      lids.hidden=!me.rest && up>=2;
      lids.style.setProperty('--lid',closed*51+'%');
      lids.style.opacity=String(smooth(closed*2));
      pose.adapt=!me.rest && !settings.reduced?Math.sin(Math.PI*smooth(up/1.85))*.32:0;
      const label=me.rest==='quick'?'小憩片刻':cabin.remaining?'睡到清晨':'等待旅伴入睡';
      if($('sleep-status').textContent!==label)$('sleep-status').textContent=label;
    }
    return result;
  }
  function choose(mode) {
    const ids={seat:['desk'],look:['desk'],cab:['helm'],lounge:['starboard','port'],bed:['inner','outer']}[mode];
    return ids?.find(id=>!taken(id))||ids?.[0];
  }
  function resetScene() {
    if(!shared) {
      pending=null;
      me=newRider('local','desk');
      cabin=newCabin();
      cabin.people.push(me);
      cabin.pilot=me.id;
      wasResting=false;
      $('train').classList.remove('resting');
      pose.rest=pose.quiet=pose.adapt=0;
      $('eyelids').hidden=true;
    }
  }
  return {handle,update,sendState,command,visit,choose,leave,disembark,taken,canDrive,resetScene,faceMarket,summon,
    get rest(){return me.rest;},get companionRest(){return other()?.rest;},
    get shared(){return shared;},get cabin(){return cabin;},get me(){return me;},
    get pending(){return !!pending;}};
}
