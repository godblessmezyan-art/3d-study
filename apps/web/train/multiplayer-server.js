import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { WORLD_ID } from './atlas.js';
import { gestures, hands, inviteSeconds, travelerPose, withinReach } from './companions.js';

const DEFAULT_ENDPOINT = '/train-multiplayer';

function send(peer, message) {
  if (peer.socket.readyState === 1) peer.socket.send(JSON.stringify(message));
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

function receive(room,peer,message) {
  const other=[...room.players].find(p=>p!==peer);
  switch (message?.type) {
    case 'hello':
      peer.name=String(message.name||'旅人').trim().slice(0,18)||'旅人';
      if (other) send(other,{type:'peer-name',id:peer.id,name:peer.name});
      break;
    case 'state': {
      const state=sanitizeState(message.state);
      if (!state) return;
      peer.pose=travelerPose(state);
      if (other) send(other,{type:'state',id:peer.id,name:peer.name,state});
      // A returning tab resumes sending poses. Correct drift without an idle room timer.
      if (other && room.music?.playing && performance.now()-peer.lastSync>=5000) {
        peer.lastSync=performance.now();
        send(peer,{type:'music',sync:true,music:musicSnapshot(room.music)});
      }
      break;
    }
    case 'cabDoor':
      if (typeof message.open!=='boolean') return;
      room.cabDoorOpen=message.open;
      broadcast(room,{type:'cabDoor',open:room.cabDoorOpen});
      break;
    case 'curtains':
      if (typeof message.closed!=='boolean') return;
      room.closed=message.closed;
      broadcast(room,{type:'curtains',closed:room.closed});
      break;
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

export function attachMultiplayer(httpServer, path = DEFAULT_ENDPOINT) {
  const rooms = new Map();
  const wss = new WebSocketServer({noServer:true,maxPayload:32*1024});
  wss.on('connection',(socket,request,roomId)=>{
    const version=new URL(request.url,'http://localhost').searchParams.get('world');
    if(version!==WORLD_ID){
      send({socket},{type:'incompatible',world:WORLD_ID});
      socket.close(1008,'world-version');
      return;
    }
    const room=rooms.get(roomId)||{players:new Set(),round:1,closed:false,cabDoorOpen:false,music:null};
    const players=room.players;
    if (players.size>=2) {
      send({socket},{type:'full',max:2});
      socket.close(1000,'room-full');
      return;
    }
    const [other]=players;
    const peer={id:randomUUID(),socket,name:'旅人',slot:other?1-other.slot:0,
      wins:0,hand:null,invite:0,lastAction:-Infinity,lastSync:performance.now()};
    players.add(peer);
    rooms.set(roomId,room);
    send(peer,{type:'welcome',world:WORLD_ID,epoch:performance.now(),id:peer.id,room:roomId,count:players.size,slot:peer.slot,
      closed:room.closed,cabDoorOpen:room.cabDoorOpen,music:musicSnapshot(room.music),round:room.round});
    if (other) {
      send(other,{type:'peer-joined',id:peer.id,name:peer.name});
      send(peer,{type:'peer-present',id:other.id,name:other.name});
    }
    socket.on('message',raw=>{
      let message;
      try {message=JSON.parse(raw.toString());} catch {return;}
      if (players.has(peer)) receive(room,peer,message);
    });
    const remove=()=>{
      if (!players.delete(peer)) return;
      if (!players.size) return rooms.delete(roomId);
      room.round=1;
      for (const survivor of players) {
        survivor.hand=null;
        survivor.wins=survivor.invite=0;
        survivor.lastAction=-Infinity;
        send(survivor,{type:'peer-left'});
      }
    };
    socket.on('close',remove);
    socket.on('error',remove);
  });
  httpServer.on('upgrade',(request,socket,head)=>{
    const url=new URL(request.url||'/','http://localhost');
    if (url.pathname!==path) return;
    const roomId=(url.searchParams.get('room')||randomUUID().slice(0,6)).toUpperCase();
    if (!/^[A-Z0-9_-]{1,32}$/.test(roomId)) return socket.destroy();
    wss.handleUpgrade(request,socket,head,ws=>wss.emit('connection',ws,request,roomId));
  });
  httpServer.once('close',()=>wss.close());
}

export function multiplayerPlugin({path=DEFAULT_ENDPOINT}={}) {
  const setup=server=>{attachMultiplayer(server.httpServer,path);};
  return {name:'skybound-multiplayer',configureServer:setup,configurePreviewServer:setup};
}

function sanitizeState(value) {
  if (!value || !['seat','look','walk','cab','lounge','door','bed','field','view'].includes(value.mode)) return null;
  const result={mode:value.mode};
  for (const key of ['x','y','z','yaw','pitch','trainX','trainY','trainZ','trainYaw','speed']) {
    if (Number.isFinite(value[key])) result[key]=Math.max(-100000,Math.min(100000,value[key]));
  }
  for (const key of ['grounded','running','jumping']) {
    if (typeof value[key]==='boolean') result[key]=value[key];
  }
  return [result.x,result.y,result.z].every(Number.isFinite)?result:null;
}
