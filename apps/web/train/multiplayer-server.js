import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';

const MAX_PLAYERS = 2;
const DEFAULT_ENDPOINT = '/train-multiplayer';

function makeRoomId() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export function multiplayerPlugin({ path = DEFAULT_ENDPOINT } = {}) {
  return {
    name: 'skybound-multiplayer',
    configureServer(server) {
      const rooms = new Map();
      const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });
      const remove = peer => {
        const room = rooms.get(peer.room);
        if (!room) return;
        room.delete(peer);
        for (const other of room) send(other, { type: 'peer-left' });
        if (!room.size) rooms.delete(peer.room);
      };
      wss.on('connection', (socket, request, roomId) => {
        const room = rooms.get(roomId) || new Set();
        if (room.size >= MAX_PLAYERS) {
          send(socket, { type: 'full', max: MAX_PLAYERS });
          socket.close(1000, 'room-full');
          return;
        }
        const peer = { id: randomUUID(), room: roomId, socket, name: '旅人' };
        room.add(peer);
        rooms.set(roomId, room);
        send(socket, { type: 'welcome', id: peer.id, room: roomId, count: room.size });
        for (const other of room) if (other !== peer) {
          send(other, { type: 'peer-joined', id: peer.id, name: peer.name });
          send(peer.socket, { type: 'peer-present', id: other.id, name: other.name });
        }
        socket.on('message', raw => {
          let message;
          try { message = JSON.parse(raw.toString()); } catch { return; }
          if (!message || typeof message.type !== 'string') return;
          if (message.type === 'hello') {
            peer.name = String(message.name || '旅人').slice(0, 18);
            for (const other of room) if (other !== peer) send(other, { type: 'peer-name', id: peer.id, name: peer.name });
            return;
          }
          if (message.type === 'state') {
            const state = sanitizeState(message.state);
            if (!state) return;
            for (const other of room) if (other !== peer) send(other, { type: 'state', id: peer.id, name: peer.name, state });
          }
        });
        socket.on('close', () => remove(peer));
        socket.on('error', () => remove(peer));
      });
      server.httpServer.on('upgrade', (request, socket, head) => {
        const url = new URL(request.url || '/', 'http://localhost');
        if (url.pathname !== path) return;
        const roomId = (url.searchParams.get('room') || makeRoomId()).replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
        if (!roomId) { socket.destroy(); return; }
        wss.handleUpgrade(request, socket, head, ws => wss.emit('connection', ws, request, roomId));
      });
      server.httpServer.once('close', () => wss.close());
    },
    configurePreviewServer(server) {
      multiplayerPlugin({ path }).configureServer(server);
    },
  };
}

export function attachMultiplayer(httpServer, path = DEFAULT_ENDPOINT) {
  multiplayerPlugin({ path }).configureServer({ httpServer });
}

function send(socketOrPeer, value) {
  const socket = socketOrPeer.socket || socketOrPeer;
  if (socket.readyState === 1) socket.send(JSON.stringify(value));
}

function sanitizeState(value) {
  if (!value || typeof value !== 'object') return null;
  const result = {};
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'trainX', 'trainY', 'trainZ', 'trainYaw', 'speed', 'mode', 'grounded', 'running', 'jumping']) {
    const item = value[key];
    if (typeof item === 'number' && Number.isFinite(item)) result[key] = Math.max(-100000, Math.min(100000, item));
    else if (typeof item === 'string') result[key] = item.slice(0, 16);
    else if (typeof item === 'boolean') result[key] = item;
  }
  return result;
}
