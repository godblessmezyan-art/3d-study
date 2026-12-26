import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {sites} from '../apps/web/train/ecology/sites.js';
import {equipFromPack} from './skybound-controls.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
await mkdir('.shots',{recursive:true});
try{
  for(const room of [false,true]){
    const page=await browser.newPage({viewport:room?{width:390,height:844}:{width:1280,height:720},hasTouch:room,isMobile:room});
    const errors=[];
    page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message);});
    const wait=(f,a)=>page.waitForFunction(f,a,{timeout:16000});
    const click=q=>room?page.tap(q):page.click(q);
    const shot=id=>page.screenshot({path:'.shots/explore-'+(room?'touch-':'')+id+'.jpg',quality:90});
    const ready=()=>wait(()=>journey.combat.visible&&journey.world.battle.stats().first&&!document.querySelector('#duel-attack').disabled);
    try{
      await localBookFixture(page,url);
      await page.addInitScript(()=>{
        localStorage.setItem('train2.quality','low');
        localStorage.setItem('train2.motion','0');
      });
      await page.goto(url+(room?'#room=ROAM'+Date.now().toString(36):''),{waitUntil:'domcontentloaded'});
      await wait(room=>window.journey&&document.querySelector('#train.rendered')&&(!room||journey.combat.state?.phase==='peace'),room);
      await click('#pack-open');
      await click('#item-dual');
      await click('#use-item');
      await wait(()=>journey.world.adventure.inventory.weapon==='dual');
      await click('#pack .dismiss');
      await click('#slot-weapon');
      await ready();
      assert.equal(await page.evaluate(()=>journey.motion.body.mode),'walk');
      await click('#duel-attack');
      await wait(()=>journey.combat.practice.action?.kind==='attack');
      await ready();
      await click('#duel-pack');
      await click('#item-book');
      await click('#use-item');
      await wait(()=>document.querySelector('#train').inert&&!journey.combat.visible&&!journey.world.battle.stats().first);
      await page.keyboard.press('f');
      assert.equal(await page.evaluate(()=>journey.combat.state.fighters[0].action),null);
      await click('.tr-reader [data-leave]:visible');
      await ready();
      if(!room){
        await click('#duel-arena');
        await wait(()=>journey.combat.training&&journey.combat.state?.phase==='countdown');
        assert.equal(await page.evaluate(()=>journey.combat.state.fighters[0].weapon),'dual');
        await click('#duel-leave');
        await ready();
      }
      await click('#duel-draw');
      await wait(()=>!journey.combat.visible);
      await page.keyboard.press('m');
      await click('#arena-view');
      await wait(()=>journey.train.z===82);
      await page.keyboard.press('l');
      await wait(()=>journey.train.landed);
      // The flight camera hides the bar. The weapon key returns to the aisle.
      await page.keyboard.press('2');
      await ready();
      await page.evaluate(()=>journey.life.disembark());
      await wait(room=>journey.motion.onFoot&&(!room||journey.life.me.field),room);
      await ready();
      // A manual hunt used to trap the player at the 36 m boundary. Keep
      // holding forward through the entire uphill approach and withdrawal.
      await page.evaluate(()=>{
        journey.motion.restore({x:-699,z:-272,yaw:0,pitch:-.06});
        journey.life.sendState(true);
      });
      await wait(()=>journey.world.wild.candidates(journey.motion.location()).some(f=>f.id.startsWith('orbit/butterfly/-699,-272/')));
      // Crossing the train door briefly sheathes the weapon. Wait for the
      // field snapshot and the actual target controls before cycling species.
      await page.waitForSelector('#duel-hunt:visible');
      await ready();
      const title=page.locator('#duel-title');
      for(let i=0;i<50&&(await title.textContent())!=='蝴蝶';i++)await page.keyboard.press('t');
      assert.equal(await title.textContent(),'蝴蝶');
      await click('#duel-hunt');
      await wait(()=>journey.combat.active&&journey.combat.state.targets[0].species==='butterfly');
      await click('#duel-lock');
      await page.evaluate(()=>{journey.motion.body.yaw=0;});
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await wait(()=>journey.motion.location().z < -314 && journey.combat.state.phase==='peace');
      assert.ok(await page.evaluate(()=>journey.motion.body.running&&journey.combat.practice?.drawn));
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      console.log('Continuous uphill sprint through the butterfly hunt boundary OK');
      await page.evaluate(()=>{
        journey.motion.restore({x:602,z:235,yaw:0,pitch:-.2});
        journey.life.sendState(true);
      });
      await wait(()=>journey.world.wild.candidates(journey.motion.location()).some(f=>f.species==='sheep'));
      await equipFromPack(page,'sword',room);
      await wait(()=>journey.combat.practice?.weapon==='sword');
      await ready();
      const target=await page.evaluate(()=>{
        const {world,motion,life}=journey,p=motion.location();
        const sheep=world.wild.candidates(p).filter(f=>f.species==='sheep').sort((a,b)=>
          Math.hypot(a.pose.x-p.x,a.pose.z-p.z)-Math.hypot(b.pose.x-p.x,b.pose.z-p.z))[0];
        const {x,z}=sheep.pose;
        motion.restore({x,z:z+1.92,yaw:0,pitch:-.34});
        life.sendState(true);
        return sheep.id;
      });
      await page.waitForTimeout(250);
      await shot('aim');
      if(room)await click('#duel-attack');
      else await page.mouse.click(640,360);
      await wait(()=>journey.combat.state?.mode==='hunt'&&journey.combat.state.targets[0].health<35);
      const result=await page.evaluate(()=>journey.combat.state);
      assert.equal(result.targets[0].id,target);
      assert.equal(result.targets[0].health,12);
      assert.equal(result.fighters[0].direct,true);
      assert.equal(result.fighters[0].free,false);
      await shot('hit');
      await ready();
      if(room)await click('#duel-heavy');
      else await page.mouse.click(640,360,{button:'right'});
      await wait(()=>journey.combat.state.phase==='result');
      await wait(()=>journey.combat.state.phase==='peace');
      await ready();
      if(!room)assert.equal(await page.evaluate(()=>document.pointerLockElement?.id),'scene');
      assert.ok(await page.evaluate(id=>!journey.world.wild.candidates(journey.motion.location()).some(f=>f.id===id),target));
      if(!room){
        // Exercise the other wildlife source too, with a projectile against
        // a hostile actor already present before drawing the staff.
        await page.evaluate(({x,z})=>{
          document.exitPointerLock();
          journey.motion.restore({x:x-8,z,yaw:-Math.PI/2,pitch:-.05});
        },sites.find(s=>s.species==='titan'));
        await wait(()=>journey.world.wild.stats().some(f=>f.species==='titan'));
        await equipFromPack(page,'staff');
        await wait(()=>journey.combat.practice?.weapon==='staff');
        await ready();
        await page.mouse.click(640,360);
        await wait(()=>journey.combat.state.targets?.some(t=>t.species==='titan'&&t.health<t.max));
        assert.equal(await page.evaluate(()=>journey.combat.state.fighters[0].direct),true);
        await shot('titan');
        await wait(()=>journey.combat.state.targets.some(t=>t.warning));
        await shot('warning');
        console.log('Local hostile encounter, staff projectile, hit and retaliation OK');
      }
      assert.deepEqual(errors,[]);
      console.log(room?'Relay touch':'Solo mouse','pack → cabin swings → reading → field → direct first hit → heavy → armed exploration OK');
    }catch(error){
      await shot('failure');
      console.error(await page.evaluate(()=>({body:journey.motion.body.mode,p:journey.motion.location(),title:document.getElementById('duel-title').textContent,
        phase:journey.combat.state?.phase,me:journey.combat.state?.fighters[0],target:journey.combat.state?.targets?.[0],
        visible:journey.combat.visible,reader:document.getElementById('train').inert})));
      throw error;
    }finally{await page.close();}
  }
}finally{await browser.close();}
