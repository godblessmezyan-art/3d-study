import assert from 'node:assert/strict';
import {createAdventure,quests,goods,saveKey} from '../apps/web/train/adventure/ledger.js';
import {stockLimit,period} from '../apps/web/train/adventure/economy.js';
import {createRelay} from '../apps/web/train/adventure/relay.js';
import {createDailyLife} from '../apps/web/train/valley/daily.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {surface} from '../apps/web/train/airspace.js';

const network=createNetwork(),[honey,pear]=quests;
const at=({x,z})=>({x,z,y:surface(x,z)+1.65,walking:true});
const town=at(pear.stages[0]),city=at(pear.stages[1]);
let record;
const storage={getItem(k){assert.equal(k,saveKey);return record;},setItem(k,v){assert.equal(k,saveKey);record=v;}};
function setup(store) {
  const game=createAdventure(network,store);
  const life=createDailyLife(network,game);
  return {game,life,e:game.economy,data:game.economy.data};
}

// The cart position and the warehouse event share a clock, including
// when off camera. Rebinding after a reload must never replay an arrival.
{
  const {game,e,data,life}=setup(storage);
  const next=e.incoming();
  assert.equal(next.route,'cart/post');
  const cart=()=>life.overview(10,data.road).carts.find(c=>c.key===next.route);
  game.advance(next.next-.05,10);
  const before=e.quote(goods[1],'town');
  assert.equal(before.stock,12);
  assert.ok(!cart().stopped);
  game.advance(30,22);
  assert.ok(!data.latest);
  const road=game.advance(.1,10);
  assert.equal(road,data.road);
  assert.ok(cart().stopped && !cart().back);
  const after=e.quote(goods[1],'town');
  assert.equal(after.stock,before.stock+3);
  assert.ok(after.buy<before.buy);
  assert.equal(data.latest.item,'wine');
  for(let i=0;i<5;i++)life.sample(10,road,0,0,8000,road);
  game.flush();
  const loaded=setup(storage);
  assert.deepEqual(loaded.data,data);
  loaded.game.advance(12,10);
  assert.equal(loaded.data.stock.town.wine,15);
  loaded.game.advance(30,10);
  assert.equal(loaded.data.relay.last,'city');
  assert.equal(loaded.data.stock.city.pear,8);
  assert.equal(loaded.data.stock.city.tea,16);
}
// The quest reserves the same cart. Its cargo is credited only at handover.
{
  const {game,data,e}=setup();
  assert.ok(game.act('honey',0,at(honey.stages[0]),10));
  game.advance(31,10);
  assert.equal(data.latest,null);
  assert.notEqual(e.incoming().route,'cart/post');
  while(game.state.steps.honey===1)game.tick(.14,at(game.escort()));
  assert.ok(game.act('honey',2,at(honey.stages[2]),10));
  assert.equal(data.stock.town.wine,15);
  assert.equal(data.rep.town,1);
  assert.equal(data.latest.byPlayer,true);
}
// Finite stock, per-item repricing, open hours and stale quote protection.
{
  const {game,e,data}=setup(),{state}=game;
  for(const m of ['town','city'])for(const g of goods) {
    let previous=Infinity;
    for(let n=0;n<=stockLimit;n++) {
      data.stock[m][g.key]=n;
      const q=e.quote(g,m);
      assert.ok(q.buy<=previous && q.buy>q.sell && q.sell>=1);
      if(n)assert.ok(previous>q.sell);
      previous=q.buy;
    }
  }
  data.stock.town.pear=1;
  const old=e.quote(goods[0],'town').buy;
  assert.ok(game.trade('pear','buy',town,10,old));
  assert.equal(data.stock.town.pear,0);
  assert.ok(!game.trade('pear','buy',town,10));
  assert.ok(!game.trade('pear','sell',city,10));
  assert.ok(!game.trade('pear','sell',town,20));
  assert.ok(game.trade('pear','sell',town,10));
  assert.ok(state.coins<24);
  data.stock.town.pear=12;
  assert.ok(!game.trade('pear','buy',town,10,old));
  game.advance(75,7);
  assert.equal(data.open.city,0);
  assert.equal(data.open.town,75);
  assert.ok(data.stock.town.tea<stockLimit);
  assert.equal(data.stock.city.wine,stockLimit);
}
// V1 migration, committing an order, waiting past a refresh, changing
// location, duplicate payouts, storage restoration and unlocked capacity.
{
  record=JSON.stringify({version:1,coins:120,steps:{honey:3,pear:1,ruin:0},tracking:'pear',bag:{tea:1}});
  const {game,e}=setup(storage);
  assert.equal(game.state.tracking,'pear');
  assert.equal(game.state.bag.tea,1);
  assert.equal(e.data.rep.town,1);
  const first=e.order('city');
  assert.equal(first.item,'pear');
  assert.ok(game.contract('accept',first.id));
  assert.ok(!game.contract('accept',e.order('town').id));
  assert.equal(game.destination().owner,'town');
  assert.ok(game.trade('pear','buy',town,10));
  assert.ok(game.trade('pear','buy',town,10));
  assert.equal(game.destination().owner,'city');
  game.advance(period+1,22);
  const restored=setup(storage),g=restored.game;
  assert.equal(JSON.parse(record).version,2);
  assert.equal(g.state.tracking,'guild');
  assert.equal(restored.e.order('city').id,first.id);
  assert.ok(!g.contract('deliver',first.id,town,10));
  assert.ok(!g.contract('deliver',first.id,city,20));
  assert.ok(!g.contract('deliver',first.id,{...city,walking:false},10));
  assert.ok(g.contract('deliver',first.id,city,10));
  assert.equal(g.state.bag.pear,0);
  assert.equal(g.state.coins,112+first.pay);
  assert.equal(restored.e.order('city').pay,first.pay);
  assert.equal(restored.e.order('city').item,first.item);
  assert.ok(restored.e.order('city').done);
  assert.equal(restored.e.rank().slots,10);
  assert.ok(!g.contract('deliver',first.id,city,10));
  assert.ok(!g.contract('accept',first.id));
  assert.deepEqual(setup(storage).data,restored.data);
  const other=restored.e.order('town');
  assert.ok(g.contract('accept',other.id));
  assert.ok(g.contract('cancel',other.id));
  assert.equal(g.state.bag.tea,1);
  g.advance(period,22);
  assert.ok(!g.contract('accept',other.id));
  assert.equal(restored.e.order('city').extra,2);
  for(let i=0;i<6;i++) {
    const job=restored.e.order('city');
    assert.ok(g.contract('accept',job.id));
    assert.ok(!g.contract('deliver',job.id,city,10));
    g.state.bag[job.item]=job.units;
    assert.ok(g.contract('deliver',job.id,city,10));
    g.advance(period,22);
  }
  assert.equal(restored.e.order('city').extra,5);
  assert.equal(restored.e.rank().slots,16);
  assert.equal(restored.e.rank().level,4);
  assert.equal(restored.data.rep.town,1);
  assert.deepEqual(setup(storage).data,restored.data);
}
// With production, shop transactions and customer demand disabled, a relay
// must conserve its load across both directions and blocked depots.
{
  const {life,data}=setup();
  const relay=createRelay(null,data.stock,stockLimit);
  const events=relay.schedules(life.relays);
  function total() {
    const {stored,transit}=relay.totals();
    return stored+transit+Object.values(data.stock).flatMap(Object.values).reduce((n,q)=>n+q,0);
  }
  const initial=total();
  for(let lap=0;lap<30;lap++)for(const dir of [-1,1])for(const i of [0,1,2,3]) {
    for(const pickup of [false,true]) {
      const ev=events.find(ev=>ev.i===i && ev.dir===dir && ev.pickup===pickup);
      relay.move(ev);
      assert.equal(total(),initial);
      assert.equal(relay.move(ev),false);
    }
  }
  assert.ok(relay.data.last);
}
// Long-run determinism and upper/lower bounds. No visible actors required.
{
  const large=setup(),small=setup();
  large.game.advance(7201,10);
  for(let i=0;i<72010;i++)small.game.advance(.1,10);
  assert.deepEqual(large.data.stock,small.data.stock);
  assert.deepEqual(large.data.relay,small.data.relay);
  assert.equal(large.e.order('town').round,24);
  for(const n of Object.values(large.data.stock).flatMap(Object.values))assert.ok(n>=0&&n<=stockLimit);
}
console.log({stage:8,markets:2,products:goods.length,stockLimit,relayLegs:4,period,ranks:4,simulatedSeconds:7201});
