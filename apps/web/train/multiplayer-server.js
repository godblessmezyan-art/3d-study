import {createWar} from './war/server.js';
import {createProfiles} from './magic/profiles.js';
import {createCombat} from './combat/server.js';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { WORLD_ID } from './atlas.js';
import { gestures, hands, inviteSeconds, travelerPose, withinReach } from './companions.js';

import {newCabin,newRider,advanceClock,interactCabin,places,unanimous,stand} from './cabin.js';
import {createAirRoom} from './vehicle/room.js';
import {flightSnapshot,hoverFlight} from './snapshots.js';
import {sprintSpeed,teaMultiplier} from './vitals.js';
import {groundVehicle} from './adventure/fleet.js';
import {bellDock} from './bell/grade.js';
import {createFlightControl} from './navigation.js';
import {coachBlocks} from './combat/collision.js';

const DEFAULT_ENDPOINT = '/train-multiplayer';

function send(peer, message) {
  if (peer.socket?.readyState === 1) peer.socket.send(JSON.stringify(message));
}

function broadcast(room,message) {
  for (const player of room.players) send(player,message);
}

function musicSnapshot(music) {
  if (!music) return null;
  const {track, playing, position, at}=music;
  return {track, playing, position:position+(playing?(performance.now()-at)/1000:0)};
}

function playRound(room,peer,other,message) {
  const {hand,round}=message;
  if (round!==room.round || !Number.isInteger(hand) || !hands[hand] || peer.hand!=null) return;
  peer.hand=hand;
  if (other.hand==null) {
    // Never disclose the first player's choice until both have committed.
    send(peer,{type:'game',round,waiting:true});
    send(other,{type:'game',round,waiting:false});
    return;
  }
  if (hand!==other.hand) {
    const winner=(hand+1)%hands.length===other.hand ? peer : other;
    winner.wins++;
  }
  room.round++;
  for (const [me,them] of [[peer,other],[other,peer]]) {
    send(me,{type:'game',round:room.round,mine:me.hand,theirs:them.hand,wins:me.wins,losses:them.wins});
  }
  peer.hand=other.hand=null;
}

function gesture(room,peer,other,action) {
  if (!Object.hasOwn(gestures,action)) return;
  const now=performance.now();
  if (now-peer.lastAction<350) return;
  peer.lastAction=now;
  if (action==='highfive') {
    if (!withinReach(peer.pose,other.pose)) return send(peer,{type:'action',action,phase:'far'});
    if (other.invite>now) {
      peer.invite=other.invite=0;
      broadcast(room,{type:'action',action,phase:'matched'});
      return;
    }
    peer.invite=now+inviteSeconds*1000;
    send(peer,{type:'action',action,phase:'sent'});
  }
  send(other,{type:'action',action,name:peer.name,phase:'received'});
}

