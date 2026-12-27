import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';

const {chromium,webkit,devices}=createRequire(import.meta.url)('playwright');
const apple=process.argv.includes('--webkit');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await (apple?webkit:chromium).launch(apple?{}:{executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const device=devices[apple?'iPhone 13':'Pixel 7'];
const viewport={width:844,height:390},errors=[];
const p=await browser.newPage({...device,viewport:apple?{width:390,height:844}:viewport,deviceScaleFactor:2});
const wait=(f,arg)=>p.waitForFunction(f,arg,{timeout:40000});
const shot=id=>p.screenshot({path:'.shots/mobile-'+(apple?'webkit':'chromium')+'-'+id+'.jpg',quality:92});
const pad=name=>'#pads [data-pad="'+name+'"]';
const tap=s=>p.locator(s).tap({timeout:10000});
const point=async(s,id)=>{
  const r=await p.locator(s).boundingBox();
  assert.ok(r,s);
  return {id,x:r.x+r.width/2,y:r.y+r.height/2};
};
async function sampleBurst(name,cdp){
  const fire=await point(pad('fire'),4);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[fire]});
  try{
    await wait(()=>journey.combat.firing&&journey.combat.fighter.ammo<12);
    const metrics=await p.evaluate(async()=>{
      const {world,combat}=journey,render=world.draw,intervals=[];
      let last,sawReload=false,resumed=false;
      world.draw=(...args)=>{
        const submitted=render(...args);
        if(submitted){
          const now=performance.now();
          if(last)intervals.push(now-last);
          last=now;
          if(combat.fighter.action?.kind==='reload')sawReload=true;
          if(sawReload&&combat.fighter.action?.kind==='attack')resumed=true;
        }
        return submitted;
      };
      try{await new Promise(resolve=>setTimeout(resolve,4800));}finally{world.draw=render;}
      intervals.sort((a,b)=>a-b);
      const ms=fraction=>+intervals[Math.floor(intervals.length*fraction)]?.toFixed(1);
      return {samples:intervals.length,median:ms(.5),p95:ms(.95),resolution:world.profile,sawReload,resumed};
    });
    console.log(name+' continuous firing, submitted frame times in ms',metrics);
    assert.ok(metrics.samples>0);
    return metrics;
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
}
async function visit(page,mobile){
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,320));errors.push(m.text().slice(0,320));}});
  await localBookFixture(page,url);
  await page.addInitScript(()=>localStorage.setItem('train2.quality','low'));
  await page.goto(url+(apple?'':'#room='+room),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(apple=>window.journey&&document.querySelector('#train.rendered')&&(apple||journey.multiplayer.connected),apple,{timeout:75000});
  assert.equal(await page.evaluate(()=>journey.settings.mobile),mobile);
}
const room='FPS'+Date.now().toString(36);
try{
  await mkdir('.shots',{recursive:true});
  await visit(p,true);
  console.log(apple?'Playwright WebKit':'Chromium',browser.version());
  if(apple){
    await tap('#landscape');
    await p.waitForSelector('#rotate-help',{state:'visible',timeout:4500});
    await p.setViewportSize(viewport);
    await wait(()=>innerWidth>innerHeight);
    await p.waitForSelector('#rotate-help',{state:'hidden'});
    console.log('Manual rotation fallback OK');
  }
  await shot('home');
  await tap('#landscape');
  await p.waitForTimeout(360);
  console.log('Capabilities',await p.evaluate(()=>({ua:navigator.userAgent,full:!!document.fullscreenElement,
    lock:typeof screen.orientation?.lock,gyro:typeof DeviceMotionEvent,vibrate:typeof navigator.vibrate})));
  await tap('#slot-weapon');
  await wait(()=>document.querySelector('#train.fps')&&!document.querySelector('#duel-attack').disabled);
  await tap('#loadout [data-pick=rifle]');
  await wait(()=>journey.combat.fighter.weapon==='rifle'&&!document.querySelector('#duel-attack').disabled&&journey.world.battle.stats().weapon==='GEO-rifle');
  for(const [width,height] of [[568,320],[667,375],[740,300],[1024,768],[844,390]]){
    await p.setViewportSize({width,height});
    await wait(([w,h])=>Math.abs(innerWidth-w)<2&&Math.abs(innerHeight-h)<2,[width,height]);
    await p.waitForTimeout(300);
    await shot(width);
    const covered=await p.evaluate(()=>[...document.querySelectorAll('#pads button,#loadout button,#fps-menu,#fps-settings,#joystick')].filter(b=>{
      const r=b.getBoundingClientRect();
      return !r.width||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(el=>el.dataset.pad||el.dataset.pick||el.id));
    assert.deepEqual(covered,[],width+' covered buttons '+covered);
    const meters=await p.locator('#vitals').boundingBox();
    assert.ok(meters.height<40&&meters.y>height*.6,'compact status row above weapon buttons');
  }
  // Model a cutout and a home indicator without emulating the OS gesture.
  const safe=await p.evaluate(async()=>{
    const root=document.querySelector('#train');
    root.style.cssText='--l:52px;--r:44px;--b:23px;--t:10px';
    const refresh=()=>new Promise(resolve=>{
      window.dispatchEvent(new Event('resize'));requestAnimationFrame(()=>requestAnimationFrame(resolve));
    });
    await refresh();
    const invalid=[...document.querySelectorAll('#pads button,#loadout button,#fps-menu,#fps-settings,#joystick,#radar')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left<51||r.top<9||r.bottom>innerHeight-22||r.right>innerWidth-43;
    }).map(el=>el.dataset.pad||el.dataset.pick||el.id);
    for(const key of ['--l','--r','--t','--b'])root.style.removeProperty(key);
    await refresh();
    return invalid;
  });
  assert.deepEqual(safe,[],'synthetic safe-area insets');
  await tap(pad('aim'));await tap(pad('zoom'));
  await wait(()=>journey.input.aiming&&journey.motion.body.zoomPower>1.96);
  await shot('scope');
  await tap(pad('zoom'));await wait(()=>journey.motion.body.zoomPower>3.9);
  await tap(pad('zoom'));await wait(()=>journey.motion.body.zoomPower<1.35);
  await tap(pad('crouch'));await wait(()=>journey.motion.body.crouched);
  await tap(pad('left'));await wait(()=>journey.combat.fighter.ammo===11);
  await tap(pad('reload'));await wait(()=>journey.combat.fighter.action?.kind==='reload');
  await p.waitForTimeout(430);await shot('reload');
  await wait(()=>journey.combat.fighter.ammo===12&&!journey.input.aiming);
  await tap(pad('crouch'));
  console.log('Rifle, ADS, magnification, crouch, ammo, reload and HUD hit testing OK');
  await tap('#fps-settings');await shot('settings');
  for(const q of ['balanced','high','ultra','low']){
    await p.selectOption('#fps-quality',q);
    await wait(q=>journey.world.profile.tier===q,q);
    assert.ok(await p.evaluate(()=>{
      const c=document.querySelector('#scene'),select=document.querySelector('#fps-quality');
      return document.querySelector('#graphics-note').textContent.includes(select.selectedOptions[0].textContent+' · '+c.width+'×'+c.height);
    }),'effective profile and actual drawing buffer');
  }
  await p.selectOption('#aim-style','hold');
  await p.locator('[data-tune=hip]').fill('116');
  await tap('#edit-pads');
  const old=await point('#pad-editor [data-pad=fire]',1);
  await p.mouse.move(old.x,old.y);await p.mouse.down();
  await p.mouse.move(old.x-30,old.y+12,{steps:4});await p.mouse.up();
  await p.locator('#pad-size').fill('110');await p.locator('#pad-opacity').fill('78');await shot('edit');
  await tap('#pad-done');
  await wait(()=>JSON.parse(localStorage.getItem('train2.controls.v1'))?.layout?.fire?.size===1.1);
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('train2.controls.v1')));
  assert.ok(saved.hold&&saved.hip===116&&saved.layout.fire.opacity===.78);
  const changed=await point(pad('fire'),1);
  assert.ok(changed.x<old.x-20);
  await tap('#fps-settings');await tap('#edit-pads');
  const origin=await point('#pad-editor [data-pad=fire]',1);
  const jumpPad=await point('#pad-editor [data-pad=jump]',2);
  await p.mouse.move(origin.x,origin.y);await p.mouse.down();
  await p.mouse.move(jumpPad.x,jumpPad.y,{steps:4});await p.mouse.up();
  const tucked=await point('#pad-editor [data-pad=fire]',1);
  assert.ok(Math.hypot(tucked.x-jumpPad.x,tucked.y-jumpPad.y)>60,'overlapping buttons separate on release');
  await tap('#pad-reset');await tap('#pad-cancel');
  assert.deepEqual(await point(pad('fire'),1),changed,'cancelling an edit keeps the saved layout');
  console.log('Safe-area insets, collision avoidance and cancelling edits OK');
  await tap(pad('aim'));assert.equal(await p.evaluate(()=>journey.input.aiming),false);
  // Exercise permission, rate integration and teardown in the running game.
  // These synthetic samples cannot verify physical axes or platform permission UI.
  await tap('#fps-settings');
  await p.evaluate(()=>{
    const motion=window.DeviceMotionEvent;
    window.motionPermission='denied';
    window.DeviceMotionEvent=class {static async requestPermission(){return window.motionPermission;}};
    window.restoreMotion=()=>{window.DeviceMotionEvent=motion;};
  });
  await tap('#gyro-toggle');
  await wait(()=>document.querySelector('#gyro-note').textContent.includes('未获'));
  await p.evaluate(()=>window.motionPermission='granted');
  await tap('#gyro-toggle');
  await wait(()=>document.querySelector('#gyro-toggle').textContent.includes('关闭'));
  await tap('#touch-panel .dismiss');
  const rotate=()=>p.evaluate(()=>{
    const b=journey.motion.body,initial=b.yaw;
    for(const timeStamp of [1000,1020]){
      const ev=new Event('devicemotion');
      Object.defineProperties(ev,{rotationRate:{value:{beta:40,gamma:90}},timeStamp:{value:timeStamp}});
      window.dispatchEvent(ev);
    }
    return Math.abs(b.yaw-initial);
  });
  const delta=await rotate();
  assert.ok(delta>.002&&delta<.05,'gyro transforms a bounded angular velocity');
  await tap('#fps-settings');await tap('#gyro-toggle');await tap('#touch-panel .dismiss');
  assert.equal(await rotate(),0,'disabled sensor leaves yaw alone');
  await p.evaluate(()=>window.restoreMotion());
  console.log('Synthetic gyro permission denial, enable, rotation and disable OK');
  if(!apple){
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const start={x:166,y:224,id:1},look={x:482,y:172,id:2},aim=await point(pad('aim'),3);
    const fire=await point(pad('fire'),4),jump=await point(pad('jump'),5),left=await point(pad('left'),6);
    const resting=await point('#joystick',7);
    await touch('touchStart',[{...resting,x:resting.x-19}]);
    assert.equal(await p.evaluate(()=>journey.motion.stick.x),0,'off-centre press establishes a neutral origin');
    await touch('touchEnd',[]);
    await touch('touchStart',[left]);
    await wait(()=>journey.combat.fighter.ammo<12);
    await touch('touchStart',[left,fire]);
    await touch('touchEnd',[fire]);
    await wait(()=>journey.combat.firing&&journey.combat.fighter.ammo<11);
    await touch('touchEnd',[]);
    await wait(()=>!journey.combat.firing&&!document.querySelector('#duel-attack').disabled);
    await touch('touchStart',[aim]);
    await wait(()=>journey.input.aiming);
    const reload=await point(pad('reload'),8);
    await touch('touchStart',[aim,reload]);
    await touch('touchEnd',[reload]);
    await wait(()=>!journey.input.aiming&&journey.combat.fighter.action?.kind==='reload'&&document.querySelector('#cartridge.loading'));
    await wait(()=>journey.combat.fighter.ammo===12&&journey.input.aiming);
    await touch('touchEnd',[]);
    await wait(()=>!journey.input.aiming);
    console.log('Floating stick, independent triggers and hold-to-aim through reload OK');
    const initial=await p.evaluate(()=>journey.motion.body.yaw);
    const stick={...start,y:start.y-66},turn={...look,x:look.x+46};
    await touch('touchStart',[start]);
    await touch('touchMove',[stick]);
    await wait(()=>journey.motion.stick.running&&journey.motion.body.running);
    await touch('touchStart',[stick,look]);
    await touch('touchStart',[stick,look,aim]);
    await touch('touchMove',[stick,turn,aim]);
    await p.evaluate(()=>window.visualViewport.dispatchEvent(new Event('resize')));
    assert.ok(await p.evaluate(()=>journey.motion.stick.y<-.8&&journey.input.aiming),'toolbar resize preserves contacts');
    await touch('touchStart',[stick,turn,aim,fire]);
    await touch('touchStart',[stick,turn,aim,fire,jump]);
    await wait(yaw=>!journey.motion.body.grounded&&journey.input.aiming&&journey.combat.firing&&journey.combat.fighter.ammo<12&&
      journey.motion.stick.y<-.8&&Math.abs(journey.motion.body.yaw-yaw)>.04,initial);
    await touch('touchStart',[stick,turn,aim,fire,jump,left]);
    await wait(()=>journey.combat.fighter.ammo<=9);
    await touch('touchCancel',[]);
    await wait(()=>!journey.combat.firing&&!journey.input.aiming&&!journey.motion.stick.y);
    await touch('touchStart',[start]);await touch('touchMove',[stick]);
    await p.setViewportSize({width:390,height:844});
    await wait(()=>!journey.motion.stick.y&&!document.querySelector('#train.fps'));
    await touch('touchEnd',[]);
    await p.setViewportSize(viewport);
    await wait(()=>document.querySelector('#train.fps'));
    console.log('Concurrent sprint, look, aim, fire, jump, cancel and rotation reset OK');
    await touch('touchStart',[start]);await touch('touchMove',[stick]);
    await touch('touchStart',[stick,fire]);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await wait(()=>!journey.combat.firing&&!journey.motion.stick.running&&!journey.motion.stick.y);
    await touch('touchEnd',[]);
    if(await p.evaluate(()=>!!document.fullscreenElement)){
      await p.evaluate(()=>document.exitFullscreen());
      await wait(()=>!document.fullscreenElement&&!journey.combat.firing);
    }
    await wait(()=>!document.querySelector('#duel-attack').disabled);
    await tap(pad('reload'));
    await wait(()=>journey.combat.fighter.ammo===12);
    const burst=await sampleBurst('Landscape cabin',cdp);
    assert.ok(burst.sawReload&&burst.resumed,'held trigger reloads and resumes');
    await wait(()=>!document.querySelector('#duel-attack').disabled);
    if(await p.evaluate(()=>journey.combat.fighter.ammo<12)){
      await tap(pad('reload'));await wait(()=>journey.combat.fighter.ammo===12);
    }
    const desktop=await browser.newPage({viewport:{width:940,height:600}});
    await visit(desktop,false);
    await desktop.click('#pack-open');
    await desktop.click('#item-rifle');
    await desktop.click('#use-item');
    await desktop.waitForFunction(()=>journey.world.adventure.inventory.weapon==='rifle');
    await desktop.click('#pack .dismiss');
    await desktop.keyboard.press('2');
    await desktop.waitForFunction(()=>journey.combat.visible&&!journey.motion.transitioning);
    await desktop.waitForFunction(()=>!document.querySelector('#duel-attack').disabled);
    await desktop.mouse.move(470,300);
    for(const first of ['right','left']){
      const second=first==='left'?'right':'left';
      await desktop.mouse.down({button:first});
      await desktop.mouse.down({button:second});
      await desktop.waitForFunction(()=>journey.input.aiming&&journey.combat.firing&&journey.combat.fighter.ammo<12,null,{timeout:3000});
      await desktop.mouse.up({button:first});
      await desktop.waitForFunction(first=>journey.input.aiming===(first==='left')&&journey.combat.firing===(first==='right'),first,{timeout:3000});
      await desktop.mouse.up({button:second});
      await desktop.waitForFunction(()=>!journey.input.aiming&&!journey.combat.firing&&!journey.combat.fighter.action);
      await desktop.keyboard.press('r');
      await desktop.waitForFunction(()=>journey.combat.fighter.ammo===12,null,{timeout:4000});
    }
    await desktop.evaluate(()=>document.exitPointerLock());
    console.log('Desktop rifle, both mouse chord orders, independent button releases and keyboard reload OK');
    await wait(()=>journey.combat.ally&&journey.world.companion);
    for(const [page,z,yaw] of [[p,1,0],[desktop,-2,Math.PI]]){
      await page.evaluate(([z,yaw])=>{
        for(const target of [journey.motion.body,journey.motion.eye])Object.assign(target,{x:0,z,yaw,pitch:-.09});
        journey.life.sendState(true);
      },[z,yaw]);
    }
    await desktop.waitForFunction(()=>journey.combat.ally?.weapon==='rifle'&&journey.world.battle.stats().peer==='GEO-rifle');
    await tap(pad('crouch'));
    await desktop.waitForFunction(()=>journey.world.peer().pose?.crouched);
    await tap(pad('jump'));
    await desktop.waitForFunction(()=>journey.world.peer().pose?.hop>0&&!journey.world.peer().pose?.crouched);
    await desktop.waitForFunction(()=>!journey.world.peer().pose?.hop);
    await wait(()=>journey.motion.body.grounded&&!journey.motion.body.crouched);
    console.log('Shared crouch, jump and landing observed on desktop OK');
    await tap('#fps-menu');await tap('#duel-free');await wait(()=>journey.combat.fighter.free);
    await p.evaluate(()=>{
      const reticle=document.querySelector('#duel-reticle');
      new MutationObserver(()=>{if(reticle.classList.contains('confirmed'))window.didHit=true;}).observe(reticle,{attributes:true});
    });
    await tap('#fps-menu');await tap(pad('fire'));
    await desktop.waitForFunction(()=>journey.combat.active&&journey.motion.body.health<journey.motion.body.caps.health);
    await wait(()=>window.didHit);
    await tap('#fps-menu');await tap('#duel-free');
    await wait(()=>!journey.combat.fighter.free);
    console.log('Touch rifle to desktop, shared room, relay damage and confirmed hit OK');
    await desktop.waitForFunction(()=>!journey.combat.active);
    await desktop.keyboard.press('2');
    await desktop.waitForFunction(()=>journey.combat.visible&&!document.querySelector('#duel-attack').disabled);
    // Free combat has a 2.5 s server cooldown after both sides stand down.
    await desktop.waitForTimeout(2550);
    await desktop.keyboard.press('p');
    await desktop.waitForFunction(()=>journey.combat.fighter.free);
    await desktop.mouse.move(470,300);
    await desktop.mouse.down({button:'right'});
    await wait(()=>journey.world.peer().pose?.aiming);
    await desktop.evaluate(()=>{
      const reticle=document.querySelector('#duel-reticle');
      new MutationObserver(()=>{if(reticle.classList.contains('confirmed'))window.didHit=true;}).observe(reticle,{attributes:true});
    });
    await desktop.mouse.click(470,300);
    await desktop.mouse.up({button:'right'});
    await wait(()=>journey.combat.active&&journey.motion.body.health<journey.motion.body.caps.health);
    await desktop.waitForFunction(()=>window.didHit);
    await desktop.keyboard.press('p');
    await wait(()=>!journey.combat.active);
    console.log('Desktop ADS pose and reverse rifle damage observed on touch client OK');
    await desktop.close();
  }
  await p.reload({waitUntil:'domcontentloaded'});
  await wait(()=>window.journey&&document.querySelector('#train.rendered'));
  await tap('#menu-open');await tap('#touch-options');
  assert.equal(await p.inputValue('#aim-style'),'hold');
  assert.equal(await p.inputValue('[data-tune=hip]'),'116');
  console.log('Preference persistence and reload OK');
  if(!apple&&process.argv.includes('--field')){
    // Use the same main world, locomotion and offline combat as a solo rider.
    await p.evaluate(()=>localStorage.removeItem('skybound.room'));
    await p.goto(url+'?route=field',{waitUntil:'domcontentloaded'});
    await wait(()=>window.journey&&document.querySelector('#train.rendered')&&!journey.multiplayer.room);
    await p.evaluate(()=>{
      journey.settings.reduced=true;
      journey.go('field');
      journey.motion.restore({x:0,z:24,yaw:0,pitch:-.06});
      journey.settings.reduced=false;
    });
    await wait(()=>journey.motion.onFoot);
    await tap('#slot-weapon');
    await wait(()=>document.querySelector('#train.fps')&&!document.querySelector('#duel-attack').disabled);
    await tap('#loadout [data-pick=rifle]');
    const cdp=await p.context().newCDPSession(p);
    for(const location of ['field','capital']){
      if(location==='capital'){
        await p.evaluate(()=>journey.motion.restore({x:-335,z:-48,yaw:Math.PI/2,pitch:.025}));
      }
      await wait(()=>journey.combat.fighter.weapon==='rifle'&&!document.querySelector('#duel-attack').disabled&&journey.world.stats().ready);
      if(await p.evaluate(()=>journey.combat.fighter.ammo<12))await tap(pad('reload'));
      await wait(()=>journey.combat.fighter.ammo===12);
      await p.waitForTimeout(2400);
      await shot(location);
      await sampleBurst(location,cdp);
    }
  }
  assert.deepEqual(errors,[]);
}catch(e){
  await shot('error').catch(()=>{});
  console.error(await p.evaluate(()=>({viewport:[innerWidth,innerHeight],message:document.getElementById('message')?.textContent,classes:document.getElementById('train')?.className,
    mode:window.journey?.motion.body.mode,ammo:window.journey?.combat.fighter?.ammo,phase:window.journey?.combat.state?.phase,
    stick:window.journey?.motion.stick,aim:window.journey?.input.aiming,fire:window.journey?.combat.firing})).catch(()=>{}));
  throw e;
}finally{await browser.close();}
