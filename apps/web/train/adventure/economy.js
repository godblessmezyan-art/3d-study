import {freightHours,onDuty,marketOpen} from '../valley/daily.js';
import {createRelay} from './relay.js';

export const markets={town:'翡翠溪河市',city:'曦门城十字广场'};
export const goods=[
  {key:'pear',name:'河谷青梨',from:'town',town:[4,3],city:[10,8]},
  {key:'wine',name:'蜜酿果酒',from:'town',town:[9,7],city:[18,15]},
  {key:'tea',name:'云港春茶',from:'city',town:[16,13],city:[7,5]},
  {key:'silk',name:'曦门彩绸',from:'city',town:[26,22],city:[13,10]},
];
export const capacity=16,stockLimit=20,period=300;
const turnover=75;
const owners=Object.keys(markets);
const ranks=[
  {title:'行脚商人',min:0,slots:capacity},
  {title:'驿路行商',min:4,slots:20},
  {title:'商会执事',min:10,slots:24},
  {title:'王室供货商',min:20,slots:32},
];
// Honey is delivered to the vintner. The other carts carry produce,
// tea or cloth directly. The ridge relay supplies the city on its return.
const loads=[
  {route:'cart/post',item:'wine',units:3},
  {route:'cart/grain',item:'pear',units:5},
  {route:'cart/garden',item:'tea',units:4},
  {route:'cart/ridge',item:'silk',units:6,back:true},
];
const product=key=>goods.find(g=>g.key===key);
const normal=(g,owner)=>g.from===owner?12:6;
const count=(n,fallback=0,max=1e8)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:fallback;
const seconds=(t,max)=>Number.isFinite(t)&&t>=0&&t<=max+.00001?t:0;
const pair=make=>Object.fromEntries(owners.map(owner=>[owner,make(owner)]));
const bonus=rep=>rep>=9?5:rep>=3?2:0;
export const carried=state=>goods.reduce((n,g)=>n+state.bag[g.key],0);

