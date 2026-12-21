// Local Vite only. Move the test observer between counters, let the
// ordinary clock and caravan renderer run, and use real transaction buttons.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {saveKey} from '../apps/web/train/adventure/ledger.js';
import {counters} from '../apps/web/train/valley/daily.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const dir='.shots/guild';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
const page=await browser.newPage({viewport:{width:1280,height:800}});
page.setDefaultTimeout(40000);
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const click=s=>page.click(s),key=k=>page.keyboard.press(k);
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:94});
const data=()=>page.evaluate(()=>{const a=journey.world.adventure;return {state:a.state,e:a.economy.data};});
const act=(owner,verb)=>click('[data-owner="'+owner+'"] [data-do="'+verb+'"]');
async function visit(index,hour=10) {
  await page.evaluate(({c,hour})=>{
    const {train,motion,drive,go}=journey;
    if(motion.body.mode!=='field') {
      drive.stop();
      Object.assign(train,{x:258,z:298,y:17.85,yaw:0,landed:true,speed:0});
      go('field');
      motion.go('field',true);
    }
    Object.assign(motion.body,{x:c.front[0]-train.x,z:c.front[1]-train.z,yaw:c.yaw-Math.PI,pitch:-.08});
    const slider=document.querySelector('#hour');
    slider.value=String(hour);
    slider.dispatchEvent(new Event('input'));
  },{c:counters[index],hour});
  await page.waitForFunction(hour=>{
    const w=journey.world;
    return w.creatures.commerce().hour===hour && w.stats().ready && !w.stats().pending;
  },hour);
}
try {
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,url);
  await page.addInitScript(k=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality','high');
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({
      version:1,steps:{honey:3,pear:0,ruin:2},coins:76,bag:{silk:1},tracking:null
    }));
  },saveKey);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  await key('b');
  await click('#guild-tab');
  await page.waitForFunction(()=>[...document.querySelectorAll('.guild-place img')].every(img=>img.naturalWidth));
  const start=await data();
  assert.equal(start.e.rep.town,1);
  assert.equal(start.state.coins,76);
  await shot('hall');
  await act('city','accept');
  await shot('accepted');
  await key('b');
  await visit(1);
  await page.waitForSelector('#errand-guide:has-text("采购")');
  await key('b');
  await act('city','shop');
  await click('#buy-pear');
  await click('#buy-pear');
  assert.equal((await data()).state.bag.pear,2);
  await shot('market');
  await key('b');
  await page.waitForSelector('#errand-guide:has-text("交付")');
  await page.reload();
  await page.waitForSelector('#train.rendered');
  const pinned=await data();
  assert.equal(pinned.state.coins,68);
  assert.equal(pinned.state.bag.silk,1);
  assert.equal(pinned.e.active.owner,'city');
  await visit(7,21);
  await key('b');
  assert.ok(await page.locator('[data-owner="city"] button:last-child').isDisabled());
  await key('b');
  await visit(7);
  await key('b');
  await page.setViewportSize({width:390,height:844});
  await shot('mobile');
  await act('city','deliver');
  const finish=await data();
  assert.equal(finish.state.bag.pear,0);
  assert.equal(finish.state.coins,96);
  assert.equal(finish.e.rep.city,3);
  assert.equal(finish.e.active,null);
  await shot('promoted');
  assert.ok((await page.textContent('.rank')).includes('10 格'));
  assert.equal(await page.locator('[data-do="deliver"]').count(),0);
  assert.ok(await page.evaluate(()=>{const el=document.querySelector('#adventure');return el.scrollWidth<=el.clientWidth;}));
  // Cross a whole order period without changing the local sun or reloading.
  await page.evaluate(()=>journey.world.adventure.advance(301,10));
  // A delivered card is still on screen until the ledger refreshes. Only
  // use the newly enabled offer, never an earlier disabled button.
  await page.waitForSelector('[data-owner="city"] [data-do="accept"]:enabled');
  await act('town','accept');
  assert.equal((await data()).e.active.owner,'town');
  await act('town','cancel');
  await shot('next');
  assert.equal((await data()).e.active,null);
  assert.ok((await data()).e.latest);
  assert.ok((await data()).e.relay.last);
  await click('#bag-tab');
  await shot('prices');
  assert.ok(await page.evaluate(()=>{const el=document.querySelector('#adventure');return el.scrollWidth<=el.clientWidth;}));
  await page.reload();
  await page.waitForSelector('#train.rendered');
  const saved=await data();
  assert.equal(saved.state.coins,96);
  assert.equal(saved.e.rep.city,3);
  assert.equal(saved.e.filled.city,0);
  assert.deepEqual(errors,[]);
  console.log('Migration, purchase, order, closure, reward, rotation, cancellation and mobile layout passed.');
} catch(e) {
  await shot('failure');
  console.error(await page.locator('#adventure').innerText({timeout:1000}).catch(()=>errors));
  throw e;
} finally {await browser.close();}
