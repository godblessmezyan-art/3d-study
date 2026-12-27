import {randomAt} from '../atlas.js';
import {chunkOf} from '../world-config.js';
import {SIZE,ground,region,woodland,WATER} from '../land.js';
import {surface,rooftop} from '../airspace.js';
import {positionOn} from '../valley/daily.js';
import {caravan} from '../adventure/encounters.js';
import {frontier,roadSegments,range,villages,nightAt} from './frontier.js';
import {steer,flee,animal} from './simulation.js';
import {orbiting} from './orbits.js';
import {pasture} from './pasture.js';
export {swimmer} from './orbits.js';

const tau=2*Math.PI;
const towns=[...villages,{x:-395,z:-48}];
const angle=(p,q)=>Math.atan2(p.x-q.x,p.z-q.z);
const timid=new Set(['rabbit','deer','squirrel','goat','chicken','frog','otter','spirit']);
const predators=['fox','bear','boar'];
const jobs=[
  ['merchant','行商 · 今早装的盐袋破了一只，沿着白印就能找到车辙。',5],
  ['traveler','旅行者 · 从湖心亭往东看，山口上有金色的翅膀。',2],
  ['patrol','巡逻骑士 · 纪念碑东侧有人看见亡灵，别在那儿过夜。',0],
  ['hunter','猎人 · 野狼会沿着林缘夹击，先听脚步。',6],
  ['pilgrim','朝圣者 · 圣树开花时，林中有一头发光的鹿。',3],
  ['farmer','农夫 · 天黑前得把牲口领回村。',1],
  ['swordsman','流浪剑士 · 圣殿的石阶下，还留着一位骑士的誓言。',4]
];

// Centre and entire swept volume of a shoal are inside the triangulated
// waterbed. Ground is piecewise linear on a two metre grid. Testing all
// enclosing grid vertices bounds the depth even between animation frames.
export function wetBasin(x,z,r=5){
  for(let i=Math.floor((x-r)/2)*2;i<=Math.ceil((x+r)/2)*2;i+=2)
    for(let j=Math.floor((z-r)/2)*2;j<=Math.ceil((z+r)/2)*2;j+=2)
      if(ground(i,j)>WATER-1.28)return false;
  return true;
}

