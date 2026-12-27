import assert from 'node:assert/strict';
import {desktopPreferences,lockMouse} from '../apps/web/train/desktop/preferences.js';
import {createPlayerInput,defaults} from '../apps/web/train/player-input.js';
import {createMovement} from '../apps/web/train/movement.js';
import {createCombat} from '../apps/web/train/combat/server.js';
import {recordPose,pastPose,rewindMs} from '../apps/web/train/combat/lag.js';
import {rifleSpread,rifleDirection} from '../apps/web/train/combat/armory.js';

const calls=[];
assert.ok(await lockMouse({async requestPointerLock(opt){
  calls.push(opt);
  if(opt)throw new DOMException('raw','NotSupportedError');
}}));
assert.deepEqual(calls,[{unadjustedMovement:true},undefined]);
let denied=0;
assert.equal(await lockMouse({requestPointerLock(){denied++;throw new DOMException('denied','NotAllowedError');}}),false);
assert.equal(denied,1);
const config=desktopPreferences('{"fov":140,"vertical":60,"sensitivity":150,"ads":55,"bindings":{"jump":"KeyW"}}');
assert.equal(config.fov,100);
assert.equal(config.bindings.jump,'Space');
const angles={pitch:0,yaw:0};
const input=createPlayerInput({desktop:config,motion:()=>({body:angles}),battle:()=>({
  visible:true,aimReady:true,canAim:true,unlock(){},look(x,y){angles.yaw+=x;angles.pitch+=y;}
}),config:defaults,reduced:()=>false});
for(let i=0;i<1000;i++)input.look(.001,.001,'mouse');
assert.ok(Math.abs(angles.yaw-1.5)<1e-10&&Math.abs(angles.pitch-.9)<1e-10);
input.command('holdAim',true);input.command('zoom',1);
input.look(1,0,'mouse');
assert.ok(Math.abs(angles.yaw-1.5-1.5*.55/2)<1e-10);
console.log('Raw mouse fallback, event-rate independence, desktop preferences and zoom scaling OK');

globalThis.innerWidth=1920;globalThis.innerHeight=1080;
function walk(blocked=()=>false,roomHeight=()=>45){
  const motion=createMovement({x:100,y:0,z:0,speed:0,yaw:0,landed:true},{obstacles:[]},
    {blocked,roomHeight,keyboard:true});
  motion.go('field',true);
  Object.assign(motion.body,{yaw:0,pitch:0,armed:true,firstPerson:true});
  return motion;
}
const draw=(motion,dt)=>motion.update(dt,{close:0},false);
const distances=[];
for(const hz of [30,60,90,120,144,165,240]){
  const m=walk(),b=m.body;
  m.keys.add('KeyW');m.keys.add('ShiftLeft');
  for(let i=0;i<hz;i++)draw(m,1/hz);
  assert.ok(b.running&&Math.abs(b.speed-12)<.001);
  distances.push(3-b.z);
  m.keys.clear();
  for(let i=0;i<hz;i++)draw(m,1/hz);
  const end=b.z;draw(m,1/hz);
  assert.equal(end,b.z);
  assert.equal(b.speed,0);
  const slope=walk(()=>false,(_,z)=>45+(3-z)*2);
  slope.keys.add('KeyW');
  for(let i=0;i<hz;i++)draw(slope,1/hz);
  assert.equal(slope.body.z,3,'a continuous steep face is not a staircase');
  m.drag(150*Math.PI+.33,99);
  const p=draw(m,1/hz);
  assert.ok(Math.abs(p.yaw+.33)<1e-9&&p.pitch===-1.48);
  m.drag(0,-99);assert.equal(draw(m,1/hz).pitch,1.4);
}
assert.ok(Math.max(...distances)-Math.min(...distances)<1e-6);
const stairs=walk(()=>false,(_,z)=>45+(z<=2?.3:0)+(z<=1?.65:0));
stairs.keys.add('KeyW');stairs.keys.add('ShiftLeft');
for(let i=0;i<6;i++)draw(stairs,.15);
assert.ok(stairs.body.z>1&&stairs.body.z<1.15&&Math.abs(stairs.body.y-46.95)<1e-6);
const wall=walk((x,z)=>z<2&&z>1.8);
for(const code of ['KeyW','KeyD','ShiftLeft'])wall.keys.add(code);
for(let i=0;i<4;i++)draw(wall,.15);
assert.ok(wall.body.z>=2&&wall.body.x>7,'slide along thin wall without tunnelling');
wall.clear();draw(wall,.02);
assert.equal(wall.body.speed,0);
const jump=walk(()=>false,()=>null);
jump.keys.add('KeyW');jump.keys.add('ShiftLeft');
for(let i=0;i<15;i++)draw(jump,1/60);
assert.ok(jump.jump()&&!jump.jump());
jump.keys.clear();draw(jump,.03);
assert.ok(jump.body.speed>8,'airborne momentum');
for(let i=0;i<70;i++)draw(jump,1/60);
assert.ok(jump.body.grounded&&jump.body.landing===1&&jump.body.speed===0);
console.log('30–240 Hz sprint distance',distances.map(d=>d.toFixed(5)),'m; braking, jumping, stairs, wall slide and pitch clamp OK');

