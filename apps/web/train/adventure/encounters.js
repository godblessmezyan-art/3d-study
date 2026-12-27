import {surface} from '../airspace.js';
import {roads,identify} from '../valley/plan.js';
import {roads as east} from '../marches/plan.js';
import {paths} from '../saints/plan.js';
import {onDuty,course,positionOn,legTiming} from '../valley/daily.js';
import {carried,goods,period} from './economy.js';

// Use the same foreground clock as the guild. Changing the sky never
// rolls a new offer. Anchors are shared with the pedestrian route graph.
export const interval=period*2;
function site(kind,name,area,x,z,road,index,verb,hours,radius=3.55) {
  const anchor=[...roads,...east,...paths].find(r=>r.key===road).points[index];
  const id=identify('encounter',kind+'/'+road+'/'+index,x,z);
  return {id,name,area,x,z,y:surface(x,z),anchor,verb,hours,radius};
}
const saltRoad={path:course(roads.find(r=>r.key==='highway').points.slice(50,61)),
  lane:.5,speed:1.62,dwell:4,offset:.19};
saltRoad.timing=legTiming(saltRoad);
// Ambient encounter. The relay and the merchants use one route and clock.
// No proximity bonus or local loot. Bandit receipts go through combat.
export function caravan(t,delay=0){
  const cycle=saltRoad.timing.leg*2;
  const p=positionOn(saltRoad,((t-delay)%cycle+cycle)%cycle);
  return {...p,ambush:Math.abs(p.x-60)<18};
}
export const traveler=site('help','南岭驿站 · 赶车的旅人','valley',245.9,304,'stationPath',1,'听听求助');
const parcels=[224,220].map(x=>site('parcel','南岭酒馆西侧 · 蓝绳包裹','valley',x,301.4,
  'postYard',x===224?1:0,'捡起包裹',null,2.6));
export const wagon=site('wagon','翡翠溪 · 抛锚的梨车','valley',290,367.4,'market',1,'帮助车夫',[6,20]);
export const fair=[
  site('fair','翡翠溪 · 河市西街','valley',318,360.6,'market',2,'逛流动集市',[6,19]),
  site('fair','金穗村 · 麦田小径','valley',640,271.4,'wheatLane',3,'逛流动集市',[6,19]),
  site('fair','曦门城 · 广场东街','city',1861,-4,'grandWay',4,'逛流动集市',[6,19],4.1),
];
const dial=site('stars','失落圣殿 · 西侧星盘','temple',706.8,-205,'templeWalk',0,'转动星盘',[18,5]);
export const gates=[1822,1830].map((x,i)=>site('festival/'+i,'曦门城 · '+(i?'东':'西')+'侧灯柱',
  'city',x,22,'cityWalk',3,'点亮灯柱',[18,24],3));
const glyphs=['新月','晨星','太阳'];
const definitions=[
  {kind:'help',title:'蓝绳系故乡',type:'沿途求助',steps:3,pay:12},
  {kind:'wagon',title:'西街的梨车',type:'商队遇险',steps:1,pay:8},
  {kind:'fair',title:'三地巡游商',type:'流动集市',steps:1},
  {kind:'stars',title:'星盘的回声',type:'遗迹异象',steps:3,pay:18},
  {kind:'festival',title:'曦门放灯夜',type:'节日庆典',steps:2,pay:10},
];
const valid=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const action=(id,label)=>({id,label});
const at=(p,g,r=g.radius)=>Math.hypot(p.x-g.x,p.z-g.z)<=r;
const onFoot=p=>p?.walking && Math.abs(p.y-surface(p.x,p.z)-1.65)<2.8;
const open=(goal,hour)=>!goal.hours||onDuty(hour,goal.hours);

