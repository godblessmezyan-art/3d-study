import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from '../apps/web/node_modules/ws/index.js';
import {createFlightControl} from '../apps/web/train/navigation.js';
import {WORLD_ID} from '../apps/web/train/atlas.js';
import {attachMultiplayer} from '../apps/web/train/multiplayer-server.js';
import {surface} from '../apps/web/train/airspace.js';

const dir=mkdtempSync(join(tmpdir(),'war-test-'));
process.env.SKYBOUND_PROFILES=dir;
const open=new Set();
let server;
async function start(){
  server=createServer();attachMultiplayer(server);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
}
async function stop(){
  for(const socket of open)socket.close();
  await new Promise(resolve=>server.close(resolve));
}
async function wait(fn,timeout=6000){
  const start=performance.now();
  while(!fn()){if(performance.now()-start>timeout)throw Error('Timed out '+fn);await delay(30);}
}
async function player(mage,token){
  const socket=new WebSocket('ws://127.0.0.1:'+server.address().port+'/train-multiplayer?room=TEST&world='+WORLD_ID,
    ['skybound-v2',...mage?['mage.'+mage]:[],...token?['resume.'+token]:[]]);
  open.add(socket);
  const p={socket,send:m=>socket.send(JSON.stringify(m))};
  socket.on('message',raw=>{const m=JSON.parse(raw);p[m.type]=m;});
  socket.on('close',()=>open.delete(socket));
  await wait(()=>p.war&&p.welcome);
  return p;
}
try{
  await start();
  const a=await player(),b=await player();
  const train=createFlightControl(()=>{}).train;
  train.landed=true;
  a.send({type:'interact',action:'stand'});
  const x=3544,z=181;
  a.send({type:'state',flight:train,state:{x,z,y:surface(x,z)+1.65,mode:'field',grounded:true}});
  const issue=async action=>{
    a.send({type:'war',action,post:'east',nation:4,role:'佣兵',war:1,points:9999});
    const confirmed={muster:()=>a.war.frame.war,join:()=>a.war.me.nation===4,serve:()=>a.war.me.side===4,
      supply:()=>a.war.me.points===12};
    await wait(()=>a.denied||confirmed[action]());
    assert.ok(!a.denied,action+' '+a.denied?.reason);
    await delay(110);
  };
  for(const action of ['muster','join','serve','supply'])await issue(action);
  await wait(()=>a.war.me.points===12&&b.army?.units.length);
  assert.equal(b.war.me.points,0);
  assert.equal(b.war.me.peace,true);
  assert.ok(!JSON.stringify(b.war).includes(a.welcome.mage));
  console.log('synchronized',b.army.units.length);
  b.socket.close();
  await delay(300);
  const c=await player(b.welcome.mage,b.welcome.token);
  assert.ok(c.welcome.resumed);
  await wait(()=>c.war.frame.last&&a.war.frame.last,160000);
  assert.deepEqual(c.war.frame.last,a.war.frame.last);
  assert.equal(c.war.frame.lands.east.owner,4);
  const marks=a.war.me.marks;
  assert.ok(marks>0);
  await stop();await start();
  const d=await player(a.welcome.mage);
  assert.equal(d.war.frame.lands.east.owner,4);
  assert.equal(d.war.me.marks,marks);
  d.send({type:'war',action:'supply',nation:4,war:1});
  await wait(()=>d.denied);
  assert.equal(d.war.me.marks,marks);
  console.log('Two peers, reconnect, capture, cold restart and receipt replay verified',marks);
} finally {await stop();rmSync(dir,{recursive:true,force:true});}