const base={speed:0,grounded:true};
const hip=rifleSpread(base,0,0);
assert.ok(rifleSpread(base,1,0)<hip&&rifleSpread({...base,crouched:true},0,0)<hip);
assert.ok(rifleSpread({...base,speed:7,running:true},0,0)>hip&&rifleSpread(base,0,1)>hip);
assert.ok(Math.abs(rifleDirection({yaw:0,pitch:0},hip,()=>.5).yaw)<hip);
assert.equal(rewindMs({rtt:9999}),180);
assert.equal(rewindMs({}),0);
const f={peer:{state:{x:1,y:1,z:1}},revision:0,history:[]};
recordPose(f,1,0);f.peer.state.x=2;recordPose(f,1,50);
assert.equal(pastPose(f,1,25).x,1.5);
assert.equal(pastPose(f,2,25).x,2);
f.revision++;
assert.equal(pastPose(f,1,25).x,2);

function movingTarget(rtt,cover=false){
  const pose=z=>({mode:'field',x:160,z,y:20,yaw:0,pitch:-.08,grounded:true});
  const a={id:'a',rider:{},rtt,state:pose(45)},b={id:'b',rider:{},state:pose(41)};
  let now=0,last,wall=false;
  const sim=createCombat({at:0},e=>{if(e.type==='combat')last=structuredClone(e);},(p,next)=>p.state=next,
    {height:()=>20,footing:()=>true,clear:(_,to)=>!wall||to.x<160.5});
  const send=(p,action,extra={})=>sim.intent(p,{seq:(p.seq=(p.seq||0)+1),action,match:last.match,...extra});
  const step=ms=>sim.advance(now+=ms);
  sim.join(a);sim.join(b);
  send(a,'equip',{weapon:'rifle'});step(550);
  send(a,'invite',{target:'b'});send(b,'accept');step(3350);
  assert.equal(last.phase,'fight');
  const next={...b.state,x:160.96};
  assert.ok(sim.move(b,next,0));b.state=next;
  wall=cover;
  send(a,'attack',{manual:false,damage:999,rewind:800,rtt:900,target:'b',yaw:2});
  step(50);assert.equal(last.fighters[1].health,100,'projectile still travels');
  step(210);
  return last.fighters[1].health;
}
assert.equal(movingTarget(undefined),100,'client delay claims ignored');
assert.equal(movingTarget(65),91,'server history compensates lateral travel');
assert.equal(movingTarget(65,true),100,'current cover still protects the target');
console.log('Server spread, trusted timing, bounded interpolation, revision isolation, moving target and cover OK');
