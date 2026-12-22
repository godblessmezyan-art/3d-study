import {createFleet} from './fleet.js';
import {createHunts} from '../ecology/rewards.js';
import {createInventory} from './inventory.js';
import {WORLD_ID} from '../atlas.js';
import {surface} from '../airspace.js';
import {roads,town,identify} from '../valley/plan.js';
import {landmarks} from '../saints/plan.js';
import {city} from '../marches/plan.js';
import {venues,inn,byBoard} from '../rooms/plan.js';
import {farmTarget} from '../valley/workday.js';
import {counters,course,marketOpen,onDuty,tradingHours} from '../valley/daily.js';
import {createEconomy,goods,carried} from './economy.js';
import {createEncounters} from './encounters.js';
export {goods,carried,markets,capacity} from './economy.js';

export const saveKey='skybound.adventure.'+WORLD_ID;
export const temple=landmarks.find(p=>p.key==='temple');
const road=key=>roads.find(r=>r.key===key).points;
const yard=road('postYard'),[ix,iz]=yard.at(-1);
const {x:tx,z:tz}=temple;
function prop(key,x,z,rx,rz) {
  return {key,id:identify('adventure',key,x,z),x,z,y:surface(x,z),rx,rz};
}
export const objects=[
  prop('board',ix+2,iz+1.4,1.16,.44),
  prop('stone',tx+3.25,tz+12,.72,.52),
  prop('chest',tx-1.93,tz-4.45,.93,.56),
];
export const occupied=(x,z,margin=0,revealed=true)=>objects.some(o=>(revealed || o.key!=='chest') &&
  Math.abs(x-o.x)<o.rx+margin && Math.abs(z-o.z)<o.rz+margin);
const location=(name,area,x,z,anchor,extra={})=>({name,area,x,z,anchor,radius:2.8,...extra});
function stall(name,index) {
  const c=counters[index],east=c.owner==='city',center=east?city:town;
  return location(name,east?'city':'valley',...c.front,[center.x,center.z],{owner:c.owner,radius:2.3});
}
export const quests=[
  {key:'honey',title:'第一桶春蜜',kind:'商队护送',pay:32,seal:'蜂蜡驿印',
    story:'南岭酒馆的掌柜托你护送一桶新蜜。沿驿道陪车夫走到河市，别让酿酒人托马错过下酒曲的时辰。',
    stages:[
      location('南岭酒馆门前的告示板','valley',ix+2,iz+2.6,yard.at(-1),{verb:'接下护送',hours:[6,19]}),
      {name:'蜂蜜车',area:'valley',moving:true},
      {...stall('河市南排东侧 · 酿酒人托马',3),verb:'交付蜂蜜'},
    ],ending:'托马把第一滴蜜酒洒在路旁，敬那些替河谷开路的旅人。'},
  {key:'pear',title:'带叶的青梨',kind:'居民托运',pay:46,seal:'青梨商印',
    story:'梨贩露卡把最早熟的一篮青梨留给了曦门城的茶商艾妲。她说，只要叶子还是绿的，老朋友就认得出家乡的果子。',
    stages:[
      {...stall('河市北排西侧 · 梨贩露卡',0),verb:'接过梨篮'},
      {...stall('曦门城北排 · 茶商艾妲',4),verb:'送达梨篮'},
    ],ending:'艾妲把一片梨叶夹进了账簿。明年春天，她要带第一篓新茶回乡。'},
  {key:'ruin',title:'断拱下的星芒',kind:'遗迹寻宝',pay:60,seal:'翡翠星印',
    story:'旧驿道在失落圣殿前戛然而止。两盏石灯之间往北走，东侧有块刻着星芒的石碑。读一读末代驿使留下的路标。',
    stages:[
      location('失落圣殿 · 入口右侧石碑','temple',tx+3.25,tz+13.1,temple.entrance,{verb:'拓下碑文'}),
      location('失落圣殿 · 翡翠祭坛','temple',tx-1.93,tz-3.45,temple.entrance,{verb:'打开宝匣',secret:true,radius:1.9}),
    ],clue:'「迎着翡翠穿过断拱。祭坛前，向日落的方向走两步。」宝匣就在倒下的石柱旁。',
    ending:'宝匣里有一枚早已停用的驿印。星芒的七道刻痕，恰好与古驿道的七处关口吻合。'},
];