// Cache the high points around the whole orbit. A bird crossing the
// edge of a roof should not suddenly climb by the height of the house.
function flightLevel(center){
  let top=Math.max(WATER,surface(center.x,center.z));
  for(let i=0;i<16;i++){
    const x=center.x+28*Math.cos(i*tau/16),z=center.z+21*Math.sin(i*tau/16);
    top=Math.max(top,surface(x,z),rooftop(x,z));
  }
  return top;
}
export function survey(cx,cz){
  const x=cx*SIZE,z=cz*SIZE,center={x:x+64,z:z+64};
  const cell={land:[],water:[],air:[],roads:[],stories:[],insects:[]};
  if(!region(center.x,center.z).dawn)return cell;
  const key=cx+','+cz,roll=n=>randomAt(cx,cz,n+7613);
  function group(x,z,list,period,kind='wild'){
    const habitat=cell.land.length;
    for(const [i,species] of list.entries()){
      const seed=randomAt(x,z,604+i);
      cell.land.push({x:x+(i?Math.cos(i*2.4)*3.4:0),z:z+(i?Math.sin(i*2.4)*3.4:0),
        id:'dawn/'+key+'/'+habitat+'/'+i,species,seed,period,kind,lead:randomAt(x,z,51)});
    }
  }
  for(const v of villages)if(chunkOf(v.x,v.z).id===key){
    const small=v.type==='house';
    group(v.x-6,v.z+2,small?['cat','chicken']:['cow','chicken','chicken','cat'],'day','farm');
    group(v.x+6,v.z-2,small?['shibainu']:['horse','donkey','shibainu'],null,'farm');
  }
  for(const r of roadSegments(cx,cz)){
    if(r.path.length<48)continue;
    const role=['wheatLane','market'].includes(r.key)?5:Math.floor(r.seed*7);
    cell.roads.push({id:key+'/'+cell.roads.length,path:r.path,offset:r.seed,speed:1.06+r.seed*.34,lane:.72,dwell:4,role});
    if(r.path.length>80)cell.roads.push({id:key+'/'+cell.roads.length,path:r.path,offset:(r.seed+.43)%1,speed:1.31,lane:.68,dwell:5,
      role:r.key==='highway'?2:(role+2)%7});
  }
  cell.stories=frontier(cx,cz);
  for(const s of cell.stories)if(s.kind==='den')group(s.x+6,s.z,['boar','boar']);
  const city=towns.some(v=>range(v,center)<96);
  const h=surface(center.x,center.z),high=h>74||Math.hypot(center.x-265,center.z+208)<76;
  center.y=flightLevel(center);
  const birds=high?'eagle':city?'dove':roll(5)<.46?'crow':'swallow';
  cell.air.push({...center,species:birds,seed:roll(9),n:high?2:5,period:'day'});
  cell.air.push({...center,species:'owl',seed:roll(7),n:1,period:'night'});
  if(high&&(roll(1)<.09||Math.hypot(center.x-265,center.z+208)<76))
    cell.air.push({...center,seed:roll(24),species:'griffin',n:1});
  if(Math.hypot(center.x-253,center.z-708)<77)group(255,738,['spirit']);
  // Sample water first, then look for actual shore transitions. This also
  // finds tributaries outside the named lake and ferry.
  for(let u=8;u<SIZE;u+=16)for(let v=8;v<SIZE;v+=16){
    const px=x+u,pz=z+v,g=ground(px,pz);
    const seed=randomAt(px,pz,767);
    if(g<WATER-1.28&&wetBasin(px,pz)){
      cell.water.push({x:px,z:pz,seed,variant:Math.floor(seed*4)});
    }else if(g>WATER+.22&&g<WATER+5&&seed<.63){
      for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]])if(ground(px+a*9,pz+b*9)<WATER-.5){
        group(px,pz,[seed<.19?'otter':seed<.43?'frog':'turtle'],'','bank');
        break;
      }
    }
  }
  for(let i=0;i<9;i++){
    const px=x+18+(i%3)*43+9*roll(i+43),pz=z+18+Math.floor(i/3)*43+9*roll(i+66);
    const g=ground(px,pz),r=region(px,pz),cover=woodland(px,pz),k=roll(i+331);
    if(!r.dawn||g<WATER+.5||r.d<350||towns.some(v=>Math.abs(v.x-px)<39&&Math.abs(v.z-pz)<39))continue;
    if(cover>-.5){
      const y=Math.max(g,ground(px+2,pz),ground(px-2,pz),ground(px,pz-2),ground(px,pz+2));
      if(y-g<1.5)cell.insects.push({x:px,z:pz,seed:k,y});
    }
    if(g>75)group(px,pz,['goat','goat']);
    else if(cover>.08){
      if(k<.04)group(px,pz,['spirit'],'night');
      else if(k<.18)group(px,pz,['bear']);
      else if(k<.44)group(px,pz,['boar','boar']);
      else if(k<.71)group(px,pz,['squirrel','fox','rabbit']);
      else group(px,pz,['deer','deer','deer'],'day');
    }else if(k<.76)group(px,pz,k<.32?['deer','deer','deer']:['rabbit','rabbit','fox'],'day');
    if(k>.45)group(px+4,pz+4,['hedgehog','fox'],'night');
  }
  return cell;
}

