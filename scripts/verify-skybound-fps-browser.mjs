import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {equipFromPack} from './skybound-controls.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[];
await mkdir('.shots',{recursive:true});
for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile});
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,600));errors.push(m.text());}});
  const wait=(f,a)=>page.waitForFunction(f,a,{timeout:25000});
  const shot=id=>page.screenshot({path:'.shots/fps-'+id+'.jpg',quality:92});
  const ready=id=>wait(id=>!document.querySelector('#duel-'+id).disabled,id);
  const action=kind=>wait(kind=>journey.combat.state.fighters[0].action?.kind===kind,kind);
  try{
    await page.addInitScript(q=>localStorage.setItem('train2.quality',q),mobile?'low':process.env.SKYBOUND_FPS_QUALITY||'low');
    await localBookFixture(page,address);
    await page.goto(address,{waitUntil:'domcontentloaded'});
    await wait(()=>window.journey&&document.querySelector('#train.rendered'));
    await shot(mobile?'start-mobile':'start');
    const before=await page.evaluate(()=>[journey.motion.body.mode,journey.motion.body.health,journey.world.adventure.inventory.weapon,journey.world.adventure.inventory.honors.data.wins]);
    // High ranks can KO the idle character during screenshots. Use the
    // countdown to find a beginner match for the input sequence. The second
    // round stays random and verify-skybound-combat covers all ten opponents.
    for(let attempt=0;attempt<35;attempt++){
      await page.locator('#spar-start').click();
      await wait(()=>journey.world.battle.stats().first);
      if(/[一二]阶/.test(await page.locator('#duel-title').innerText())||attempt===34)break;
      await page.locator('#duel-leave').click();
      await wait(()=>!journey.combat.active&&journey.motion.body.mode==='seat');
    }
    await wait(()=>journey.combat.state.phase==='fight');
    const title=await page.locator('#duel-title').innerText();
    assert.match(title,/^竞技场 · [一二三四五]阶(法师|战士)$/);
    const enemy=await page.evaluate(()=>journey.combat.state.fighters[1]);
    assert.equal(enemy.weapon,title.endsWith('法师')?'staff':'sword');
    await shot(mobile?'portrait':'sword');
    assert.equal(await page.evaluate(()=>journey.world.battle.stats().weapon),'GEO-sword');
    if(mobile){
      await page.locator('#duel-perspective').tap();
      await wait(()=>journey.world.battle.stats().local);
      await page.locator('#duel-perspective').tap();
      await wait(()=>journey.world.battle.stats().first);
      await page.locator('#duel-lock').tap();
      await wait(()=>journey.world.battle.stats().locked);
      await page.locator('#duel-tech').tap();
      await action('tech');
      for(const [width,height] of [[320,568],[568,320],[667,375],[844,390],[390,844]]){
        await page.setViewportSize({width,height});
        await page.waitForTimeout(180);
        await shot(width);
        const covered=await page.evaluate(()=>Array.from(document.querySelectorAll('#combat button,#joystick,#hotbar button')).filter(btn=>{
          const r=btn.getBoundingClientRect();
          return r.width&&(r.left<0||r.right>innerWidth||r.bottom>innerHeight||
            !btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
        }).map(btn=>btn.id||btn.textContent));
        assert.deepEqual(covered,[],width+' touch controls');
      }
      await page.locator('#duel-leave').tap();
    } else {
      const mouse=page.mouse;
      await mouse.click(640,360);
      await action('attack');
      await wait(()=>document.pointerLockElement?.id==='scene');
      const yaw=await page.evaluate(()=>journey.motion.body.yaw);
      await mouse.move(680,360);
      await wait(yaw=>Math.abs(journey.motion.body.yaw-yaw)>.01,yaw);
      await page.keyboard.press('t');
      await ready('heavy');
      await mouse.click(640,360,{button:'right'});
      await action('heavy');
      await page.waitForTimeout(280);await shot('heavy');
      await ready('attack');
      await page.keyboard.press('Tab');
      await wait(()=>journey.world.battle.stats().local);
      await shot('third');
      await page.keyboard.press('Tab');
      await wait(()=>journey.world.battle.stats().first);
      await ready('attack');
      await page.keyboard.press('6');
      assert.equal(await page.evaluate(()=>journey.world.battle.stats().weapon),'GEO-sword');
      await page.keyboard.down('w');
      try{
        await wait(()=>{
          const p=journey.motion.location(),q=journey.combat.state.fighters[1].pose;
          return Math.hypot(q.x-p.x,q.z-p.z)<3.2;
        });
      }finally{await page.keyboard.up('w');}
      await ready('tech');
      await page.keyboard.press('e');
      await action('tech');
      await wait(()=>journey.combat.state.fighters[1].health<journey.combat.state.fighters[1].caps.health);
      await page.evaluate(()=>document.exitPointerLock());
      await wait(()=>!document.pointerLockElement);
      await page.locator('#duel-leave').click();
    }
    await wait(()=>!journey.combat.active&&!journey.world.battle.stats().first);
    assert.deepEqual(await page.evaluate(()=>[journey.motion.body.mode,journey.motion.body.health,journey.world.adventure.inventory.weapon,journey.world.adventure.inventory.honors.data.wins]),before);
    // Sample actual submitted frames independently of the browser rAF rate.
    await page.locator('#spar-start').click();
    await wait(()=>journey.combat.state?.phase==='fight');
    await page.locator('#duel-lock').click();
    const perf=await page.evaluate(async()=>{
      const {world,settings}=journey,draw=world.draw,spans=[];
      let last,peak=0,attacks=0;
      world.draw=(...args)=>{
        const submitted=draw(...args);
        if(submitted){
          const now=performance.now();
          if(last)spans.push(now-last);
          last=now;
          peak=Math.max(peak,world.stats().calls);
        }
        return submitted;
      };
      try {
        const start=performance.now(),button=document.getElementById('duel-attack');
        while(performance.now()-start<4500){
          if(!button.disabled&&journey.combat.state.fighters[0].stamina>=15){
            button.click();
            if(journey.combat.state.fighters[0].action?.kind==='attack')attacks++;
          }
          await new Promise(requestAnimationFrame);
        }
      }finally{world.draw=draw;}
      spans.sort((a,b)=>a-b);
      const ms=fraction=>+spans[Math.floor(spans.length*fraction)].toFixed(1);
      return {width:innerWidth,quality:settings.quality,samples:spans.length,attacks,peak,median:ms(.5),p95:ms(.95)};
    });
    console.log('Sparring frames (ms)',JSON.stringify(perf));
    assert.ok(perf.attacks>=2);
    if(!mobile){
      await wait(()=>journey.combat.state.phase==='result');
      await page.locator('#duel-again').click();
      await wait(()=>journey.combat.state?.phase==='countdown');
    }
    await page.locator('#duel-leave').click();
    await wait(()=>!journey.combat.active&&journey.motion.body.mode==='seat');
    await page.keyboard.press('2');
    await wait(()=>journey.motion.body.mode==='walk'&&!journey.motion.transitioning);
    await wait(()=>journey.world.battle.stats().first&&!document.querySelector('#duel-attack').disabled);
    for(const key of ['great','shield','spear','bow','staff','dual','sword']){
      await equipFromPack(page,key,mobile);
      await wait(key=>journey.world.battle.stats().weapon==='GEO-'+key,key);
      await ready('attack');
      if(!mobile)await shot('practice-'+key);
    }
    if(mobile){
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const r=await page.locator('#joystick').boundingBox();
      const stick={id:1,x:r.x+r.width*.61,y:r.y+r.height*.5};
      const start=await page.evaluate(()=>journey.motion.body.yaw);
      await touch('touchStart',[stick]);
      await touch('touchStart',[stick,{id:2,x:260,y:360}]);
      await touch('touchMove',[stick,{id:2,x:220,y:345}]);
      await wait(start=>Math.abs(journey.motion.body.yaw-start)>.05&&journey.motion.stick.x>.1,start);
      await touch('touchEnd',[]);
      await cdp.detach();
      assert.equal(await page.evaluate(()=>journey.combat.practice.action),null);
      await page.locator('#duel-attack').tap();
      await wait(()=>journey.combat.practice.action?.kind==='attack');
    }else{
      await page.mouse.move(640,360);
      await page.mouse.down();
      await wait(()=>journey.combat.practice.action?.kind==='attack');
      const serial=await page.evaluate(()=>journey.combat.practice.action.serial);
      await wait(serial=>journey.combat.practice.action?.serial>serial,serial);
      await page.mouse.up();
      await wait(()=>!document.getElementById('duel-attack').classList.contains('pressed'));
    }
    await ready('heavy');
    await page.keyboard.press('r');
    await wait(()=>journey.combat.practice.action?.kind==='heavy');
    await page.keyboard.press('v');
    await wait(()=>!journey.combat.visible&&!document.pointerLockElement);
    assert.deepEqual(errors,[]);
    console.log(mobile?'Touch POV, controls and training exit OK':'Mouse, aim, POV, light, heavy, technique and isolated practice OK');
  }catch(error){
    console.log(await page.evaluate(()=>({phase:window.journey?.combat.state?.phase,mode:window.journey?.motion.body.mode,
      view:window.journey?.world.battle.stats(),text:document.querySelector('#combat').innerText})));
    await shot('error');
    await browser.close();
    throw error;
  }
  await page.close();
}
await browser.close();
