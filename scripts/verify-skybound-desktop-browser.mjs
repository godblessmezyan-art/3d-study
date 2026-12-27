import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {equipFromPack} from './skybound-controls.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:810}});
const {keyboard:k,mouse}=page,errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360));});
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:20000});
const ready=()=>wait(()=>journey.combat.visible&&!document.querySelector('#duel-attack').disabled);
const ammo=()=>page.evaluate(()=>journey.combat.fighter.ammo);
const shot=id=>page.screenshot({path:'.shots/desktop-'+id+'.jpg',quality:92});
const measure=()=>page.evaluate(()=>({
  mode:journey.combat.fireMode,ammo:journey.combat.fighter?.ammo,action:journey.combat.fighter?.action?.kind,
  aiming:journey.input.aiming,locked:!!document.pointerLockElement,weapon:journey.combat.fighter?.weapon,
  text:document.querySelector('#combat').innerText
}));
try{
  await mkdir('.shots',{recursive:true});
  await page.addInitScript(()=>localStorage.setItem('train2.quality','low'));
  await localBookFixture(page,address);
  await page.goto(address,{waitUntil:'domcontentloaded'});
  await wait(()=>window.journey&&document.querySelector('#train.rendered'));
  await k.press('2');
  await ready();
  await equipFromPack(page,'rifle');
  await ready();
  await shot('hip');
  await k.down('Shift');await k.down('s');
  await wait(()=>journey.motion.body.running);
  await k.down('Control');
  await wait(()=>journey.motion.body.crouched&&!journey.motion.body.running);
  await k.up('Control');await k.up('Shift');await k.up('s');
  await wait(()=>journey.motion.body.speed===0&&!journey.motion.body.crouched);
  await k.press('Space');
  await wait(()=>!journey.motion.body.grounded);
  await wait(()=>journey.motion.body.grounded&&journey.motion.body.landing);
  await mouse.move(720,405);
  await mouse.down({button:'right'});
  await wait(()=>document.pointerLockElement?.id==='scene'&&journey.motion.body.scopeBlend>.96);
  await mouse.wheel(0,-120);
  await wait(()=>journey.motion.body.zoomPower>1.96);
  await shot('ads');
  const yaw=await page.evaluate(()=>journey.motion.body.yaw);
  await mouse.move(780,406);
  await wait(y=>Math.abs(journey.motion.body.yaw-y)>.015,yaw);
  await mouse.down();
  await wait(()=>journey.combat.fighter.ammo<=10);
  await mouse.up();
  assert.equal(await page.evaluate(()=>journey.input.aiming),true);
  await mouse.up({button:'right'});
  await ready();
  await k.press('b');
  assert.equal((await measure()).mode,'单发');
  const n=await ammo();
  await mouse.down();await page.waitForTimeout(570);await mouse.up();
  assert.equal(await ammo(),n-1);
  await k.press('b');
  assert.equal((await measure()).mode,'三连发');
  await mouse.click(780,406);
  await wait(n=>journey.combat.fighter.ammo===n-4,n);
  await ready();await page.waitForTimeout(250);
  assert.equal(await ammo(),n-4);
  await k.press('b');
  await mouse.down({button:'right'});await k.press('r');
  await wait(()=>journey.combat.fighter.action?.kind==='reload'&&!journey.input.aiming);
  await shot('reload');
  await wait(()=>journey.combat.fighter.ammo===12&&journey.input.aiming);
  await mouse.up({button:'right'});
  await k.press('l');
  await wait(()=>journey.combat.fighter.weapon==='sword');await ready();
  await k.press('l');
  await wait(()=>journey.combat.fighter.weapon==='rifle');await ready();
  await mouse.down();
  await wait(()=>journey.combat.fighter.ammo===11);
  await k.press('Escape');
  await wait(()=>!document.pointerLockElement&&!journey.combat.firing&&!journey.input.aiming);
  await mouse.up();
  await ready();
  const before=await ammo();
  await mouse.click(720,405);
  await wait(()=>document.pointerLockElement?.id==='scene');
  assert.equal(await ammo(),before);
  await mouse.down();
  const frames=await page.evaluate(async()=>{
    const world=journey.world,draw=world.draw,spans=[];
    let last,reload=false,resumed=false;
    world.draw=(...args)=>{
      const result=draw(...args);
      if(result){
        const t=performance.now(),action=journey.combat.fighter.action;
        if(last)spans.push(t-last);
        last=t;
        if(action?.kind==='reload')reload=true;
        if(reload&&action?.kind==='attack')resumed=true;
      }
      return result;
    };
    try{await new Promise(done=>setTimeout(done,4800));}finally{world.draw=draw;}
    spans.sort((a,b)=>a-b);
    const ms=q=>+spans[Math.floor(q*spans.length)].toFixed(1);
    return {browser:navigator.userAgent,quality:journey.settings.quality,width:innerWidth,height:innerHeight,
      samples:spans.length,median:ms(.5),p95:ms(.95),reload,resumed};
  });
  await mouse.up();
  console.log('PC continuous fire, submitted frames (ms)',JSON.stringify(frames));
  assert.ok(frames.reload&&frames.resumed);
  await ready();
  await page.evaluate(()=>document.exitPointerLock());
  await wait(()=>!document.pointerLockElement);
  console.log('Desktop sprint, crouch, jump, lock, ADS + fire, auto/single/burst, reload, swap and recapture OK');
  await k.press('F2');
  await page.waitForSelector('#pc-panel[open]');
  await shot('settings');
  const slider=(id,value)=>page.locator('#pc-'+id).evaluate((el,v)=>{
    el.value=v;el.dispatchEvent(new Event('input'));
  },value);
  await slider('sensitivity',120);await slider('vertical',70);await slider('ads',51);await slider('fov',89);
  await wait(()=>Math.abs(journey.world.stats().fov-89)<.02);
  await page.click('[data-tab="1"]');
  await page.click('[data-bind="forward"]');
  await k.press('ArrowUp');
  await page.click('[data-bind="crouch"]');await k.press('c');
  await shot('bindings');
  await page.click('[data-tab="2"]');
  await page.selectOption('#pc-color','#73ffe4');
  await page.selectOption('#pc-shape','ring');
  await slider('scale',115);await slider('opacity',84);await slider('reticle',125);
  await page.click('[data-tab="3"]');
  await page.selectOption('#pc-quality','balanced');
  await page.selectOption('#pc-shadows','off');
  await page.selectOption('#pc-aa','0');
  await slider('resolution',75);
  await page.check('#pc-fps');
  await wait(()=>!journey.world.stats().shadows&&document.querySelector('#scene').width===1080);
  await page.click('#pc-screen');
  await wait(()=>!!document.fullscreenElement);
  await page.click('#pc-screen');
  await wait(()=>!document.fullscreenElement);
  await shot('graphics');
  await page.click('#pc-panel .dismiss');
  const seq=await page.evaluate(()=>journey.combat.fighter.seq);
  await page.click('#pc-gear');
  await page.waitForSelector('#pc-panel[open]');
  await k.press('Escape');
  await page.waitForSelector('#pc-panel',{state:'hidden'});
  assert.equal(await page.evaluate(()=>journey.combat.fighter.seq),seq,'settings are local, never a combat intent');
  await wait(()=>document.querySelector('#pc-perf').textContent.includes('P95'));
  await k.down('w');
  assert.ok(await page.evaluate(()=>!journey.motion.keys.has('KeyW')));
  await k.up('w');await k.down('ArrowUp');
  await wait(()=>journey.motion.body.walking);
  await k.up('ArrowUp');await k.down('c');
  await wait(()=>journey.motion.body.crouched);
  await k.up('c');
  await wait(()=>!journey.motion.body.crouched&&!journey.motion.keys.size);
  for(const [width,height] of [[1920,810],[1024,768],[880,580],[1280,720]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(240);
    const layout=await page.evaluate(()=>{
      const box=id=>document.querySelector(id).getBoundingClientRect();
      const radar=box('#radar'),v=box('#vitals'),w=box('#pc-weapon'),r=box('#duel-reticle'),h=box('#hotbar');
      return {inside:radar.width>0&&radar.bottom<v.top&&v.left>=0&&w.right<=innerWidth&&v.right<h.left&&h.right<w.left,
        centered:Math.abs(r.left+r.width/2-innerWidth/2)<1&&Math.abs(r.top+r.height/2-innerHeight/2)<1};
    });
    assert.deepEqual(layout,{inside:true,centered:true},width+'×'+height);
    if(width===880)await shot('compact');
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await wait(()=>window.journey&&document.querySelector('#train.rendered'));
  assert.ok(await page.evaluate(()=>{
    const d=journey.settings.desktop;
    return d.fov===89&&d.bindings.forward==='ArrowUp'&&d.opacity===84&&d.shape==='ring'&&d.ads===51&&
      d.sensitivity===120&&d.vertical===70&&d.fps&&!journey.world.stats().aa&&d.resolution===75;
  }));
  console.log('Desktop bindings, FOV, sensitivity, crosshair, HUD, resolution, AA, shadows, FPS, fullscreen and persistence OK');
  assert.deepEqual(errors,[]);
}catch(error){
  console.error(errors,await measure().catch(()=>null));
  await shot('failure');
  throw error;
}finally{await browser.close();}