export function think(a,actors,observers,world,t,dt){
  const {home,peer:{state:p}}=a,{species,seed}=home;
  let observer,d=Infinity;
  for(const q of observers){
    const gap=range(q,p);
    if(gap<d){observer=q;d=gap;}
  }
  const clock=(t+seed*24)%32;
  let target,speed=species==='frog'?.32:species==='turtle'?.23:.85;
  if(timid.has(species)){
    const threats=observers.slice();
    for(const b of actors)if(b.health&&predators.includes(b.home.species))threats.push(b.peer.state);
    if(flee(a,threats,a.def.speed,dt,world,actors))return;
  }
  // Do not reacquire prey outside the home range on the first step back.
  const prey=species==='fox'&&actors.find(b=>b.health&&b.home.species==='rabbit'&&
    range(p,b.peer.state)<13&&range(home,b.peer.state)<17);
  if(range(home,p)>(a.state==='return'?5:17)){
    target=home;a.state='return';
  }else if(prey){
    if(range(p,prey.peer.state)<1.3){a.state='alert';p.yaw=angle(p,prey.peer.state);return;}
    target=prey.peer.state;speed=2.74;a.state='chase';
  }else if(d<(predators.includes(species)?8:3)){
    a.state='alert';p.yaw=angle(p,observer);return;
  }else if(species==='deer'&&(t+home.lead*51)%51<19){
    const k=(t+home.lead*51)%51-9;
    target={x:home.x+k*Math.cos(home.lead*tau),z:home.z+k*Math.sin(home.lead*tau)};
    a.state='migrate';speed=1.58;
  }else if(clock<6||clock>25){a.state=clock<6?'rest':'forage';return;}
  else {
    if(!a.goal||range(a.goal,p)<.64||t>a.until){
      const bearing=seed*31+t*1.41,r=home.kind==='farm'?4.5:6.7;
      a.goal={x:home.x+r*Math.sin(bearing),z:home.z+r*Math.cos(bearing)};a.until=t+10;
    }
    target=a.goal;a.state='patrol';
  }
  const x=p.x,z=p.z;
  steer(a,target,speed,dt,world,actors);
  if(x===p.x&&z===p.z&&!a.path&&dt>0){a.state='alert';a.goal=null;}
}

function travellers(roads,observer,t,night,blocked,entities=[],limit=10){
    const people=[];
    function walk(pos,job,key,alarm=false){
      if(range(pos,observer)>83||blocked(pos.x,pos.z,.12)||ground(pos.x,pos.z)<WATER)return;
      const [role,line,dye]=jobs[job],y=surface(pos.x,pos.z);
      const rig=role==='patrol'||role==='swordsman';
      people.push({...pos,y,id:'road/'+key,rig,species:role==='pilgrim'?'traveler':role,
        role:job===5?'farmer':job===0?'vendor':'shopper',index:920+job,
        dye,line:alarm?'行商 · 强盗在车后！快去请巡逻队！':line,lantern:night,load:job===0?'tea':undefined});
    }
    let n=0;
    for(const r of roads){
      if(n>=limit)break;
      if(night&&r.role!==2&&r.role!==6)continue;
      const pos=positionOn(r,t);
      if(range(pos,observer)>83)continue;
      walk(pos,r.role,r.id);n++;
    }
    if(range(observer,{x:54,z:326})<145){
      const q=caravan(t);
      const alarm=entities.some(f=>f.species==='bandit'&&f.health&&range(f.pose,q)<12);
      walk(q,0,'trade',alarm);
      walk(caravan(t,3),1,'companion');
      walk(caravan(t,6),2,'guard');
    }
    return people;
}

