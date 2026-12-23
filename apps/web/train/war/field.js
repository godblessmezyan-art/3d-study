import {entity,steer,fight} from '../ecology/simulation.js';
import {places,range,nations} from './atlas.js';

const corps=[
  ['soldier','步兵',74,2.7,2.7,9,'横斩'],
  ['knight','骑士',108,2.4,3,13,'盾击'],
  ['archer','弓箭手',58,2.8,14,8,'齐射'],
  ['mage','魔导师',65,2.5,11,12,'星火'],
  ['cavalry','骑兵',98,4.4,5,14,'冲锋'],
  ['golem','魔像',148,1.7,3.4,17,'重锤'],
];
const specialty=[1,3,2,5,4,5,2,3];
function muster(p,side,slot,attack,w,world,now) {
  const index=slot===0?specialty[side.id]:(slot+side.id)%corps.length;
  const [model,title,hp,speed,radius,damage,name]=corps[index];
  const label=slot===0?nations[side.id].special:title;
  const skill={name,shape:radius>6?'snare':model==='cavalry'?'leap':'arc',damage,range:radius,
    radius:radius>6?1.9:radius+.2,windup:950,recovery:1900,cos:radius<4?.18:undefined};
  const def={id:'guard',name:label,hp,speed,skills:[skill],rank:'敌对',temper:model==='knight'?'counter':'flank'};
  const dir=attack?1:-1,id='army-'+w.id+'-'+side.id+'-'+slot;
  const offset={x:dir*(7+Math.floor(slot/3)*2.5),z:(slot%3-1)*2.5};
  for(let j=0;j<12;j++) {
    const x=p.x+offset.x+Math.cos(j*2.4)*j*.43,z=p.z+offset.z+Math.sin(j*2.4)*j*.43;
    const f=entity({id,x,z,pack:id,danger:3,seed:slot*.37},world,now,def);
    if(!f)continue;
    f.peer.state.yaw=dir*Math.PI/2;
    f.health=side.hp[slot]??hp;
    return Object.assign(f,{military:true,model,offset,dir,force:side,slot});
  }
}
export function createField(s) {
  const live=new Map();
  let serial,turn=0;
  const active=f=>!!s.war&&s.war.id===serial&&live.get(f.id)===f;
  function damage(f,points,now) {
    f.force.hp[f.slot]=f.health;
    f.force.count=Math.max(0,f.force.count-points/f.def.hp*6);
    if(!f.health) {f.force.morale=Math.max(0,f.force.morale-5);f.state='dead';f.since=now;}
    f.flash=now;
  }
  function field(now,watch,world,pack) {
    const w=s.war,p=w&&places.get(w.post);
    if(!w&&s.last&&s.last.id===serial&&s.time-s.last.at<6) {
      for(const f of live.values())if(f.health&&f.force.id===s.last.loser) {
        f.state='return';
        steer(f,{x:f.home.x+f.dir*6,z:f.home.z},f.def.speed,Math.min(.4,(now-f.updated)/1000),world,[]);
        f.updated=now;
      }
      return;
    }
    if(w?.id!==serial){live.clear();serial=w?.id;}
    if(!p||!watch.some(v=>range(p,v)<145)&&!pack.some(active)) {live.clear();return;}
    const sides=[w.attack,w.defend];
    for(const side of sides) {
      side.hp??={};
      for(let i=0;i<(side.reinforced?7:6);i++){
        if(side.hp[i]===0||live.has('army-'+serial+'-'+side.id+'-'+i))continue;
        const f=muster(p,side,i,side===w.attack,w,world,now);
        if(f)live.set(f.id,f);
      }
    }
    const all=[...live.values()].filter(f=>f.health&&!pack.includes(f));
    // The combat encounter owns any duelling unit exclusively.
    for(let i=0;i<Math.min(4,all.length);i++) {
      const f=all[turn++%all.length],dt=Math.min(.6,(now-f.updated)/1000);
      f.updated=now;
      const foes=all.filter(g=>g.force!==f.force&&g.health);
      if(!f.health)continue;
      if(w.phase==='争夺'&&foes.length&&f.force.morale>=20) {
        fight(f,now,dt,foes,all,world,(a,b,hit)=>{
          const points=Math.min(b.health,Math.ceil(hit.damage*.52));
          b.health-=points;damage(b,points,now);
          a.aim=b.id;
        });
      } else {
        f.state=f.force.morale<20?'return':w.phase==='集结'?'patrol':'alert';
        const goal={x:p.x+f.offset.x+f.dir*(f.state==='return'?5:Math.cos(now*.001)*1.5),
          z:p.z+f.offset.z+Math.sin(now*.001)};
        steer(f,goal,f.def.speed,dt,world,all);
      }
    }
  }
  function units(now) {
    return [...live.values()].filter(f=>s.war?f.health||now-f.since<1300:f.force.id===s.last?.loser&&f.health).map(f=>({
      id:f.id,military:true,nation:f.force.id,model:f.model,label:f.def.name,pose:f.peer.state,
      health:f.health,max:f.def.hp,state:f.state,aim:f.aim,flash:f.flash,danger:3
    }));
  }
  return {field,damage,active,units,get:id=>live.get(id),
    get local(){return !!s.war&&[s.war.attack,s.war.defend].every(side=>[...live.values()].some(f=>f.force===side&&f.health));}};
}
