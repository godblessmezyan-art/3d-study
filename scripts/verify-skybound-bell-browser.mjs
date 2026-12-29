import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {localBookFixture} from './skybound-fixture.mjs';
import {bell,vista} from '../apps/web/train/bell/grade.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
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
    await page.goto(url+(mobile?'?view=bell':''));
    await page.waitForFunction(()=>window.journey&&journey.world.stats().ready);
    if(!mobile){
      await page.keyboard.press('m');
      await page.locator('#bell-view').click();
    }
    await page.waitForFunction(()=>journey.world.stats().bell==='ready'&&journey.world.stats().ready);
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
    if(!mobile){
      await page.keyboard.down('w');
      await page.waitForFunction(x=>journey.motion.location().x<x-1,vista.x);
      await page.keyboard.up('w');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();}
