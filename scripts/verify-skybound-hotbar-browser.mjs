import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {summonAndBoard} from './skybound-controls.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu','--enable-unsafe-swiftshader']});
await mkdir('.shots',{recursive:true});
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:720},hasTouch:touch,isMobile:touch});
    const errors=[];
    page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message);});
    page.setDefaultTimeout(18000);
    const click=q=>touch?page.tap(q):page.click(q);
    const slot=n=>touch?click('#hotbar [data-slot="'+n+'"]'):page.keyboard.press(String(n));
    const wait=(f,a)=>page.waitForFunction(f,a);
    const current=n=>wait(n=>document.querySelector('#hotbar [aria-pressed=true]')?.dataset.slot===String(n),n);
    const shot=async name=>{
      await page.waitForTimeout(450);
      await page.screenshot({path:'.shots/hotbar-'+(touch?'mobile-':'')+name+'.jpg',quality:92});
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#hotbar button')].every(b=>{
        const r=b.getBoundingClientRect();
        return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })));
    };
    try{
      await localBookFixture(page,url);
      await page.addInitScript(()=>{
        localStorage.setItem('train2.quality','low');
        localStorage.setItem('train2.motion','0');
      });
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#hotbar:not([hidden])');
      await summonAndBoard(page,touch);
      await page.keyboard.press('Shift+1');
      await wait(()=>journey.motion.body.mode==='seat'&&!journey.motion.transitioning);
      assert.equal(await page.locator('#hotbar button').count(),5);
      await current(1);
      await shot('empty');
      // Desk reading keeps the original page-turn and never lifts a prop.
      assert.equal(await page.locator('#slot-book span').textContent(),'阅读');
      await slot(5);
      await page.waitForSelector('.tr-reader.tr-reading:not([hidden])');
      assert.ok(await page.evaluate(()=>journey.motion.body.mode==='seat'&&!journey.motion.body.holdingBook&&journey.pose.page>.9));
      await click('.tr-reader [data-leave]:visible');
      await wait(()=>!document.getElementById('train').inert&&!journey.pose.page);
      await click('#tour [data-action=walk]');
      await wait(()=>journey.motion.body.mode==='walk'&&!journey.motion.transitioning);
      await slot(5);
      await current(5);
      await wait(()=>journey.motion.body.holdingBook&&!document.querySelector('#train').inert);
      await shot('book');
      if(touch)await page.touchscreen.tap(195,520);
      else await page.mouse.click(640,460);
      await page.waitForSelector('.tr-reader.tr-reading:not([hidden])');
      await page.keyboard.press('2');
      assert.ok(!await page.isVisible('#hotbar'));
      await click('.tr-reader [data-leave]:visible');
      await wait(()=>journey.motion.body.holdingBook);
      await page.keyboard.press('Shift+1');
      await wait(()=>journey.motion.body.mode==='seat'&&!journey.motion.transitioning&&!journey.motion.body.holdingBook);
      await current(1);
      await shot('desk');
      await slot(4);
      await click('#item-lantern');
      await click('#pin-item');
      await click('#item-staff');
      assert.equal(await page.locator('#pin-item').count(),0);
      await click('#use-item');
      await click('#pack .dismiss');
      await current(1);
      await slot(4);
      await current(4);
      await wait(()=>journey.world.adventure.inventory.data.lantern);
      await shot('lantern');
      await slot(4);
      await current(1);
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForSelector('#hotbar:not([hidden])');
      await summonAndBoard(page,touch);
      await current(1);
      assert.equal(await page.locator('#slot-custom span').textContent(),'提灯');
      await slot(2);
      await current(2);
      await wait(()=>journey.world.battle.stats().weapon==='GEO-staff'&&!document.querySelector('#duel-attack').disabled);
      await shot('weapon');
      await page.keyboard.press('6');
      assert.equal(await page.locator('[data-weapon]').count(),0);
      await click('#duel-pack');
      await click('#item-dual');
      await click('#use-item');
      await click('#pack .dismiss');
      await wait(()=>journey.world.battle.stats().weapon==='GEO-dual');
      await slot(5);
      await wait(()=>journey.motion.body.holdingBook&&!journey.combat.armed);
      await slot(1);
      await current(1);
      await slot(3);
      await page.waitForSelector('#pack-body.fleet');
      await click('#vehicle-mech');
      await click('#ride-vehicle');
      await click('#pack .dismiss');
      await page.evaluate(()=>{
        journey.go('field');
        journey.motion.restore({x:160,z:44,yaw:0,pitch:-.12});
      });
      await wait(()=>journey.motion.onFoot);
      await slot(2);
      await wait(()=>journey.combat.visible);
      await slot(3);
      await page.waitForSelector('#pack[open] #ride-vehicle');
      assert.equal(await page.evaluate(()=>journey.motion.body.mount),null);
      await click('#ride-vehicle');
      await wait(()=>journey.motion.body.mount==='mech'&&!journey.combat.armed);
      await current(3);
      await shot('vehicle');
      await slot(5);
      await wait(()=>journey.motion.body.holdingBook&&!journey.motion.body.mount);
      await shot('field-book');
      await slot(1);
      await click('#pack-open');
      await click('#item-dual');
      await click('#use-item');
      await click('#item-glass');
      await click('#pin-item');
      await click('#pack .dismiss');
      await slot(2);
      await page.waitForSelector('#pack[open]');
      assert.equal(await page.evaluate(()=>journey.world.adventure.inventory.weapon),null);
      await click('#pack .dismiss');
      await slot(4);
      await wait(()=>journey.world.adventure.inventory.zoom);
      await slot(1);
      await wait(()=>!journey.world.adventure.inventory.zoom);
      if(touch){
        await page.setViewportSize({width:320,height:640});
        await shot('narrow');
        await page.setViewportSize({width:844,height:390});
        await shot('wide');
      }
      assert.deepEqual(errors,[]);
      console.log(touch?'Touch':'Desktop','five slots, single weapon, vehicle, custom binding, reload, book and read OK');
    }catch(error){
      await page.screenshot({path:'.shots/hotbar-failure.jpg'});
      console.error(await page.evaluate(()=>({mode:window.journey?.motion.body.mode,weapon:window.journey?.world.adventure.inventory.weapon,
        active:document.querySelector('#hotbar [aria-pressed=true]')?.dataset.slot,dialog:document.querySelector('dialog[open]')?.id})));
      throw error;
    }finally{await page.close();}
  }
}finally{await browser.close();}
