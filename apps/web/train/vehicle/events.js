import {closest,randomAt} from '../atlas.js';
import {chunkOf,stableEntityId} from '../world-config.js';
import {habitat} from '../ecology/habitat.js';
import {angle,clamp,distance,idle,offset,vehicleModels as models} from './flight.js';

export const missions={
  boss:['苍穹巨龙','击破巨龙的护盾和本体'],
  pirate:['破晓清剿','击落海盗并摧毁地炮'],
  escort:['护送商队','保护商船直到抵港'],
  explore:['失落飞艇','对接幽灵船，步行至尾舱调查核心'],
  rescue:['紧急救援','对接求救船，在尾舱重启引擎'],
  fleet:['边境舰队战','先在 N 应征，抵达前线 420 米内，协同僚舰击破两艘敌舰'],
  race:['逐风竞速','依次穿过三道金环'],
};
export const names={wing:'同盟僚舰',raider:'敌国舰队',pirate:'天空海盗',escort:'银叶商队',wreck:'失落幽灵船',rescue:'遇险商船',
  harbor:'浮空港口',ground:'地面平台',fort:'空中要塞',tower:'海盗地炮',boss:'苍穹巨龙'};
const dockable=['harbor','fort','ground','wreck','rescue'];
export const canVisit=s=>s.hull>0&&(dockable.includes(s.npc)||!s.npc);
export const reach=(s,t)=>distance(s.position,t.position)<=models[s.model].radius+models[t.model].radius+14;

