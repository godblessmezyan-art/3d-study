import { MathUtils as math } from 'three';
import { WATER } from './land.js';
import { surface } from './navigation.js';
import {terminals,ferry,deck} from './valley/plan.js';

import {places} from './cabin.js';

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
    grounded:true,running:false,speed:0,verticalVelocity:0,
  };
  const eye = { ...body };
  const keys = new Set(), stick = {x:0,y:0};
  let second=false, paired=false;
  let step = 0, path = [], clock = 0, orbit = 1.06, elevation = .27, range = 32;
  let framingYaw=0,framingPitch=0;
  const blocked = [...coach.obstacles,[-1.77,-.57,-1.18,1.18]];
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
    return Math.max(g+1.65, WATER+.43)-t.y;
  };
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
    Object.assign(body,{x,y,z,yaw,pitch,fov,mode,grounded:true,running:false,speed:0,verticalVelocity:0});
    body.floorY=y;
  };
  set('seat',presets.seat,'desk');
  Object.assign(eye,body);
  const clear = () => { keys.clear(); stick.x = stick.y = 0; stick.running=false; };
  function go(mode, instant=false, place, approach) {
    crossing=null;
    const prev = body.mode, oldZ = eye.z;
    clear();
    path = [];
    if (mode === 'walk') {
      const z = approach?.z ?? (prev==='lounge' ? body.z : prev === 'cab' ? -7.14 : prev === 'bed' ? 6.7 : prev === 'door' || prev === 'field' ? 3 : .35);
      // The bed extends past the centre line. Stand in the aisle between it and the sofa.
      const x = z>5.6 ? .35 : 0;
      set('walk',[x,2.73,z,approach?.yaw ?? (prev==='cab'?Math.PI:prev==='field'?Math.PI/2:0),-.085,75]);
    } else {
      place ??= {bed:second?'outer':'inner',lounge:second?'port':'starboard',cab:'helm',seat:'desk',look:'desk'}[mode];
      set(mode,mode==='look'?presets.look:places[place]?.eye,place);
    }
    if (mode==='view') {
      orbit=1.06; elevation=.22; range=innerWidth<innerHeight?56:29;
      framingYaw=framingPitch=0;
      return;
    }
    if (mode==='field') body.y = body.floorY = height(body.x,body.z);
    if (instant || prev==='view') {
      Object.assign(eye,body);
    } else if (prev==='field' || mode==='field') {
      const fromTrain = mode==='field';
      const yaw = fromTrain ? -Math.PI/2 : Math.PI/2;
      const steps = [[1.42,2.7],[2.12,2.24],[2.68,1.63]];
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
    if (crossing || path.length || !body.grounded || !['walk','field'].includes(body.mode)) return false;
    if(body.mode==='field') {
      const p=absolute(body.x,body.z);
      if(terrain.roomHeight?.(p.x,p.z)!=null)return false;
    }
    body.verticalVelocity = body.mode === 'field' ? 5.6 : 3.8;
    body.grounded = false;
    return true;
  }

  function drag(dx,dy) {
    if (body.mode==='view') {
      const keep=Math.exp(-2*Math.hypot(dx,dy));
      framingYaw*=keep;
      framingPitch*=keep;
      orbit -= dx; elevation=clamp(elevation+dy,-.03,1.32);
    } else {
      body.yaw = wrap(body.yaw-dx);
      body.pitch = clamp(body.pitch-dy,-1.48,1.4);
    }
  }
  function zoom(delta) { range = clamp(range+delta,17,79); }
  // Leave room beside the coach for broad silhouettes. On a narrow screen
  // compose vertically, keeping both the roof and entrance above the HUD.
  function frameLandmark({key,x,z,stop}) {
    const portrait=innerWidth<innerHeight,side=Math.sign(stop.x-x);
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
    if (!dx && !dz) return false;
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || !!stick.running;
    const speed = (out ? (running ? 8 : 3.95) : (running ? 3.6 : 2.12)) *
      (running ? (boost?.tea>0 ? 1.15 : 1) : (boost?.pear>0 ? 1.2 : 1));
    const scale = speed*dt/Math.max(1,Math.hypot(dx,dz));
    const x = b.x+scale*(dx*Math.cos(b.yaw)+dz*Math.sin(b.yaw));
    const z = b.z+scale*(dz*Math.cos(b.yaw)-dx*Math.sin(b.yaw));
    function canStand(x,z) {
      if (out) {
        const side=Math.abs(x);
        if (side<2.08 && z>-13.89 && z<10.52) return false;
        if (side<5.06 && z>5.24 && z<10.19) return false;
        if (side<7.25 && z>6.27 && z<11 && side<4.3+.76*(z-6.27)) return false;
        const p = absolute(x,z);
        // Do not snap a walker to the valley floor past a cliff or a floating rim.
        const rise=height(x,z)-b.floorY;
        if(!b.grounded && terrain.roomHeight?.(p.x,p.z)!=null)return false;
        return rise<=.38+speed*dt*1.3 && rise>=-1.15-speed*dt*1.3 && !terrain.blocked(p.x,p.z);
      }
      if (doors.some(d=>(inDoor(d,z)||crosses(d,b.z,z)) && Math.abs(x)+.15>d.gap))return false;
      return Math.abs(x)<1.46 && z>-8.24 && z<9.32 &&
        !blocked.some(([l,r,f,k])=> x>l-.15 && x<r+.15 && z>f-.15 && z<k+.15);
    }
    const ox=b.x, oz=b.z;
    // A boosted sprint can cover 1.38 m in a slow frame, farther than a closed
    // door is thick. Test the path in short steps, retaining wall sliding.
    const steps=Math.max(1,Math.ceil(Math.hypot(x-ox,z-oz)/(out?.32:.15)));
    for(let i=0;i<steps;i++) {
      const nextX=b.x+(x-ox)/steps,nextZ=b.z+(z-oz)/steps;
      if(canStand(nextX,b.z)) b.x=nextX;
      if(canStand(b.x,nextZ)) b.z=nextZ;
    }
    b.floorY = out ? height(b.x,b.z) : b.floorY;
    const dist=Math.hypot(b.x-ox,b.z-oz);
    step+=dist*3.3;
    b.speed = dist / Math.max(dt, 1/120);
    b.running = dist > 1e-5 && running;
    return dist>1e-5;
  }
  function update(dt, pose, reduced, peer=null,boost=null) {
    const b = body;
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
    const inTransit=!!crossing;
    if(inTransit) sail(dt,reduced);
    else if (!pending && ['walk','field'].includes(b.mode)) {
      b.floorY = b.mode === 'field' ? height(b.x,b.z) : b.floorY;
      if (!b.grounded) {
        b.verticalVelocity -= 16.5 * Math.min(dt,.05);
        b.y += b.verticalVelocity * dt;
        if (b.y <= b.floorY) {
          b.y = b.floorY;
          b.verticalVelocity = 0;
          b.grounded = true;
        }
      } else {
        b.y = b.floorY;
      }
    }
    b.walking = !pending && !inTransit && walk(dt,boost);
    if (!b.walking) {
      b.speed = 0;
      b.running = false;
    }
    if (!pending && !pose.close) drag((keys.has('ArrowRight')-keys.has('ArrowLeft'))*dt*1.7,
      (keys.has('ArrowDown')-keys.has('ArrowUp'))*dt*1.2);
    const target = path[0] || b;
    b.door = t.landed && (b.mode==='door' || b.mode==='field' || (pending && target.z===3 && target.x>1));
    if(b.mode==='view') {
      const dist = range*Math.cos(elevation);
      eye.x=dist*Math.sin(orbit); eye.z=dist*Math.cos(orbit);
      eye.y=Math.max(height(eye.x,eye.z)+.25, 2.1+range*Math.sin(elevation));
      eye.yaw=orbit+framingYaw; eye.pitch=-Math.atan2(eye.y-1.8,dist)-framingPitch; eye.fov=b.fov;
    } else {
      const waitForDoor=pending && doors.some(d=>crosses(d,eye.z,target.z) && d.gap<.55);
      const gap=Math.hypot(target.x-eye.x,target.z-eye.z,target.y-eye.y);
      const rate=target.slow || (!pending && b.mode==='bed')?4:pending?8:b.walking?20:10;
      const k=waitForDoor?0:reduced?1:Math.min(1-Math.exp(-dt*rate),dt*6/Math.max(.01,gap));
      const aim = reduced ? 1 : 1-Math.exp(-dt*(pending ? 7 : 18));
      for(const key of ['x','y','z']) eye[key]+= (target[key]-eye[key])*k;
      eye.yaw=wrap(eye.yaw+wrap(target.yaw-eye.yaw)*aim);
      eye.pitch+=(target.pitch-eye.pitch)*aim;
      eye.fov+=(b.fov-eye.fov)*k;
      if(pending && gap<.17) path.shift();
    }
    const close = pose.close;
    const walkBob = b.walking ? .032*Math.sin(step*2) : 0;
    const ride = b.mode==='view' || b.mode==='field' ? 0 : Math.min(Math.abs(t.speed)/16,1);
    clock += dt;
    const bob = reduced ? 0 : walkBob + .008*Math.sin(clock*3.2)*ride;
    const cab=!reduced && b.mode==='cab' && !pending;
    const lean=cab ? (t.roll||0)*.29 : 0;
    const surge=cab ? (t.acceleration||0)*.003 : 0;
    const p = absolute(math.lerp(eye.x+lean,-1.01,close), math.lerp(eye.z+surge,innerWidth<innerHeight ? .04 : .22,close));
    return {
      x:p.x, z:p.z, y:t.y+math.lerp(eye.y+bob,2.59,close),
      yaw:t.yaw+eye.yaw+wrap(Math.PI/2-eye.yaw)*close,
      pitch:math.lerp(eye.pitch,-1.39,close)+(pose.rest||0)*.92,
      fov:math.lerp(eye.fov+(innerHeight>innerWidth && b.mode==='seat'?10:0)+(cab?Math.abs(t.speed)*.06:0),42,close),
    };
  }
  return { body,eye,clear,go,update,drag,zoom,frameLandmark,jump,keys,stick,
    embark,
    get atPier(){return pier()>=0;},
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
    restore(state) {
      if(!state)return;
      const {x,y,z,yaw,pitch}=state;
      if(body.mode==='field') {
        const dx=x-t.x,dz=z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
        body.x=dx*c-dz*s;body.z=dx*s+dz*c;body.yaw=wrap(yaw-t.yaw);
        body.y=body.floorY=height(body.x,body.z);
      } else {
        if(body.mode==='walk')Object.assign(body,{x,y:2.73,z});
        body.yaw=yaw;
      }
      body.pitch=pitch;
      Object.assign(eye,body);
    },
    location(){ const p=absolute(body.x,body.z);return {...p,y:t.y+body.y,yaw:t.yaw+body.yaw,walking:body.mode==='field'}; },
    get transitioning(){return path.length>0;},
    get nearCabDoor(){return !!coach.cabDoor && Math.abs(body.z-coach.cabDoor.z)<1.35 && Math.abs(body.x)<.74;},
    get distance(){ return Math.hypot(body.x-1.8,body.z-3); }
  };
}