function sync(room,event={}) {
  if(!unanimous(room.cabin))room.cabin.remaining=0;
  broadcast(room,{type:'life',cabin:room.cabin,...event});
  room.synced=performance.now();
}
function advance(room,now=performance.now()) {
  room.combat?.advance(now);
  room.war?.advance(now);
  if(room.air) {
    room.air.advance(now-room.at,room.cabin.hour);
    if(room.air.active&&now-room.airSent>=75)sendAir(room,now);
  }
  const changed=advanceClock(room.cabin,(now-room.at)/1000);
  room.at=now;
  if(changed || now-room.synced>(room.cabin.remaining?250:2000))sync(room);
}
function sendAir(room,now=performance.now()) {
  room.airSent=now;
  const frame=room.air.snapshot();
  const data=JSON.stringify({type:'air',frame},(_,v)=>typeof v==='number'?Math.round(v*1000)/1000:v);
  for(const p of room.players)if(p.socket?.readyState===1&&(p.socket.bufferedAmount<65536||!room.air.active))p.socket.send(data);
}
function airIntent(room,peer,message) {
  const me=peer.rider,was=me.vehicleId,now=performance.now();
  if(!was&&(!['deploy','board'].includes(message.action)||!peer.state||!room.flight||me.field||me.rest||
    !room.combat.canEmbark(peer)))return send(peer,{type:'denied',reason:'请先回到车厢、收起武器并结束战斗'});
  if(peer.airWindow==null||now-peer.airWindow>1000){peer.airWindow=now;peer.airCount=0;}
  if(++peer.airCount>36)return;
  room.air??=createAirRoom((key,ids,job)=>{
    if(key!=='fleet')room.combat.sortie(ids,key==='boss'?60:25);
    // The national dragon bounty belongs to a ground hunt, not V5's sky dragon.
    if(!['fleet','pirate','escort'].includes(key))return;
    for(const p of room.players)if(ids.includes(p.id)&&!p.rider.away)
      room.war.complete(p,key,room.air.shipFor(p.id)?.position,job);
  },room.war.fleet);
  const reason=room.air.intent(peer.id,message,room.flight,peer.slot);
  if(reason)return send(peer,{type:'denied',reason});
  const id=room.air.shipFor(peer.id)?.id;
  if(id!==was) {
    stand(me);
    me.vehicleId=id;
    peer.state=peer.pose=null;
    if(id)room.flight=hoverFlight(room.flight);
    for(const p of room.players)if(p!==peer)send(p,remote(peer));
    sync(room,{actor:peer.id,action:'sortie',flight:room.flight});
  }
  if(message.action!=='input'||id!==was)sendAir(room);
}
function remote(peer) {
  return {type:'state',id:peer.id,name:peer.name,state:peer.state,at:performance.now()};
}

function receive(room,peer,message) {
  const other=[...room.players].find(p=>p!==peer && !p.rider.away);
  const {cabin}=room, me=peer.rider;
  advance(room);
  if(message?.type==='air')return airIntent(room,peer,message);
  if(me.vehicleId&&['state','interact','combat','action'].includes(message?.type))return;
  switch (message?.type) {
    case 'war': {
      const reason=room.war.intent(peer,message);
      if(reason)send(peer,{type:'denied',reason});
      break;
    }
    case 'combat': {
      const reason=room.combat.intent(peer,message);
      if(reason)send(peer,{type:'denied',reason});
      break;
    }
    case 'hello':
      peer.name=String(message.name||'旅人').trim().slice(0,18)||'旅人';
      if (other) send(other,{type:'peer-name',id:peer.id,name:peer.name});
      break;
    case 'state': {
      const state=sanitizeState(message.state,me);
      if (!state || (room.flight?.stowed && state.mode!=='field')) return;
      if(me.place==='innBed' && peer.state)Object.assign(state,peer.state,{place:me.place,rest:me.rest});
      if(!room.combat.move(peer,state,message.state.revision))return;
      if(cabin.pilot===me.id && message.flight && !cabin.people.some(p=>p.field||p.vehicleId)) {
        const flight=flightSnapshot(message.flight);
        if(flight) {
          room.flight=flight;
          if(other)send(other,{type:'flight',flight,at:performance.now()});
        }
      }
      const field=state.mode==='field';
      if(me.field!==field) {
        const airborne=field && !room.flight?.landed;
        if(airborne && (!room.flight || !state.dropping))return;
        const hold=field && !cabin.people.some(p=>p.field);
        if(hold && airborne)room.flight=hoverFlight(room.flight);
        me.field=field;
        sync(room,hold?{action:'disembark',flight:room.flight}:{});
      }
      peer.state=state;
      peer.pose=travelerPose(state);
      if(other)send(other,remote(peer));
      // A returning tab resumes sending poses. Correct drift without an idle room timer.
      if (other && room.music?.playing && performance.now()-peer.lastSync>=5000) {
        peer.lastSync=performance.now();
        send(peer,{type:'music',sync:true,music:musicSnapshot(room.music)});
      }
      break;
    }
    case 'interact': {
      if(room.combat.engaged(peer)&&!room.combat.canOpen(peer,message))return;
      if(message.action==='summon'){
        if(!room.flight?.stowed || !me.field || me.rest || !peer.state?.grounded || peer.state.mount)
          return send(peer,{type:'denied',reason:'请先下车并在户外站稳'});
        // The east dock faces west. Keep the other traveller clear of the hull.
        const p=other?.state;
        if(p && coachBlocks(bellDock.z-p.z,p.x-bellDock.x))
          return send(peer,{type:'denied',reason:'请等旅伴离开东港停靠区再召唤'});
        room.flight.stowed=false;
        sync(room,{actor:me.id,action:'summon'});
        break;
      }
      const now=performance.now();
      let error;
      if(message.action==='request' && now-peer.lastWake<4000)error='已发送唤醒请求';
      else error=interactCabin(cabin,me,peer.state,message,[other?.state]);
      if(error)return send(peer,{type:'denied',reason:error});
      if(message.action==='request') {
        peer.lastWake=now;
        if(other)send(other,{type:'wake-request',name:peer.name});
        return;
      }
      // A new pilot starts with the previous pilot's last accepted frame.
      sync(room,{actor:me.id,action:message.action,flight:message.id==='helm'?room.flight:null});
      break;
    }
    case 'music': {
      const {track,playing,position}=message.music||{};
      if (!['snow','stars','cloud','moon'].includes(track) || typeof playing!=='boolean' ||
          !Number.isFinite(position) || position<0 || position>86400) return;
      room.music={track,playing,position,at:performance.now()};
      broadcast(room,{type:'music',id:peer.id,music:musicSnapshot(room.music)});
      break;
    }
    case 'action':
      if (other) gesture(room,peer,other,message.action);
      break;
    case 'game':
      if (other) playRound(room,peer,other,message);
      break;
  }
}

