import {diplomacy,chooseFront,supplies,schedule,mission} from './strategy.js';
import {nations,roles,places,posts,range,pair,frontier} from './atlas.js';
import {habitat} from '../ecology/habitat.js';

const clamp=(n,max=100)=>Math.max(0,Math.min(max,n));
const byCountry=value=>Object.fromEntries(Object.keys(nations).map(id=>[id,value]));
const strength=n=>n.military*.42+n.population*.18+n.stability*.2+n.army*.2;
function garrison(n,p) {
  return Math.round(strength(n)*(p.kind==='要塞'?.45:.25));
}
export function campaign() {
  const states={},relations={},lands={};
  for(const n of Object.values(nations)) {
    states[n.id]={...n,resources:Math.round(n.wealth*.7+n.population*.2),order:'巡逻'};
    for(const other of Object.values(nations))if(n.id<other.id)
      relations[pair(n.id,other.id)]={stance:'中立',trust:10,until:0};
  }
  for(const p of posts) {
    const n=states[p.home];
    lands[p.id]={owner:p.home,guard:garrison(n,p),supply:90,defense:80,control:0,prosperity:n.wealth,stock:60};
  }
  Object.assign(relations['0-4'],{stance:'敌对',trust:-65});
  Object.assign(relations['0-1'],{stance:'贸易协定',trust:38});
  Object.assign(relations['2-6'],{stance:'联盟',trust:61});
  const s={version:2,time:0,serial:0,next:120,states,relations,lands,players:{},war:null,last:null,event:null,round:0};
  supplies(s);schedule(s,8.6);
  return s;
}
export function citizen(s,key) {
  return s.players[key]??={role:roles[0],nation:null,peace:true,rep:byCountry(0),wanted:byCountry(0),
    marks:0,side:null,points:0,paid:0};
}
function army(s,n,attack,land) {
  const count=attack?Math.round(n.army*.5):land.guard;
  return {id:n.id,count,morale:n.stability,supply:attack?n.resources:land.supply,action:'集结',reinforced:false};
}
export function declare(s,id,hour) {
  if(typeof id!=='string')return false;
  const p=places.get(id),land=s.lands[id];
  if(!p||frontier(s,p)==null||s.war||s.time<(s.last?.cooldown||0))return false;
  const a=s.states[land.owner===p.home?frontier(s,p):p.home],b=s.states[land.owner];
  const r=s.relations[pair(a.id,b.id)];
  if(r.until>s.time||['联盟','贸易协定'].includes(r.stance)||a.resources<24||a.stability<40)return false;
  const {night,storm,mountain,form}=habitat(p.x,p.z,hour,s.time);
  s.war={id:++s.serial,post:id,start:s.time,end:s.time+150,
    terrain:form||'平原',night,storm,mountain,goal:land.owner!==p.home?'收复':p.kind==='王城'?'王城防御':'夺取',
    attack:army(s,a,true,land),defend:army(s,b,false,land),phase:'集结'};
  for(const c of Object.values(s.players))Object.assign(c,{points:0,side:null,ready:0});
  r.stance='战争';r.until=s.war.end;
  a.order='集结';b.order='警戒';a.resources-=12;
  return true;
}
export function contribute(s,c,amount) {
  if(!s.war||c.side==null||c.peace||amount<=0)return;
  c.points+=amount;
  const {attack,defend,post}=s.war,side=c.side===attack.id?attack:defend;
  side.morale=clamp(side.morale+amount*.5);
  const land=s.lands[post];
  land.control=clamp(land.control+(side===attack?1:-1)*amount*.6);
}
export function order(s,key,m,pose,hour) {
  const c=citizen(s,key),n=Number.isInteger(m.nation)?s.states[m.nation]:null,w=s.war;
  if(['accept','report'].includes(m.action))return mission(s,c,m,pose);
  if(m.action==='pardon'&&n&&Number.isInteger(m.nation)&&c.marks>=10){
    c.marks-=10;c.rep[n.id]+=5;c.wanted[n.id]=Math.max(0,c.wanted[n.id]-20);return;
  }
  if(m.action==='muster')return declare(s,m.post,hour)?null:'尚未满足开战条件';
  if(m.action==='peace') {
    c.peace=true;return;
  }
  if(m.action==='leave'&&c.side==null) {
    c.nation=null;c.role=roles[0];c.peace=true;return;
  }
  if(!Number.isInteger(m.nation)||!n)return '请选择国家';
  if(m.action==='join'&&roles.includes(m.role)&&c.side==null){
    if(c.wanted[n.id]>=20)return '本国通缉过高，请先赦免或和平旅行';
    if(m.role==='领主候选'&&c.rep[n.id]<100)return '本国声望达到 100 后可登记候选';
    if(m.role==='自由旅人')return '退出阵营即可恢复自由身份';
    c.nation=n.id;c.role=m.role;return;
  }
  if(!w||w.id!==m.war||![w.attack.id,w.defend.id].includes(n.id))return '战局已变';
  if(m.action==='serve') {
    if(c.wanted[n.id]>=20||c.rep[n.id]<-10)return '请先完成国家委托或申请赦免，恢复参军资格';
    if(c.nation!==n.id||c.side!=null&&c.side!==n.id)return '请先加入该国，战时不能倒戈';
    c.peace=false;c.side=n.id;return;
  }
  if(m.action==='supply'&&c.side===n.id&&!c.peace) {
    if(!pose?.grounded||pose.mode!=='field'||range(pose,places.get(w.post))>15)return '请下车到军旗 15 米内';
    if(c.ready>s.time)return '正在整理补给';
    c.ready=s.time+(c.role==='皇家骑士'?12:15);
    const side=n.id===w.attack.id?w.attack:w.defend;
    side.supply=clamp(side.supply+10);contribute(s,c,12);return;
  }
  return '当前身份或声望不符合要求';
}
function settle(s,won) {
  const {post,id,attack:a,defend:b}=s.war,land=s.lands[post],winner=won?a:b,loser=won?b:a;
  land.lastBattle=s.time;
  land.owner=winner.id;land.guard=Math.max(6,Math.round(winner.count*.7));land.supply=40;
  land.control=0;land.defense=Math.max(20,land.defense-32);
  s.states[loser.id].stability=Math.max(35,s.states[loser.id].stability-7);
  s.states[winner.id].order='驻防';s.states[loser.id].order='撤退';
  Object.assign(s.relations[pair(a.id,b.id)],{stance:'停战',until:s.time+420,trust:-20});
  for(const c of Object.values(s.players)) {
    if(c.side==null)continue;
    if(c.points>0&&c.paid<id) {
      const rival=c.side===a.id?b.id:a.id;
      const reward=Math.min(50,Math.ceil(c.points*.5))+(winner.id===c.side?10:3);
      c.rep[c.side]+=reward;c.rep[rival]-=4;c.wanted[rival]+=c.role==='天空海盗'?24:10;
      c.reward=reward+(c.role==='佣兵'?5:0);c.marks+=c.reward;c.paid=id;
    }
    c.side=null;c.peace=true;
  }
  s.last={post,winner:winner.id,loser:loser.id,id,at:s.time,cooldown:s.time+240};
  s.war=null;s.next=s.time+360;
}
function power(s,side) {
  const n=s.states[side.id];
  return Math.max(0,side.count)*(.45+n.army*.004+n.magic*.002+n.air*.001)*
    (.45+side.morale*.005+side.supply*.002);
}
// One authoritative second. A nearby detachment accounts for its own casualties.
export function tick(s,hour,local=false) {
  s.time++;
  schedule(s,hour);
  if(s.time%15===0) {
    supplies(s);
    if(s.time%60===0)diplomacy(s);
    for(const n of Object.values(s.states)) {
      n.resources=clamp(n.resources+1+n.wealth*.012);
      n.stability=clamp(n.stability+.4);
    }
    for(const [id,l] of Object.entries(s.lands))if(id!==s.war?.post) {
      const n=s.states[l.owner];
      l.supply=clamp(l.supply+n.resources*.04);l.defense=clamp(l.defense+3);
      l.guard=Math.min(garrison(n,places.get(id)),l.guard+1);
    }
    for(const r of Object.values(s.relations))if(r.stance==='停战'&&r.until<=s.time)r.stance='中立';
    for(const c of Object.values(s.players))if(c.peace)for(const id in c.wanted)c.wanted[id]=Math.max(0,c.wanted[id]-1);
  }
  const w=s.war;
  if(!w) {
    if(s.time>=s.next) {
      const chosen=chooseFront(s);
      if(!chosen||!declare(s,chosen,hour))s.next=s.time+60;
    }
    return;
  }
  const {attack:a,defend:b,post}=w,land=s.lands[post],age=s.time-w.start;
  if(age<12)return;
  w.phase='争夺';
  for(const side of [a,b]) {
    const n=s.states[side.id];
    side.supply=clamp(side.supply-(w.storm?.85:.44));
    side.morale=clamp(side.morale-(side.supply<20?.85:.09));
    side.action=side.morale<20?'撤退':side===a?'追击':'防御';
    if(!side.reinforced&&age>34&&side.count<32&&n.resources>32) {
      const ally=Object.values(s.states).find(other=>other!==n&&other.resources>45&&s.relations[pair(n.id,other.id)].stance==='联盟');
      if(ally){side.count+=3;ally.resources-=6;side.ally=ally.id;}
      side.reinforced=true;side.action='增援';n.resources-=14;side.count+=6;side.supply=clamp(side.supply+14);
    }
    n.order=side.action;
  }
  const x=power(s,a)*(w.night?.93:1),y=power(s,b)*(1+land.defense*.0015+(w.mountain?.12:0));
  if(!local&&age%4===0) {
    a.count=Math.max(0,a.count-y*.021);b.count=Math.max(0,b.count-x*.023);
  }
  land.guard=Math.ceil(b.count);
  land.control=clamp(land.control+Math.max(-2,Math.min(3,.35+(x-y)*.095)));
  if(land.control>=100||b.count<5||b.morale<20)return settle(s,true);
  if(s.time>=w.end||a.count<5||a.morale<20)settle(s,false);
}
