import {venues,inn,at,createEntrance,inSwing} from './rooms/plan.js';

// Metres in coach space. Shared by input, collision, rendering and the relay.
// Each place owns a single eye anchor, including the two sides of the berth.
export const places={
  desk: {mode:'seat',eye:[-.22,2.48,.135,1.45,-.177,66],label:'书桌'},
  helm: {mode:'cab',eye:[0,2.69,-8.05,0,-.17,75],label:'驾驶座'},
  port: {mode:'lounge',eye:[-1.02,2.40,-4.21,-Math.PI/2,-.105,74],label:'左舷座'},
  starboard: {mode:'lounge',eye:[1.02,2.40,-4.21,1.06,-.105,74],label:'右舷座'},
  sofa: {mode:'lounge',eye:[1.02,2.40,7.02,Math.PI/2,-.105,74],label:'卧室沙发'},
  inner: {mode:'bed',eye:[-1.17,2.24,8.03,-.34,.04,73],label:'里侧床铺'},
  outer: {mode:'bed',eye:[-.46,2.24,8.03,.34,.04,73],label:'外侧床铺'},
};
export const doors={cabDoor:-6.074,bedDoor:4.045};
// Stepping away from a seat must land in the same aisle on the relay and client.
export function aislePoint(mode,z,approach) {
  z=approach?.z??(mode==='lounge'?z:mode==='cab'?-7.14:mode==='bed'?6.7:
    mode==='door'||mode==='field'?3:.35);
  return {x:z>5.6?.35:0,y:2.73,z,yaw:approach?.yaw??(mode==='cab'?Math.PI:mode==='field'?Math.PI/2:0)};
}
// Furniture and partition footprints in the moving coach's local frame.
export const cabinObstacles=[
  [-1.67,1.67,-10,-8.67], [-1.73,-.66,-1.15,1.15], [.998,1.74,-2.023,1.21],
  [-1.68,-.646,-5.487,-3], [.646,1.68,-5.487,-3], [.655,1.68,5.764,8.28],
  [-1.68,.05,5.938,8.75], [-1.68,-.71,4.893,5.709], [-1.68,-.71,8.857,9.68],
  [-1.61,-.66,-5.96,-5.42],[-1.77,-.57,-1.18,1.18],
  ...Object.values(doors).flatMap(z=>[[-1.68,-.69,z-.132,z+.132],[.69,1.68,z-.132,z+.132]])
];
export function cabinFloor(x,z,obstacles=cabinObstacles,margin=.15) {
  return Math.abs(x)<1.46 && z>-8.24 && z<9.32 &&
    !obstacles.some(([l,r,f,k])=>x>l-margin && x<r+margin && z>f-margin && z<k+margin);
}
export function cabinClear(x,z,state,walking=true) {
  const margin=walking?.15:0;
  if(!cabinFloor(x,z,cabinObstacles,margin))return false;
  for(const [id,wall] of Object.entries(doors)) {
    if(Math.abs(wall-z)<(walking?.32:.14) && (!state?.[id]||Math.abs(x)+margin>.625))return false;
  }
  return true;
}
export const fixtures={cabDoor:false,bedDoor:false,curtains:false,lamp:true};
export const dawn=6.45;
export const quickSeconds=6;
export const nightSeconds=10;

// Measure reach across the clear opening between the two brass jambs.
const doorHalfWidth=.7;
const items=[
  ...Object.entries(doors).map(([id,z])=>({id,x:0,z,r:1.57,halfWidth:doorHalfWidth})),
  {id:'lamp',x:-1.18,z:5.3,r:1.98},{id:'lamp',x:-1.18,z:9.27,r:1.98},
  {id:'bed',x:-.62,z:7.05,r:2.12},
  {id:'desk',x:-1.05,z:.12,r:1.95},
  {id:'helm',x:0,z:-8.45,r:2.14},
  ...['port','starboard','sofa'].map(id=>{
    const [x,,z]=places[id].eye;
    return {id,x,z,r:1.8};
  }),
  {id:'music',x:-1.13,z:-5.72,r:1.83},
  {id:'door',x:1.57,z:3,r:1.97},
];
function accessible(body,item) {
  const {x,z}=body;
  const dx=Math.max(0,Math.abs(x-item.x)-(item.halfWidth??0));
  return Math.hypot(dx,z-item.z)<=item.r &&
    !Object.values(doors).some(wall=>(wall-z)*(wall-item.z)<0);
}
export function inRange(body,id) {
  if(!body || ['field','view'].includes(body.mode))return false;
  // The curtains have a carriage-wide pull cord. The bunk has a lamp switch.
  if(id==='curtains')return body.mode!=='cab' && body.z>=doors.cabDoor;
  if(id==='lamp' && body.mode==='bed')return true;
  if(id==='cabDoor' && body.mode==='cab')return true;
  if(id==='inner'||id==='outer')id='bed';
  return items.some(item=>item.id===id && accessible(body,item));
}
export function nearby(body) {
  if(body.mode!=='walk'||!body.grounded)return null;
  const {x,z,yaw}=body;
  let best=null,score=Infinity;
  const curtain={id:'curtains',x:x>0?1.62:-1.62,z,r:1.37};
  const candidates=z>doors.cabDoor && !(x>0 && Math.abs(z-3)<.85)?[...items,curtain]:items;
  const forwardX=-Math.sin(yaw),forwardZ=-Math.cos(yaw);
  for(const item of candidates) {
    if(!accessible(body,item))continue;
    const dx=item.x-x,dz=item.z-z,d=Math.hypot(dx,dz);
    // Facing either leaf should offer the door even beside the radio or a sofa.
    if(item.halfWidth && dz*forwardZ>0 && Math.abs(x+dz*forwardX/forwardZ)<=item.halfWidth)return item.id;
    const facing=(dx*forwardX+dz*forwardZ)/Math.max(.001,d);
    if(facing<.28 && d>.48)continue;
    const cost=d/item.r-.82*facing;
    if(cost<score){best=item.id;score=cost;}
  }
  return best;
}

