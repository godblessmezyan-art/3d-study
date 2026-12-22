import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import WebSocket from '../apps/web/node_modules/ws/index.js';
import {attachMultiplayer} from '../apps/web/train/multiplayer-server.js';
import {WORLD_ID,SEED} from '../apps/web/train/atlas.js';
import country from '../apps/web/train/country/survey.json' with {type:'json'};
import {createMovement} from '../apps/web/train/movement.js';
import {travelerPose,withinReach} from '../apps/web/train/companions.js';

import {compatibleWelcome,relayRoom} from '../apps/web/train/multiplayer.js';

const invite='FRIENDS', scoped=await relayRoom(invite);
const suffix=country.seed===SEED?'':'-'+country.seed.toString(16);
assert.equal(scoped,(WORLD_ID+suffix).toUpperCase()+'_'+invite);
assert.ok(compatibleWelcome({room:scoped},scoped,invite));
assert.ok(compatibleWelcome({room:scoped,world:WORLD_ID},scoped,invite));
assert.ok(!compatibleWelcome({room:scoped,world:'obsolete'},scoped,invite));
assert.ok(!compatibleWelcome({room:invite},scoped,invite));
assert.ok(!compatibleWelcome({room:invite},invite,invite));
const long='A'.repeat(31);
assert.notEqual(await relayRoom(long+'A'),await relayRoom(long+'B'));
assert.match(await relayRoom(long+'A'),/^[A-Z0-9_-]{1,32}$/);
const server=createServer();
attachMultiplayer(server);
server.listen(0,'127.0.0.1');
await once(server,'listening');
const connections=[];
function join(world=WORLD_ID) {
  const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/train-multiplayer?room=VERIFY&world='+world,'skybound-v2');
  connections.push(ws);
  const queue=[];
  ws.on('message',data=>queue.push(JSON.parse(data.toString())));
  return {
    send:(type,params)=>ws.send(JSON.stringify({type,...params})),
    close:()=>ws.send(JSON.stringify({type:'leave'})),
    async read(type,predicate=()=>true) {
      const end=Date.now()+3000;
      while(!queue.some(m=>m.type===type && predicate(m))) {
        assert.ok(Date.now()<end,'No '+type+' received');
        await new Promise(resolve=>setTimeout(resolve,8));
      }
      return queue.splice(queue.findIndex(m=>m.type===type && predicate(m)),1)[0];
    },
  };
}
try {
  assert.equal((await join('obsolete').read('incompatible')).world,WORLD_ID);
  const a=join();
  const first=await a.read('welcome');
  assert.equal(first.slot,0);
  assert.equal(first.world,WORLD_ID);
  a.send('music',{music:{track:'snow',playing:true,position:12,volume:1}});
  const echo=await a.read('music');
  assert.equal(echo.music.volume,undefined);
  const walk=(client,z)=>client.send('state',{state:{mode:'walk',x:0,y:2.73,z}});
  const toggle=(client,id,value)=>client.send('interact',{action:'switch',id,value});
  a.send('interact',{action:'stand'});
  walk(a,0);
  toggle(a,'bedDoor',true);
  await a.read('denied');
  toggle(a,'curtains',true);
  await a.read('life',m=>m.cabin.fixtures.curtains);
  walk(a,-5.3);
  toggle(a,'cabDoor',true);
  await a.read('life',m=>m.cabin.fixtures.cabDoor);
  const b=join();
  const late=await b.read('welcome');
  assert.equal(first.world,late.world);
  assert.ok(late.epoch>first.epoch);
  assert.equal(late.cabin.fixtures.curtains,true);
  assert.equal(late.cabin.fixtures.cabDoor,true);
  assert.equal(late.slot,1);
  assert.equal(late.music.track,'snow');
  assert.ok(late.music.position>echo.music.position);
  assert.equal((await join().read('full')).max,2);
  b.send('music',{music:{track:'stars',playing:false,position:6.5}});
  assert.deepEqual((await a.read('music')).music,{track:'stars',playing:false,position:6.5});
  b.send('interact',{action:'stand'});
  walk(b,-5.3);
  toggle(b,'curtains',false);
  await a.read('life',m=>m.actor===late.id && m.action==='switch' && !m.cabin.fixtures.curtains);
  toggle(b,'cabDoor',false);
  await a.read('life',m=>m.actor===late.id && m.action==='switch' && !m.cabin.fixtures.cabDoor);

  const trainA={x:120,y:420,z:1,yaw:.5}, trainB={x:0,y:80,z:-900,yaw:2.4};
  const move=t=>createMovement(t,{obstacles:[]},{blocked:()=>false});
  const p=move(trainA),q=move(trainB);
  q.setSlot(1);
  p.setPaired(true);
  q.setPaired(true);
  function state(m,t) {
    return {...m.location(),mode:m.body.mode,yaw:t.yaw+m.body.yaw,trainX:t.x,trainY:t.y,trainZ:t.z,trainYaw:t.yaw};
  }
  for(const mode of ['bed','lounge']) {
    p.go(mode,true);
    q.go(mode,true);
    assert.notEqual(p.body.x,q.body.x);
    assert.ok(withinReach(travelerPose(state(p,trainA)),travelerPose(state(q,trainB))));
  }
  for(const [client,m] of [[a,p],[b,q]]) {
    walk(client,-4.2);
    client.send('interact',{action:'take',id:m.body.place});
    client.send('state',{state:m.body});
  }
  await Promise.all([a,b].map(client=>client.read('state',m=>m.state.mode==='lounge')));
  a.send('action',{action:'highfive'});
  assert.equal((await b.read('action')).phase,'received');
  assert.equal((await a.read('action')).phase,'sent');
  b.send('action',{action:'highfive'});
  for(const client of [a,b]) assert.equal((await client.read('action')).phase,'matched');

  a.send('game',{round:1,hand:0});
  a.send('game',{round:1,hand:2});
  assert.deepEqual(await b.read('game'),{type:'game',round:1,waiting:false});
  assert.equal((await a.read('game')).waiting,true);
  b.send('game',{round:1,hand:1});
  assert.deepEqual(await a.read('game'),{type:'game',round:2,mine:0,theirs:1,wins:1,losses:0});
  assert.equal((await b.read('game')).losses,1);
  b.send('game',{round:2,hand:2});
  await a.read('game');
  a.send('game',{round:2,hand:2});
  assert.equal((await a.read('game')).wins,1);
  a.send('game',{round:3,hand:0});
  await a.read('game');
  b.close();
  await a.read('peer-left');
  const c=join();
  const welcome=await c.read('welcome');
  assert.equal(welcome.round,1);
  assert.equal(welcome.music.position,6.5);
  c.send('game',{round:1,hand:1});
  assert.equal((await a.read('game')).waiting,false);
  a.send('game',{round:1,hand:2});
  const result=await a.read('game');
  assert.equal(result.wins,0);
  assert.equal(result.losses,1);
  p.go('cab',true);
  c.send('interact',{action:'stand'});
  walk(c,-4.2);
  a.send('interact',{action:'stand'});
  walk(a,-7.6);
  a.send('interact',{action:'take',id:'helm'});
  a.send('state',{state:p.body});
  await Promise.all([a.read('state',m=>m.id===welcome.id),c.read('state',m=>m.state.mode==='cab')]);
  c.send('action',{action:'highfive'});
  assert.equal((await c.read('action')).phase,'far');
  a.send('action',{action:'cheer'});
  assert.equal((await c.read('action')).action,'cheer');
  console.log('Room limit, music, curtains, cabin positions, high five, secret hands, rematch and peer replacement OK');
} finally {
  for(const ws of connections) ws.terminate();
  server.close();
}
