import assert from 'node:assert/strict';
import {createAirRoom} from '../apps/web/train/vehicle/room.js';
import {fleet} from '../apps/web/train/vehicle/flight.js';
import {createVehicleSimulation,vehicleModels} from '../apps/web/train/vehicle/simulation.js';

const sim=createVehicleSimulation();
const position=(x,z)=>({x,y:100,z});
const ship=id=>sim.snapshot().ships.find(s=>s.id===id);
assert.ok(sim.spawn('a','skiff','alice',position(0,0)));
assert.ok(sim.spawn('b','warship','bob',position(0,-100),Math.PI));
assert.equal(sim.spawn('a','skiff','alice',position(0,0)),false);
assert.equal(sim.spawn('invalid','__proto__','alice',position(0,0)),false);
assert.equal(sim.board('alice','a',position(1000,0)),false);
assert.ok(sim.board('alice','a',position(0,0)));
assert.ok(sim.assign('alice','captain'));
assert.ok(sim.board('bob','b',position(0,-100)));
assert.ok(sim.assign('bob','captain'));
assert.ok(sim.board('carol','b',position(1,-100)));
assert.equal(sim.assign('carol','captain'),false);
assert.ok(sim.assign('carol','gunner'));
assert.equal(sim.board('dave','b',position(0,-100)),false);
assert.equal(sim.input('carol',{throttle:1,turn:0,climb:0}),false);
assert.equal(sim.input('alice',{throttle:Infinity,turn:0,climb:0}),false);
assert.ok(sim.input('alice',{throttle:1,turn:0,climb:0}));
assert.equal(sim.input('alice',{throttle:1,turn:0,climb:0}),false);
assert.equal(sim.advance(1001),false);
assert.ok(sim.advance(1000));
assert.ok(ship('a').position.z<0);
assert.equal(ship('b').position.z,-100);
assert.ok(ship('a').speed<=vehicleModels.skiff.speed);
assert.deepEqual(ship('a').controls,{throttle:0,turn:0,climb:0},'stale controls time out');
assert.equal(sim.allocate('carol',{engine:0,weapons:100,shield:0}),false);
assert.equal(sim.allocate('bob',{engine:1,weapons:1,shield:1}),false);
assert.ok(sim.allocate('bob',{engine:0,weapons:100,shield:0}));
assert.equal(sim.fire('carol','main','a'),false,'peace is the default');
assert.ok(sim.duel('a','b',true));
assert.ok(sim.fire('carol','main','a'));
assert.equal(sim.fire('carol','main','a'),false,'cooldown');
assert.ok(sim.advance(1000));
assert.ok(sim.advance(500));
assert.ok(ship('a').shield<vehicleModels.skiff.shield);
assert.equal(ship('b').hull,vehicleModels.warship.hull);
assert.ok(sim.advance(500));
assert.ok(sim.fire('carol','main','a'));
assert.ok(sim.duel('a','b',false));
const before=ship('a').shield;
sim.advance(1000);
assert.ok(ship('a').shield>=before,'revoking consent cancels shots');
const copy=sim.snapshot();copy.ships[0].hull=0;
assert.equal(ship('a').hull,vehicleModels.skiff.hull,'snapshot is detached');
assert.ok(sim.leave('alice'));
assert.deepEqual(ship('a').controls,{throttle:0,turn:0,climb:0});
assert.equal(sim.input('alice',{throttle:1,turn:0,climb:0}),false);
const repairSim=createVehicleSimulation();
repairSim.spawn('one','skiff','one',position(0,0));
repairSim.spawn('two','skiff','two',position(0,-30),Math.PI);
repairSim.board('one','one',position(0,0));repairSim.assign('one','captain');
repairSim.board('two','two',position(0,-30));repairSim.assign('two','captain');
repairSim.duel('one','two',true);
for(let i=0;i<4;i++) {
  assert.ok(repairSim.fire('one','main','two'));
  repairSim.advance(1000);repairSim.advance(500);
}
const damaged=repairSim.snapshot().ships.find(s=>s.id==='two');
assert.ok(damaged.hull<vehicleModels.skiff.hull && damaged.damage.engine>0);
assert.ok(repairSim.repair('two','engine'));
assert.equal(repairSim.repair('two','engine'),false,'repair cooldown');
assert.ok(repairSim.snapshot().ships.find(s=>s.id==='two').damage.engine<damaged.damage.engine);
console.log('Separate flight, crew, power, consent, shots and snapshots OK');

