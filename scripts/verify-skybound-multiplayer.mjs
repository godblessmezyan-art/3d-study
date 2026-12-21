import WebSocket from '../apps/web/node_modules/ws/index.js';
import {createFlightControl} from '../apps/web/train/navigation.js';
import {flightSnapshot} from '../apps/web/train/snapshots.js';
import {WORLD_ID} from '../apps/web/train/atlas.js';

const room = 'VERIFY' + Math.random().toString(36).slice(2, 6);
const port = process.env.SKYBOUND_PORT || '5188';
const endpoint = `ws://127.0.0.1:${port}/train-multiplayer?room=${room}&world=${WORLD_ID}`;
const peers = [new WebSocket(endpoint,'skybound-v2'), new WebSocket(endpoint,'skybound-v2')];
const messages = peers.map(() => []);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

for (const [index, peer] of peers.entries()) peer.on('message', data => {
  try { messages[index].push(JSON.parse(data.toString())); } catch {}
});
await Promise.all(peers.map(peer => new Promise((resolve, reject) => {
  peer.once('open', resolve);
  peer.once('error', reject);
})));
peers[0].send(JSON.stringify({ type: 'hello', name: '甲' }));
peers[1].send(JSON.stringify({ type: 'hello', name: '乙' }));
const train=createFlightControl(()=>{}).train;
train.landed=true;
peers[0].send(JSON.stringify({type:'interact',action:'stand'}));
peers[0].send(JSON.stringify({ type:'state',flight:flightSnapshot(train), state:{x:1,y:2,z:3,mode:'field',grounded:true,speed:8} }));
await wait(250);
if (!messages[0].some(message => message.type === 'welcome')) throw new Error('first peer did not receive welcome');
if (!messages[1].some(message => message.type === 'welcome')) throw new Error('second peer did not receive welcome');
if (!messages[0].some(message => message.type === 'peer-joined')) throw new Error('join event was not relayed');
if (!messages[1].some(message => message.type === 'state' && message.state?.mode === 'field')) throw new Error('state was not relayed');
const full = new WebSocket(endpoint,'skybound-v2');
const fullMessage = await new Promise(resolve => {
  full.on('message', data => resolve(JSON.parse(data.toString())));
  full.on('error', () => resolve(null));
});
if (fullMessage?.type !== 'full') throw new Error('third peer was not rejected');
for (const peer of [...peers, full]) peer.close();
console.log('Skybound multiplayer relay verified for two players.');
