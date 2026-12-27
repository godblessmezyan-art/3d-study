import {trainPaint} from './adventure/fleet.js';
import {interpolationMs} from './combat/lag.js';

// Server stamps are monotonic milliseconds. Sample behind the newest frame
// so bursty packets interpolate instead of repeatedly restarting a tween.
const deltaAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function snapshotBuffer(keys,delay=interpolationMs) {
  const frames=[];
  let offset=Infinity;
  function reset(){frames.length=0;offset=Infinity;}
  function push(state,at,now=performance.now()) {
    const last=frames.at(-1);
    if(!Number.isFinite(at)||(last && at<=last.at))return;
    if(last && (last.state.outside!==state.outside || at-last.at>1000 ||
      Math.hypot(state.x-last.state.x,state.z-last.state.z)>100))reset();
    offset=Math.min(offset,now-at);
    frames.push({at,state});
    if(frames.length>20)frames.shift();
  }
  function sample(now=performance.now()) {
    if(!frames.length)return null;
    const t=now-offset-delay;
    while(frames.length>1 && frames[1].at<=t)frames.shift();
    const [a,b]=frames;
    if(!b || t<=a.at)return a.state;
    const u=(t-a.at)/(b.at-a.at);
    const result={...(u<.5?a:b).state};
    for(const key of keys) {
      const d=b.state[key]-a.state[key];
      if(Number.isFinite(d))result[key]=a.state[key]+(key==='yaw'||key==='mountYaw'?deltaAngle(d):d)*u;
    }
    return result;
  }
  return {push,sample,reset};
}

export const flightKeys=['x','y','z','yaw','pitch','roll','speed','climb','drift','target','handle',
  'power','brake','odometer','steer','lift','altitude','acceleration','stoppingDistance'];
export function flightSnapshot(t) {
  if(!t || !flightKeys.every(k=>Number.isFinite(t[k])) ||
    Math.abs(t.speed)>80.01 || Math.abs(t.target)>80.01 || Math.abs(t.roll)>.5 ||
    Math.abs(t.pitch)>.5 || Math.abs(t.climb)>60 || Math.abs(t.drift)>40 ||
    Math.abs(t.y)>5000 || Math.abs(t.x)>1e7 || Math.abs(t.z)>1e7 ||
    typeof t.landed!=='boolean'||typeof t.governor!=='boolean' ||
    (t.landed && (t.speed || t.climb || t.drift)))return null;
  const s={landed:t.landed,governor:t.governor,paint:trainPaint(t.paint)?.id||'jade'};
  for(const key of flightKeys)s[key]=t[key];
  return s;
}

// Freeze at the pilot's last position. No residual inputs, automatic approach
// or cruise target should start the train moving when the last rider returns.
export function hoverFlight(flight) {
  return {...flight,governor:true,speed:0,drift:0,climb:0,target:0,handle:0,power:0,brake:0,
    lift:0,steer:0,pitch:0,roll:0,acceleration:0,stoppingDistance:0};
}

export function playerSnapshot(motion) {
  const b=motion.body,field=b.mode==='field',passing=motion.transitioning && !field;
  const p=field?motion.location():passing?motion.eye:b;
  const leap=(b.combat||b.armed)&&!passing&&!b.grounded&&!b.dropping&&!b.mount;
  return {mode:passing?'walk':b.mode,x:p.x,y:leap?p.y-(b.y-b.floorY):p.y,z:p.z,yaw:p.yaw,pitch:p.pitch??b.pitch,
    ...(leap&&{leap:true}),...(b.crouched&&{crouched:true}),...(b.aiming&&{aiming:true}),
    revision:b.combatRevision??0,
    ...(field && b.mount && {mount:b.mount,mountYaw:p.yaw-b.yaw+b.mountYaw}),
    speed:passing?2.1:b.speed,grounded:leap||b.grounded,running:b.running,passing,
    ...(b.dropping && {dropping:true,gliding:b.gliding,verticalVelocity:b.verticalVelocity})};
}
