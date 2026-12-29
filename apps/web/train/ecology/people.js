import {bell} from '../bell/grade.js';
import {marketPose} from '../bell/plan.js';
import {sentries} from '../war/atlas.js';
import {closest,site} from '../atlas.js';
import {bazaar,planFor,processionalWalk} from '../heritage/plan.js';
import {routines} from '../heritage/routines.js';
import {riseAt} from '../heritage/hill.js';
import {createDailyLife,onDuty} from '../valley/daily.js';
import {createNetwork} from '../valley/network.js';
import {workday,innGuests} from '../valley/workday.js';
import {countryLife} from '../country/daily.js';
import {venues} from '../rooms/plan.js';
import {traveler,gates,fair,wagon} from '../adventure/encounters.js';
import {identify} from '../valley/plan.js';
import {surface} from '../airspace.js';
import {nightAt} from './frontier.js';

const {sin,cos,PI:pi}=Math;
export const dayRoutes=routines(planFor(site(0,0))),nightRoutes=dayRoutes.filter(r=>r.late);
function paving(kind,x,z) {
  if(Math.hypot(x-172,z)<27.4) return .275;
  if(x>24.5 && x<169.5 && Math.abs(z)<6) return .235;
  const r=Math.hypot(x,z);
  if(![1,3,5].includes(kind) && [46,67,88,109].some(a=>Math.abs(r-a)<a*.033)) return .152;
  if(Math.min(Math.abs(x),Math.abs(z))<5 && r>33 && r<143) return .12;
  return 0;
}

export function capitalPose(s,t,i,route){
  if(s.id===bell.id)return marketPose(t,i);
  const royal=s.id==='0,0',kind=s.kind;
  const u=t*.086+i*5.18, r=i<6?0:49+Math.floor(i%4)*21;
  const x=i<6?162-i*4+sin(u)*5:r*cos(u*.5), z=i<6?((i%2?-1:1)*(6+i*.73)):r*sin(u*.5);
  // Reuse six daytime residents and the same instanced animation
  // batches. The public interaction point follows each visible figure.
  const vendor=royal && !route && i>=10 && i%4===2 ? bazaar[(i-10)/4] : null;
  const [px,pz,py,yaw,step,stride]=route?route.pose(t):vendor?
    [vendor.x-1.17,vendor.z-vendor.side*.27,0,
      (vendor.side>0?pi:0)+.23*sin(t*.68+i),0,0]:
    kind===0 && i>=6 ? processionalWalk(i,t,royal) :
    [i===0?175:x,i===0?-8:z,paving(kind,i===0?175:x,i===0?-8:z)];
  const lift=vendor?vendor.bed+.12:royal?riseAt(px,pz):0;
  return {px,pz,py,lift,vendor,step,stride,yaw:yaw??(i===0?0:i<6?Math.sign(cos(u))*pi/2:-u*.5)};
}

export function citizen(v){
  const species=(v.species==='farmer'?'worker':v.species)??(v.role==='guard'?'watch':v.vendor||v.role==='vendor'?'merchant':
    v.role==='guest'?'guest':['porter','farmer'].includes(v.role)?'worker':'resident');
  return {id:'npc/'+v.id,species,state:v.stride?'patrol':'rest',
    pose:{x:v.x,y:v.y+1.65+(v.seat?v.seat-.61:0),z:v.z,yaw:(v.yaw||0)+Math.PI,seat:v.seat}};
}

// Only queried on an attack or while guards are looking for an offender.
// The relay samples shared routes itself. No client-supplied NPC positions.
let daily;
export function residentsNear(p,t,hour,roads=[],war){
  const s=closest(p.x,p.z),night=nightAt(hour),royal=s.id==='0,0',near=[];
  const close=v=>Math.abs(v.x-p.x)<52&&Math.abs(v.z-p.z)<52;
  function add(v){if(close(v))near.push(citizen(v));}
  if(Math.hypot(p.x-s.x,p.z-s.z)<(royal?460:390)){
    const schedule=royal?(night?nightRoutes:dayRoutes):[],count=night?10:32;
    for(let j=0;j<count+schedule.length;j++){
      const r=schedule[j-count],i=r?.index??j;
      const {px,pz,py,lift,vendor,yaw,guard}=capitalPose(s,t,i,r);
      add({id:s.id+'/'+i,x:s.x+px,z:s.z+pz,y:s.y+lift+py,yaw,vendor,role:r?.role??(guard||i===1?'guard':undefined)});
    }
  }
  if(royal){
    daily??=createDailyLife(createNetwork());
    const local=daily.sample(hour,t,p.x,p.z,76);
    workday(local,hour,t,p.x,p.z);
    countryLife(local.people,p.x,p.z,hour,t);
    for(const v of local.people)add(v);
    for(const room of venues)add(room.host);
    for(const g of innGuests(hour,t))add(g);
    for(const [g,dx,dz,role] of [[traveler,.15,.94,'shopper'],[wagon,1.52,-.44,'shopper'],
      [gates[0],1.23,.38,'guard'],...fair.map(g=>[g,0,g.z>g.anchor[1]?.245:-.245,'vendor'])]){
      if(!close(g)||g.hours&&!onDuty(hour,g.hours))continue;
      const x=g.x+dx,z=g.z+dz;
      add({id:identify('guest',g.id,x,z),x,z,y:surface(x,z),role});
    }
  }
  for(const v of roads)add(v);
  for(const v of sentries(p,t,war))if(close(v))add({...v,y:surface(v.x,v.z),role:'guard'});
  return near;
}