export function newRider(id,place=null) {
  return {id,place,rest:null,away:false,field:false};
}
export function newCabin() {
  return {fixtures:{...fixtures},entrances:{inn:false,hall:false},people:[],pilot:null,hour:8.6,cycle:1,remaining:0};
}
export function occupied(cabin,id,me) {
  return cabin.people.some(p=>p.id!==me && p.place===id);
}
export function unanimous(cabin) {
  return cabin.people.length>0 && cabin.people.every(p=>!p.away && p.rest==='sleep');
}
export function stand(rider) {
  rider.place=rider.rest=null;
  delete rider.timer;
}
// Advance by wall seconds. Never feed the accelerated delta to flight,
// character controllers, quests or the economy.
export function advanceClock(cabin,dt) {
  let changed=false;
  for(const rider of cabin.people) {
    if(rider.rest==='quick' && (rider.timer-=dt)<=0){stand(rider);changed=true;}
  }
  if(unanimous(cabin)) {
    cabin.remaining ||= nightSeconds;
    const left=(dawn-cabin.hour+24)%24 || 24;
    if(dt>=cabin.remaining) {
      cabin.hour=dawn;
      cabin.remaining=0;
      cabin.people.forEach(stand);
      return true;
    }
    cabin.hour=(cabin.hour+left*dt/cabin.remaining)%24;
    cabin.remaining-=dt;
  } else {
    cabin.remaining=0;
    cabin.hour=(cabin.hour+dt*cabin.cycle/150)%24;
  }
  return changed;
}

// Room gates already know the building's rotated, scaled local frame.
export const innPillow={...at(inn,-7.18,-4.09),yaw:inn.lot.angle+Math.PI};
innPillow.y+=.99*inn.lot.scale;
function venueAction(cabin,me,body,{action,id,value},others) {
  const room=venues.find(v=>v.key===id);
  if(!room || body.dropping || Math.abs(body.y-room.lot.y)>4)return '请靠近后操作';
  const gate=createEntrance(room);
  gate.open=cabin.entrances[id];
  const target=gate.action(body);
  if(target==='restInn' && (action==='sleep'||action==='quick')) {
    if(occupied(cabin,'innBed',me.id))return '床铺已被占用';
    me.place='innBed';
    me.rest=action;
    if(action==='quick')me.timer=quickSeconds;
    return null;
  }
  if(action!=='entrance' || typeof value!=='boolean' ||
    target!==(value?'openRoom':'shutRoom'))return '请在门边操作';
  if([body,...others].some(p=>p?.mode==='field' && inSwing(room,p)))return '请等门扇转动范围内的旅人退开';
  cabin.entrances[id]=value;
  return null;
}

// Mutate atomically, so a losing seat request keeps its previous seat.
// A null return means the command was accepted.
export function interactCabin(cabin,me,body,{action,id,value},others=[]) {
  if(action==='stand') {stand(me);return null;}
  if(me.rest)return '请先起床';
  if(action==='request') {
    return cabin.people.some(p=>p!==me && p.rest && !p.away)?null:'旅伴没有在休息';
  }
  if(body?.mode==='field')return venueAction(cabin,me,body,{action,id,value},others);
  if(me.away || me.field || !body || body.mode==='view')return '请先回到车厢';
  if(action==='sleep'||action==='quick') {
    if(places[me.place]?.mode!=='bed')return '请先躺到床铺上';
    me.rest=action;
    if(action==='quick')me.timer=quickSeconds;
    return null;
  }
  if(typeof id!=='string')return '无效的物件';
  if(action==='switch' && Object.hasOwn(fixtures,id) && typeof value==='boolean') {
    if(!inRange(body,id))return '请靠近后操作';
    cabin.fixtures[id]=value;
    return null;
  }
  if(action==='take' && Object.hasOwn(places,id)) {
    if(!inRange(body,id)||body.grounded===false)return '请靠近后坐下或躺下';
    if(occupied(cabin,id,me.id))return places[id].label+'已被占用';
    me.place=id;
    if(id==='helm')cabin.pilot=me.id;
    return null;
  }
  return '无效的操作';
}
