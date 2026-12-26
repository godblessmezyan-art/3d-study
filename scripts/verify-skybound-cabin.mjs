import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import WebSocket from '../apps/web/node_modules/ws/index.js';
import {WORLD_ID} from '../apps/web/train/atlas.js';
import {attachMultiplayer} from '../apps/web/train/multiplayer-server.js';
import {snapshotBuffer,flightSnapshot,playerSnapshot} from '../apps/web/train/snapshots.js';
import {newCabin,newRider,nearby,interactCabin,advanceClock,dawn} from '../apps/web/train/cabin.js';
import {createMovement} from '../apps/web/train/movement.js';
import {createFlightControl} from '../apps/web/train/navigation.js';
import {at,inn} from '../apps/web/train/rooms/plan.js';

const cabin=newCabin(),a=newRider('a'),b=newRider('b');
cabin.people.push(a,b);
const aisle={mode:'walk',x:.35,z:7,grounded:true,yaw:Math.PI/2};
assert.equal(nearby(aisle),'bed');
assert.equal(nearby({...aisle,yaw:-Math.PI/2}),'sofa');
// Stand opposite the outer half of a leaf, just beyond reach of its centre.
// The prompt and the room's switch validation must agree on both sides.
for(const [id,z,yaw] of [['cabDoor',-4.55,0],['cabDoor',-7.6,Math.PI],
  ['bedDoor',2.51,Math.PI],['bedDoor',5.58,0]]) {
  for(const x of [-.42,.42]) {
    const body={...aisle,x,z,yaw};
    assert.equal(nearby(body),id);
    const toggle={action:'switch',id,value:true};
    const room=newCabin();
    assert.equal(interactCabin(room,a,body,toggle),null);
    assert.ok(room.fixtures[id]);
    assert.ok(interactCabin(room,a,{...body,z:z+.1*Math.cos(yaw)},toggle));
  }
}
assert.equal(nearby({...aisle,x:-.42,z:-4.55,yaw:.54}),'music');
const use=(r,action,id,value)=>interactCabin(cabin,r,aisle,{action,id,value});
assert.ok(use(a,'switch','bedDoor',true));
assert.ok(use(a,'switch','__proto__',true));
assert.ok(use(a,'switch','lamp',1));
assert.ok(use(a,'sleep'));
assert.equal(use(a,'take','inner'),null);
assert.ok(use(b,'take','inner'));
assert.equal(use(b,'take','outer'),null);
assert.equal(use(a,'sleep'),null);
const start=cabin.hour;
advanceClock(cabin,15);
assert.ok(Math.abs(cabin.hour-start-.1)<1e-6);
assert.equal(use(b,'quick'),null);
advanceClock(cabin,6);
assert.equal(b.place,null);
assert.equal(cabin.remaining,0);
assert.equal(use(b,'take','outer'),null);
assert.equal(use(b,'sleep'),null);
advanceClock(cabin,3);
assert.equal(cabin.remaining,7);
b.away=true;
const paused=cabin.hour;
advanceClock(cabin,5);
assert.ok(Math.abs(cabin.hour-paused)<.04);
assert.equal(cabin.remaining,0);
b.away=false;
advanceClock(cabin,10);
assert.equal(cabin.hour,dawn);
assert.ok(cabin.people.every(p=>!p.place && !p.rest));
const guest={...at(inn,0,inn.depth+1),mode:'field'};
const open={id:'inn',action:'entrance',value:true};
assert.ok(interactCabin(cabin,a,guest,open,[{...at(inn,0,inn.depth),mode:'field'}]));
assert.equal(interactCabin(cabin,a,guest,open),null);
assert.equal(cabin.entrances.inn,true);

const buffer=snapshotBuffer(['yaw','x'],100);
buffer.push({yaw:3.1,x:0},100,1000);
buffer.push({yaw:-3.1,x:1},200,1140);
buffer.push({yaw:0,x:2},145,1148); // stale
const half=buffer.sample(1150);
assert.ok(Math.abs(half.yaw-Math.PI)<.001);
assert.equal(half.x,.5);
assert.equal(buffer.sample(1600).x,1); // no unbounded extrapolation
const flight=createFlightControl(()=>{}),train=flight.train;
const motion=createMovement(train,{obstacles:[]},{});
motion.go('bed',true,'outer');
const anchor=playerSnapshot(motion);
flight.speed(35);
flight.keys.add('KeyA');
for(let i=0;i<250;i++)flight.update(.04);
assert.deepEqual(playerSnapshot(motion),anchor);
assert.ok(train.odometer>200);
assert.equal(flightSnapshot({...train,speed:Infinity}),null);

