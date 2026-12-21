// Vite-only browser regression. Use the real camera and walk from every set
// of coach steps with the game's collision solver, advancing its normal clock.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {landmarks} from '../apps/web/train/saints/plan.js';
import {landmarks as east,settlements} from '../apps/web/train/marches/plan.js';
import {stableEntityId,chunkOf,WORLD_CONFIG} from '../apps/web/train/world-config.js';
import {district} from '../apps/web/train/valley/plan.js';
const places=[...landmarks,...east,...settlements];

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const dir='.shots/marches/play';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1240,height:810}});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality','high');
  });
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:94});
  async function openJournal() {
    await page.keyboard.press('m');
    await page.click('#saints-open');
    await page.waitForSelector('#saints[open]');
  }
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  for(const [i,p] of places.entries()) {
    await openJournal();
    const chapter=i<6?0:i<12?1:2;
    await page.locator('#saints-sections button').nth(chapter).click();
    await page.click('[data-landmark="'+p.key+'"]');
    if(i%6===0) {
      await page.waitForFunction(()=>[...document.querySelectorAll('#saints img')].every(im=>im.naturalWidth>0));
      await shot('journal'+chapter);
    }
    await page.click('#saints-go');
    const pack=chapter===0?'saints':['lotus','skybridge'].includes(p.key)?'crossings':'marches';
    await page.waitForFunction(pack=>journey.world.stats()[pack]==='ready' &&
      !journey.world.stats().pending && journey.motion.body.mode==='view',pack);
    await page.waitForTimeout(350);
    await shot(p.key);
    if(i===0 || p.key==='city') {
      await page.keyboard.press('F3');
      await page.click('[data-debug-mode="network"]');
      await page.waitForSelector('[data-debug-readout]:has-text("陆路全线连通")');
      await shot('network'+chapter);
      const canvas=page.locator('#world-debug canvas');
      const before=await canvas.evaluate(el=>el.toDataURL());
      await canvas.click();
      assert.notEqual(await canvas.evaluate(el=>el.toDataURL()),before);
      await page.keyboard.press('F3');
    }
    await page.keyboard.press('l');
    const landing=await page.evaluate(()=>{
      const {drive,train}=journey;
      for(let j=0;j<650 && !train.landed;j++) drive.update(.04);
      return {landed:train.landed,x:train.x,z:train.z};
    });
    console.log('Stop',p.key,landing);
    assert.ok(landing.landed && Math.hypot(landing.x-p.stop.x,landing.z-p.stop.z)<.1);
    await page.click('[data-action="door"]');
    await page.click('[data-action="exit"]');
    await page.waitForFunction(()=>journey.motion.body.mode==='field'&&!journey.motion.transitioning);
    await openJournal();
    await page.click('#saints-go');
    await page.waitForSelector('#trail-guide:not([hidden])');
    await page.evaluate(({key,entrance})=>{
      const {motion,world,train,pose}=journey;
      const line=suffix=>world.stageTwo.roads.find(r=>r.key===key+suffix).points;
      const start=line('Path')[0];
      const points=[start,...world.stageTwo.route(start,entrance,false).waypoints];
      // Use the game's ordinary walking physics over both long itineraries.
      if(key==='abbey'||key==='fort') {
        const net=world.stageTwo,here=points.at(-1);
        const there=net.landmarks.find(p=>p.key===(key==='abbey'?'memorial':'abbey')).entrance;
        points.push(...net.route(here,there,false).waypoints,...net.route(there,here,false).waypoints);
      }
      if(key==='city'||key==='mount') {
        const net=world.stageTwo;
        const there=key==='mount'?lineTarget('upperRamp'):net.landmarks.find(p=>p.key==='port').entrance;
        function lineTarget(k) {return net.roads.find(r=>r.key===k).points[0];}
        points.push(...net.route(entrance,there,false).waypoints,...net.route(there,entrance,false).waypoints);
      }
      motion.keys.add('KeyW');
      for(const [x,z] of points) {
        const from=motion.location();
        const limit=Math.ceil(Math.hypot(x-from.x,z-from.z)/(3.95*.04))+80;
        for(let ticks=0;;ticks++) {
          const pos=motion.location(),dx=x-pos.x,dz=z-pos.z;
          if(Math.hypot(dx,dz)<.12) break;
          if(ticks>limit) throw Error(key+' blocked '+pos.x+','+pos.z+' to '+x+','+z);
          motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
          motion.update(.04,pose,false);
        }
      }
      motion.clear();
    },{key:p.key,entrance:p.entrance});
    await page.waitForSelector('#trail-guide[hidden]',{state:'attached'});
    await page.waitForFunction(n=>document.querySelector('#saints-count').textContent.includes(n+' / 14'),i+1);
    await page.click('[data-action="return"]');
    await page.click('[data-action="board"]');
    await page.waitForFunction(()=>journey.motion.body.mode!=='field');
  }
  await page.reload();
  await page.waitForSelector('#train.rendered');
  await page.setViewportSize({width:390,height:844});
  await openJournal();
  for(const i of [0,1,2]) {
    await page.locator('#saints-sections button').nth(i).click();
    assert.equal(await page.locator('.discovered').count(),i===2?2:6);
    await shot('mobile'+i);
  }
  await page.click('#saints-back');
  await page.waitForSelector('#route[open]');
  await page.click('#saints-open');
  await page.click('#saints-go');
  await page.waitForFunction(()=>journey.world.stats().marches==='ready' && !journey.world.stats().pending &&
    journey.motion.body.mode==='view');
  await page.waitForTimeout(800);
  await shot('portrait');
  const legacy=landmarks.map(p=>stableEntityId({regionId:district,chunkId:chunkOf(p.x,p.z).id,entityType:'landmark',
    localOrdinal:p.key,config:{...WORLD_CONFIG,generatorVersion:6}}));
  await page.evaluate(ids=>{
    localStorage.removeItem('skybound.saints.73a4b15e-7');
    localStorage.setItem('skybound.saints.73a4b15e-6',JSON.stringify(ids));
  },legacy);
  await page.reload();
  await page.waitForSelector('#train.rendered');
  await openJournal();
  assert.equal(await page.locator('.discovered').count(),6);
  assert.deepEqual(errors,[]);
  console.log('All 14 approaches, journal reload and v6 migration passed.');
} finally {
  if(errors.length) console.error(errors);
  await browser.close();
}
