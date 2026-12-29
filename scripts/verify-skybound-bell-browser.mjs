import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {bell,vista} from '../apps/web/train/bell/grade.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
  await mkdir('.shots/bell',{recursive:true});
  for(const device of ['desktop','touch','touch-js']){
    const mobile=device!=='desktop';
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1088,height:612},hasTouch:mobile,isMobile:mobile});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.setDefaultTimeout(90000);
    await localBookFixture(page,url);
    await page.addInitScript(device=>{
      localStorage.setItem('train2.cycle','0');
      localStorage.setItem('train2.quality',device==='desktop'?'high':'low');
      if(device==='touch-js')window.WebAssembly=undefined;
    },device);
    await page.goto(url+(device==='touch-js'?'?view=bell':''));
    await page.waitForFunction(()=>window.journey&&journey.world.stats().bell==='ready'&&journey.world.stats().ready);
    const result=await page.evaluate(async()=>{
      const {motion,train,world}=journey;
      // A successful download alone doesn't guarantee a populated LOD batch.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const visible={};
      world.coach.group.parent.traverseVisible(mesh=>{
        const key=/^bell-(gables|tudor|tavern|duomo|transept|spire|cart)-[012]$/.exec(mesh.name)?.[1];
        if(key)visible[key]=(visible[key]??0)+mesh.count;
      });
      return {p:motion.location(),fov:world.stats().fov,mode:motion.body.mode,
        landed:train.landed,port:train.x,blocked:world.blocked(motion.location().x,motion.location().z),visible};
    });
    console.log(device,result);
    for(const model of ['gables','tudor','tavern','duomo','transept','spire','cart'])
      assert.ok(result.visible[model]>0,`${device} missing ${model}`);
    assert.equal(result.mode,'field');
    assert.equal(result.port,bell.port.x);
    assert.ok(result.landed&&!result.blocked);
    assert.equal(result.fov,vista.fov);
    assert.ok(Math.hypot(result.p.x-vista.x,result.p.z-vista.z)<.01);
    assert.ok(Math.abs(result.p.yaw-vista.yaw)<.001);
    const stowed=()=>page.evaluate(()=>journey.train.stowed&&!journey.world.coach.group.visible&&
      !journey.motion.canBoard&&!journey.motion.body.mount&&!journey.life.canDrive());
    const click=s=>mobile?page.tap(s):page.click(s);
    assert.ok(await stowed());
    if(device!=='touch-js')await page.screenshot({path:'.shots/bell/start-'+device+'.jpg',quality:92});
    await click('#menu-open');
    assert.equal(await page.locator('#situational [data-action=return]').count(),0);
    await click('#travel-menu .dismiss');
    for(const key of mobile?['tap']:['3','z']){
      if(mobile)await click('#ride-toggle');
      else await page.keyboard.press(key);
      await page.waitForSelector('#pack[open] #ride-vehicle');
      assert.ok(await stowed());
      await click('#pack .dismiss');
    }
    await click('#pack-open');
    await click('#fleet-tab');
    await page.waitForSelector('#pack-summon');
    assert.ok(await stowed());
    if(device!=='touch-js')await page.screenshot({path:'.shots/bell/pack-'+device+'.jpg',quality:92});
    await click('#vehicle-bike');
    await click('#ride-vehicle');
    await page.waitForFunction(()=>journey.motion.body.mount==='bike'&&journey.train.stowed);
    await click('#ride-toggle');
    await page.waitForFunction(()=>!journey.motion.body.mount);
    if(!mobile){
      await page.keyboard.down('w');
      await page.waitForFunction(x=>journey.motion.location().x<x-1,vista.x);
      await page.keyboard.up('w');
    }
    await click('#pack-open');
    await click('#fleet-tab');
    await click('#pack-summon');
    await page.waitForFunction(()=>journey.motion.canBoard && journey.world.coach.group.visible);
    if(mobile)await click('#context-action[data-action=board]');
    else await page.keyboard.press('e');
    await page.waitForFunction(()=>journey.motion.body.mode==='walk' && !journey.motion.transitioning);
    if(!mobile){
      await page.keyboard.press('m');
      await page.locator('#bell-view').click();
      await page.waitForFunction(x=>journey.motion.onFoot && Math.abs(journey.motion.location().x-x)<.01,vista.x);
      assert.ok(await page.evaluate(()=>!journey.train.stowed && journey.world.coach.group.visible));
    }
    console.log(device,'Backpack summon, stow, boarding OK');
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();}
