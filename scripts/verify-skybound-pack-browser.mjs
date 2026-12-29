import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {openSideDoor,summonAndBoard} from './skybound-controls.mjs';
import {saveKey} from '../apps/web/train/adventure/ledger.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[];
async function visit(mobile=false) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1260,height:800},isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(45000);
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,240));console.error(errors.at(-1));}});
  await p.addInitScript(({saveKey,mobile})=>{
    localStorage.setItem('train2.quality','low');
    // A nearly complete milestone makes this a short real flight.
    if(!mobile && !localStorage.getItem(saveKey))localStorage.setItem(saveKey,JSON.stringify({version:2,fleet:{metres:994}}));
  },{saveKey,mobile});
  await localBookFixture(p,address);
  await p.goto(address,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#train.rendered');
  await summonAndBoard(p,mobile);
  return p;
}
async function shot(p,id) {
  await p.screenshot({path:'.shots/pack-'+id+'.jpg',quality:92});
  const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll('#pack[open],#pack-body section,#pack-body button,.mast'))
    .filter(n=>n.scrollWidth>n.clientWidth+2 || n.getBoundingClientRect().right>innerWidth+1)
    .map(n=>n.id||n.className));
  assert.deepEqual(overflow,[],id+' width');
}
async function movingJumps(p) {
  const input=await p.context().newCDPSession(p);
  const touch=(type,...touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  const point=async(selector,id,ratio=.5)=>{
    const {x,y,width,height}=await p.locator(selector).boundingBox();
    return {id,x:x+width/2,y:y+height*ratio};
  };
  await p.evaluate(()=>{journey.settings.reduced=true;journey.go('walk');});
  await p.waitForSelector('#joystick');
  for(const mode of ['walk','field','bike','mech']) {
    if(mode==='field')await p.evaluate(()=>{
      journey.go('field');
      journey.motion.restore({x:0,z:24,y:0,yaw:0,pitch:0});
    });
    if(mode==='bike'||mode==='mech') {
      await p.tap('#pack-open');
      await p.tap('#fleet-tab');
      await p.tap('#vehicle-'+mode);
      await p.tap('#ride-vehicle');
      await p.waitForFunction(id=>journey.motion.body.mount===id,mode);
    }
    const stick=await point('#joystick',1,.22),jump=await point('#jump',2);
    await touch('touchStart',stick);
    await p.waitForFunction(()=>journey.motion.body.speed>0);
    // The Bell dock faces west. Cabin Z is local, outdoor travel uses world Z.
    const before=await p.evaluate(()=>journey.motion.body.mode==='field'?journey.motion.location().z:journey.motion.body.z);
    await touch('touchStart',stick,jump);
    await p.waitForFunction(()=>!journey.motion.body.grounded && journey.motion.body.verticalVelocity>0,null,{timeout:2500});
    await touch('touchEnd',jump);
    await p.waitForFunction(z=>{
      const {motion}=journey;
      const current=motion.body.mode==='field'?motion.location().z:motion.body.z;
      return current<z && motion.stick.y<0 && !motion.body.grounded;
    },before,{timeout:2500});
    await touch('touchEnd');
    await p.waitForFunction(()=>journey.motion.body.grounded && !journey.motion.stick.y);
  }
  await input.detach();
  console.log('Two-finger joystick + jump, independent releases in coach, on foot, bike and mech OK');
}
async function readHere(p,touch=false) {
  const press=s=>touch?p.tap(s):p.click(s);
  const position=()=>p.evaluate(()=>{
    const {motion,life,world}=journey;
    const {mode,x,z}=motion.body;
    return [mode,x,z,life.me.place,world.adventure.state.bag.pear];
  });
  const before=await position();
  await press('#item-book');
  await shot(p,touch?'touch-book':'field-book');
  await press('#use-item');
  await p.waitForSelector('.tr-reader.tr-reading:not([hidden])');
  if(process.env.SKYBOUND_FIXTURE)await p.waitForSelector('.tr-body article h1');
  assert.equal(await p.isVisible('#pack'),false);
  assert.equal(await p.isVisible('.tr-reader [data-look]'),false);
  if(before[0]==='seat')assert.ok(await p.evaluate(()=>journey.pose.page>.9&&!journey.motion.body.holdingBook));
  assert.equal(await p.evaluate(()=>document.querySelector('#train').inert),true);
  await press('.tr-reader [data-leave]:visible');
  await p.waitForFunction(()=>!document.querySelector('#train').inert);
  assert.deepEqual(await position(),before);
}
try {
  await mkdir('.shots',{recursive:true});
  const p=await visit();
  const key=k=>p.keyboard.press(k),click=id=>p.locator('#'+id).click();
  await key('i');
  await shot(p,'items');
  await click('use-item');
  assert.equal(await p.evaluate(()=>journey.world.adventure.state.bag.pear),2);
  await click('use-item');
  assert.ok(await p.isDisabled('#use-item'));
  await click('item-lantern');
  await click('use-item');
  await p.waitForFunction(()=>journey.world.gear().light>3.5);
  await shot(p,'lantern');
  await click('item-glass');
  await click('use-item');
  await p.waitForFunction(()=>journey.world.gear().zoom>2.7);
  await key('Escape');
  await p.waitForFunction(()=>journey.world.gear().zoom<1.05);
  await key('i');
  await click('pack-market-link');
  assert.ok(await p.isVisible('#bag-page'));
  await click('manage-pack');
  await key('k');
  await click('paint-ruby');
  assert.ok(await p.isDisabled('#equip-vehicle'));
  await click('vehicle-ufo');
  assert.ok(await p.isDisabled('#vehicle-locked'));
  assert.match(await p.innerText('#vehicle-ufo'),/未解锁/);
  assert.match(await p.innerText('#vehicle-locked'),/解锁条件\s*？？？/);
  assert.doesNotMatch(await p.innerText('#pack'),/即将|暂未|敬请|预告/);
  assert.equal(await p.locator('#equip-vehicle').count(),0);
  await shot(p,'ufo');
  await key('k');
  await key('Shift+3');
  await p.waitForFunction(()=>journey.motion.body.mode==='cab'&&!journey.motion.transitioning);
  await click('power');
  await p.waitForFunction(()=>journey.world.adventure.fleet.data.metres>=1000);
  await key('k');
  await click('paint-ruby');
  await click('equip-vehicle');
  await p.waitForFunction(()=>journey.world.coach.paint===0x922f35);
  await shot(p,'fleet');
  await click('pack-view');
  await p.waitForFunction(()=>journey.motion.body.mode==='view');
  await key('h');
  await p.waitForTimeout(550);
  await p.screenshot({path:'.shots/pack-coach.jpg',quality:92});
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForSelector('#train.rendered');
  await summonAndBoard(p);
  await p.waitForFunction(()=>journey.world.coach.paint===0x922f35);
  assert.deepEqual(await p.evaluate(()=>{const a=journey.world.adventure;
    return [a.inventory.data.claimed,a.inventory.data.lantern,a.inventory.zoom,a.state.bag.pear,a.fleet.data.active];
  }),[true,true,false,1,'train']);
  await key('k');
  await click('paint-jade');
  await click('equip-vehicle');
  await p.waitForFunction(()=>journey.world.coach.paint===0x0a3935);
  await click('pack-view');
  await key('l');
  await p.waitForFunction(()=>!journey.train.landed && journey.train.altitude>5);
  await key('l');
  // Run the stock landing controller at a fixed step to shorten the descent.
  assert.ok(await p.evaluate(()=>{
    for(let i=0;i<650 && !journey.train.landed;i++)journey.drive.update(.08);
    return journey.train.landed;
  }));
  await openSideDoor(p);
  await key('s');
  await p.waitForFunction(()=>journey.motion.body.mode==='walk');
  await openSideDoor(p);
  await p.keyboard.down('w');
  try {await p.waitForSelector('#train[data-view=field]');}
  finally {await p.keyboard.up('w');}
  await p.waitForFunction(()=>journey.motion.body.mode==='field' && !journey.motion.transitioning);
  await key('i');
  await readHere(p);
  await key('z');
  await click('ride-vehicle');
  await p.waitForFunction(()=>journey.motion.body.mount==='bike');
  await key('k');
  await click('vehicle-mech');
  await shot(p,'mech');
  await click('ride-vehicle');
  await p.waitForFunction(()=>journey.motion.body.mount==='mech');
  await key('Space');
  await p.waitForFunction(()=>journey.motion.body.y-journey.motion.body.floorY>3);
  await p.waitForFunction(()=>journey.motion.onFoot);
  await key('z');
  assert.equal(await p.evaluate(()=>journey.motion.body.mount),null);
  await key('z');
  await click('ride-vehicle');
  assert.equal(await p.evaluate(()=>journey.motion.body.mount),'mech');
  await key('k');
  await click('vehicle-train');
  await click('pack-board');
  await p.waitForFunction(()=>journey.motion.body.mode==='walk' && !journey.motion.transitioning);
  assert.equal(await p.evaluate(()=>journey.motion.body.mount),null);
  // Use a hillside to check that the full models are rendered away from the train.
  await p.evaluate(()=>{
    journey.settings.reduced=true;
    journey.go('field');
    journey.motion.restore({x:315,z:46,y:80,yaw:1.2,pitch:0});
  });
  await key('z');
  await click('ride-vehicle');
  await p.waitForFunction(()=>journey.world.rides().local==='mech');
  await p.waitForTimeout(700);
  await shot(p,'mech-field');
  await key('k');
  await click('vehicle-bike');
  await click('ride-vehicle');
  await p.waitForFunction(()=>journey.world.rides().local==='bike');
  await p.evaluate(()=>journey.motion.drag(1.22,0));
  await p.waitForTimeout(400);
  await shot(p,'bike-field');
  await key('v');
  await p.waitForSelector('#train.armed');
  assert.equal(await p.evaluate(()=>journey.motion.body.mount),null);
  await key('z');
  assert.equal(await p.evaluate(()=>journey.motion.body.mount),null);
  console.log('Ground vehicle pickup, high jump, quick recall, boarding, terrain models and combat separation OK');
  console.log('Desktop pack, market, lamp, zoom, real flight unlock, paint switch, reload and disembark/board OK');
  await p.close();

  const m=await visit(true);
  const tap=id=>m.locator('#'+id).tap();
  await tap('pack-open');
  await shot(m,'touch-items');
  await tap('use-item');
  await tap('group-3');
  assert.ok(await m.isVisible('#pack-jobs'));
  await tap('group-2');
  await tap('item-tea');
  await tap('use-item');
  assert.ok(await m.evaluate(()=>journey.world.adventure.inventory.data.tea>0));
  await tap('group-1');
  await tap('item-glass');
  await tap('use-item');
  await m.waitForFunction(()=>journey.world.gear().zoom>2.7);
  await tap('gear-status');
  await m.waitForFunction(()=>journey.world.gear().zoom<1.05);
  await tap('pack-open');
  await tap('fleet-tab');
  await tap('paint-indigo');
  await shot(m,'touch-fleet');
  await tap('vehicle-ufo');
  await shot(m,'touch-ufo');
  assert.ok(await m.isDisabled('#vehicle-locked'));
  assert.equal(await m.evaluate(()=>journey.world.adventure.fleet.data.active),'train');
  await m.setViewportSize({width:320,height:568});
  await tap('vehicle-train');
  await shot(m,'narrow');
  await tap('vehicle-mech');
  await shot(m,'narrow-mech');
  assert.ok(await m.evaluate(()=>document.querySelector('#ride-vehicle').getBoundingClientRect().bottom<=
    document.querySelector('#pack').getBoundingClientRect().bottom));
  await tap('ride-vehicle');
  assert.equal(await m.evaluate(()=>journey.world.adventure.fleet.data.ground),'mech');
  await tap('items-tab');
  await shot(m,'narrow-items');
  await readHere(m,true);
  await m.route('**/digital-study/api/books',route=>route.fulfill({json:[]}));
  await m.reload({waitUntil:'domcontentloaded'});
  await m.waitForSelector('#train.rendered');
  assert.equal(await m.evaluate(()=>journey.world.adventure.fleet.data.ground),'mech');
  await tap('pack-open');
  await tap('item-book');
  await tap('use-item');
  await m.waitForSelector('.tr-body article h1');
  assert.equal(await m.innerText('.tr-body article h1'),'最后一张车票');
  await m.tap('.tr-reader [data-leave]:visible');
  await m.waitForFunction(()=>!document.querySelector('#train').inert&&!journey.pose.page);
  await summonAndBoard(m,true);
  await movingJumps(m);
  assert.deepEqual(errors,[]);
  console.log('Mobile touch controls, tea, zoom, locked livery and UFO preview, 320px layout OK');
} finally {await browser.close();}
