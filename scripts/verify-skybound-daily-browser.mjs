// Use the local Vite entry. Only reposition the observer and set the clock.
// Interactions use the game's actual nearby target, key bindings and HUD.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {localBookFixture} from './skybound-fixture.mjs';
import {counters} from '../apps/web/train/valley/daily.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality','high');
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  await page.evaluate(()=>{
    const {go,train,drive,motion}=journey;
    drive.stop();
    Object.assign(train,{x:258,z:298,y:17.85,yaw:0,landed:true,speed:0});
    go('field');
    motion.go('field',true);
  });
  async function visit({front,yaw},hour) {
    await page.evaluate(({front:[x,z],yaw,hour})=>{
      const {motion,train}=journey;
      Object.assign(motion.body,{x:x-train.x,z:z-train.z,yaw:yaw-Math.PI,pitch:-.08});
      const clock=document.querySelector('#hour');
      clock.value=String(hour);
      clock.dispatchEvent(new Event('input'));
    },{front,yaw,hour});
    await page.waitForFunction(hour=>journey.world.creatures.commerce().hour===hour,hour);
  }
  for(const owner of ['town','city']) {
    const stalls=counters.filter(c=>c.owner===owner);
    for(const c of stalls) {
      await visit(c,10);
      await page.waitForFunction(({id,owner})=>{
        const {world,motion}=journey,stats=world.stats();
        return stats.ready && !stats.pending && (owner==='town'||stats.marches==='ready') &&
          world.creatures.near(motion.location())?.id===id;
      },c);
      await page.waitForSelector('[data-action="talk"]');
      await page.keyboard.press('e');
      assert.equal(await page.textContent('#tip'),c.line);
    }
    await visit(stalls[0],21);
    await page.waitForSelector('[data-action="hours"]');
    if(owner==='town')await page.keyboard.press('e');
    else await page.click('[data-action="hours"]');
    const notice=await page.textContent('#tip');
    assert.ok(notice.includes('已收市'));
    assert.ok(notice.includes(owner==='town'?'06:30 至 18:30':'08:00 至 20:00'));
    assert.ok(await page.evaluate(()=>journey.world.creatures.local.people.some(p=>p.lantern)));
    console.log(owner,stalls.length,notice);
  }
  await page.keyboard.press('F3');
  await page.click('[data-debug-mode="network"]');
  await page.waitForSelector('[data-debug-readout]:has-text("0 支商队")');
  await visit(counters.at(-1),7);
  await page.waitForSelector('[data-debug-readout]:has-text("8 支商队")');
  const report=await page.innerText('[data-debug-readout]');
  assert.ok(report.includes('翡翠溪河市 营业中') && report.includes('曦门城 休市'));
  await page.keyboard.press('F3');
  await visit(counters.at(-1),8);
  await page.waitForSelector('[data-action="talk"]');
  await page.click('[data-action="talk"]');
  assert.equal(await page.textContent('#tip'),counters.at(-1).line);
  assert.deepEqual(errors,[]);
  console.log('All vendors, both signs, patrols, route map and reopening passed.');
} finally {
  await browser.close();
}
