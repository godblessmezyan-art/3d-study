import { createServer } from 'node:http';
import { attachMultiplayer } from '../apps/web/train/multiplayer-server.js';

const host = process.env.SKYBOUND_RELAY_HOST || '127.0.0.1';
const port = Number(process.env.SKYBOUND_RELAY_PORT || 5199);
const server = createServer((request, response) => {
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('Skybound multiplayer relay');
});
attachMultiplayer(server);
server.listen(port, host, () => console.log(`Skybound multiplayer relay listening on ws://${host}:${port}/train-multiplayer`));