export function createSkyEvents(sim,floor,reward) {
  const {ships}=sim;
  let job,region,storm,next=0,cycle=0,ambientAt=0;
  const all=()=>[...ships.values()];
  const players=()=>all().filter(s=>!s.npc&&s.hull&&s.crew.length);
  function npc(type,model,point,yaw,mission=false) {
    const id=stableEntityId({chunkId:region.chunk,regionId:region.id,entityType:type,localOrdinal:++cycle});
    const base=floor(point.x,point.z);
    point.y=['tower','ground'].includes(type)?base+3:Math.max(base+16,point.y);
    sim.spawn(id,model,'sky',point,yaw,type);
    const s=ships.get(id);
    Object.assign(s,{mission,home:point,hostile:['tower','pirate','boss'].includes(type),
      stationary:dockable.includes(type)||type==='tower',state:'巡航'});
    if(type==='pirate'){s.hull=145;s.shield=58;}
    if(s.stationary)s.state='停泊';
    return s;
  }
  function area(s,hour) {
    const p=s.position,{x,z}=p,{id:chunk,cx,cz}=chunkOf(x,z),kingdom=closest(x,z);
    const h=habitat(x,z,hour,sim.now/1000);
    region={name:kingdom.name,id:kingdom.id,chunk,form:h.form,danger:h.danger,weather:h.storm?'风暴':h.rain>.25?'雨':'晴'};
    const roll=randomAt(cx,cz,kingdom.kind+Math.floor(sim.now/60000));
    storm={position:offset(p,s.yaw,100,roll>.5?115:-115),radius:h.storm?78:35+h.danger*4,
      strength:h.storm?1:.45,expires:sim.now+45000};
    const fort=roll<.4||h.mountain;
    npc('harbor','harbor',offset(p,s.yaw,70,65),s.yaw);
    npc('ground','harbor',offset(p,s.yaw,10,110),s.yaw);
    npc('fort','fort',offset(p,s.yaw,210,fort?-85:85,32),s.yaw);
    npc('wreck','shade',offset(p,s.yaw,115,-70),s.yaw);
    npc('escort','sail',offset(p,s.yaw,215+60*roll,75),s.yaw+Math.PI);
    npc('pirate','skiff',offset(p,s.yaw,300-22*h.danger,-75-65*roll),s.yaw+Math.PI);
    ambientAt=sim.now+60000;
  }
  function start(s,key,orders) {
    if(key==='fleet'&&!orders)return false;
    if(typeof key!=='string'||!Object.hasOwn(missions,key)||!region||job?.state==='active'||
      all().some(t=>t.mission&&t.crew.length))return false;
    for(const t of all())if(t.mission)sim.remove(t.id);
    const at=(ahead,side=0)=>offset(s.position,s.yaw,ahead,side);
    const add=(type,model,p)=>npc(type,model,p,s.yaw+Math.PI,true);
    job={key,state:'active',leader:s.id,end:sim.now+(key==='race'?65000:180000),progress:0};
    if(key==='fleet') {
      job.orders=orders;
      const wing=add('wing',orders.ally,at(44,42));
      wing.yaw=s.yaw;
      for(const [model,z,u] of [[orders.enemy,140,-18],['skiff',172,32]]) {
        const foe=add('raider',model,at(z,u));
        Object.assign(foe,{hostile:true,opponent:s.id,hull:Math.min(foe.hull,240),shield:70});
      }
    }
    if(key==='boss')add('boss','dragon',at(125));
    if(key==='pirate'||key==='escort')add('pirate','skiff',at(132,-15));
    if(key==='pirate')add('tower','tower',at(105,40));
    if(key==='escort') {
      const convoy=add('escort','sail',at(57,25));
      const port=add('harbor','harbor',at(297,25));
      convoy.yaw=s.yaw;convoy.destination=port.position;
    }
    if(key==='explore')add('wreck','shade',at(64));
    if(key==='rescue')add('rescue','sail',at(75));
    if(key==='race')job.gates=[at(60),at(145,23),at(253,-4)].map(p=>({
      ...p,y:Math.max(p.y,floor(p.x,p.z)+12),yaw:s.yaw
    }));
    return true;
  }
  function finish(ok) {
    job.state=ok?'complete':'failed';
    if(ok)reward(job.key,job.orders);
    for(const t of all())if(t.mission&&!t.crew.length)sim.remove(t.id);
  }
  function investigate(s,c) {
    if(job?.state!=='active'||!s.mission||!['wreck','rescue'].includes(s.npc)||
      c.role!=='walk'||Math.hypot(c.x,c.z-6)>2.15)return false;
    finish(true);return true;
  }
  function objective() {
    if(job?.state!=='active')return;
    const s=ships.get(job.leader),targets=all().filter(t=>t.mission);
    if(!s?.hull||sim.now>job.end)return finish(false);
    if(job.key==='fleet'){
      if(targets.filter(t=>t.hostile).every(t=>!t.hull))finish(true);
    } else if(job.gates) {
      if(distance(s.position,job.gates[job.progress])<17&&++job.progress===3)finish(true);
    } else if(job.key==='escort') {
      const convoy=targets.find(t=>t.npc==='escort');
      if(!convoy?.hull)return finish(false);
      if(convoy.state==='停泊')finish(true);
    } else if(['boss','pirate'].includes(job.key)&&targets.every(t=>!t.hull))finish(true);
  }
  function think(n,targets,dueling) {
    if(!n.hull||n.stationary&&!n.hostile)return;
    const p=n.position,range=t=>distance(p,t.position);
    let goal=n.destination||offset(n.home,sim.now*.00032,50),throttle=.53;
    n.state='巡航';
    if(n.npc==='wing'){
      const t=all().filter(t=>t.npc==='raider'&&t.hull).sort((a,b)=>range(a)-range(b))[0];
      if(t){goal=t.position;throttle=range(t)>120?.68:.1;n.state='掩护';sim.attack(n,t);}
    } else if(n.hostile) {
      // Night patrol airships can pass undetected until they open fire.
      const options=targets.filter(t=>(!n.opponent||n.opponent===t.id)&&!t.docked&&!dueling&&(!job||job.state!=='active'||n.mission)&&
        (t.model!=='shade'||range(t)<83||n.hit||n.mission));
      const convoy=all().find(t=>t.npc==='escort'&&t.hull&&t.mission===n.mission);
      if(convoy)options.push(convoy);
      if(n.npc==='raider')options.push(...all().filter(t=>t.npc==='wing'&&t.hull));
      const t=options.sort((a,b)=>range(a)-range(b))[0];
      if(t&&(n.mission||range(t)<160||n.hit)) {
        const d=range(t);
        n.state=d<195?'攻击':d<270?'追击':'警戒';
        goal=t.position;throttle=d>95?.86:d<46?-.35:.08;
        if(d<195)sim.attack(n,t);
        if(n.npc==='pirate'&&n.hull<44&&d<95) {
          n.state='逃离';throttle=1;goal=offset(p,Math.atan2(goal.x-p.x,goal.z-p.z),75);
        }
      }
    } else if(n.destination&&distance(p,goal)<34) {
      n.state='停泊';n.controls=idle();n.speed=0;return;
    }
    const turn=angle(Math.atan2(p.x-goal.x,p.z-goal.z)-n.yaw);
    n.controls={throttle:Math.abs(turn)>1.1?.1:throttle,turn:clamp(turn*2,-1,1),climb:clamp((goal.y-p.y)/15,-1,1)};
    n.lastInput=sim.now;
  }
  function advance(hour,dueling) {
    if(sim.now<next)return;
    next=sim.now+180;
    const targets=players(),s=targets[0];
    if(!s&&job?.state!=='active')return;
    if(s&&(!region||!all().some(t=>t.npc==='fort')||sim.now>ambientAt||distance(s.position,storm.position)>620)) {
      for(const t of all())if(t.npc&&!t.mission&&!t.crew.length&&!all().some(a=>a.docked===t.id))sim.remove(t.id);
      area(s,hour);
    }
    if(storm&&sim.now<storm.expires&&!dueling)for(const t of targets) {
      const d=distance(t.position,storm.position);
      if(d<storm.radius)t.energy=Math.max(0,t.energy-6*storm.strength);
      else if(t.model==='sail'&&d<storm.radius*1.7)t.energy=Math.min(100,t.energy+2);
    }
    for(const t of all())if(t.npc)think(t,targets,dueling);
    objective();
  }
  return {start,investigate,advance,cancel(){if(job?.state==='active')finish(false);},
    get job(){return job;},state:()=>({region,storm:storm?.expires>sim.now?storm:null,job})};
}