const server=createServer();
attachMultiplayer(server,undefined,500);
server.listen(0,'127.0.0.1');
await once(server,'listening');
const sockets=[];
function join(token) {
  const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/train-multiplayer?room=CABIN&world='+WORLD_ID,
    token?['skybound-v2','resume.'+token]:['skybound-v2']);
  sockets.push(ws);
  const queue=[];
  ws.on('message',data=>queue.push(JSON.parse(data.toString())));
  return {send:data=>ws.send(JSON.stringify(data)),drop:()=>ws.terminate(),
    async read(type,predicate=()=>true) {
      const deadline=Date.now()+4000;
      while(Date.now()<deadline) {
        const i=queue.findIndex(m=>m.type===type && predicate(m));
        if(i>=0)return queue.splice(i,1)[0];
        await new Promise(resolve=>setTimeout(resolve,8));
      }
      throw Error('Missing '+type);
    }};
}
try {
  const old=new WebSocket('ws://127.0.0.1:'+server.address().port+'/train-multiplayer?room=CABIN&world='+WORLD_ID);
  sockets.push(old);
  assert.equal(JSON.parse((await once(old,'message'))[0]).type,'incompatible');
  const host=join(),first=await host.read('welcome'),guest=join(),second=await guest.read('welcome');
  await host.read('life',m=>m.cabin.people.length===1);
  const pilotFrame=flightSnapshot(train);
  host.send({type:'state',state:{...aisle,mode:'seat',y:2},flight:pilotFrame});
  assert.deepEqual((await guest.read('flight')).flight,pilotFrame);
  const state={...aisle,y:2.73};
  guest.send({type:'state',state,flight:{...pilotFrame,x:-100}});
  for(const command of [{action:'switch',id:'bedDoor',value:true},{action:'sleep'},{action:'take',id:'desk'}]) {
    guest.send({type:'interact',...command});
    await guest.read('denied');
  }
  guest.send({type:'interact',action:'take',id:'inner'});
  guest.send({type:'interact',action:'sleep'});
  guest.send({type:'state',state:{...state,mode:'cab',x:88,rest:null}});
  const lying=await host.read('state',m=>m.state.rest==='sleep');
  assert.equal(lying.state.mode,'bed');
  assert.equal(lying.state.x,-1.17);
  guest.drop();
  await host.read('peer-left');
  await join().read('full');
  const returned=join(second.token);
  const welcome=await returned.read('welcome');
  assert.equal(welcome.id,second.id);
  assert.ok(welcome.resumed);
  assert.equal(welcome.cabin.pilot,first.id);
  assert.equal(welcome.flight.x,pilotFrame.x);
  assert.equal(welcome.cabin.people.find(p=>p.id===second.id).rest,'sleep');
  const closed=once(sockets.at(-1),'close');
  const duplicate=join(second.token);
  assert.equal((await duplicate.read('welcome')).id,second.id);
  assert.equal((await closed)[1].toString(),'resumed');
  duplicate.drop();
  await host.read('peer-left');
  await host.read('life',m=>m.cabin.people.length===1);
  const jumper=join();
  const replacement=await jumper.read('welcome');
  assert.notEqual(replacement.id,second.id);
  assert.ok(replacement.cabin.people.every(r=>!r.rest));
  const falling={mode:'field',x:train.x+4,y:train.y-7,z:train.z,grounded:false,
    dropping:true,gliding:true,verticalVelocity:-7};
  jumper.send({type:'state',state:falling});
  const hold=await host.read('life',m=>m.action==='disembark');
  assert.ok(!hold.flight.landed && hold.flight.speed===0 && hold.flight.target===0);
  assert.equal(hold.flight.x,pilotFrame.x);
  host.send({type:'state',state:{...aisle,mode:'seat',y:2},flight:{...pilotFrame,x:999}});
  await jumper.read('state',m=>m.state.mode==='seat');
  jumper.drop();
  await host.read('peer-left');
  const back=join(replacement.token);
  const resumed=await back.read('welcome');
  assert.deepEqual(resumed.flight,hold.flight);
  assert.ok(resumed.state.gliding && resumed.state.dropping && resumed.state.verticalVelocity===-7);
  back.send({type:'state',state:{mode:'field',x:train.x+4,y:10,z:train.z,grounded:true,speed:13.8,running:true}});
  const foot=await host.read('state',m=>m.state.mode==='field' && m.state.grounded);
  assert.ok(foot.state.speed>13.79 && foot.state.running);
  for(const [mount,limit] of [['bike',36],['mech',24],['ufo',13.8]]) {
    back.send({type:'state',state:{...foot.state,mount,speed:120}});
    const {state:s}=await host.read('state',m=>m.state.mode==='field' && m.state.grounded);
    assert.ok(Math.abs(s.speed-limit)<1e-6);
    if(mount==='ufo')assert.ok(!s.mount);
    else assert.ok(s.mount===mount && !s.running);
  }
  back.send({type:'state',state});
  await host.read('life',m=>m.cabin.people.some(p=>p.id===resumed.id && !p.field));
  host.send({type:'state',state:{...aisle,mode:'seat',y:2},flight:pilotFrame});
  assert.deepEqual((await back.read('flight')).flight,pilotFrame);
  console.log('Passenger drop, held flight, mid-glide reconnect, boosted sprint and flight release OK');
  console.log('Cabin ranges, gate clearance, sleep votes, jitter, frame isolation, seat validation and reconnect expiry OK');
} finally {
  sockets.forEach(ws=>ws.terminate());
  server.close();
}