export function createEconomy(saved,steps) {
  const elapsed=seconds(saved?.elapsed,1e10);
  const round=()=>Math.floor((data.elapsed+1e-7)/period);
  const data={
    elapsed,road:seconds(saved?.road,elapsed),
    open:pair(m=>seconds(saved?.open?.[m],elapsed)),
    stock:pair(m=>Object.fromEntries(goods.map(g=>[g.key,count(saved?.stock?.[m]?.[g.key],normal(g,m),stockLimit)]))),
    rep:pair(m=>count(saved?.rep?.[m],Number(m==='town'?steps.honey===3:steps.pear===2))),
    filled:pair(m=>count(saved?.filled?.[m],-1,Math.floor((elapsed+1e-7)/period))),
    active:null,latest:null,
  };
  data.receipts=pair(m=>({
    round:count(saved?.receipts?.[m]?.round,data.filled[m],data.filled[m]),
    extra:count(saved?.receipts?.[m]?.extra,0,5),
  }));
  const active=saved?.active;
  if(owners.includes(active?.owner) && count(active.round,-1,round())>data.filled[active.owner])
    data.active={owner:active.owner,round:active.round,extra:count(active.extra,0,5)};
  const last=saved?.latest;
  if(product(last?.item))data.latest={item:last.item,units:count(last.units,0,stockLimit),byPlayer:last.byPlayer===true};
  const relay=createRelay(saved?.relay,data.stock,stockLimit);
  data.relay=relay.data;
  let routes=[],events=[],revision=0,conditions={};
  function marketsAtWar(values) {
    if(JSON.stringify(values)!==JSON.stringify(conditions)){conditions=values;revision++;}
  }
  function rank() {
    const points=data.rep.town+data.rep.city;
    const index=ranks.findLastIndex(r=>r.min<=points);
    return {...ranks[index],points,next:ranks[index+1]?.min,level:index+1};
  }
  // Ask for the top unit on the shelf. A sale puts a new unit on
  // that shelf first, so buying then selling it always costs the spread.
  function quote(g,m) {
    const stock=data.stock[m][g.key],base=normal(g,m),[ask,bid]=g[m];
    const adjust=n=>Math.trunc(Math.max(-.34,Math.min(.58,(base-n)*.075))*ask);
    const buy=ask+adjust(stock)+(conditions[m]?.tariff||0),sell=Math.max(1,bid+adjust(stock+1));
    return {stock,buy,sell,delta:buy-ask};
  }
  function trade(state,g,m,buy) {
    const {stock,buy:ask,sell}=quote(g,m);
    if(conditions[m]?.closed)return '战时管制 · 恢复和平或赦免通缉后可交易';
    if(buy ? !stock || state.coins<ask || carried(state)>=rank().slots
      : !state.bag[g.key] || stock>=stockLimit)return;
    const price=buy?ask:sell,units=buy?1:-1;
    data.stock[m][g.key]-=units;
    state.coins-=units*price;
    state.bag[g.key]+=units;
    revision++;
    return (buy?'买入':'卖出')+g.name+'　'+(buy?'−':'+')+price+' 辉币';
  }
  function replenish(item,quantity,byPlayer=false) {
    const m=product(item).from,stock=data.stock[m];
    const units=Math.min(quantity,stockLimit-stock[item]);
    stock[item]+=units;
    data.latest={item,units,byPlayer};
    revision++;
  }
  function encounterReward(kind,shared) {
    let result='';
    if(kind==='wagon') {
      replenish('pear',3,true);
      result='　河市青梨 +'+data.latest.units;
    }
    if(kind==='help'||kind==='festival'||shared) {
      const owner=kind==='festival'?'city':'town';
      data.rep[owner]++;
      result+='　'+markets[owner]+'声望 +1';
      revision++;
    }
    return result;
  }
  function reward(key) {
    if(key==='honey') {
      data.rep.town++;
      replenish('wine',3,true);
    }
    if(key==='pear') {
      data.rep.city++;
      data.stock.city.pear=Math.min(stockLimit,data.stock.city.pear+1);
      revision++;
    }
  }
  // One purchase request per market per period. An accepted request
  // keeps its item and quantity until filled, even across save/reload.
  function order(owner) {
    if(!owners.includes(owner))return;
    const pinned=data.active?.owner===owner;
    const done=data.filled[owner]===round();
    const terms=pinned?data.active:done?data.receipts[owner]:null;
    const n=terms?.round??round();
    const choices=goods.filter(g=>g.from!==owner),g=choices[n%choices.length];
    const units=2+(Math.floor(n/2)%2),extra=terms?.extra??bonus(data.rep[owner]);
    return {id:owner+'/'+n,owner,item:g.key,units,pinned,round:n,done,
      pay:(g[owner][1]+3)*units+6+extra,extra};
  }
  function contract(state,action,id,at) {
    const job=owners.map(order).find(o=>o.id===id);
    if(!job || job.done)return;
    const {owner,item,units,pay}=job;
    if(action==='accept' && !data.active) {
      data.active={owner,round:job.round,extra:job.extra};
      state.tracking='guild';
      return '已接单，交货前保留这份委托。';
    }
    if(!job.pinned)return;
    if(action==='cancel') {
      data.active=null;
      if(state.tracking==='guild')state.tracking=null;
      return '已撤单，行囊中的货物仍归你所有。';
    }
    if(action!=='deliver' || at!==owner || state.bag[item]<units)return;
    const before=rank().level;
    state.bag[item]-=units;
    state.coins+=pay;
    // The guild supplies individual customers directly. Surplus
    // over the shop's capacity goes straight to the recipient.
    data.stock[owner][item]=Math.min(stockLimit,data.stock[owner][item]+units);
    data.rep[owner]+=3;
    data.filled[owner]=round();
    data.receipts[owner]={round:job.round,extra:job.extra};
    data.active=null;
    if(state.tracking==='guild')state.tracking=null;
    revision++;
    const after=rank();
    return '交货完成　+'+pay+' 辉币　'+markets[owner]+'声望 +3'+
      (after.level>before?'　晋升'+after.title+'，行囊扩至 '+after.slots+' 件':'');
  }

  function bind(relays) {
    function schedule(job,load) {
      const {leg,duration}=job.timing;
      const cycle=leg*2;
      const first=(load.pickup?0:duration)+(load.back?leg:0)-job.offset*cycle;
      const next=first+(Math.floor((data.road-first)/cycle)+1)*cycle;
      return {...load,cycle,next,origin:load.back?job.destination:job.origin};
    }
    routes=loads.map(load=>schedule(relays.find(j=>j.key===load.route),load));
    events=[...routes,...relay.schedules(relays).map(event=>schedule(event.job,event))];
  }
  function reserved(r) {
    return r.route==='cart/post' && (steps.honey===1 || steps.honey===2);
  }
  function incoming() {
    let next;
    for(const r of routes)if(!reserved(r) && (!next || r.next<next.next))next=r;
    return next && {...next,seconds:Math.ceil(next.next-data.road)};
  }
  function customers(m) {
    const index=Math.round(data.open[m]/turnover);
    for(const [i,g] of goods.entries()) {
      // Fewer shoppers can afford rare imports. Workshops and harvests
      // supply staples, while imports have to travel between markets.
      const stock=data.stock[m];
      const interval=stock[g.key]<=3?12:3;
      const demand=g.from===m?((index+i)%3===0?2:1):Number((index+i)%interval===0);
      const supply=g.from===m?Math.max(0,(stock[g.key]<8?3:1)+(conditions[m]?.supply||0)):0;
      stock[g.key]=Math.max(0,Math.min(stockLimit,stock[g.key]+supply-demand));
    }
    revision++;
  }
  // Chronological event boundaries keep arrivals independent of
  // frame rate, camera distance and whether the market is loaded.
  function advance(dt,hour) {
    if(!(dt>0) || !Number.isFinite(dt))return;
    const oldRound=round(),running=onDuty(hour,freightHours);
    const town=marketOpen('town',hour),city=marketOpen('city',hour);
    const until=m=>turnover-data.open[m]%turnover;
    while(dt>0) {
      let step=dt;
      if(town)step=Math.min(step,until('town'));
      if(city)step=Math.min(step,until('city'));
      if(running)for(const r of events)step=Math.min(step,Math.max(0,r.next-data.road));
      if(town)data.open.town+=step;
      if(city)data.open.city+=step;
      data.elapsed+=step;
      dt-=step;
      if(running) {
        data.road+=step;
        for(const r of events)if(data.road>=r.next) {
          if(r.job) {
            if(relay.move(r))revision++;
          } else if(!reserved(r))replenish(r.item,r.units);
          r.next+=r.cycle;
        }
      }
      if(town && data.open.town%turnover===0 && step>0)customers('town');
      if(city && data.open.city%turnover===0 && step>0)customers('city');
    }
    if(round()!==oldRound)revision++;
  }
  return {data,rank,marketsAtWar,quote,trade,order,contract,bind,advance,incoming,reward,encounterReward,relay,
    get revision(){return revision;},get remaining(){return Math.ceil((round()+1)*period-data.elapsed);}};
}