export function attachMultiplayer(httpServer, path = DEFAULT_ENDPOINT, graceMs=30000) {
  const rooms=new Map(),dormant=new Map(),profiles=createProfiles();
  // Remember only unexpired birth timers when the last player leaves.
  // This keeps the same room from resetting bosses on an explicit rejoin.
  function forget(id,room,now) {
    const remaining=new Map();
    for(const [key,end] of room.fallen) {
      const left=end-room.combat.time();
      if(left>0)remaining.set(key,now+left);
    }
    if(remaining.size)dormant.set(id,remaining);
    room.war.flush();
    rooms.delete(id);
  }
  let prune=0;
  const wss=new WebSocketServer({noServer:true,maxPayload:32*1024});
  const timer=setInterval(()=>{
    const now=performance.now();
    if(now>prune) {
      for(const [id,marks] of dormant)if(![...marks.values()].some(end=>end>now))dormant.delete(id);
      prune=now+30000;
    }
    for(const [id,room] of rooms) {
      advance(room,now);
      for(const p of room.players) {
        if(p.rider.away) {
          if(now>=p.until){room.air?.leave(p.id,true);room.combat.leave(p,true);room.players.delete(p);room.cabin.people.splice(room.cabin.people.indexOf(p.rider),1);sync(room);}
        } else if(now-p.pong>25000)p.socket.terminate();
        else if(now-p.ping>4000){p.ping=now;p.socket.ping(String(now));}
      }
      if(!room.players.size)forget(id,room,now);
    }
  },50);
  timer.unref();
  wss.on('connection',(socket,request,roomId)=>{
    const params=new URL(request.url,'http://localhost').searchParams;
    const version=params.get('world');
    if(version!==WORLD_ID || socket.protocol!=='skybound-v2'){
      send({socket},{type:'incompatible',world:WORLD_ID});
      socket.close(1008,'world-version');
      return;
    }
    const now=performance.now();
    const room=rooms.get(roomId)||{players:new Set(),round:1,music:null,cabin:newCabin(),at:now,synced:now};
    if(!rooms.has(roomId) && params.get('start')==='bell'){
      room.flight={...flightSnapshot({...createFlightControl().train,...bellDock}),stowed:true};
    }
    if(!room.fallen) {
      room.fallen=new Map();
      for(const [key,end] of dormant.get(roomId)||[])if(end>now)room.fallen.set(key,end-now);
      dormant.delete(roomId);
    }
    const {players,cabin}=room;
    room.war??=createWar(room,roomId,send);
    room.combat??=createCombat(room,event=>broadcast(room,event),(actor,state)=>{
      if(actor.state?.place&&!actor.rider.place&&state.mode==='walk')sync(room,{actor:actor.id,action:'combatStand'});
      actor.state=state;
      actor.pose=travelerPose(state);
      for(const player of players)if(player!==actor)send(player,remote(actor));
    });
    advance(room);
    // The private return ticket never appears in an invite URL or in a peer snapshot.
    const ticket=request.headers['sec-websocket-protocol']?.split(',').map(s=>s.trim()).find(s=>s.startsWith('resume.'));
    let peer=ticket && [...players].find(p=>'resume.'+p.token===ticket);
    const resumed=!!peer;
    if(!peer && players.size>=2) {
      send({socket},{type:'full',max:2});
      socket.close(1000,'room-full');
      return;
    }
    const other=[...players].find(p=>p!==peer);
    if(!peer) {
      const id=randomUUID();
      const rider=newRider(id,room.flight?.stowed || cabin.people.some(p=>p.place==='desk')?null:'desk');
      rider.field=!!room.flight?.stowed;
      peer={id,token:randomUUID(),rider,name:'旅人',slot:other?1-other.slot:0,
        wins:0,hand:null,invite:0,lastAction:-Infinity,lastSync:now,lastWake:-Infinity};
      const mage=request.headers['sec-websocket-protocol']?.split(',').map(s=>s.trim()).find(s=>s.startsWith('mage.'));
      peer.profile=profiles.acquire(mage?.slice(5));
      peer.save=peer.profile.save;
      peer.save();
      cabin.people.push(rider);
      players.add(peer);
    }
    const stale=peer.socket;
    peer.socket=socket;
    stale?.close(1000,'resumed');
    peer.pong=peer.ping=now;
    peer.rtt=undefined;
    peer.rider.away=false;
    if(!cabin.people.some(p=>!p.away && p.id===cabin.pilot) || peer.rider.place==='helm')cabin.pilot=peer.id;
    if(!unanimous(cabin))cabin.remaining=0;
    rooms.set(roomId,room);
    send(peer,{type:'welcome',world:WORLD_ID,epoch:now,id:peer.id,room:roomId,count:players.size,slot:peer.slot,
      token:peer.token,mage:peer.profile.id,cabin,resumed,state:peer.state,flight:room.flight,music:musicSnapshot(room.music),round:room.round});
    if(other && !other.rider.away) {
      send(other,{type:'peer-joined',id:peer.id,name:peer.name});
      send(peer,{type:'peer-present',id:other.id,name:other.name});
      if(other.state)send(peer,remote(other));
      if(peer.state)send(other,remote(peer));
    }
    room.combat.join(peer);
    room.war.publish();
    if(room.air){room.air.resume(peer.id);sendAir(room);}
    sync(room,{flight:room.flight});
    socket.on('pong',data=>{
      if(peer.socket!==socket||String(data)!==String(peer.ping)||peer.pong>peer.ping)return;
      peer.pong=performance.now();
      const sample=Math.min(500,peer.pong-peer.ping);
      peer.rtt=peer.rtt==null?sample:peer.rtt*.75+sample*.25;
    });
    socket.ping(String(peer.ping));
    socket.on('message',raw=>{
      if(peer.socket!==socket)return;
      let message;
      try {message=JSON.parse(raw.toString());} catch {return;}
      if(message?.type==='leave'){remove(true);socket.close();return;}
      if(message?.type==='ping')return send(peer,{type:'pong'});
      receive(room,peer,message);
    });
    function remove(leaving=false) {
      if(peer.socket!==socket)return;
      advance(room);
      peer.socket=null;
      peer.rider.away=true;
      peer.until=performance.now()+graceMs;
      if(leaving)room.air?.leave(peer.id,true);
      else room.air?.offline(peer.id);
      room.combat.leave(peer,leaving);
      if(leaving){
        players.delete(peer);
        cabin.people.splice(cabin.people.indexOf(peer.rider),1);
      }
      if(!players.size){forget(roomId,room,performance.now());return;}
      room.round=1;
      for(const p of players) {
        p.hand=null;
        p.wins=p.invite=0;
        p.lastAction=-Infinity;
        if(!p.rider.away) {
          cabin.pilot=p.id;
          send(p,{type:'peer-left'});
        }
      }
      sync(room,{flight:room.flight});
    }
    socket.on('close',()=>remove());
    socket.on('error',()=>remove());
  });
  httpServer.on('upgrade',(request,socket,head)=>{
    const url=new URL(request.url||'/','http://localhost');
    if (url.pathname!==path) return;
    const roomId=(url.searchParams.get('room')||randomUUID().slice(0,6)).toUpperCase();
    if (!/^[A-Z0-9_-]{1,32}$/.test(roomId)) return socket.destroy();
    wss.handleUpgrade(request,socket,head,ws=>wss.emit('connection',ws,request,roomId));
  });
  httpServer.once('close',()=>{clearInterval(timer);for(const r of rooms.values())r.war.flush();wss.close();});
}

