import assert from 'node:assert/strict';
import {runWalk} from './skybound-walk-fixture.mjs';
import {createNetwork} from '../apps/web/train/valley/network.js';

const net=createNetwork(),road=k=>net.roads.find(r=>r.key===k).points;
await runWalk('.shots/encounters',async ({page,shot,walk,land,board,click,key,action,face,fromTrain,state})=>{
  const clock=async hour=>{
    await page.evaluate(hour=>{
      const h=document.querySelector('#hour');h.value=hour;
      h.dispatchEvent(new Event('input'));
    },hour);
    await page.waitForFunction(h=>journey.world.creatures.commerce().hour===h,hour);
  };
  const select=kind=>click('[data-event="'+kind+'"]');
  const choose=id=>click('[data-choice="'+id+'"]');
  async function use(kind,id) {
    await action('encounter');
    await key('e');
    await page.waitForSelector('[data-event="'+kind+'"][aria-pressed=true]');
    if(id)await choose(id);
    if(id)assert.equal(await page.isVisible('#adventure'),kind==='stars');
  }
  async function look(x,z,pitch,name) {
    const p=await page.evaluate(()=>journey.motion.location());
    await face({lot:{angle:0}},Math.atan2(p.x-x,p.z-z),pitch);
    await key('h');await shot(name);await key('h');
  }
  async function travel(kind) {
    await key('b');
    await click('#events-tab');await select(kind);
    await land('#event-visit');
  }
  await click('#events-tab');
  await shot('journal');
  await page.setViewportSize({width:390,height:844});
  await shot('mobile');
  assert.ok(await page.evaluate(()=>document.querySelector('#adventure').scrollWidth<=document.querySelector('#adventure').clientWidth));
  await page.setViewportSize({width:1280,height:800});
  await land('#event-visit');
  const station=road('stationPath')[1],yard=road('postYard')[0];
  await walk(fromTrain('stationPath',station));
  await look(245.9,304,-.19,'traveler');
  await use('help','help');
  await page.waitForFunction(()=>journey.world.creatures.local.people.some(v=>v.line?.includes('就在这里等你')));
  await walk([...net.route(station,yard,false).waypoints,[224,303.3]]);
  await look(224,301.4,-.52,'parcel');
  await use('help','help');
  await walk([yard,...net.route(yard,station,false).waypoints]);
  await use('help','help');
  assert.equal((await state()).coins,36);
  console.log('Returned the parcel');
  await walk(net.route(station,road('market')[1],false).waypoints);
  await look(290,367.4,-.15,'wagon');
  await use('wagon');
  assert.ok(await page.isDisabled('[data-choice="share"]'));
  await choose('repair');
  await look(290,367.4,-.15,'repaired');
  await walk([[318,364]]);
  await look(318,360.6,-.08,'market');
  await use('fair','buy');
  assert.equal((await state()).bag.tea,1);
  await board();
  await clock(21);
  await travel('stars');
  await walk([...road('templePath'),[710,-205]]);
  await look(706.8,-205,-.04,'stars');
  await use('stars','太阳');
  assert.match(await page.textContent('#ledger-message'),/偏移/);
  await choose('新月');await choose('晨星');await choose('太阳');
  await look(706.8,-205,-.04,'awakened');
  await board();
  console.log('Repaired a wagon, traded at the fair and aligned the stars');
  await travel('festival');
  await walk(fromTrain('cityPath',road('cityWalk')[2]));
  await look(1826,22,.18,'gate');
  await walk([[1826,22],[1824,22]]);
  await use('festival','light');
  await walk([[1828,22]]);
  await use('festival','light');
  await walk([[1826,22],[1826,33]]);
  await look(1826,22,.28,'festival');
  const result=await page.evaluate(()=>{
    const {events,economy,state}=journey.world.adventure;
    return {rep:economy.data.rep,done:events.list().filter(e=>e.done).length,coins:state.coins};
  });
  assert.deepEqual(result,{rep:{town:1,city:1},done:5,coins:67});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  assert.equal((await state()).coins,67);
  assert.ok(await page.evaluate(()=>journey.world.adventure.events.list().every(e=>e.done)));
  console.log('Festival and reload',result);
  // Advance the foreground clock through two rotations, then actually
  // approach the new stops from their stations with collisions enabled.
  await clock(9);
  for(const [start,lane,i,z,name,item] of [
    ['stationPath','wheatLane',3,271.4,'village-fair','silk'],
    ['cityPath','grandWay',4,-4,'city-fair','pear'],
  ]) {
    await page.evaluate(()=>journey.world.adventure.advance(600,1));
    await travel('fair');
    const anchor=road(lane)[i];
    await walk(fromTrain(start,anchor));
    await look(anchor[0],z,-.06,name);
    await use('fair');
    await click('#event-visit');
    await page.waitForFunction(()=>document.querySelector('#errand-guide').textContent.includes('附近奇遇'));
    await click('#errand-guide');
    await choose('buy');
    assert.equal((await state()).bag[item],1);
    await board();
  }
  console.log('Visited the village and city stops and discovered both via the nearby prompt');
});
