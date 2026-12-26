import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
await mkdir('.shots',{recursive:true});
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:720},hasTouch:touch,isMobile:touch});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:25000});
    const click=selector=>touch?page.tap(selector):page.click(selector);
    const shot=id=>page.screenshot({path:'.shots/bow-'+(touch?'touch-':'')+id+'.jpg',quality:93});
    const ready=()=>wait(()=>journey.combat.practice?.weapon==='bow'&&!document.querySelector('#duel-attack').disabled);
    const full=()=>wait(()=>document.querySelector('#duel-reticle.full')&&journey.combat.practice?.nock);
    try{
      await localBookFixture(page,url);
      await page.addInitScript(()=>localStorage.setItem('train2.quality','low'));
      await page.goto(url+(touch?'#room=BOW'+Date.now().toString(36):''),{waitUntil:'domcontentloaded'});
      await wait(touch=>window.journey&&document.querySelector('#train.rendered')&&(!touch||journey.multiplayer.connected),touch);
      await click('#pack-open');
      await click('#item-bow');
      await click('#use-item');
      await wait(()=>journey.world.adventure.inventory.weapon==='bow');
      await click('#pack .dismiss');
      await page.keyboard.press('m');
      await click('#arena-view');
      await wait(()=>journey.train.z===82);
      await page.keyboard.press('l');
      await wait(()=>journey.train.landed);
      await page.evaluate(()=>journey.life.disembark());
      await wait(()=>journey.motion.onFoot);
      await page.evaluate(()=>{
        journey.motion.restore({x:160,z:50,yaw:0,pitch:0});
        journey.life.sendState(true);
      });
      await click('#slot-weapon');
      await ready();
      assert.ok(await page.locator('#duel-reticle').isVisible());
      await shot('idle');
      const stamina=await page.evaluate(()=>journey.combat.practice.stamina);
      const cdp=await page.context().newCDPSession(page);
      const finger=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const r=await page.locator('#duel-attack').boundingBox();
      const thumb={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
      if(touch)await finger('touchStart',[thumb]);
      else{
        await page.mouse.move(640,360);
        await page.mouse.down();
      }
      await wait(()=>document.querySelector('#duel-reticle.charging'));
      await page.waitForTimeout(265);
      await shot('draw');
      await full();
      await page.waitForTimeout(650);
      await shot('full');
      assert.deepEqual(await page.evaluate(()=>[journey.combat.practice.stamina,journey.combat.practice.action,
        journey.combat.state.shots.length]),[stamina,null,0]);
      const yaw=await page.evaluate(()=>journey.motion.location().yaw);
      if(touch)await finger('touchMove',[{...thumb,x:thumb.x-36}]);
      else await page.mouse.move(692,360);
      await wait(yaw=>Math.abs(journey.motion.location().yaw-yaw)>.05,yaw);
      if(touch)await finger('touchEnd');
      else await page.mouse.up();
      await wait(()=>journey.combat.state.shots.length===1);
      const arrow=await page.evaluate(()=>journey.combat.state.shots[0]);
      assert.ok(arrow.attack.practice&&arrow.attack.velocity>21);
      assert.ok(Math.abs(arrow.dx+Math.sin(arrow.attack.yaw)*Math.cos(arrow.attack.pitch))<.001);
      assert.ok(Math.abs(arrow.attack.yaw-yaw)>.05);
      await shot('flight');
      await wait(()=>!journey.combat.state.shots.length);
      await ready();
      if(touch){
        await finger('touchStart',[thumb]);
        await full();
        await finger('touchCancel');
      }else{
        await page.keyboard.press('Tab');
        await wait(()=>journey.world.battle.stats().local);
        await page.keyboard.down('f');
        await full();
        assert.ok(await page.locator('#duel-reticle').isVisible());
        await shot('third');
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
        await wait(()=>!document.pointerLockElement);
        await page.keyboard.up('f');
      }
      await wait(()=>!journey.combat.practice?.nock&&!document.querySelector('#duel-reticle.charging'));
      assert.deepEqual(await page.evaluate(()=>[journey.combat.practice.action,journey.combat.state.shots.length]),[null,0]);
      await ready();
      await page.keyboard.down('r');
      await full();
      await page.keyboard.up('r');
      await wait(()=>journey.combat.state.shots[0]?.attack.heavy);
      assert.deepEqual(errors,[]);
      console.log(touch?'Touch + relay':'Mouse + solo','bow hold, aim, single release, cancellation and strong shot OK');
    }catch(e){
      await shot('failure');
      console.error(await page.evaluate(()=>({body:window.journey?.motion.body,me:window.journey?.combat.practice})));
      throw e;
    }finally{await page.close();}
  }
}finally{await browser.close();}