export function multiplayerPlugin({path=DEFAULT_ENDPOINT}={}) {
  const setup=server=>{attachMultiplayer(server.httpServer,path);};
  return {name:'skybound-multiplayer',configureServer:setup,configurePreviewServer:setup};
}

function sanitizeState(value,me) {
  if(!value || !['seat','look','walk','cab','lounge','door','bed','field','view'].includes(value.mode))return null;
  let {mode,x,y,z,yaw=0,pitch=0}=value;
  if(![x,y,z,yaw,pitch].every(Number.isFinite) || Math.max(Math.abs(x),Math.abs(z))>1e7 || Math.abs(y)>5000)return null;
  const place=places[me.place];
  if(place && !(mode==='walk' && value.passing===true && !me.rest)) {
    mode=mode==='look' && me.place==='desk'?'look':place.mode;
    [x,y,z]=place.eye;
  } else if(!['walk','field','door','view'].includes(mode))return null;
  if(mode!=='field' && (Math.abs(x)>3.9 || y<0 || y>4 || z< -9 || z>10))return null;
  const moving=mode==='walk'||mode==='field';
  const dropping=mode==='field' && value.grounded===false && value.dropping===true;
  const ride=mode==='field' && !dropping && !me.place && !me.rest ? groundVehicle(value.mount) : null;
  const limit=ride?.boost??sprintSpeed*teaMultiplier;
  const speed=moving && Number.isFinite(value.speed)?Math.max(0,Math.min(limit,value.speed)):0;
  return {mode,x,y,z,yaw,pitch:Math.max(-1.5,Math.min(1.5,pitch)),speed,place:me.place,rest:me.rest,
    ...(ride && {mount:ride.id,mountYaw:Number.isFinite(value.mountYaw)?value.mountYaw:yaw}),
    passing:mode==='walk' && value.passing===true,
    ...(moving&&value.crouched===true&&{crouched:true}),
    ...(moving&&value.aiming===true&&{aiming:true}),
    ...(moving&&value.leap===true&&{leap:true}),
    ...(dropping && {dropping,gliding:value.gliding===true,
      verticalVelocity:Number.isFinite(value.verticalVelocity)?Math.max(-30,Math.min(0,value.verticalVelocity)):0}),
    grounded:!moving||value.grounded!==false,running:!ride && !dropping && speed>0 && value.running===true};
}
