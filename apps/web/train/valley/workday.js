import {fields,identify,pasture,penPoint,roads,village} from './plan.js';
import {at,inn} from '../rooms/plan.js';
import {onDuty} from './daily.js';
import {randomAt} from '../atlas.js';
import {surface} from '../airspace.js';

const tau=2*Math.PI,clamp=u=>Math.min(1,Math.max(0,u));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
export const farmTarget={key:'pasture',name:'金穗牧场',area:'valley',...penPoint(9.9,0),
  anchor:roads.find(r=>r.key==='lowerTrack').points[1],radius:2.2};
const near=(p,x,z,r)=>(p.x-x)**2+(p.z-z)**2<r*r;

function resident(key,p) {
  const id=identify('resident',key,p.x,p.z),index=parseInt(id.slice(-6),16);
  return {id,index,dye:index%7,offset:randomAt(index,73)};
}

// A worker follows one row and tends a short patch at each stop. Positions
// come from elapsed play time, so coming back to the field never resets them.
export const rows=[
  [6,-5,[5.5,11.5],[14,17.5],'麦农菲恩 · 等露水干了再割麦，扎好的麦捆会送到东边的风车。'],
  [6,3,[7,12],[13,18],'农夫诺拉 · 我给麦根松土，留一条浅沟，好让雨水流下去。'],
  [4,1,[6,11],[15,18.5],'农夫阿洛 · 那边的羊铃响了。小羊总爱往草最嫩的地方跑。'],
  [3,-3,[5,10],[12,16],'麦农露丝 · 今晚把麦子送到河市，还能赶上南岭的晚饭。'],
].map(([i,dx,am,pm,line])=>{
  const field=fields[i],x=field.x+dx,z=field.z;
  return {...resident('row/'+field.id+'/'+dx,{x,z}),role:'farmer',field,dx,am,pm,line};
});

export function tend(row,time) {
  const cycle=time+80*row.offset,phase=cycle%8,stop=Math.floor(cycle/8)%10;
  const back=stop>=5,d=3.2*((stop%5)+smooth(phase/4));
  const u=row.dx,v=(back?-1:1)*(d-8),{angle,x,z}=row.field;
  const turn=stop%5===4?smooth((phase-6.8)/1.2):0;
  const stride=phase>=4?0:phase*(4-phase)/4;
  const work=phase>4 && phase<6.8?Math.sin((phase-4)*Math.PI/1.4)**2:0;
  return {x:x+u*Math.cos(angle)+v*Math.sin(angle),z:z+v*Math.cos(angle)-u*Math.sin(angle),
    yaw:angle+Math.PI*(Number(back)+turn),step:d*5.9,stride,work};
}

const guests=[
  [-2.91,.35,-Math.PI/2,[[6,10],[17,22]],'车夫罗伊 · 晨雾散了我就去翡翠溪。河市的梨贩会留一篮带叶的青梨。'],
  [-5.61,.35,Math.PI/2,[[7,10],[11,14],[17.5,23]],'牧人梅芙 · 北边的羊圈留了个东门，太阳落山后小羊就卧下了。'],
  [-7.39,1.41,0,[[11.5,14],[18,23.5]],'磨坊主埃文 · 金穗村的风车转了整天，明早就有新磨的面粉。'],
  [-6.04,2.76,-Math.PI/2,[[18.5,23]],'驿使维安 · 明天得过山口，今晚再听一曲就去睡。']
].map(([u,v,yaw,shifts,line],i)=>{
  const p=at(inn,u,v);
  return {...resident('inn/seat/'+i,p),...p,dye:[1,2,5,4][i],shawl:i%2===1,role:'guest',room:'inn',yaw:yaw+inn.lot.angle,
    shifts,line,step:0,stride:0,seat:.55*inn.lot.scale};
});
export const additionalPeople=rows.length+guests.length;
export function innGuests(hour,time) {
  return guests.filter(g=>g.shifts.some(shift=>onDuty(hour,shift))).map(g=>{
    const phase=(time*.125+g.offset)%1;
    const sip=smooth(phase*6)*smooth((.44-phase)*6);
    return {...g,sip,yaw:g.yaw+.09*Math.sin(phase*tau)*(1-sip)};
  });
}

export const flock=Array.from({length:9},(_,i)=>{
  const u=(i%3-1)*4.64+.46,v=(Math.floor(i/3)-1)*6.57;
  const {x,z}=penPoint(u,v),seed=randomAt(i,382);
  return {id:identify('sheep','meadow/'+i,x,z),seed,u,v,
    scale:([1,5,6].includes(i)?.66:.97)+seed*.095,ram:i===0 || i===7};
});

// Alternate a slow arc with a grazing pause, with zero speed at both ends.
// Each animal has its own grazing area and phase. At dusk the flock beds
// down in place. Day/night blending also works when the clock is scrubbed.
export function grazing(hour,time,x,z) {
  if(!near(pasture,x,z,178))return [];
  const rest=1-smooth((hour-5.45)*2)*smooth((19.8-hour)*2);
  return flock.map(a=>{
    const period=7.5+3.5*a.seed,cycle=time/period+a.seed*7;
    const phase=cycle%1,t=clamp(phase/.55);
    const theta=(Math.floor(cycle)+smooth(t))*1.42+a.seed*tau;
    const r=1.21,walk=4*t*(1-t)*(1-rest);
    const p=penPoint(a.u+(1-rest)*r*Math.cos(theta),a.v+(1-rest)*r*Math.sin(theta));
    const y=surface(p.x,p.z),f=time*2+a.seed*11;
    const look=smooth((4.4-Math.hypot(p.x-x,p.z-z))/1.7)*(1-rest);
    const resting=a.seed*tau;
    const yaw=pasture.angle+resting+(1-rest)*Math.atan2(Math.sin(-theta-resting),Math.cos(-theta-resting));
    const gaze=Math.atan2(x-p.x,z-p.z)-yaw;
    const turn=look*Math.max(-.82,Math.min(.82,Math.atan2(Math.sin(gaze),Math.cos(gaze))))+
      (1-look)*.16*Math.sin(f*.38);
    const feed=smooth((phase-.48)*5)*smooth((1-phase)*8);
    return {...a,...p,y,yaw,walk,rest,turn,step:theta*r*9/a.scale,
      graze:(1-look)*feed*(1-rest)*(.95+.048*Math.cos(f*2.3)),bob:Math.sin(f)};
  });
}

export function workday(local,hour,time,x,z,room,animalTime=time) {
  local.sheep=grazing(hour,animalTime,x,z);
  if(near(village,x,z,205))for(const row of rows) {
    if(!onDuty(hour,row.am) && !onDuty(hour,row.pm))continue;
    const p=tend(row,time);
    local.people.push({...p,id:row.id,index:row.index,dye:row.dye,line:row.line,role:row.role,
      y:surface(p.x,p.z)});
  }
  if(room) {
    local.people.push(room.host);
    if(room===inn)local.people.push(...innGuests(hour,time));
  }
  return local;
}