function describe(kind,n,step) {
  if(kind==='help') {
    const gift=n%2?'祖母的茶罐':'妹妹的画册';
    return {goal:[traveler,parcels[n%2],{...traveler,verb:'交还包裹'}][step],
      story:['「车快到了，我却弄丢了'+gift+'。最后一次见它是在酒馆西面的矮墙边，包上系着蓝绳。」',
        '沿驿道绕过酒馆，在院子北侧找蓝绳包裹。','蓝绳还紧紧打着结。沿原路回到驿站，把'+gift+'还给旅人。'][step],
      choices:[action('help',['答应寻找','捡起包裹','物归原主'][step])],
      reward:'12 辉币 · 河市声望 +1',ending:'旅人攥着包裹赶上了车，隔着车窗向你挥手道别。'};
  }
  if(kind==='wagon')return {goal:wagon,story:'「车轮脱了，得有人抬着车辕才能安回去。要是有一瓶蜜酿果酒，我再带给守夜的伙计。」',
    choices:[action('repair','帮忙装轮'),action('share','装轮并赠果酒 × 1')],
    reward:'8 辉币 · 河市补梨 3 件（满仓为止） · 赠酒另得 6 辉币和河市声望 +1',
    ending:'车夫敲紧了最后一枚轮钉，青梨已经送到了河市。'};
  if(kind==='fair') {
    const item=goods[(n+2)%goods.length],price=Math.max(1,item[item.from][0]-2);
    return {goal:fair[n%fair.length],item,price,story:'「我们在翡翠溪、金穗村和曦门城轮流扎棚。今日的头一筐货，给路过的旅人留了一份。」',
      choices:[action('buy','花 '+price+' 辉币买入')],reward:item.name+' × 1 · 每轮限购一件',
      ending:'巡游商收起了特价牌。下次赶集，再看看他带来了什么。'};
  }
  if(kind==='stars') {
    const order=glyphs.map((_,i)=>glyphs[(i+n)%3]);
    return {goal:dial,answer:order[step],story:'底座铭文「以'+order[0]+'开门，追随'+order[1]+'，直至'+order[2]+'归位。」'+
      (step?' 已对准 '+order.slice(0,step).join('、')+'。':' 依次按下三枚纹章。'),
      choices:glyphs.map(g=>action(g,g)),reward:'18 辉币 · 唤醒星轨',ending:'铜环自行转了起来，一条细碎的星河从断拱下升起。'};
  }
  return {goal:gates[(step+n)%2],story:step?'一侧的引灯已亮。横穿长街，去点亮对面的灯柱，让祈愿灯升空。':
    '城门内，守灯人分给你一支火绒。点亮长街两侧的引灯，人们就会放飞写满归期的祈愿灯。',
    choices:[action('light',step?'点灯放飞':'点燃引灯')],reward:'10 辉币 · 曦门声望 +1 · 解锁长街夜灯',
    ending:'祈愿灯越过城墙。从今往后，每晚长街都会为归来的旅人亮灯。'};
}

export function createEncounters(state,economy,saved,save) {
  const round=()=>Math.floor((economy.data.elapsed+1e-7)/interval);
  const records={};
  for(const {kind,steps} of definitions) {
    const r=saved?.[kind],won=valid(r?.won,round())?r.won:-1;
    const pinned=valid(r?.step,steps-1) && r.step>0 && valid(r.round,round()) && r.round>won;
    records[kind]={won,count:won<0?0:valid(r.count,won+1)&&r.count?r.count:1,
      step:pinned?r.step:0,round:pinned?r.round:null};
  }
  let cache,epoch,revision=0;
  function list() {
    if(cache && epoch===round())return cache;
    epoch=round();
    cache=definitions.map(def=>{
      const {kind}=def,{count,won,step,round:started}=records[kind],n=started??epoch;
      const key='event/'+kind;
      return {...def,...describe(kind,n,step),count,key,step,done:won===epoch,
        token:[key,n,step,revision].join('/')};
    });
    return cache;
  }
  const get=key=>list().find(e=>e.key===key);
  function near(p,hour,range) {
    if(!p?.walking)return;
    let best,distance=Infinity;
    for(const e of list()) {
      if(e.done || !open(e.goal,hour) || !at(p,e.goal,range))continue;
      const d=Math.hypot(p.x-e.goal.x,p.z-e.goal.z);
      if(d<distance){distance=d;best=e;}
    }
    if(best && onFoot(p))return best;
  }
  function act(token,choice,p,hour) {
    const e=list().find(e=>e.token===token);
    if(!e || e.done || !e.choices.some(c=>c.id===choice) || !onFoot(p) ||
      !open(e.goal,hour) || !at(p,e.goal))return;
    const {kind,goal}=e,r=records[kind];
    if(choice==='share' && !state.bag.wine)return {error:'行囊里没有蜜酿果酒，可以直接帮忙装轮。'};
    if(kind==='fair') {
      if(state.coins<e.price)return {error:'辉币不足。'};
      if(carried(state)>=economy.rank().slots)return {error:'行囊已满，请先腾出一格。'};
    }
    const wrong=kind==='stars' && choice!==e.answer;
    r.step=wrong?0:r.step+1;
    r.round=r.step?r.round??round():null;
    revision++;
    cache=null;
    let message;
    if(r.step===e.steps) {
      // Charge the completion to the current round even after a long absence.
      r.step=0;r.round=null;r.won=round();r.count++;
      if(state.tracking===e.key)state.tracking=null;
      if(kind==='fair') {
        state.bag[e.item.key]++;
        state.coins-=e.price;
        message=e.item.name+' × 1　−'+e.price+' 辉币';
      } else {
        const pay=e.pay+(choice==='share'?6:0);
        if(choice==='share')state.bag.wine--;
        state.coins+=pay;
        message='获得 '+pay+' 辉币'+economy.encounterReward(kind,choice==='share');
      }
    } else {
      state.tracking=e.key;
      message=wrong?'星轨偏移，重新对准第一枚纹章。':get(e.key).goal.name;
    }
    save();
    return {message,stay:goal.id===get(e.key).goal.id && r.won!==round()};
  }
  return {records,list,get,near,act,get remaining(){return Math.ceil((round()+1)*interval-economy.data.elapsed);}};
}