const valid=n=>Number.isSafeInteger(n)&&n>=0;
export function nearby(p,target,range=target.radius) {
  return !!p?.walking && (Math.hypot(p.x-target.x,p.z-target.z)<=range ||
    target===quests[0].stages[0] && byBoard(inn,p.x,p.z)) &&
    Math.abs(p.y-surface(p.x,p.z)-1.65)<2.8;
}
export function currentMarket(p) {
  return counters.find(c=>nearby(p,{x:c.front[0],z:c.front[1]},2.35))?.owner;
}
export function available(target,hour) {
  return target.owner?marketOpen(target.owner,hour):!target.hours||onDuty(hour,target.hours);
}
export function hoursText(target) {
  const hours=target.owner?tradingHours[target.owner]:target.hours;
  return hours?.map(h=>String(Math.floor(h)).padStart(2,'0')+':'+(h%1?'30':'00')).join('–')||'全天';
}

export function createAdventure(network,storage) {
  const from=yard[0],route=network.route(from,[town.x,town.z],false);
  const stops=[from,...route.waypoints],path=course(stops),length=path.length-6;
  const state={coins:24,bag:{},steps:{},metres:0,tracking:null};
  let saved,sessionOnly=!storage;
  try {saved=JSON.parse(storage?.getItem(saveKey)??'null');} catch {saved=null;}
  if(![1,2].includes(saved?.version))saved=null;
  for(const q of quests) {
    const step=saved?.steps?.[q.key];
    state.steps[q.key]=valid(step)&&step<=q.stages.length?step:0;
  }
  const economy=createEconomy(saved?.version===2?saved.economy:null,state.steps);
  const events=createEncounters(state,economy,saved?.encounters,save);
  const capacity=economy.rank().slots;
  for(const g of goods) {
    const count=saved?.bag?.[g.key];
    state.bag[g.key]=valid(count)&&count<=capacity?count:0;
  }
  if(carried(state)>capacity)for(const g of goods)state.bag[g.key]=0;
  if(valid(saved?.coins))state.coins=saved.coins;
  if(quests.some(q=>q.key===saved?.tracking && q.stages[state.steps[q.key]]))state.tracking=saved.tracking;
  if(saved?.tracking==='guild' && economy.data.active)state.tracking='guild';
  if(events.get(saved?.tracking)?.done===false)state.tracking=saved.tracking;
  if(venues.some(r=>r.key===saved?.tracking) || saved?.tracking===farmTarget.key)state.tracking=saved.tracking;
  if(state.steps.honey===1 && Number.isFinite(saved?.metres))state.metres=Math.max(0,Math.min(length-.001,saved.metres));
  else if(state.steps.honey>=2)state.metres=length;
  const hunts=createHunts(saved?.hunts,saved?.bag,state,save);
  const inventory=createInventory(saved?.inventory,state,economy,quests,save,hunts);
  const fleet=createFleet(saved?.fleet,save);
  let checkpoint=state.metres,moving=false,savedAt=economy.data.elapsed,flown=fleet.data.metres;
  function save() {
    checkpoint=state.metres;
    savedAt=economy.data.elapsed;
    flown=fleet.data.metres;
    try {storage?.setItem(saveKey,JSON.stringify({version:2,...state,hunts:hunts.data,inventory:{...inventory.data,weapon:inventory.weapon,honors:inventory.honors.data},fleet:fleet.data,economy:economy.data,encounters:events.records}));}
    catch {sessionOnly=true;}
  }
  function track(key) {
    state.tracking=key;
    save();
  }
  // Reserve the existing post relay for this journey. While the player
  // is away the cart stays on the road, even when a chunk is unloaded.
  function escort() {
    if(state.steps.honey!==1 && state.steps.honey!==2)return null;
    const travel=state.metres,d=travel+3;
    return {...path.pose(d,1.23),d,travel,back:false,stopped:!moving,stride:moving?1:0,
      step:travel*5.9,waiting:state.steps.honey===1&&!moving,arrived:state.steps.honey===2};
  }
  function tick(dt,p) {
    if(state.steps.honey!==1)return;
    moving=dt>0 && nearby(p,escort(),10);
    if(!moving)return;
    state.metres=Math.min(length,state.metres+Math.min(dt,.15)*1.85);
    if(state.metres===length) {
      state.steps.honey=2;
      moving=false;
      save();
      return '蜂蜜车抵达河市 · 请到南排东侧找托马交货';
    }
    if(state.metres-checkpoint>=3)save();
  }
  function target(q) {
    const goal=q.stages[state.steps[q.key]];
    if(!goal?.moving)return goal;
    const cart=escort(),gap=p=>(cart.x-p[0])**2+(cart.z-p[1])**2;
    const anchor=stops.reduce((a,b)=>gap(a)<gap(b)?a:b);
    return {...goal,...cart,radius:10,anchor};
  }
  // Guard the expected step so a double click cannot consume the next
  // objective or pay a reward again. Quest cargo has its own sealed slot.
  function act(key,step,p,hour) {
    const q=quests.find(q=>q.key===key);
    if(!q || step!==state.steps[key])return;
    const goal=target(q);
    if(!goal || goal.moving || !nearby(p,goal) || !available(goal,hour))return;
    state.steps[key]++;
    if(state.steps[key]===q.stages.length) {
      state.coins+=q.pay;
      economy.reward(key);
      if(state.tracking===key)state.tracking=null;
      save();
      return q.seal+'　·　获得 '+q.pay+' 枚辉币';
    }
    track(key);
    return q.clue||'已接取「'+q.title+'」';
  }
  function trade(key,side,p,hour,expectedPrice) {
    const market=currentMarket(p),item=goods.find(g=>g.key===key);
    if(!item || !market || !marketOpen(market,hour) || !['buy','sell'].includes(side))return;
    if(expectedPrice!==undefined && expectedPrice!==economy.quote(item,market)[side])return;
    const result=economy.trade(state,item,market,side==='buy');
    if(result)save();
    return result;
  }
  function contract(action,id,p,hour) {
    const market=currentMarket(p);
    const result=economy.contract(state,action,id,market && marketOpen(market,hour)?market:null);
    if(result)save();
    return result;
  }
  const depots={town:stall('翡翠溪河市',0),city:stall('曦门城十字广场',4)};
  function destination() {
    const active=economy.data.active;
    if(!active)return;
    const job=economy.order(active.owner),g=goods.find(g=>g.key===job.item);
    const needed=job.units-state.bag[job.item];
    const owner=needed>0?g.from:job.owner;
    return {...depots[owner],verb:needed>0?'采购'+g.name+' × '+needed:'交付'+g.name+' × '+job.units};
  }
  function advance(dt,hour) {
    const revision=economy.revision;
    economy.advance(dt,hour);
    inventory.advance(dt);
    if(economy.revision!==revision || economy.data.elapsed-savedAt>=15)save();
    return economy.data.road;
  }
  return {state,length,escort,target,tick,act,trade,track,economy,events,contract,destination,advance,hunts,inventory,fleet,
    flush(){if(flown!==fleet.data.metres || checkpoint!==state.metres || savedAt!==economy.data.elapsed)save();},
    get sessionOnly(){return sessionOnly;}};
}
