import assert from 'node:assert/strict';
import {think} from '../apps/web/train/ecology/dawn.js';
import {animal,createEcology,flee} from '../apps/web/train/ecology/simulation.js';
import {births} from '../apps/web/train/ecology/habitat.js';

const flat={height:()=>0,footing:()=>true,clear:()=>true};
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const spawn=(species,x=0,z=0)=>animal({species,id:species,x:0,z:0,seed:.125,lead:.2},{x,y:0,z,yaw:0},0);
function tick(a,observers,dt,world=flat,others=[]){
  const p=a.peer.state,before={...p};
  a.updated+=dt*1000;
  think(a,[a,...others],observers,world,a.updated*.001,dt);
  assert.ok(distance(before,p)<=dt*a.def.speed+1e-6,'bounded movement even on overlap');
  assert.ok(Number.isFinite(p.yaw));
}

// A stag's former return radius (12 m) was inside its alarm radius (13 m).
// Standing on the birthplace used to send it straight back through the player.
{
  const home=births(-7,-2,9,0).find(h=>h.species==='stag');
  const watcher={mode:'field',x:home.x-2,z:home.z};
  const sim=createEcology(flat);
  for(let i=0;i<120;i++){
    sim.update(i*140,[watcher],9);
    const stag=sim.get(home.id);
    if(i===1)assert.equal(stag.state,'flee');
    if(i>35)assert.ok(distance(stag.peer.state,watcher)>=15.5&&stag.state!=='return');
  }
  watcher.x-=40;
  for(let i=120;i<150;i++)sim.update(i*140,[watcher],9);
  assert.ok(distance(sim.get(home.id).peer.state,home)<5,'return once the route clears');
}

for(const dt of [.05,.16,.47]){
  // A player just inside the old 17 m leash used to make the deer reverse
  // every step. Keep the player between deer and home, then let them leave.
  const deer=spawn('deer',17),watcher={x:11,z:0};
  deer.state='return';
  const states=new Set();
  for(let i=0;i*dt<16;i++){
    const x=deer.peer.state.x;
    tick(deer,[watcher],dt);
    if(deer.escape.safe==null)assert.ok(deer.peer.state.x>=x);
    else {
      assert.ok(distance(deer.peer.state,watcher)>=9.5);
      assert.ok(distance(deer.peer.state,deer.escape)<=1.501);
    }
    states.add(deer.state);
  }
  assert.deepEqual([...states],['flee','alert','forage','patrol']);
  for(let i=0;i*dt<23;i++)tick(deer,[],dt);
  assert.ok(distance(deer.peer.state,deer.home)<10);

  const rabbit=spawn('rabbit'),pair=[{x:-2,z:0},{x:2,z:0}];
  for(let i=0;i*dt<7;i++)tick(rabbit,pair.reverse(),dt);
  assert.ok(pair.every(q=>distance(q,rabbit.peer.state)>=11),'escape sideways between two players');

  const goat=spawn('goat'),fox=spawn('fox');
  tick(goat,[],dt,flat,[fox]);
  assert.ok(distance(fox.peer.state,goat.peer.state)>0,'escape a predator from the same point');
  fox.health=0;
  tick(goat,[],dt,flat,[fox]);
  assert.notEqual(goat.state,'flee','ignore dead predators');

  const hunter=spawn('fox',17.1),prey=spawn('rabbit',20);
  hunter.state='chase';
  for(let i=0;i*dt<10;i++){
    tick(hunter,[],dt,flat,[prey]);
    assert.equal(hunter.state,'return','do not chase a rabbit beyond the home range');
  }
  prey.peer.state.x=9;
  for(let i=0;i*dt<10;i++)tick(hunter,[],dt,flat,[prey]);
  assert.ok(distance(hunter.peer.state,prey.peer.state)<1.3&&hunter.state==='alert');

  const hen=spawn('chicken'),p=hen.peer.state,near=[{x:-1,z:0}];
  let probes=0,closed=true;
  const wall={...flat,clear:(from,to)=>{probes++;return to.x<2&&(!closed||Math.abs(to.z)<2);}};
  for(let i=0;i*dt<9;i++){
    probes=0;
    tick(hen,near,dt,wall);
    assert.ok(probes<=11&&p.x<2&&Math.abs(p.z)<2);
    if(i*dt>5)assert.equal(hen.state,'alert','stop pacing inside a closed corner');
  }
  closed=false;
  for(let i=0;i*dt<9;i++)tick(hen,near,dt,wall);
  assert.ok(Math.abs(p.z)>9&&p.x<2,'resume along the wall when the way opens');

  const stag=spawn('stag',19);
  stag.anchor={...stag.peer.state};
  for(let i=0;i*dt<15;i++){
    const q=stag.peer.state;
    stag.updated+=dt*1000;
    assert.ok(flee(stag,[{x:q.x+1,z:q.z}],stag.def.speed,dt,flat,[],13));
    assert.ok(distance(q,stag.anchor)<=28&&distance(q,stag.home)<=28);
  }
}
console.log('Wildlife escape, safe return, pursuit, overlapping threats and bounded obstacle probes OK');
