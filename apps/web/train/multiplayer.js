import {WORLD_ID,SEED} from './atlas.js';
import country from './country/survey.json' with {type:'json'};
import {stableEntityId} from './world-config.js';

const MAX_ROOM_LENGTH = 32;
const ROOM_PATTERN = /^[a-z0-9_-]{1,32}$/i;
const DEFAULT_NAME = '旅人';
const mapKey=country.seed===SEED?WORLD_ID:WORLD_ID+'-'+country.seed.toString(16);

function sanitizeRoom(value) {
  const room = String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, MAX_ROOM_LENGTH);
  return ROOM_PATTERN.test(room) ? room : '';
}

function localRoom() {
  try {
    const fromHash = new URL(location.href).hash.match(/(?:^#|&)room=([^&]+)/)?.[1];
    const fromStorage = localStorage.getItem('skybound.room');
    return sanitizeRoom(fromHash || fromStorage || '');
  } catch { return ''; }
}

// The legacy relay echoes its 32-character room key but has no world field.
// Separate map generations before signalling, keeping invite links human-readable.
export async function relayRoom(room) {
  const prefix=mapKey.toUpperCase()+'_';
  if(prefix.length+room.length<=MAX_ROOM_LENGTH)return prefix+room;
  // Shorten only long invitations. Local HTTP on a LAN can lack Web Crypto.
  // There the version-aware server must attest the world in its welcome.
  if(!globalThis.crypto?.subtle){
    if(mapKey===WORLD_ID)return room;
    return stableEntityId({regionId:mapKey,entityType:'room',localOrdinal:room}).toUpperCase();
  }
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(prefix+room));
  return 'H'+Array.from(new Uint8Array(digest,0,15),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}

export function compatibleWelcome(message,key,room){
  return message.room===key && (message.world===WORLD_ID ||
    (message.world===undefined && key!==room));
}

function endpoint(room) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return protocol + '//' + location.host + '/train-multiplayer?room=' + encodeURIComponent(room)+'&world='+WORLD_ID;
}

export function createMultiplayer({ onEvent = () => {}, startAtBell } = {}) {
  let socket = null;
  let room = localRoom();
  let id = '';
  let status = 'offline';
  let name = DEFAULT_NAME;
  let retry = 0;
  let retryTimer = 0;
  let lastSent = 0;
  let destroyed = false, attempt = 0, heartbeat=0, lastReply=0, token='';
  function ticket(value) {
    const key='skybound.ticket.'+mapKey+'.'+room;
    try {
      if(value===undefined)return sessionStorage.getItem(key);
      if(value)sessionStorage.setItem(key,value);
      else sessionStorage.removeItem(key);
    } catch { /* Memory only. */ }
  }

  const emit = (event, data = {}) => onEvent({ type: event, room, id, status, ...data });
  const setStatus = next => { status = next; emit('status', { value: next }); };
  const clearRetry = () => { clearTimeout(retryTimer); retryTimer = 0; };
  const close = (leave=false) => {
    clearInterval(heartbeat);
    if(leave && room){send({type:'leave'});ticket('');token='';}
    attempt++;
    clearRetry();
    if (socket) { socket.onopen=socket.onmessage=socket.onclose=socket.onerror=null; socket.close(); socket=null; }
    id='';
    setStatus('offline');
  };
  const send = message => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  const connect = async () => {
    if (destroyed || !room || socket || typeof WebSocket === 'undefined') return;
    clearRetry();
    setStatus('connecting');
    const current=++attempt;
    const key=await relayRoom(room);
    if(current!==attempt || destroyed)return;
    token ||= ticket()||'';
    if(!/^[0-9a-f-]{36}$/.test(token))token='';
    const protocols=token?['skybound-v2','resume.'+token]:['skybound-v2'];
    const profileKey='skybound.mage.'+mapKey;
    try {
      const mage=localStorage.getItem(profileKey);
      if(/^[0-9a-f-]{36}$/.test(mage))protocols.push('mage.'+mage);
    } catch {}
    const next = new WebSocket(endpoint(key)+(startAtBell?.()?'&start=bell':''),protocols);
    socket = next;
    lastReply=performance.now();
    heartbeat=setInterval(()=>{
      if(performance.now()-lastReply>20000){
        // A half-open socket may never deliver close before the grace period.
        close();
        connect();
        return;
      }
      send({type:'ping'});
    },5000);
    next.onopen = () => {
      send({ type: 'hello', name });
    };
    next.onmessage = event => {
      lastReply=performance.now();
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message?.type==='incompatible' || (message?.type==='welcome' && (!message.cabin || !compatibleWelcome(message,key,room)))) {
        clearInterval(heartbeat);
        next.onclose=null;
        next.close();
        socket=null;
        setStatus('incompatible');
        return;
      }
      if (message?.type === 'welcome') {
        retry=0;
        id=message.id;
        token=message.token;
        ticket(token);
        if(message.mage)try {localStorage.setItem(profileKey,message.mage);} catch {}
        setStatus('connected');
        emit('welcome',{...message,room});
        return;
      }
      if (!message) return;
      if (message.type === 'full') {
        clearInterval(heartbeat);
        setStatus('full');
        emit('full');
        if (socket === next) { next.onclose = null; next.close(); socket = null; }
        return;
      }
      if (message.type === 'peer-joined') { emit('peer-joined', message); return; }
      if (message.type === 'peer-present') { emit('peer-present', message); return; }
      if (message.type === 'peer-left') { emit('peer-left'); return; }
      if (message.type === 'peer-name') { emit('peer-name', message); return; }
      if (['war','army','air','combat','wild','action','life','denied','wake-request','flight','game','music'].includes(message.type)) {
        emit(message.type,{...message,self:message.id===id});
        return;
      }
      if (message.type === 'state') emit('state', { peerId: message.id, peerName: message.name, state: message.state, at:message.at });
    };
    next.onerror = () => emit('error');
    next.onclose = event => {
      if (socket !== next) return;
      clearInterval(heartbeat);
      socket = null;
      if(event.reason==='resumed') {
        // sessionStorage can be copied into a new tab. Do not evict it
        // repeatedly by auto-reconnecting with the same ticket.
        ticket('');
        token='';
        room='';
        setStatus('replaced');
        emit('room');
        return;
      }
      if (!destroyed) {
        setStatus('offline');
        if (room) retryTimer = setTimeout(connect, Math.min(6000, 700 * 2 ** retry++));
      }
      emit('closed');
    };
  };
  const sendState = (state, flight, immediate = false) => {
    const now = performance.now();
    if (!immediate && now - lastSent < 48) return;
    lastSent = now;
    send({type:'state',state,flight});
  };
  return {
    get id() { return id; },
    get room() { return room; },
    get name() { return name; },
    get status() { return status; },
    get connected() { return status === 'connected'; },
    setName(value) { name = String(value || DEFAULT_NAME).trim().slice(0, 18) || DEFAULT_NAME; send({ type: 'hello', name }); },
    join(value) {
      const next = sanitizeRoom(value) || Math.random().toString(36).slice(2, 8).toUpperCase();
      if (room === next && ['connecting','connected'].includes(status)) return room;
      close(room!==next);
      room = next;
      try { localStorage.setItem('skybound.room', room); history.replaceState(null, '', location.pathname + location.search + '#room=' + room); } catch {}
      connect();
      emit('room', { room });
      return room;
    },
    leave() {
      close(true);
      room='';
      try {
        localStorage.removeItem('skybound.room');
        history.replaceState(null,'',location.pathname+location.search);
      } catch {}
      emit('room');
    },
    connect,
    suspend:()=>close(),
    sendState,
    sendAction:action=>send({type:'action',action}),
    sendMusic:music=>send({type:'music',music}),
    combat:command=>send({...command,type:'combat'}),
    war:command=>send({...command,type:'war'}),
    air:command=>send({...command,type:'air'}),
    interact:command=>send({...command,type:'interact'}),
    chooseHand:(hand,round)=>send({type:'game',hand,round}),
    destroy() { destroyed = true; close(); },
  };
}
