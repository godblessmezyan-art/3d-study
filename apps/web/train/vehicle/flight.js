// Metres, seconds, north = -Z. Shared by relay integration and bounded client prediction.
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const idle=()=>({throttle:0,turn:0,climb:0});
const model=(name,job,speed,turn,acceleration,hull,shield,radius,capacity,color,hz,power=1)=>Object.freeze({
  name,job,speed,turn,acceleration,hull,shield,radius,capacity,color,hz,power
});
export const vehicleModels=Object.freeze({
  skiff:model('疾风魔导战斗艇','截击 · 单座',55,1.48,21,180,100,4,1,'#62efff',115),
  warship:model('圣辉魔导战舰','重炮 · 双人',32,.57,9,600,300,12,2,'#ffca63',58,1.35),
  shade:model('永夜暗影飞艇','夜巡 · 双人',41,.76,12,420,210,12,2,'#c789ff',73,1.12),
  sail:model('逐风精灵帆船','巡航 · 双人',49,.91,15,335,190,12,2,'#72ffd3',178,.93),
  ring:model('星环远古飞碟','垂直机动 · 单座',51,1.92,25,220,180,5,1,'#87ffe7',216,1.1),
  dragon:model('苍穹巨龙','首领',26,.92,12,700,180,9,0,'#ff7652',46),
  tower:model('海盗地炮','地面',0,0,0,125,0,4,0,'#ff8a55',0),
  harbor:model('风港平台','停泊',0,0,0,1000,0,14,2,'#79dbfc',0),
  fort:model('空中要塞','停泊',0,0,0,1500,0,14,2,'#e9b264',0),
});
export const fleet=['skiff','warship','shade','sail','ring'];
export const stations={captain:[0,-7.1],gunner:[-1.8,-4.7],observer:[1.8,-4.7],engineer:[-1.8,6.15]};
export const jobs={captain:'舰长',gunner:'炮手',observer:'观察员',engineer:'工程师',walk:'步行'};
export const nearStation=c=>Object.keys(stations).find(k=>Math.hypot(c.x-stations[k][0],c.z-stations[k][1])<1.45);
export const presets={
  balanced:[34,33,33],engine:[70,15,15],weapons:[15,70,15],shield:[15,15,70],
};
export function offset(p,yaw,ahead,side=0,lift=0) {
  return {x:p.x-Math.sin(yaw)*ahead+Math.cos(yaw)*side,y:p.y+lift,
    z:p.z-Math.cos(yaw)*ahead-Math.sin(yaw)*side};
}
export function steer(s,c,dt) {
  const d=vehicleModels[s.model];
  const k=(.52+.48*Math.min(1,s.allocation.engine/70))*(1-.78*s.damage.engine);
  const target=d.speed*k*c.throttle;
  const change=d.acceleration*(c.throttle?1:1.9)*dt;
  s.speed+=clamp(target-s.speed,-change,change);
  s.yaw=angle(s.yaw+c.turn*d.turn*k*dt);
  const climb=c.climb*d.speed*(s.model==='ring'?.88:.46)*k;
  s.roll+=(-.33*c.turn*Math.min(1,Math.abs(s.speed)/14)-s.roll)*Math.min(1,dt*4);
  s.pitch+=(.17*c.climb-s.pitch)*Math.min(1,dt*4);
  s.position=offset(s.position,s.yaw,s.speed*dt,0,climb*dt);
}
// Floor and fixture clearances correspond to the Blender cabin in forge-skybound-fleet.py.
function floor(x,z) {
  if(Math.abs(x)>2.72||Math.abs(z)>7.8||Math.abs(x)<1.46&&z< -7.36)return false;
  if((Math.abs(z+3)<.38||Math.abs(z-3.5)<.38)&&Math.abs(x)>.87)return false;
  if(Math.abs(x)>1.45&&z> -2.45&&z<2.85)return false;
  if(Math.abs(x)>2.12&&(z< -4||z>4))return false;
  if(x>1.25&&z>4.4)return false;
  return true;
}
export function stride(c,input,dt,crew) {
  const {forward,right,yaw}=input;
  c.yaw=yaw;
  const d=3.65*dt/Math.max(1,Math.hypot(forward,right));
  const p=offset({x:c.x,z:c.z,y:0},yaw,d*forward,d*right);
  const free=(x,z)=>floor(x,z)&&!crew.some(o=>o.player!==c.player&&Math.hypot(x-o.x,z-o.z)<.58);
  const x=c.x,z=c.z;
  if(free(p.x,z))c.x=p.x;
  if(free(c.x,p.z))c.z=p.z;
  c.speed=Math.hypot(c.x-x,c.z-z)/dt;
}
