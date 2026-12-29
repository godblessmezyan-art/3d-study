import { MathUtils as math } from 'three';
import { WATER, caves } from './land.js';
import { surface } from './navigation.js';
import {terminals,ferry,deck} from './valley/plan.js';

import {places,cabinFloor,aislePoint} from './cabin.js';
import {createVitals,sprintSpeed,cabinSprintSpeed,teaMultiplier} from './vitals.js';
import {groundVehicle} from './adventure/fleet.js';

import {coachBlocks} from './combat/collision.js';
import {jumpSpeed,crouchDepth} from './combat/stance.js';
const presets = {
  seat: places.desk.eye,
  look: [-1.17,2.64,.05,1.43,.06,63],
  walk: [0,2.73,.34,.092,-.08,75],
  cab: places.helm.eye,
  lounge: places.starboard.eye,
  bed: places.inner.eye,
  door: [.34,2.68,3,-Math.PI/2,-.20,78],
  field: [3.75,1.38,3,-1.40,-.05,76],
  view: [0,0,0,0,0,57],
};
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = math.clamp;
const pairedYaw=()=>globalThis.innerWidth<globalThis.innerHeight?1.49:1.29;

export function createMovement(t, coach, terrain) {
  const body = {
    x:0,y:0,z:0,yaw:0,pitch:0,fov:0,mode:'seat',walking:false,door:false,
    grounded:true,running:false,speed:0,verticalVelocity:0,mount:null,
  };
  const eye = { ...body };
  const vitals=createVitals(body);
  const keys = new Set(), stick = {x:0,y:0};
  let vx=0,vz=0,landing=0,bobWeight=0;
  let second=false, paired=false;
  let step = 0, path = [], clock = 0, orbit = 1.06, elevation = .27, range = 32;
  let framingYaw=0,framingPitch=0,observation;
  const doors=[coach.cabDoor,coach.bedDoor].filter(Boolean);
  const crosses=(door,from,to)=>(from-door.z)*(to-door.z)<=0;
  const inDoor=(door,z)=>Math.abs(z-door.z)<.32;
  const absolute = (x,z) => ({
    x:t.x+x*Math.cos(t.yaw)+z*Math.sin(t.yaw),
    z:t.z+z*Math.cos(t.yaw)-x*Math.sin(t.yaw)
  });
  const height = (x,z) => {
    const p = absolute(x,z);
    const g = terrain.roomHeight?.(p.x,p.z) ?? surface(p.x,p.z);
    const floor=terrain.magic?.floor(p.x,p.z)??-Infinity;
    return Math.max(g+1.65,WATER+.43,floor+1.65)-t.y;
  };
  let diversion=null, autoPitch=false;
  function hitsCoach(x,z) {
    if(t.stowed || (!t.landed && body.y<-.5))return false;
    return coachBlocks(x,z);
  }
  function rideClear(x,z,v) {
    const p=absolute(x,z);
    return terrain.roomHeight?.(p.x,p.z)==null &&
      !hitsCoach(x-Math.sign(x)*v.margin,z) &&
      !(terrain.rideBlocked??terrain.blocked)(p.x,p.z,v.margin);
  }
  function mount(id) {
    const b=body;
    if(id!=null) {
      const v=groundVehicle(id);
      if(!v || b.mode!=='field' || !b.grounded || b.dropping || path.length || crossing ||
        b.combat || b.immobilized || terrain.magic?.lift()>0 ||
        !rideClear(b.x,b.z,v))return false;
    }
    b.mount=id??null;
    b.mountYaw=b.yaw;
    b.speed=0;
    b.walking=b.running=false;
    return true;
  }
  // A door can open over a house or tree. Drift toward open ground instead
  // of dropping through the roof or teleporting into a locked room.
  function clearLanding(dt) {
    const b=body;
    const clearAt=(x,z)=>{
      const p=absolute(x,z);
      return terrain.roomHeight?.(p.x,p.z)==null && !Number.isFinite(caves.roof(p.x,p.z)) && !terrain.blocked(p.x,p.z);
    };
    if(clearAt(b.x,b.z) && b.floorY<=b.y) {
      diversion=null;
      return true;
    }
    if(!diversion) {
      for(let r=1;r<=64 && !diversion;r*=2) {
        for(let i=0;i<16;i++) {
          const x=b.x+r*Math.cos(i*Math.PI/8),z=b.z+r*Math.sin(i*Math.PI/8);
          if(!hitsCoach(x,z) && clearAt(x,z) && height(x,z)<=b.y) {
            diversion={x,z};
            break;
          }
        }
      }
      if(!diversion) {
        b.dropBlocked=true;
        return false;
      }
    }
    const dx=diversion.x-b.x,dz=diversion.z-b.z;
    const k=Math.min(1,dt*10/Math.max(.001,Math.hypot(dx,dz)));
    b.x+=dx*k;
    b.z+=dz*k;
    if(k===1)diversion=null;
    return false;
  }
  // The ferry is a local trip. Only the rider moves, never the parked train.
  const moorings=terminals.map(([x],i)=>x+(i?-6:6));
  let crossing=null, boatX=moorings[0];
  function pier() {
    if(body.mode!=='field' || crossing || path.length || !body.grounded) return -1;
    const p=absolute(body.x,body.z);
    if(deck(p.x,p.z)!==ferry.y) return -1;
    return terminals.findIndex(([x,z])=>Math.abs(p.x-x)<2.8 && Math.abs(p.z-z)<=1.5);
  }
  function embark() {
    const from=pier();
    if(from<0) return false;
    mount(null);
    clear();
    crossing={from,elapsed:0};
    return true;
  }
  function sail(dt,reduced) {
    const {from}=crossing, to=1-from;
    const progress=reduced?1:Math.min(1,(crossing.elapsed+=dt)/9);
    const u=math.smoothstep(progress,.1,.9);
    boatX=math.lerp(moorings[from],moorings[to],u);
    const x=math.lerp(math.lerp(terminals[from][0],boatX,math.smoothstep(progress,0,.1)),
      terminals[to][0],math.smoothstep(progress,.9,1));
    const dx=x-t.x,dz=ferry.z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
    body.x=dx*c-dz*s; body.z=dx*s+dz*c;
    body.floorY=body.y=ferry.y+1.65-t.y;
    body.speed=0;body.walking=body.running=false;
    if(progress===1) crossing=null;
  }
  const set = (mode,preset=presets[mode],place=null) => {
    let [x,y,z,yaw,pitch,fov] = preset;
    if(mode==='lounge' && x>0 && z<0 && paired)yaw=pairedYaw();
    body.place=place;
    Object.assign(body,{x,y,z,yaw,pitch,fov,mode,grounded:true,walking:false,running:false,speed:0,
      dropping:false,gliding:false,verticalVelocity:0,mount:null,crouched:false,lower:0});
    body.floorY=y;
  };
  set('seat',presets.seat,'desk');
  Object.assign(eye,body);
  const clear = () => {
    keys.clear(); stick.x = stick.y = 0; stick.running=false;
    vx=vz=landing=bobWeight=0;
    if(terrain.keyboard)body.crouched=false;
  };
  function go(mode, instant=false, place, approach) {
    observation=null;
    crossing=null;
    diversion=null;
    autoPitch=false;
    body.dropBlocked=false;
    const prev = body.mode, oldZ = eye.z;
    clear();
    path = [];
    if (mode === 'walk') {
      const {x,y,z,yaw}=aislePoint(prev,body.z,approach);
      set('walk',[x,y,z,yaw,-.085,75]);
    } else {
      place ??= {bed:second?'outer':'inner',lounge:second?'port':'starboard',cab:'helm',seat:'desk',look:'desk'}[mode];
      set(mode,mode==='look'?presets.look:places[place]?.eye,place);
    }
    if (mode==='view') {
      orbit=1.06; elevation=.22; range=innerWidth<innerHeight?56:29;
      framingYaw=framingPitch=0;
      return;
    }
    if (mode==='field') {
      body.floorY=height(body.x,body.z);
      if(t.landed)body.y=body.floorY;
      else {
        Object.assign(body,{y:presets.door[1],pitch:-.65,grounded:false,dropping:true});
        autoPitch=true;
      }
    }
    if (instant || prev==='view') {
      Object.assign(eye,body);
    } else if (prev==='field' || mode==='field') {
      const fromTrain = mode==='field';
      const yaw = fromTrain ? -Math.PI/2 : Math.PI/2;
      const steps = body.dropping ? [[1.42,2.7],[3.55,2.68]] : [[1.42,2.7],[2.12,2.24],[2.68,1.63]];
      if (!fromTrain) steps.reverse();
      for (const [x,y] of steps) path.push({x,y,z:3,yaw,pitch:-.20});
    } else {
      if(prev==='bed' && mode!=='bed')path.push({x:-.13,y:2.54,z:7.27,yaw:0,pitch:-.28,slow:true});
      if(Math.abs(body.z-oldZ)>1.9 || doors.some(d=>crosses(d,oldZ,body.z))) {
        path.push({x:oldZ>5.6?.35:0,y:2.7,z:oldZ,yaw:body.z<oldZ?0:Math.PI,pitch:-.07});
        path.push({x:body.z>5.6?.35:0,y:2.7,z:body.z,yaw:body.yaw,pitch:-.09});
      }
      if(mode==='bed' && prev!=='bed')path.push({x:-.13,y:2.54,z:7.27,yaw:0,pitch:-.28,slow:true});
    }
  }

  function jump() {
    if(body.dropping) {
      body.gliding=!body.gliding;
      return true;
    }
    if (body.immobilized || crossing || path.length || !body.grounded || !['walk','field'].includes(body.mode)) return false;
    if(body.mode==='field') {
      const p=absolute(body.x,body.z);
      if(terrain.roomHeight?.(p.x,p.z)!=null)return false;
    }
    body.crouched=false;
    body.verticalVelocity = groundVehicle(body.mount)?.jump ?? jumpSpeed(body.mode);
    body.grounded = false;
    return true;
  }

  function drag(dx,dy) {
    if(dx||dy)observation=null;
    if (body.mode==='view') {
      const keep=Math.exp(-2*Math.hypot(dx,dy));
      framingYaw*=keep;
      framingPitch*=keep;
      orbit -= dx; elevation=clamp(elevation+dy,-.03,1.32);
    } else {
      body.yaw = wrap(body.yaw-dx);
      if(dy)autoPitch=false;
      body.pitch = clamp(body.pitch-dy,-1.48,1.4);
    }
  }
  function zoom(delta) { observation=null;range = clamp(range+delta,17,79); }
  // Leave room beside the coach for broad silhouettes. On a narrow screen
  // compose vertically, keeping both the roof and entrance above the HUD.
  function frameLandmark({key,x,y,z,stop,country,radius,species}) {
    observation=species==='whale'?stop:null;
    const portrait=innerWidth<innerHeight,side=Math.sign(stop.x-x);
    if(key==='academy'){
      orbit=.53;elevation=.24;range=portrait?79:70;
      framingYaw=-.18;framingPitch=portrait?.225:.235;
      return;
    }
    if(species) {
      orbit=Math.atan2(stop.x-x,stop.z-z)-stop.yaw;
      elevation=.18;
      range=species==='whale'?34:portrait?46:40;
      framingYaw=0;
      const vertical=t.y-y+range*Math.sin(elevation);
      const depth=Math.hypot(stop.x-x,stop.z-z)+range*Math.cos(elevation);
      framingPitch=Math.atan2(vertical,depth)-elevation+(portrait?.036:0);
      return;
    }
    if(country){
      orbit=portrait?.14:.52;
      elevation=portrait?.28:.41;
      range=portrait?83:Math.min(84,45+radius*.55);
      framingYaw=portrait?-.04:-.18;
      framingPitch=portrait?.18:.11;
      return;
    }
    const offset=portrait?.035:({orrery:.72,tree:.69,mill:.82,city:.71,mount:.76,
      skybridge:1.03,lotus:.38,port:.93,garden:.75,goddess:.74,fort:.86}[key]??.51);
    orbit=Math.atan2(stop.x-x,stop.z-z)-stop.yaw-side*offset;
    elevation=portrait?.06:.325;
    const broad=['city','mount','port','fort','garden','skybridge'].includes(key);
    range=portrait||broad?79:63;
    framingYaw=portrait?0:side*(broad?.31:key==='mill'?.19:.14);
    framingPitch=portrait?.205:broad?.123:.034;
  }
  function walk(dt,boost) {
    const b = body, out = b.mode==='field';
    if (b.mode!=='walk' && !out) return false;
    const dx = +keys.has('KeyD')-keys.has('KeyA')+stick.x;
    const dz = +keys.has('KeyS')-keys.has('KeyW')+stick.y;
    const vehicle=groundVehicle(b.mount);
    const stride=terrain.keyboard&&b.armed&&!vehicle&&!b.dropping;
    if(!stride)vx=vz=0;
    if (!dx && !dz && !vx && !vz) return false;
    const fast=!b.crouched&&!b.aiming&&!b.busyRifle&&(keys.has('ShiftLeft') || keys.has('ShiftRight') || !!stick.running);
    const running = !vehicle && b.grounded && !b.exhausted && b.stamina>0 && fast;
    const soaring=out&&terrain.magic?.lift()>0;
    const speed = vehicle?(fast?vehicle.boost:vehicle.speed):soaring?10:b.dropping ? (b.gliding?9:6) : running ?
      (out?sprintSpeed:cabinSprintSpeed)*(boost?.tea>0?teaMultiplier:1) :
      (out?3.95:2.12)*(boost?.pear>0?1.2:1);
    const scale = speed*(b.crouched?.48:b.aiming?.74:1)/Math.max(1,Math.hypot(dx,dz));
    const tx=scale*(dx*Math.cos(b.yaw)+dz*Math.sin(b.yaw));
    const tz=scale*(dz*Math.cos(b.yaw)-dx*Math.sin(b.yaw));
    let travelX=tx*dt,travelZ=tz*dt;
    if(stride){
      // Integrate the exponential velocity curve analytically. Air control
      // steers existing momentum instead of resetting it to walking speed.
      const rate=!b.grounded?(dx||dz?3.4:2.2):!dx&&!dz?49:b.aiming||b.crouched?37:running?19:29;
      const k=1-Math.exp(-dt*rate);
      travelX+=(vx-tx)*k/rate;
      travelZ+=(vz-tz)*k/rate;
      vx+=(tx-vx)*k;vz+=(tz-vz)*k;
      if(Math.abs(vx)<.018&&!tx)vx=0;
      if(Math.abs(vz)<.018&&!tz)vz=0;
    }
    let lastFloor=b.floorY;
    function canStand(x,z) {
      if (out) {
        if (hitsCoach(x,z))return false;
        if(vehicle) {
          // Check the slope of each short step. Frame time must never turn
          // a cliff into a ramp at high road speeds.
          const next=height(x,z),rise=next-lastFloor;
          const span=Math.hypot(x-b.x,z-b.z);
          if(rise>.38+span*1.3 || rise< -1.15-span*1.3 || !rideClear(x,z,vehicle))return false;
          lastFloor=next;
          return true;
        }
        const p = absolute(x,z);
        if(b.combat && terrain.combatBlocked?.(absolute(b.x,b.z),p))return false;
        // Do not snap a walker to the valley floor past a cliff or a floating rim.
        const floor=height(x,z),rise=floor-lastFloor;
        if(soaring)return !terrain.blocked(p.x,p.z)&&!Number.isFinite(caves.roof(p.x,p.z))&&terrain.roomHeight?.(p.x,p.z)==null;
        if(!b.grounded && terrain.roomHeight?.(p.x,p.z)!=null)return false;
        if(b.dropping)return floor<=b.y && !Number.isFinite(caves.roof(p.x,p.z)) && !terrain.blocked(p.x,p.z);
        const span=Math.hypot(x-b.x,z-b.z);
        if(rise>Math.max(.38,span*1.3)||rise< -1.15-span*1.3||terrain.blocked(p.x,p.z))return false;
        // At high refresh rates even a cliff can look like many tiny steps.
        // Probe a fixed distance only on steep climbs. An isolated stair has
        // a flat tread, whereas a steep continuous face keeps gaining height.
        if(stride&&rise>1.3*span&&span>0&&height(b.x+(x-b.x)*.34/span,b.z+(z-b.z)*.34/span)-lastFloor>.46)return false;
        lastFloor=floor;
        return true;
      }
      if (doors.some(d=>(inDoor(d,z)||crosses(d,b.z,z)) && Math.abs(x)+.15>d.gap))return false;
      if(b.combat&&terrain.combatBlocked?.(b,{x,z}))return false;
      return cabinFloor(x,z,coach.obstacles);
    }
    const ox=b.x, oz=b.z;
    // A boosted sprint can cover 2.07 m in a slow frame, farther than a closed
    // door is thick. Test the path in short steps, retaining wall sliding.
    const steps=Math.max(1,Math.ceil(Math.hypot(travelX,travelZ)/(stride?.12:out?.32:.15)));
    for(let i=0;i<steps;i++) {
      const nextX=b.x+travelX/steps,nextZ=b.z+travelZ/steps;
      if(nextX!==b.x){
        if(canStand(nextX,b.z))b.x=nextX;
        else vx=0;
      }
      if(nextZ!==b.z){
        if(canStand(b.x,nextZ))b.z=nextZ;
        else vz=0;
      }
    }
    b.floorY = vehicle?lastFloor:out ? height(b.x,b.z) : b.floorY;
    const dist=Math.hypot(b.x-ox,b.z-oz);
    if(vehicle) {
      if(b.grounded || b.y<=lastFloor) {
        b.y=lastFloor;
        b.grounded=true;
        b.verticalVelocity=0;
      }
      if(dist>1e-5)b.mountYaw=Math.atan2(ox-b.x,oz-b.z);
    }
    if(b.grounded)step+=dist*(running?1.65:3.3);
    b.speed = dist / Math.max(dt, .00001);
    b.running = dist > 1e-5 && running && !!(dx||dz);
    return dist>1e-5;
  }
  function update(dt, pose, reduced, peer=null,boost=null) {
    const b = body;
    landing*=Math.exp(-dt*16);
    if(b.mount||b.dropping||crossing)b.crouched=false;
    b.lower=math.damp(b.lower,b.crouched?crouchDepth:0,reduced?1000:19,dt);
    if(b.mount && (b.combat || b.mode!=='field' || terrain.magic?.lift()>0))mount(null);
    if(reduced) path.length=0;
    const pending = path.length;
    for(const door of doors) {
      // A preset camera route opens the passage temporarily. A walker must
      // open it explicitly, and neither occupant can be trapped by a close.
      const passingDoor=pending && crosses(door,eye.z,b.z);
      const occupied=(b.mode==='walk' && inDoor(door,b.z)) ||
        (b.mode!=='view' && b.mode!=='field' && inDoor(door,eye.z)) ||
        (peer && !peer.outside && Math.abs(door.z-peer.z)<(peer.passing?2.4:.32));
      door.update(dt,reduced,!!(passingDoor || occupied));
    }
    const inTransit=!!crossing, dropping=b.dropping;
    if(inTransit) sail(dt,reduced);
    else if (!pending && ['walk','field'].includes(b.mode)) {
      b.floorY = b.mode === 'field' ? height(b.x,b.z) : b.floorY;
      if (!b.grounded && (!dropping || clearLanding(dt))) {
        const limit=b.gliding?-7:-30;
        const initial=Math.max(limit,b.verticalVelocity);
        b.verticalVelocity=Math.max(limit,initial-16.5*dt);
        b.y+=(initial+b.verticalVelocity)*.5*dt;
        if(dropping && autoPitch)b.pitch=-.05-.6*math.smoothstep(b.y-b.floorY,0,25);
        if (b.y <= b.floorY) {
          landing=clamp(-b.verticalVelocity/7,0,1);
          b.landing=(b.landing||0)+1;
          b.impact=landing;
          if(dropping)vitals.impact(-b.verticalVelocity);
          b.y = b.floorY;
          b.verticalVelocity = 0;
          b.grounded = true;
          b.dropping=b.gliding=false;
        }
      }
    }
    const canMove=!b.immobilized && !pending && !inTransit && !diversion;
    if(!canMove)vx=vz=0;
    const moved=canMove && walk(dt,boost);
    // The combat snapshot must use the floor at the end of this step, even
    // when a single uphill sprint frame changes height by several decimetres.
    if(b.grounded && !pending && !inTransit && (b.mode==='walk'||b.mode==='field')) {
      b.y=b.floorY+(b.mode==='field'?terrain.magic?.lift()||0:0);
    }
    b.walking=moved && b.grounded;
    if (!moved) {
      b.speed = 0;
      b.running = false;
    }
    if(!b.combat)vitals.update(dt);
    if (!pending && !pose.close) drag((keys.has('ArrowRight')-keys.has('ArrowLeft'))*dt*1.7,
      (keys.has('ArrowDown')-keys.has('ArrowUp'))*dt*1.2);
    const target = path[0] || b;
    b.door = b.mode==='door' || (b.mode==='field' && (t.landed || !!pending)) ||
      (!!pending && target.z===3 && target.x>1);
    if(b.mode==='view') {
      const dist = range*Math.cos(elevation);
      eye.x=dist*Math.sin(orbit); eye.z=dist*Math.cos(orbit);
      eye.y=Math.max(height(eye.x,eye.z)+.25, 2.1+range*Math.sin(elevation));
      eye.yaw=orbit+framingYaw; eye.pitch=-Math.atan2(eye.y-1.8,dist)-framingPitch; eye.fov=b.fov;
      if(observation&&(t.landing||t.landed||Math.hypot(t.x-observation.x,t.z-observation.z)>1))observation=null;
      const animal=observation&&terrain.migration?.();
      if(animal) {
        // Aim from the normal train orbit and keep the running offsets on manual release.
        const {x,z}=absolute(eye.x,eye.z),d=Math.hypot(x-animal.x,z-animal.z);
        eye.yaw=Math.atan2(x-animal.x,z-animal.z)-t.yaw;
        eye.pitch=Math.atan2(animal.y-t.y-eye.y,d)-.022;
        const extent=innerWidth<innerHeight?18:11;
        eye.fov=clamp(2*Math.atan(extent/Math.hypot(d,animal.y-t.y-eye.y))*180/Math.PI,9,55);
        framingYaw=wrap(eye.yaw-orbit);
        framingPitch=-eye.pitch-Math.atan2(eye.y-1.8,dist);
      }
    } else {
      const waitForDoor=pending && doors.some(d=>crosses(d,eye.z,target.z) && d.gap<.55);
      // Keep the natural camera on the traveller at sprint and free-fall speeds.
      if(b.mount)Object.assign(eye,{x:b.x,y:b.y,z:b.z});
      if(dropping && !pending)eye.y=b.y;
      const gap=Math.hypot(target.x-eye.x,target.z-eye.z,target.y-eye.y);
      const rate=target.slow || (!pending && b.mode==='bed')?4:pending?8:moved?20:10;
      const followSpeed=moved || dropping && !pending?18:6;
      const k=waitForDoor?0:reduced?1:Math.min(1-Math.exp(-dt*rate),dt*followSpeed/Math.max(.01,gap));
      const aim = reduced || b.firstPerson&&!pending ? 1 : 1-Math.exp(-dt*(pending ? 7 : 18));
      for(const key of ['x','y','z']) eye[key]+= (target[key]-eye[key])*k;
      if(b.firstPerson&&!pending){
        eye.x=b.x;eye.z=b.z;
        if(!b.grounded||Math.abs(b.y-eye.y)>.45)eye.y=b.y;
      }
      eye.yaw=wrap(eye.yaw+wrap(target.yaw-eye.yaw)*aim);
      eye.pitch+=(target.pitch-eye.pitch)*aim;
      eye.fov+=(b.fov-eye.fov)*k;
      if(pending && gap<.17) path.shift();
    }
    const close = pose.close;
    bobWeight=math.damp(bobWeight,b.walking&&!b.mount?Math.min(1,b.speed/3):0,22,dt);
    const walkBob = .026*bobWeight*Math.sin(step*2);
    const ride = b.mode==='view' || b.mode==='field' ? 0 : Math.min(Math.abs(t.speed)/16,1);
    clock += dt;
    const bob = reduced ? 0 : (walkBob-(b.firstPerson?.078*landing:0))*(b.aiming?.15:1) + .008*Math.sin(clock*3.2)*ride;
    const cab=!reduced && b.mode==='cab' && !pending;
    const lean=cab ? (t.roll||0)*.29 : 0;
    const surge=cab ? (t.acceleration||0)*.003 : 0;
    const p = absolute(math.lerp(eye.x+lean,-1.01,close), math.lerp(eye.z+surge,innerWidth<innerHeight ? .04 : .22,close));
    return {
      x:p.x, z:p.z, y:t.y+math.lerp(eye.y+bob-b.lower,2.59,close),
      yaw:t.yaw+eye.yaw+wrap(Math.PI/2-eye.yaw)*close,
      pitch:math.lerp(eye.pitch,-1.39,close)+(pose.rest||0)*.92,
      fov:math.lerp(eye.fov+(innerHeight>innerWidth && b.mode==='seat'?10:0)+(cab?Math.abs(t.speed)*.06:0),42,close),
    };
  }
  return { body,eye,clear,go,update,drag,zoom,frameLandmark,jump,keys,stick,mount,
    embark,
    get atPier(){return pier()>=0;},
    get onFoot(){return body.mode==='field' && body.grounded && !crossing && !path.length;},
    // The side door faces local +X. Turning around reverses which way is out.
    get doorDirection(){
      const dx=+keys.has('KeyD')-keys.has('KeyA')+stick.x;
      const dz=+keys.has('KeyS')-keys.has('KeyW')+stick.y;
      return dx*Math.cos(body.yaw)+dz*Math.sin(body.yaw);
    },
    get canExit(){return body.mode==='door' && !path.length && Math.abs(eye.z-3)<.5 && coach.entranceOpen;},
    get canBoard(){return !t.stowed && this.onFoot && t.landed && this.distance<3.55;},
    get crossing(){return !!crossing;},
    get boatX(){
      if(!crossing && body.mode==='field') {
        const p=absolute(body.x,body.z);
        for(const [i,[x,z]] of terminals.entries()) if(Math.hypot(x-p.x,z-p.z)<20) boatX=moorings[i];
      }
      return boatX;
    },
    setPaired(value) {
      if (!second && body.mode==='lounge' && value && Math.abs(body.yaw-presets.lounge[3])<.01) body.yaw=pairedYaw();
      paired=value;
    },
    setSlot(slot) {second=slot===1;},
    restore(state,correcting=false) {
      if(!state)return;
      vx=vz=landing=bobWeight=0;
      const {x,y,z,yaw,pitch}=state;
      if(body.mode==='field') {
        const dx=x-t.x,dz=z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
        body.x=dx*c-dz*s;body.z=dx*s+dz*c;body.yaw=wrap(yaw-t.yaw);
        body.floorY=height(body.x,body.z);
        body.dropping=!!state.dropping && !state.grounded && y-t.y>body.floorY;
        if(!correcting)autoPitch=false;
        body.grounded=!body.dropping;
        body.gliding=body.dropping && !!state.gliding;
        body.verticalVelocity=body.dropping?state.verticalVelocity||0:0;
        body.y=body.dropping?y-t.y:body.floorY;
        body.mount=null;
        if(state.mount && mount(state.mount))body.mountYaw=wrap((state.mountYaw??yaw)-t.yaw);
      } else {
        if(body.mode==='walk')Object.assign(body,{x,y:2.73,z});
        body.yaw=yaw;
      }
      body.pitch=pitch;
      Object.assign(eye,body);
    },
    location(){ const p=absolute(body.x,body.z);return {...p,y:t.y+body.y,yaw:t.yaw+body.yaw,walking:body.mode==='field' && !body.dropping}; },
    get transitioning(){return path.length>0;},
    get nearCabDoor(){return !!coach.cabDoor && Math.abs(body.z-coach.cabDoor.z)<1.35 && Math.abs(body.x)<.74;},
    get distance(){ return Math.hypot(body.x-1.8,body.z-3,t.landed?0:body.y-presets.door[1]); }
  };
}