export function createRange(blocked,restore=f=>f){
  const cells=new Map(),live=new Map();
  let clock=-1,last=-1,focus,queue=[],visitors=[],roads=[],land=[],turn=0;
  const height=(x,z)=>surface(x,z)+1.65;
  const valid=(x,z)=>ground(x,z)>WATER+.16&&!blocked(x,z,.28);
  const world={height,clear:(p,q)=>valid(q.x,q.z)&&valid((p.x+q.x)/2,(p.z+q.z)/2)};
  // Share a single herd between overlapping observers. A remote renderer
  // surveys scenery only and renders the room's animals instead of spawning copies.
  function step(t,observers,hour,low=false,fallen,pack=[],remote=false){
    const night=nightAt(hour),phase=night?'night':'day';
    const chunks=observers.map(p=>chunkOf(p.x,p.z));
    const key=chunks.map(c=>c.id).join('|')+phase+remote+low;
    const changed=focus!==key;
    if(changed){
      focus=key;queue=[];
      const keep=new Set();
      for(const [i,j] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]])for(const {cx,cz} of chunks){
        const k=(cx+i)+','+(cz+j);
        if(keep.has(k))continue;
        keep.add(k);
        if(!cells.has(k))queue.push([k,cx+i,cz+j]);
      }
      for(const k of cells.keys())if(!keep.has(k))cells.delete(k);
    }
    if(changed||t<clock||t>=clock+.31){
      clock=t;
      if(queue.length){
        const [k,i,j]=queue.shift();
        cells.set(k,survey(i,j));
      }
      const all=[...cells.values()];
      roads=all.flatMap(c=>c.roads);
      const keep=new Set(pack.map(f=>f.id));
      if(!remote)for(const observer of observers){
        const candidates=all.flatMap(c=>c.land).filter(h=>(!h.period||h.period===phase)&&
          !fallen?.has(h.id)&&range(h,observer)<(low?58:81)).sort((a,b)=>range(a,observer)-range(b,observer));
        let count=0;
        for(const h of candidates){
          if(count>=(low?11:19))break;
          if(!live.has(h.id)){
            let pose;
            for(let i=0;i<6;i++){
              const x=h.x+i*Math.cos(i*2.41+h.seed),z=h.z+i*Math.sin(i*2.41+h.seed);
              if(!valid(x,z))continue;
              pose={x,z,y:height(x,z),yaw:h.seed*tau};break;
            }
            if(!pose)continue;
            const f=restore(animal(h,pose,t*1000));
            f.terrain=world;
            live.set(h.id,f);
          }
          keep.add(h.id);
          count++;
        }
      }
      for(const k of live.keys())if(!keep.has(k))live.delete(k);
      land=[...live.values()];
    }
    if(t<last||t>=last+.07){
      last=t;
      for(let i=0;i<Math.min(6*observers.length,land.length);i++){
        const a=land[turn++%land.length],dt=Math.min(.47,t-a.updated*.001);
        if(!a.health||pack.includes(a)||dt<.4&&!observers.some(p=>range(p,a.peer.state)<39))continue;
        a.updated=t*1000;
        think(a,land,observers,world,t,Math.max(0,dt));
      }
    }
    return land;
  }
  function update(t,observer,hour,entities,low,remote,fallen,pack){
    const night=nightAt(hour);
    step(t,[observer],hour,low,fallen,pack,!!remote);
    visitors=[];
    const draws=remote||land.map(a=>({id:a.id,species:a.def.id,pose:a.peer.state,state:a.state,
      health:a.health,max:a.def.hp,since:a.since,flash:a.flash,danger:a.home.danger,local:true}));
    for(const v of travellers(roads,observer,t,night,blocked,entities)){
      if(v.rig)draws.push({id:v.id,local:true,species:v.species,pose:{...v,y:v.y+1.65,yaw:v.yaw+Math.PI},state:v.stride?'patrol':'alert'});
      else visitors.push(v);
    }
    return {draws,visitors,cells:[...cells.values()],night};
  }
  // Resolve scripted animals from the room clock and surveyed cells only on
  // demand. No per-frame network stream for every fish, sheep or bird.
  function get(id,p,now,hour){
    if(typeof id!=='string'||!p)return;
    if(live.has(id))return live.get(id);
    const t=now*.001;
    const candidates=id.startsWith('orbit/')?orbiting([...cells.values()],p,t,nightAt(hour)):
      id.startsWith('pasture/')?pasture(p,t,hour):[];
    for(const q of candidates)if(q.id===id){
      const {x,z}=q.pose;
      const f=animal({id,species:q.species,x,z},q.pose,now);
      f.routed=true;
      f.index=q.index;
      return f;
    }
  }
  return {update,step,get,people:(p,t,hour)=>travellers(roads,p,t,nightAt(hour),blocked,[],Infinity)};
}
