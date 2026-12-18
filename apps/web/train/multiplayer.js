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

function endpoint(room) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return protocol + '//' + location.host + '/train-multiplayer?room=' + encodeURIComponent(room);
}

function cloneState(state) {
  return state && JSON.parse(JSON.stringify(state));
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
  let queuedState = null;
  let destroyed = false;

  const emit = (event, data = {}) => onEvent({ type: event, room, id, status, ...data });
  const setStatus = next => { status = next; emit('status', { value: next }); };
  const clearRetry = () => { clearTimeout(retryTimer); retryTimer = 0; };
  const close = () => {
    clearRetry();
    if (socket) { socket.onclose = null; socket.close(); socket = null; }
    setStatus('offline');
  };
  const send = message => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  const connect = () => {
    if (destroyed || !room || socket || typeof WebSocket === 'undefined') return;
    clearRetry();
    setStatus('connecting');
    const next = new WebSocket(endpoint(room));
    socket = next;
    next.onopen = () => {
      retry = 0;
      setStatus('connected');
      send({ type: 'hello', name });
      if (queuedState) sendState(queuedState, true);
      emit('connected');
    };
    next.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'welcome') { id = message.id; emit('welcome', { count: message.count }); return; }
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
    queuedState = cloneState(state);
    const now = performance.now();
    if (!immediate && now - lastSent < 70) return;
    lastSent = now;
    send({ type: 'state', state: queuedState });
  };
  return {
    get room() { return room; },
    get name() { return name; },
    get status() { return status; },
    get connected() { return status === 'connected'; },
    setName(value) { name = String(value || DEFAULT_NAME).trim().slice(0, 18) || DEFAULT_NAME; send({ type: 'hello', name }); },
    join(value) {
      const next = sanitizeRoom(value) || Math.random().toString(36).slice(2, 8).toUpperCase();
      if (room === next && status !== 'offline') return room;
      close();
      room = next;
      try { localStorage.setItem('skybound.room', room); history.replaceState(null, '', location.pathname + location.search + '#room=' + room); } catch {}
      connect();
      emit('room', { room });
      return room;
    },
    leave() { close(); room = ''; try { localStorage.removeItem('skybound.room'); } catch {} emit('room', { room }); },
    connect,
    sendState,
    destroy() { destroyed = true; close(); },
  };
}
