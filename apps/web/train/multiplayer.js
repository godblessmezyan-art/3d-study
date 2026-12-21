import {WORLD_ID} from './atlas.js';

const MAX_ROOM_LENGTH = 32;
const ROOM_PATTERN = /^[a-z0-9_-]{1,32}$/i;
const DEFAULT_NAME = '旅人';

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
  const prefix=WORLD_ID.toUpperCase()+'_';
  if(prefix.length+room.length<=MAX_ROOM_LENGTH)return prefix+room;
  // Shorten only long invitations. Local HTTP on a LAN can lack Web Crypto.
  // There the version-aware server must attest the world in its welcome.
  if(!globalThis.crypto?.subtle)return room;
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

export function createMultiplayer({ onEvent = () => {} } = {}) {
  let socket = null;
  let room = localRoom();
  let id = '';
  let status = 'offline';
  let name = DEFAULT_NAME;
  let retry = 0;
  let retryTimer = 0;
  let lastSent = 0;
  let destroyed = false, attempt = 0;

  const emit = (event, data = {}) => onEvent({ type: event, room, id, status, ...data });
  const setStatus = next => { status = next; emit('status', { value: next }); };
  const clearRetry = () => { clearTimeout(retryTimer); retryTimer = 0; };
  const close = () => {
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
    const next = new WebSocket(endpoint(key));
    socket = next;
    next.onopen = () => {
      retry = 0;
      send({ type: 'hello', name });
    };
    next.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message?.type==='incompatible' || (message?.type==='welcome' && !compatibleWelcome(message,key,room))) {
        next.onclose=null;
        next.close();
        socket=null;
        setStatus('incompatible');
        return;
      }
      if (message?.type === 'welcome') {
        id=message.id;
        setStatus('connected');
        emit('welcome',{...message,room});
        return;
      }
      if (!message) return;
      if (message.type === 'full') {
        setStatus('full');
        emit('full');
        if (socket === next) { next.onclose = null; next.close(); socket = null; }
        return;
      }
      if (message.type === 'peer-joined') { emit('peer-joined', message); return; }
      if (message.type === 'peer-present') { emit('peer-present', message); return; }
      if (message.type === 'peer-left') { emit('peer-left'); return; }
      if (message.type === 'peer-name') { emit('peer-name', message); return; }
      if (['action','curtains','cabDoor','game','music'].includes(message.type)) {
        emit(message.type,{...message,self:message.id===id});
        return;
      }
      if (message.type === 'state') emit('state', { peerId: message.id, peerName: message.name, state: message.state });
    };
    next.onerror = () => emit('error');
    next.onclose = () => {
      if (socket !== next) return;
      socket = null;
      if (!destroyed) {
        setStatus('offline');
        if (room) retryTimer = setTimeout(connect, Math.min(6000, 700 * 2 ** retry++));
      }
      emit('closed');
    };
  };
  const sendState = (state, immediate = false) => {
    const now = performance.now();
    if (!immediate && now - lastSent < 70) return;
    lastSent = now;
    send({type:'state',state});
  };
  return {
    get room() { return room; },
    get name() { return name; },
    get status() { return status; },
    get connected() { return status === 'connected'; },
    setName(value) { name = String(value || DEFAULT_NAME).trim().slice(0, 18) || DEFAULT_NAME; send({ type: 'hello', name }); },
    join(value) {
      const next = sanitizeRoom(value) || Math.random().toString(36).slice(2, 8).toUpperCase();
      if (room === next && ['connecting','connected'].includes(status)) return room;
      close();
      room = next;
      try { localStorage.setItem('skybound.room', room); history.replaceState(null, '', location.pathname + location.search + '#room=' + room); } catch {}
      connect();
      emit('room', { room });
      return room;
    },
    leave() {
      close();
      room='';
      try {
        localStorage.removeItem('skybound.room');
        history.replaceState(null,'',location.pathname+location.search);
      } catch {}
      emit('room');
    },
    connect,
    sendState,
    sendAction:action=>send({type:'action',action}),
    sendMusic:music=>send({type:'music',music}),
    sendCurtains:closed=>send({type:'curtains',closed}),
    sendCabDoor:open=>send({type:'cabDoor',open}),
    chooseHand:(hand,round)=>send({type:'game',hand,round}),
    destroy() { destroyed = true; close(); },
  };
}