const train={x:0,y:80,z:0,yaw:0},rewards=[];
const room=createAirRoom((...args)=>rewards.push(args));
const advance=ms=>{while(ms>0){room.advance(Math.min(ms,100),9);ms-=100;}};
const send=(p,action,params={})=>room.intent(p,{action,vehicleId:room.shipFor(p)?.id,...params},train,p==='pilot'?0:1);
const ok=(p,action,params)=>{assert.equal(send(p,action,params),undefined,action);advance(100);};
for(const model of fleet){
  ok('pilot','deploy',{model,x:1e8,y:-5,hull:1e5});
  assert.equal(room.shipFor('pilot').position.x,-19);
  assert.equal(room.shipFor('pilot').hull,vehicleModels[model].hull);
  ok('pilot','return');
}
ok('pilot','deploy',{model:'warship'});
const warship=room.shipFor('pilot');
ok('mate','board',{target:warship.id});
assert.equal(room.shipFor('mate'),warship);
assert.ok(send('mate','role',{role:'captain'}));
advance(120);
assert.ok(send('mate','input',{vehicleId:'forged',throttle:1}));
assert.equal(warship.speed,0);
ok('mate','role',{role:'walk'});
for(let i=0;i<15;i++){
  send('pilot','input',{throttle:1,turn:.5,climb:.2});
  send('mate','input',{yaw:0,forward:-1,right:0});
  advance(100);
}
let mate=warship.crew[1];
assert.ok(mate.z< -3.3&&mate.z> -4.7,'bulkhead stops lateral walking');
assert.ok(warship.position.z< -8);
ok('pilot','handover');
assert.equal(warship.pilot,'mate');
assert.equal(mate.role,'captain');
ok('pilot','role',{role:'gunner'});
ok('mate','mission',{key:'boss'});
const boss=room.snapshot().ships.find(s=>s.npc==='boss');
assert.ok(boss?.hostile);
assert.ok(send('mate','fire',{kind:'main',target:boss.id}));
room.offline('pilot');
const paused=room.snapshot();
advance(1200);assert.deepEqual(room.snapshot(),paused);
room.resume('pilot');
for(let i=0;i<18&&room.snapshot().job.state==='active';i++) {
  ok('pilot','fire',{kind:'main',element:i%2?'ice':'fire',target:boss.id});
  advance(1450);
}
assert.equal(room.snapshot().job.state,'complete');
assert.equal(rewards.length,1);
assert.deepEqual(rewards[0],['boss',['pilot','mate']]);
ok('pilot','return');ok('mate','return');
assert.equal(room.active,false);
ok('pilot','deploy',{model:'skiff'});
ok('mate','deploy',{model:'skiff'});
const target=room.shipFor('mate').id;
assert.ok(send('pilot','accept'));advance(100);
ok('pilot','invite',{target});
assert.ok(send('pilot','accept'));advance(100);
ok('mate','accept');
ok('pilot','fire',{kind:'main',target});
ok('mate','peace');
advance(1000);
assert.equal(room.shipFor('mate').shield,100);
room.leave('pilot',true);room.leave('mate',true);
assert.equal(room.active,false);
console.log('Hangar, identity, deck collisions, handover, paused fight, boss reward and revoke OK');

// A real approach, braking, boarding and walk to the aft console. No pose edits.
for(const key of ['explore','rescue']){
  ok('pilot','deploy',{model:'skiff'});
  const carrier=room.shipFor('pilot');
  ok('pilot','mission',{key});
  const target=room.snapshot().ships.find(t=>t.mission).id;
  assert.ok(send('pilot','board',{target}),'remote boarding denied');
  advance(100);
  for(let i=0;i<18;i++)ok('pilot','input',{turn:0,climb:0,throttle:1});
  ok('pilot','input',{turn:0,climb:0,throttle:0});advance(1200);
  ok('pilot','dock',{target});
  ok('pilot','board',{target});
  assert.equal(room.shipFor('pilot').id,target);
  assert.ok(send('pilot','inspect'),'must walk to machinery');
  advance(100);
  for(let i=0;i<16;i++)ok('pilot','input',{yaw:0,forward:-1,right:0});
  ok('pilot','inspect');
  assert.equal(room.snapshot().job.state,'complete');
  ok('pilot','board',{target:carrier.id});
  assert.equal(room.shipFor('pilot').crew[0].role,'captain');
  ok('pilot','return');
}
for(const key of ['pirate','escort']){
  ok('pilot','deploy',{model:'warship'});
  ok('pilot','mission',{key});
  for(let i=0;i<22&&room.snapshot().job.state==='active';i++){
    const t=room.snapshot().ships.find(s=>s.mission&&s.hostile&&s.hull);
    if(t)send('pilot','fire',{kind:'main',target:t.id});
    advance(1550);
  }
  assert.equal(room.snapshot().job.state,'complete',key);
  ok('pilot','return');
}
console.log('Dock, derelict, rescue, transfer back, ground battery and escort OK');
ok('pilot','deploy',{model:'skiff'});
ok('pilot','mission',{key:'race'});
for(let i=0;i<300;i++) {
  const state=room.snapshot(),s=room.shipFor('pilot'),p=s.position;
  if(state.job.state!=='active')break;
  const gate=state.job.gates[state.job.progress];
  const yaw=Math.atan2(p.x-gate.x,p.z-gate.z)-s.yaw;
  const axis=x=>Math.max(-1,Math.min(1,x));
  ok('pilot','input',{throttle:.42,turn:axis(yaw*3),climb:axis((gate.y-p.y)/6)});
}
assert.equal(room.snapshot().job.state,'complete');
assert.equal(room.snapshot().job.progress,3);
ok('pilot','return');
assert.deepEqual(rewards.map(([key])=>key),['boss','explore','rescue','pirate','escort','race']);
console.log('Three race gates in order, exactly one reward per mission OK');
