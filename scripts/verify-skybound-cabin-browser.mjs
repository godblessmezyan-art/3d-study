import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {saveKey} from '../apps/web/train/adventure/ledger.js';
import {localBookFixture} from './skybound-fixture.mjs';
import {menuTool,openSideDoor,summonAndBoard} from './skybound-controls.mjs';
import {vista} from '../apps/web/train/bell/grade.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='LIFE'+Date.now().toString(36);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...(process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[],pages=[];
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:90000});
async function shot(page,id) {
  await page.waitForTimeout(process.env.SKYBOUND_GPU?520:1500);
  await page.screenshot({path:'.shots/cabin-'+id+'.jpg',quality:88});
}
const button=(page,id)=>page.locator('.base [data-action="'+id+'"]');
const mode=(page,id)=>page.waitForFunction(id=>journey.motion.body.mode===id && !journey.motion.transitioning && !journey.life.pending,id,{timeout:18000});
const place=(page,id)=>wait(page,id=>journey.life.me.place===id,id);
const step=msg=>console.log(new Date().toISOString(),msg);

async function open(mobile) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:880,height:580},hasTouch:mobile,isMobile:mobile});
  pages.push(p);
  p.setDefaultTimeout(90000);
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,250));errors.push(m.text().slice(0,250));}});
  await p.addInitScript(({saveKey})=>{
    localStorage.setItem(saveKey,JSON.stringify({version:2,fleet:{metres:995}}));
    localStorage.setItem('train2.quality','low');
    window.actions=[];
    for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
      const button=e.target.closest('button');
      if(button)actions.push(type+' '+(button.dataset.action || button.id));
    },true);
    // Drop a real transport without clearing sessionStorage or reloading the page.
    const Original=WebSocket;
    window.WebSocket=class extends Original {
      constructor(...args){super(...args);if(this.url.includes('/train-multiplayer?'))window.testSocket=this;}
    };
  },{saveKey});
  await localBookFixture(p,address);
  await p.goto(address+'#room='+room,{waitUntil:'domcontentloaded'});
  await wait(p,()=>window.journey?.multiplayer.connected && document.querySelector('#train.rendered'));
  if(!process.env.SKYBOUND_GPU) {
    // Let software rendering share the CPU with the other client. Keep
    // simulation and input at rAF cadence. Only throttle GPU submissions.
    await p.evaluate(()=>{
      const {world}=journey,draw=world.draw;
      let last=performance.now();
      world.draw=(dt,t,pose,hour,render,freight)=>{
        const now=performance.now();
        const submit=render && now-last>1200;
        if(submit)last=now;
        return draw(dt,t,pose,hour,submit,freight);
      };
    });
  }
  step(mobile?'touch client rendered':'desktop client rendered');
  return p;
}
async function aisle(p,x,z,yaw) {
  await mode(p,'walk');
  // Start each walk at a known spot. All interactions use real input.
  await p.evaluate(([x,z,yaw])=>{
    for(const target of [journey.motion.body,journey.motion.eye])Object.assign(target,{x,z,yaw,pitch:-.1});
  },[x,z,yaw]);
}
try {
  await mkdir('.shots',{recursive:true});
  const a=await open(false),b=await open(true);
  assert.notEqual(a.context(),b.context());
  await wait(a,()=>journey.life.cabin.people.length===2 && journey.world.peer().target);
  for(const p of pages){
    assert.ok(await p.evaluate(v=>journey.train.stowed && journey.motion.onFoot && !journey.world.coach.group.visible &&
      Math.abs(journey.motion.location().x-v.x)<.01 && !journey.life.me.place,vista));
  }
  await summonAndBoard(b,true);
  await wait(a,()=>!journey.train.stowed && journey.world.coach.group.visible);
  assert.ok(await a.evaluate(v=>Math.abs(journey.motion.location().x-v.x)<.01,vista));
  await menuTool(a,'[data-action=return]');
  await a.keyboard.press('e');
  await mode(a,'walk');
  await a.keyboard.press('Shift+1');
  await place(a,'desk');
  await mode(a,'seat');
  step('Both players start in the market, one shared train summoned from the touch backpack, boarding OK');
  await Promise.all(pages.map(p=>wait(p,()=>journey.world.peer().visible)));
  // At the radio-side edge of the doorway the relay must accept the same
  // reach as the touch client, even though the centre is farther away.
  await aisle(b,-.42,-4.55,0);
  await wait(b,()=>journey.world.hit(innerWidth/2,innerHeight/2)==='cabDoor');
  await b.locator('#scene').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.world.cabDoorOpen && journey.world.coach.cabDoor.gap>.6)));
  await b.locator('#context-action[data-action="cabDoor"]').tap();
  await Promise.all(pages.map(p=>wait(p,()=>!journey.world.cabDoorOpen && journey.world.coach.cabDoor.gap===0)));
  step('touch cab door at left leaf, shared opening and closing OK');
  await button(a,'walk').click();
  await aisle(a,0,-4.2,-Math.PI/2);
  await aisle(b,0,-4.2,-Math.PI/2);
  for(const p of pages)await wait(p,()=>document.querySelector('#context-action').dataset.action==='starboard');
  await Promise.all([a.keyboard.press('e'),b.locator('#context-action').tap()]);
  for(const p of pages)await wait(p,()=>journey.life.cabin.people.filter(p=>p.place==='starboard').length===1);
  const winner=await a.evaluate(()=>journey.life.me.place==='starboard')?a:b;
  const loser=winner===a?b:a;
  await mode(winner,'lounge');
  await mode(loser,'walk');
  await wait(loser,()=>journey.world.peer().pose?.mode==='lounge' && journey.world.peer().visible);
  assert.equal(await loser.evaluate(()=>journey.train.speed),0);
  await shot(loser,'seat');
  step('stationary train, seat contention and remote seated pose OK');
  await button(winner,'walk').click();
  await aisle(b,0,3.15,Math.PI);
  await wait(b,()=>document.querySelector('#context-action').dataset.action==='bedDoor');
  const input=await b.context().newCDPSession(b);
  const touch=(type,...touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  const pushStick=async()=>{
    const rect=await b.locator('#joystick').boundingBox();
    await touch('touchStart',{id:1,x:rect.x+rect.width/2,y:rect.y+rect.height*.15});
  };
  await wait(b,()=>journey.world.hit(innerWidth/2,innerHeight/2)==='bedDoor');
  await shot(b,'door');
  await pushStick();
  await wait(b,()=>journey.motion.body.z>3.5 && !journey.motion.body.walking);
  await touch('touchEnd');
  assert.ok(await b.evaluate(()=>journey.motion.body.z<3.74));
  await b.locator('#context-action').tap();
  await wait(a,()=>journey.world.bedDoorOpen && journey.world.coach.bedDoor.gap>.6);
  await wait(b,()=>journey.world.coach.bedDoor.gap>.6);
  await pushStick();
  await wait(b,()=>journey.motion.body.z>4.6);
  await touch('touchEnd');
  await aisle(b,0,4.85,0);
  await wait(b,()=>document.querySelector('#context-action').dataset.action==='bedDoor');
  await b.locator('#context-action').tap();
  await wait(a,()=>!journey.world.bedDoorOpen && journey.world.coach.bedDoor.gap===0);
  await aisle(b,0,5.3,Math.PI/2);
  await wait(b,()=>document.querySelector('#context-action').dataset.action==='lamp');
  await b.locator('#context-action').tap();
  await wait(a,()=>!journey.world.lampOn && journey.world.coach.glow<.05);
  step('touch bedroom door, passage and light OK');
  await aisle(a,0,-7.3,0);
  await button(a,'helm').click();
  await mode(a,'cab');
  await a.locator('#power').click();
  await wait(b,()=>journey.train.speed>2);
  const heading=await b.evaluate(()=>journey.train.yaw);
  await a.keyboard.down('a');
  await wait(b,yaw=>Math.abs(journey.train.yaw-yaw)>.12,heading);
  await a.keyboard.up('a');
  await aisle(b,.35,5.25,Math.PI);
  await pushStick();
  await wait(a,()=>journey.world.peer().pose?.speed>1 && journey.train.speed>2);
  await wait(b,()=>journey.motion.body.z>6.45);
  await touch('touchEnd');
  await touch('touchStart',{id:1,x:105,y:360});
  await touch('touchMove',{id:1,x:268,y:360});
  await touch('touchEnd');
  const z=await b.evaluate(()=>journey.motion.body.z);
  await wait(a,z=>Math.abs((journey.world.peer().pose?.z||0)-z)<.01,z);
  await wait(a,()=>Math.abs(journey.world.peer().pose.yaw-Math.PI/2)<.03);
  await wait(b,()=>document.querySelector('#context-action').dataset.action==='bed');
  await b.locator('#context-action').tap();
  await mode(b,'bed');
  await menuTool(b,'#sound',true);
  assert.equal(await b.locator('#sound').getAttribute('aria-pressed'),'true');
  await button(b,'sleep').tap();
  await wait(b,()=>journey.pose.quiet>.99 && journey.life.rest==='sleep');
  await wait(a,()=>journey.world.peer().pose?.rest==='sleep' && journey.world.peer().tilt>1.5);
  const before=await a.evaluate(()=>[journey.hour,journey.train.odometer,journey.world.peer().position]);
  await shot(b,'sleep');
  await button(a,'walk').click();
  await aisle(a,.32,5.42,Math.PI);
  await shot(a,'traveler');
  const after=await a.evaluate(()=>[journey.hour,journey.train.odometer,journey.world.peer().position]);
  assert.ok(after[0]-before[0]<.5 && after[1]>before[1],JSON.stringify({before,after}));
  assert.ok(Math.hypot(...after[2].map((v,i)=>v-before[2][i]))<.1,JSON.stringify({before,after}));
  await a.locator('#ask-wake').click();
  await wait(b,()=>document.querySelector('#sleep-message').textContent.includes('起床'));
  await b.locator('#wake').tap();
  await mode(b,'walk');
  step('moving train, turn, single sleep, local anchor, wake request and voluntary wake OK');
  await aisle(b,.35,6.7,Math.PI/2);
  await button(b,'bed').tap();
  await mode(b,'bed');
  await button(b,'sleep').tap();
  await wait(b,()=>journey.life.rest==='sleep');
  const id=await b.evaluate(()=>journey.multiplayer.id);
  await b.evaluate(()=>{window.dropped=testSocket;testSocket.close();});
  await wait(b,()=>testSocket!==dropped && journey.multiplayer.connected);
  assert.deepEqual(await b.evaluate(()=>[journey.multiplayer.id,journey.life.rest,journey.life.me.place,journey.world.lampOn]),[id,'sleep','inner',false]);
  step('socket reconnect, identity, berth, sleep and light restored');
  await aisle(a,.35,6.7,Math.PI/2);
  await button(a,'bed').click();
  await mode(a,'bed');
  await place(a,'outer');
  await button(a,'sleep').click();
  await Promise.all(pages.map(p=>wait(p,()=>journey.life.cabin.remaining>0)));
  await b.evaluate(()=>{window.dropped=testSocket;testSocket.close();});
  await wait(a,()=>journey.life.cabin.people.some(p=>p.away) && journey.life.cabin.remaining===0);
  await wait(b,()=>testSocket!==dropped && journey.multiplayer.connected && journey.life.rest==='sleep');
  await wait(a,()=>journey.life.cabin.remaining>0);
  step('disconnection paused unanimous time advance until the sleeper returned');
  for(const p of pages) {
    await mode(p,'walk');
    const hour=await p.evaluate(()=>journey.hour);
    assert.ok(hour>=6.44 && hour<7,String(hour));
  }
  step('two sleepers, common dawn and automatic rise OK');
  await aisle(b,.35,6.7,Math.PI/2);
  await button(b,'bed').tap();
  await mode(b,'bed');
  await button(b,'quick').tap();
  await wait(b,()=>journey.life.rest==='quick' && !journey.life.cabin.remaining);
  await mode(b,'walk');
  assert.ok(await b.evaluate(()=>journey.hour<7.5));
  step('quick rest OK');
  // Transfer the helm to the touch client without losing the cruise.
  await aisle(b,0,-7.3,0);
  await button(b,'helm').tap();
  await mode(b,'cab');
  await wait(a,id=>journey.life.cabin.pilot===id && !journey.life.canDrive(),id);
  assert.ok(await b.evaluate(()=>journey.life.canDrive() && journey.train.speed>2));
  await b.locator('#brake').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.train.speed===0)));
  step('touch pilot handover and shared braking OK');
  for(const page of pages)assert.ok(await page.evaluate(()=>journey.world.adventure.fleet.data.metres>=1000));
  await b.locator('#pack-open').tap();
  await b.locator('#use-item').tap();
  assert.equal(await b.evaluate(()=>journey.world.adventure.state.bag.pear),2);
  assert.equal(await a.evaluate(()=>journey.world.adventure.state.bag.pear),0);
  await b.locator('#fleet-tab').tap();
  await b.locator('#paint-ruby').tap();
  await b.locator('#equip-vehicle').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.world.coach.paint===0x922f35)));
  await a.keyboard.press('k');
  await a.locator('#paint-ruby').click();
  assert.ok(await a.isDisabled('#equip-vehicle'));
  assert.equal(await a.evaluate(()=>journey.world.adventure.fleet.data.paint),'jade');
  await b.locator('#paint-jade').tap();
  await b.locator('#equip-vehicle').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.world.coach.paint===0x0a3935)));
  assert.deepEqual(errors,[]);
  step('independent backpacks, passenger mileage, pilot-only livery and two-way switch OK, no page errors');

  // A passenger can leave a moving train. The pilot then jumps too, on touch.
  await Promise.all(pages.map(p=>p.locator('#pack .dismiss').click()));
  await b.evaluate(()=>journey.drive.overlook({x:0,y:100,z:0,yaw:0}));
  await b.locator('#power').tap();
  await wait(a,()=>journey.train.speed>2 && journey.train.y===100);
  await openSideDoor(a);
  await mode(a,'door');
  await wait(a,()=>journey.world.coach.door.position.z>1.2);
  await a.keyboard.press('Space');
  await wait(a,()=>journey.motion.body.dropping && journey.life.me.field);
  await wait(b,()=>journey.world.peer().pose?.dropping && !journey.life.canDrive());
  const trains=await Promise.all(pages.map(p=>p.evaluate(()=>{
    const {x,y,z,speed,landed}=journey.train;
    return {x,y,z,speed,landed};
  })));
  assert.deepEqual(trains[0],trains[1]);
  assert.equal(trains[0].speed,0);
  assert.equal(trains[0].landed,false);
  await openSideDoor(b,true);
  await pushStick();
  await wait(b,()=>journey.motion.body.dropping);
  await touch('touchEnd');
  await b.locator('#jump').tap();
  await wait(b,()=>journey.motion.body.gliding && journey.motion.body.verticalVelocity<0);
  await shot(b,'glide');
  await wait(a,()=>journey.motion.onFoot && journey.motion.body.health<100);
  assert.equal(await button(a,'board').count(),0);
  await a.keyboard.down('Shift');
  await a.keyboard.down('w');
  await wait(a,()=>journey.motion.body.speed>11 && +document.querySelector('#stamina-value').textContent<95);
  await wait(b,()=>journey.world.peer().pose?.speed>11);
  await a.keyboard.up('w');
  await a.keyboard.up('Shift');
  await shot(a,'vitals');
  await wait(a,()=>journey.motion.body.stamina===100 && journey.motion.body.health>40);
  await wait(b,()=>journey.motion.onFoot);
  await a.keyboard.press('z');
  await a.click('#ride-vehicle');
  await wait(a,()=>journey.world.rides().local==='bike');
  await wait(b,()=>journey.world.rides().peer==='bike');
  await a.keyboard.down('Shift');
  await a.keyboard.down('w');
  await wait(b,()=>journey.world.peer().pose?.speed>35);
  await a.keyboard.up('w');
  await a.keyboard.up('Shift');
  assert.equal(await a.evaluate(()=>journey.motion.body.stamina),100);
  // Drop the passenger so the existing touch pilot keeps the helm.
  await a.evaluate(()=>{window.dropped=testSocket;testSocket.close();});
  await wait(a,()=>testSocket!==dropped && journey.multiplayer.connected && journey.motion.body.mount==='bike');
  await wait(b,()=>journey.world.rides().peer==='bike');
  await b.tap('#pack-open');
  await b.tap('#fleet-tab');
  await b.tap('#vehicle-mech');
  await b.tap('#ride-vehicle');
  await wait(a,()=>journey.world.rides().peer==='mech');
  await shot(b,'mech');
  const stick=await b.locator('#joystick').boundingBox();
  await pushStick();
  await touch('touchMove',{id:1,x:stick.x+stick.width/2,y:stick.y-12});
  await wait(a,()=>journey.world.peer().pose?.speed>23);
  await touch('touchEnd');
  await b.tap('#ride-toggle');
  await wait(a,()=>!journey.world.peer().pose?.mount && !journey.world.rides().peer);
  assert.equal(await b.evaluate(()=>journey.motion.body.stamina),100);
  step('Personal ground vehicles, peer models, boosted keyboard and touch speeds, dismount OK');
  await menuTool(a,'[data-action=return]');
  await mode(a,'walk');
  assert.equal(await a.evaluate(()=>journey.motion.body.mount),null);
  await wait(b,()=>journey.motion.onFoot);
  assert.equal(await b.evaluate(()=>journey.motion.body.health),100);
  const rect=await b.locator('#joystick').boundingBox();
  await pushStick();
  await touch('touchMove',{id:1,x:rect.x+rect.width/2,y:rect.y-12});
  await wait(b,()=>journey.motion.body.running && journey.motion.body.stamina<98);
  await touch('touchEnd');
  await menuTool(b,'[data-action=return]',true);
  await mode(b,'walk');
  await wait(b,()=>journey.life.canDrive());
  assert.ok(await b.evaluate(()=>journey.train.speed===0 && !journey.train.landed));
  assert.deepEqual(errors,[]);
  step('air exit, shared hover, impact, touch glide, sprint, recovery and return OK');
} catch (error) {
  for(const page of pages) {
    console.log(await page.evaluate(()=>window.journey && ({mode:journey.motion.body,life:journey.life.cabin,
      actions:window.actions,pending:journey.life.pending,status:journey.multiplayer.status,tip:document.querySelector('#tip').textContent,peer:journey.world.peer()})).catch(()=>null));
    await shot(page,'failed-'+pages.indexOf(page)).catch(()=>{});
  }
  throw error;
} finally {await browser.close();}
