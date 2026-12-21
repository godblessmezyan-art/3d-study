import assert from 'node:assert/strict';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {createDailyLife} from '../apps/web/train/valley/daily.js';
import {surface} from '../apps/web/train/airspace.js';
import {createAdventure,goods,quests,capacity,carried,saveKey,objects,occupied} from '../apps/web/train/adventure/ledger.js';

const network=createNetwork(),[honey,pear,ruin]=quests;
let save=null;
const storage={getItem:k=>k===saveKey?save:null,setItem(k,v){assert.equal(k,saveKey);save=v;}};
const player=({x,z})=>({x,z,y:surface(x,z)+1.65,walking:true});
const town=player(pear.stages[0]),city=player(pear.stages[1]),board=player(honey.stages[0]);
assert.equal(new Set(objects.map(p=>p.id)).size,objects.length);
for(const q of quests)for(const g of q.stages)if(!g.moving) {
  assert.ok(!occupied(g.x,g.z,.23));
  assert.ok(network.route(honey.stages[0].anchor,g.anchor,false));
}
const chest=objects.find(o=>o.key==='chest');
assert.ok(!occupied(chest.x,chest.z,0,false) && occupied(chest.x,chest.z));
let game=createAdventure(network,storage);
assert.equal(game.state.coins,24);
assert.ok(!game.act('honey',0,{...board,walking:false},10));
assert.ok(!game.act('honey',0,{...board,y:80},10));
assert.ok(!game.act('honey',0,board,19));
assert.ok(game.act('honey',0,board,6));
assert.ok(!game.act('honey',0,board,6));
assert.ok(!game.act('honey',2,player(honey.stages[2]),11));
assert.ok(!game.act('ruin',1,player(ruin.stages[1]),11));
const daily=createDailyLife(network,game);
const pos=game.escort();
const active=daily.sample(22,80,pos.x,pos.z,30);
assert.equal(active.carts.length,1);
assert.equal(active.carts[0].cargo,'蜂蜜');
assert.equal(active.people.filter(p=>p.pushing).length,1);
assert.equal(daily.overview(10,120).carts.length,8);
assert.equal(daily.overview(22,120).carts[0].id,active.carts[0].id);
for(let i=0;i<160;i++)game.tick(.1,player(game.escort()));
const partial=game.state.metres;
assert.ok(partial>20 && partial<40);
game.tick(.1,town);
assert.equal(game.state.metres,partial);
assert.ok(game.escort().waiting);
game.flush();
game=createAdventure(network,storage);
assert.equal(game.state.metres,partial);
assert.equal(game.state.tracking,'honey');
let arrivals=0;
for(let i=0;i<1000;i++) {
  const c=game.escort();
  assert.ok(!occupied(c.x,c.z,.77));
  if(game.tick(.1,player(c)))arrivals++;
}
assert.equal(arrivals,1);
assert.equal(game.state.steps.honey,2);
const receiver=player(game.target(honey));
assert.ok(!game.act('honey',2,town,10));
assert.ok(!game.act('honey',2,receiver,18.5));
assert.ok(game.act('honey',2,receiver,10));
assert.ok(!game.act('honey',2,receiver,10));
assert.equal(game.state.coins,56);
assert.equal(game.escort(),null);
assert.ok(!game.trade('pear','buy',town,18.5));
assert.ok(!game.trade('pear','sell',town,10));
assert.ok(!game.trade('pear','buy',board,10));
assert.ok(!game.trade('pear','buy',{...town,walking:false},10));
assert.ok(!game.trade('pear','buy',city,7.99));
assert.ok(!game.trade('fake','sell',town,10));
assert.ok(!game.trade('pear','x',town,10));

for(const g of goods) {
  for(const prices of [g.city,g.town])assert.ok(prices[0]>prices[1] && prices[1]>0);
  const dest=g.from==='city'?'town':'city';
  assert.ok(g[g.from][0]<g[dest][1]);
}
// Buying a full pack now moves the market. Check each quote so the
// original cargo and reward test also catches incorrect settlement.
for(const cost of [4,4,4,4,5,5,5,6]) {
  const before=game.state.coins;
  assert.ok(game.trade('pear','buy',town,6.5));
  assert.equal(before-game.state.coins,cost);
}
assert.equal(carried(game.state),capacity);
assert.ok(!game.trade('pear','buy',town,10));
assert.ok(game.act('pear',0,town,10));
assert.ok(!game.act('pear',1,town,10));
game=createAdventure(network,storage);
assert.equal(game.state.bag.pear,capacity);
assert.equal(game.state.steps.pear,1);
for(const price of [8,7,6,5,5,5,5,5]) {
  const before=game.state.coins;
  assert.ok(game.trade('pear','sell',city,8));
  assert.equal(game.state.coins-before,price);
}
assert.ok(!game.trade('pear','sell',city,8));
assert.ok(game.act('pear',1,city,8));
assert.equal(game.state.coins,111);
assert.ok(game.act('ruin',0,player(ruin.stages[0]),22));
assert.ok(game.act('ruin',1,player(ruin.stages[1]),22));
assert.equal(game.state.coins,171);
const restored=createAdventure(network,storage);
assert.deepEqual(restored.state,game.state);
for(const q of quests) {
  assert.equal(restored.target(q),undefined);
  assert.ok(!restored.act(q.key,q.stages.length-1,player(q.stages.at(-1)),10));
}
assert.equal(restored.state.coins,171);

save='{';
const fallback=createAdventure(network,storage);
assert.equal(fallback.state.coins,24);
assert.ok(!fallback.trade('silk','buy',town,9));
assert.equal(carried(fallback.state),0);
save='{"version":1,"coins":-1,"bag":{"pear":7,"wine":4},"steps":{"ruin":22}}';
const clean=createAdventure(network,storage);
assert.equal(clean.state.coins,24);
assert.equal(carried(clean.state),0);
assert.equal(clean.state.steps.ruin,0);
const local=createAdventure(network,{getItem(){throw Error();},setItem(){throw Error();}});
assert.ok(local.act('pear',0,town,12));
assert.ok(local.sessionOnly);
console.log({stage:7,quests:quests.length,goods:goods.length,escortMetres:Math.round(game.length),
  seals:quests.filter(q=>!restored.target(q)).length,reload:true});
