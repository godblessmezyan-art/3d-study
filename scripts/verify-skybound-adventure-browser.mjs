import {leaveTrain,menuTool} from './skybound-controls.mjs';
// Follow the same routes and use the same controls as the player. For long
// walks, run the ordinary movement and escort clocks at fixed time steps.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {quests,saveKey} from '../apps/web/train/adventure/ledger.js';
import {createNetwork} from '../apps/web/train/valley/network.js';

const net=createNetwork(),[honey,pear,ruin]=quests;
const road=k=>net.roads.find(r=>r.key===k).points;
const fromTrain=(k,to)=>{
  const start=road(k)[0];
  return [start,...net.route(start,to,false).waypoints];
};
const at=g=>[g.x,g.z];
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const dir='.shots/adventure/play';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
const page=await browser.newPage({viewport:{width:1280,height:800}});
const errors=[];
page.setDefaultTimeout(35000);
page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const click=sel=>page.click(sel),key=k=>page.keyboard.press(k);
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:91});
const state=()=>page.evaluate(()=>journey.world.adventure.state);
const close=()=>click('#adventure .dismiss');
async function land() {
  await click('#quest-visit');
  await page.waitForFunction(()=>journey.motion.body.mode==='view' && !journey.world.stats().pending &&
    !Object.values(journey.world.stats()).includes('loading'));
  await key('l');
  await page.evaluate(()=>{
    const {train,drive}=journey;
    for(let i=0;i<650 && !train.landed;i++)drive.update(.04);
    if(!train.landed)throw Error('Landing failed');
  });
  await leaveTrain(page);
  await page.waitForFunction(()=>journey.motion.body.mode==='field'&&!journey.motion.transitioning);
  await page.waitForSelector('#errand-guide:not([hidden])');
}
async function board() {
  await menuTool(page,'[data-action=return]');
  await click('[data-action="board"]');
  await page.waitForFunction(()=>journey.motion.body.mode!=='field');
}
async function walk(points) {
  await page.evaluate(points=>{
    const {train,motion,pose}=journey;
    motion.keys.add('KeyW');
    for(const [x,z] of points) {
      for(let i=0;;i++) {
        const p=motion.location(),dx=x-p.x,dz=z-p.z;
        if(Math.hypot(dx,dz)<.13)break;
        if(i>380)throw Error('Blocked at '+p.x+','+p.z+' towards '+x+','+z);
        motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
        motion.update(.04,pose,false);
      }
    }
    motion.clear();
  },points);
}
try {
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality','high');
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  await key('m');
  await click('#adventure-open');
  await page.waitForFunction(()=>document.querySelector('.quest-image img').naturalWidth>0);
  await shot('book');
  await page.setViewportSize({width:390,height:844});
  await shot('portrait');
  await page.setViewportSize({width:1280,height:800});
  await land();
  await page.waitForSelector('#errand-guide span');
  await shot('guide');
  await walk([...fromTrain('stationPath',road('postYard')[1]),at(honey.stages[0])]);
  await page.waitForSelector('[data-action="errand"]');
  await key('e');
  await click('#quest-act');
  assert.equal((await state()).steps.honey,1);
  await walk([road('postYard')[1],road('postYard')[0]]);
  await page.waitForFunction(()=>journey.world.adventure.state.metres>.35);
  await page.evaluate(()=>{
    const {motion,train}=journey;
    motion.body.yaw=-Math.PI*.75-train.yaw;
    motion.body.pitch=-.12;
  });
  await page.waitForFunction(()=>journey.world.adventure.state.metres>3.3);
  await shot('escort');
  await page.evaluate(()=>{
    const {world,motion,train,pose}=journey,task=world.adventure;
    for(let i=0;i<2500 && task.state.steps.honey===1;i++) {
      const c=task.escort(),p=motion.location(),dx=c.x-p.x,dz=c.z-p.z;
      motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
      if(Math.hypot(dx,dz)>4.6)motion.keys.add('KeyW');
      else motion.keys.delete('KeyW');
      motion.update(.04,pose,false);
      task.tick(.04,motion.location());
    }
    motion.clear();
    if(task.state.steps.honey!==2)throw Error('Lost the cart '+task.state.metres);
  });
  await walk([[336,364],[341,364],at(honey.stages[2])]);
  await menuTool(page,'[data-action=errand]');
  await click('#quest-act');
  assert.equal((await state()).coins,56);
  console.log('Escort delivered');
  await walk([[341,364],[331,364],at(pear.stages[0])]);
  await key('b');
  await click('#quest-shop');
  await click('#buy-pear');
  await shot('market');
  await click('#jobs-tab');
  await click('#quest-act');
  assert.equal((await state()).steps.pear,1);
  await board();
  await page.reload();
  await page.waitForSelector('#train.rendered');
  assert.equal((await state()).bag.pear,1);
  assert.equal((await state()).tracking,'pear');
  await key('b');
  await land();
  await walk([...fromTrain('cityPath',pear.stages[1].anchor),[1816,-8],at(pear.stages[1])]);
  await key('b');
  await click('#quest-shop');
  await click('#sell-pear');
  assert.equal((await state()).coins,60);
  await click('#jobs-tab');
  await click('#quest-act');
  assert.equal((await state()).coins,106);
  console.log('Cargo and intercity trade delivered');
  await board();
  await key('b');
  await click('[data-quest="ruin"]');
  await land();
  await walk([...road('templePath'),[710,-210],at(ruin.stages[0])]);
  await click('[data-action="relic"]');
  await click('#quest-act');
  await walk([[710,-210],[710,-223],[710,-225.7],[708.07,-225.7]]);
  await page.evaluate(()=>Object.assign(journey.motion.body,{yaw:-journey.train.yaw,pitch:-.46}));
  await page.waitForSelector('[data-action="relic"]');
  await page.waitForFunction(()=>document.querySelector('#errand-guide').textContent.includes('打开宝匣'));
  assert.ok(await page.evaluate(()=>{
    const tip=document.querySelector('#tip'),guide=document.querySelector('#errand-guide');
    return !tip.textContent || tip.getBoundingClientRect().top>=guide.getBoundingClientRect().bottom;
  }));
  await shot('found');
  await key('e');
  await click('#quest-act');
  await page.waitForTimeout(800);
  await shot('opened');
  const done=await state();
  assert.equal(done.coins,166);
  assert.deepEqual(done.steps,{honey:3,pear:2,ruin:2});
  assert.equal(done.bag.pear,0);
  assert.ok(await page.evaluate(k=>!!localStorage.getItem(k),saveKey));
  await page.reload();
  await page.waitForSelector('#train.rendered');
  assert.deepEqual(await state(),done);
  await key('b');
  await click('[data-quest="ruin"]');
  assert.equal(await page.locator('#quest-act').count(),0);
  await click('#bag-tab');
  await page.setViewportSize({width:375,height:740});
  await shot('collection');
  assert.ok(await page.evaluate(()=>{const el=document.querySelector('#adventure');return el.scrollWidth<=el.clientWidth;}));
  await close();
  assert.deepEqual(errors,[]);
  console.log('Treasure, all three seals, currency, mobile layout and reload passed.');
} catch(error) {
  await shot('failure');
  console.log(await page.evaluate(()=>({tip:document.querySelector('#tip').textContent,
    guide:document.querySelector('#errand-guide').textContent,actions:document.querySelector('#tour').textContent,
    task:window.journey?.world.adventure.state,player:window.journey?.motion.location()})));
  throw error;
} finally {await browser.close();}
