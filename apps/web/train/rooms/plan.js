import {buildings as west,roads as postRoads,identify} from '../valley/plan.js';
import {buildings as east,roads as cityRoads} from '../marches/plan.js';

// Local coordinates in metres after glTF export. +Z faces the street.
// The walking surface belongs to the lot, independent of camera origin.
export function at(room,u,v) {
  const {lot,c,s}=room;
  return {x:lot.x+lot.scale*(u*c+v*s),z:lot.z+lot.scale*(v*c-u*s),y:lot.y+.13*lot.scale};
}
export function local(room,x,z) {
  const {lot,c,s}=room,dx=(x-lot.x)/lot.scale,dz=(z-lot.z)/lot.scale;
  return [dx*c-dz*s,dz*c+dx*s];
}
function venue(key,name,lot,width,depth,anchor,fixtures,board,keeper,line) {
  const inn=key==='inn';
  const room={key,name,lot,width,depth,c:Math.cos(lot.angle),s:Math.sin(lot.angle),fixtures,board,keeper};
  const pos=at(room,...keeper);
  room.host={...pos,room:key,id:identify('resident',key,pos.x,pos.z),role:'vendor',vendor:true,
    index:inn?171:172,dye:inn?1:0,step:0,stride:0,yaw:lot.angle,line};
  room.target={key,name,anchor,...at(room,0,depth+.93),area:inn?'valley':'city',radius:1.7,verb:'按 E 开门'};
  return room;
}
// Fixed furniture footprints [centre X, centre Z, half-width, half-depth].
// Keep the original lots intact for flight, terrain, long-range and unloaded queries.
export const inn=venue('inn','南岭酒馆',west.find(p=>p.owner==='post' && p.model==='inn'),9.8,5.2,
  postRoads.find(r=>r.key==='postYard').points.at(-1),[
    [0,-4.14,1.68,.84],[-7.18,-3.21,1.13,1.47],[-5.39,-3.72,.36,.36],
    [4.8,-1.34,2.68,.53],[4.9,-4.42,2.32,.37],[8.45,-2.45,.58,1.86],
    [3.53,3.34,1.24,.39],[8.2,3.4,2.6,2.46],
    ...[[-4.26,.35],[-7.39,2.76]].flatMap(([x,z])=>[[x,z,1.05,1.05],
      [x,z,.37,1.72],[x,z,1.72,.37]]),
  ],[3.53,3.34],[4.65,-2.56],'掌柜伊莲　·　炉火整夜不熄。左边的床铺给赶夜路的人留着，不收房钱。');
export const hall=venue('hall','曦门商会',east.find(p=>p.model==='guild' && p.x===1855 && p.z===-19),5.4,4,
  cityRoads.find(r=>r.key==='cityDoor-1/0/29').points.at(-1),[
    [.05,-1.51,2.13,.54],[-3.61,-1.61,1.24,.39],
    ...[-1,1].flatMap(s=>[[s*3.55,-3.26,1.27,.37],[s*4.21,.22,.43,.43],[s*3.69,2.64,1.02,.54]]),
  ],[-3.61,-1.61],[.05,-2.52],'书记官莱昂　·　左手的委托板列着各地的订单，交货还得去收货人的摊位。');
export const venues=[inn,hall];
export function byBoard(room,x,z) {
  const [u,v]=local(room,x,z);
  return inside(room,u,v) && Math.hypot(u-room.board[0],v-room.board[1])<2.5;
}

const inside=(r,u,v)=>Math.abs(u)<r.width && Math.abs(v)<r.depth;
const sweep=(u,gap)=>gap<.29 && u>-1.36 && Math.hypot(u+1,Math.min(0,gap))<2.33;
export function inSwing(room,p) {
  const [u,v]=local(room,p.x,p.z);
  return Math.abs(p.y-room.lot.y)<4 && sweep(u,v-room.depth) && Math.abs(v-room.depth)<3;
}
export function createEntrance(room) {
  let progress=0,opening=false;
  const {depth,width,lot}=room;
  return {
    room,
    set open(value){opening=value;},
    get angle(){return progress*progress*(3-2*progress)*Math.PI/2;},
    step(dt,reduced) {
      progress=reduced?Number(opening):Math.min(1,Math.max(0,progress+(opening?1:-1)*dt/.52));
    },
    inside(x,z){return inside(room,...local(room,x,z));},
    floor(x,z) {
      const [u,v]=local(room,x,z);
      if(inside(room,u,v) || Math.abs(u)<1 && v>=depth && v<depth+.52)return lot.y+.13*lot.scale;
    },
    blocked(x,z,rayY,staffed=true) {
      const [u,v]=local(room,x,z),gap=v-depth;
      // Only replace the original building mask. Leave the rest of the street
      // (including the quest board) to the normal world collision checks.
      if(Math.abs(u)>lot.rx+.13 || Math.abs(v)>lot.rz+.13)return;
      if(progress>0 && progress<1 && sweep(u,gap))return true;
      if(gap>.29 && Math.abs(u)<.76)return false;
      if(Math.abs(u)>width-.61 || v< -depth+.61)return true;
      if(gap>-.61)return progress!==1 || Math.abs(u)>.66;
      if(progress===1 && gap> -2.34 && Math.abs(u+1)<.39)return true;
      // Fixtures and the keeper stop walkers. A ray at chest height can
      // pass over benches and hit the keeper, while walls still occlude.
      if(rayY>lot.y+1.03*lot.scale)return false;
      if(staffed&&Math.hypot(u-room.keeper[0],v-room.keeper[1])<.51)return true;
      return room.fixtures.some(([a,b,w,d])=>Math.abs(u-a)<w+.3 && Math.abs(v-b)<d+.3);
    },
    action(p) {
      const [u,v]=local(room,p.x,p.z),gap=v-depth;
      if(Math.abs(u)<1.32 && gap<3.06 && gap> -2.94)return opening?'shutRoom':'openRoom';
      if(!inside(room,u,v))return;
      if(room===inn && Math.hypot(u+7.18,v+3.21)<3)return 'restInn';
      if(byBoard(room,p.x,p.z))return room===inn?'innBoard':'guildBoard';
      if(Math.hypot(u-room.keeper[0],v-room.keeper[1])<3.53)return 'talk';
    },
    toggle(p) {
      const [u,v]=local(room,p.x,p.z);
      if(!['openRoom','shutRoom'].includes(this.action(p)))return;
      if(sweep(u,v-depth))return '请退到门扇转动范围外再试';
      opening=!opening;
      return opening?room.name+'　·　请进':room.name+'　·　门已关上';
    }
  };
}
