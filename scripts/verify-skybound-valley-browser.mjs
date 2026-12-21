// Start pnpm dev, then set SKYBOUND_URL to the local Vite train entry.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {clearing,terminals} from '../apps/web/train/valley/plan.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const dir='.shots/valley/play';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','1');
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  await page.keyboard.press('m');
  await page.click('#valley-view');
  await page.waitForFunction(()=>journey.world.stats().mere==='ready' && !journey.world.stats().pending &&
    journey.motion.body.mode==='view');
  await page.screenshot({path:dir+'/overlook.jpg',quality:94});
  await page.keyboard.press('F3');
  await page.click('[data-debug-mode="network"]');
  await page.waitForSelector('[data-debug-readout]:has-text("陆路全线连通")');
  await page.screenshot({path:dir+'/network.jpg',quality:94});
  await page.keyboard.press('F3');
  await page.keyboard.press('l');
  await page.waitForFunction(()=>journey.train.landed);
  const site=await page.evaluate(()=>({x:journey.train.x,z:journey.train.z}));
  console.log('Landing',site);
  assert.ok(Math.hypot(site.x-clearing.x,site.z-clearing.z)<2);
  await page.click('[data-action="door"]');
  await page.click('[data-action="exit"]');
  await page.waitForFunction(()=>journey.motion.body.mode==='field'&&!journey.motion.transitioning);
  const hits=await page.evaluate(()=>{
    const {world}=journey, blocked=[];
    for(const {points,kind,key} of world.stageTwo.roads) {
      if(kind==='ferry') continue;
      for(let i=1;i<points.length;i++) {
        const [x,z]=points[i-1],[a,b]=points[i],n=Math.ceil(Math.hypot(a-x,b-z)*2);
        for(let j=0;j<=n;j++) {
          const u=x+(a-x)*j/n,v=z+(b-z)*j/n;
          if(world.blocked(u,v)) {blocked.push([key,u,v]);break;}
        }
      }
    }
    return blocked;
  });
  console.log('Obstructions',hits);
  // Walk from the train steps through the market with normal collision checks.
  // Advance the walker clock directly so the test need not wait for every frame.
  await page.evaluate(()=>{
    const {motion,train,world,pose}=journey;
    const line=key=>world.stageTwo.roads.find(r=>r.key===key).points;
    const station=line('stationPath');
    const points=[...station,...line('west').slice(line('west').indexOf(station.at(-1))+1),
      ...line('market'),...line('quay'),...line('townPier')];
    motion.keys.add('KeyW');
    for(const [x,z] of points) {
      for(let ticks=0;;ticks++) {
        const p=motion.location(),dx=x-p.x,dz=z-p.z;
        if(Math.hypot(dx,dz)<.12) break;
        if(ticks>280) throw Error('Blocked at '+p.x+','+p.z+' approaching '+x+','+z);
        motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
        motion.update(.04,pose,false);
      }
    }
    motion.clear();
  });
  await page.waitForSelector('[data-action="ferry"]');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>journey.motion.crossing);
  await page.keyboard.press('e');
  await page.waitForFunction(()=>journey.motion.crossing && journey.motion.location().x>430);
  await page.screenshot({path:dir+'/crossing.jpg',quality:94});
  for(const idx of [1,0]) {
    if(!idx) await page.click('[data-action="ferry"]');
    await page.waitForFunction(x=>journey.motion.atPier && Math.abs(journey.motion.location().x-x)<.01,terminals[idx][0]);
    console.log('Arrived at dock',idx);
  }
  assert.deepEqual(hits,[]);
  assert.deepEqual(errors,[]);
} finally {
  if(errors.length) console.error(errors);
  await browser.close();
}
