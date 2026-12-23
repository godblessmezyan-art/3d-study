import {pair,posts,places,frontier,range,sites} from './atlas.js';
import {sites as dens} from '../ecology/sites.js';
import {habitat} from '../ecology/habitat.js';

const clamp=n=>Math.min(100,Math.max(0,n));
const borders=posts.filter(p=>p.rival!=null);
const pairs=s=>Object.entries(s.relations).map(([key,r])=>{
  const [a,b]=key.split('-').map(i=>s.states[i]);
  return {a,b,r};
});
export function diplomacy(s) {
  for(const {a,b,r} of pairs(s)){
    if(r.until>s.time||r.stance==='战争')continue;
    const shared=borders.filter(p=>pair(p.home,p.rival)===pair(a.id,b.id));
    const scarce=Math.min(a.resources,b.resources)<45;
    const occupied=shared.some(p=>s.lands[p.id].owner!==p.home);
    const tension=occupied?14:shared.length?(scarce?6:3):0;
    r.trust=Math.max(-95,Math.min(90,r.trust+(a.influence+b.influence-105)*.022-tension));
    r.stance=r.trust>=52?'联盟':r.trust>=25?'贸易协定':r.trust<=-25?'敌对':'中立';
    if(['联盟','贸易协定'].includes(r.stance)) {
      for(const n of [a,b]){
        n.resources=clamp(n.resources+(n===a?b:a).wealth*.018);
        if(!s.war||![s.war.attack.id,s.war.defend.id].includes(n.id))n.order='通商';
      }
    }
  }
}
export function supplies(s) {
  for(const [id,l] of Object.entries(s.lands)) {
    const n=s.states[l.owner],p=places.get(id);
    const interrupted=s.war?.post===id;
    const routes=1+Math.min(5,Math.sqrt(p.links));
    l.caravans=interrupted?0:Math.floor(routes*n.wealth/90+l.prosperity/65);
    l.stock=clamp(l.stock+l.caravans+n.resources*.014-l.guard*.064-(interrupted?4:0));
    l.prosperity=Math.round(.36*l.stock+.25*l.supply+.18*n.stability+.21*n.wealth);
    if(!interrupted)l.supply=clamp(l.supply+l.stock*.038);
  }
}
export function chooseFront(s) {
  const candidates=[];
  for(const p of posts) {
    const l=s.lands[p.id],rival=frontier(s,p);
    if(rival==null)continue;
    const a=s.states[l.owner===p.home?rival:p.home],b=s.states[l.owner],r=s.relations[pair(a.id,b.id)];
    if(r.until>s.time||r.trust>5||a.resources<24||a.stability<40)continue;
    const recovery=l.lastBattle==null?0:Math.max(0,1-(s.time-l.lastBattle)/3600);
    const score=a.military+a.resources*.3-b.military*.5-l.defense*.28-r.trust+
      (l.owner!==p.home?35:0)+(p.kind==='王城'?12:0)-recovery*145;
    if(score>37)candidates.push({id:p.id,score});
  }
  return candidates.sort((a,b)=>b.score-a.score)[0]?.id;
}
const rotation=['escort','raid','conference','pirate','boss','muster'];
export function schedule(s,hour) {
  if(s.event&&s.time<s.event.end)return;
  const index=s.round++,active=s.war?.post;
  const p=places.get(active)||borders[index%borders.length],n=s.states[s.lands[p.id].owner];
  // Shift the assignment on each pass so a garrison sees different missions.
  let kind=rotation[(index+Math.floor(index/borders.length))%rotation.length];
  const road=sites.find(t=>t.kind==='道路'&&t.post===p.id&&range(t,p)<600);
  let target=kind==='boss'?dens.find(d=>d.species==='dragon'):kind==='escort'&&road?road:p;
  const h=habitat(target.x,target.z,hour,s.time);
  if(kind==='raid'&&(h.storm||h.night))kind='pirate';
  if(kind==='escort'&&h.storm){kind='muster';target=p;}
  const post=kind==='boss'?'keep5':p.id;
  s.event={id:index+1,kind,post,nation:s.lands[post].owner,name:target.name,x:target.x,z:target.z,
    weather:h.storm?'风暴':h.night?'夜间':'白昼',end:s.time+240};
  if(kind==='raid')s.lands[p.id].stock=clamp(s.lands[p.id].stock-15);
  if(kind==='conference'){
    const partner=p.rival==null?(n.id+1)%8:p.rival===n.id?p.home:p.rival;
    s.relations[pair(n.id,partner)].trust+=8;
  }
  if(kind==='muster')s.lands[p.id].guard+=5;
  if(kind==='boss')s.lands.keep5.stock=clamp(s.lands.keep5.stock-15);
}
export function mission(s,c,m,where) {
  const e=s.event;
  if(!e||m.event!==e.id||c.completed===e.id)return '委托已结束';
  if(c.wanted[e.nation]>=20&&!c.peace)return '该国暂停发放委托，请恢复和平';
  if(m.action==='accept') {
    c.quest=e.id;return;
  }
  if(c.quest!==e.id||!['muster','conference','raid'].includes(e.kind))return '请先接取并履行委托';
  if(where?.mode!=='field'||!where.grounded||range(e,where)>16)return '请下车到目标 16 米内';
  finishMission(s,c,e.kind);
}
export function finishMission(s,c,kind) {
  const e=s.event;
  if(!e||c.quest!==e.id||c.completed===e.id||kind!==e.kind)return false;
  const l=s.lands[e.post],bonus=c.role==='跨国商人'&&kind==='escort'||c.role==='天空海盗'&&kind==='pirate';
  c.completed=e.id;c.quest=null;c.marks+=bonus?25:15;
  c.rep[e.nation]+=12;c.wanted[e.nation]=Math.max(0,c.wanted[e.nation]-12);
  l.stock=clamp(l.stock+15);l.supply=clamp(l.supply+10);
  return true;
}
