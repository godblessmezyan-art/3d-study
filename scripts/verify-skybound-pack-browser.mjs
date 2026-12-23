import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {openSideDoor} from './skybound-controls.mjs';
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
  return p;
}
async function shot(p,id) {
  await p.screenshot({path:'.shots/pack-'+id+'.jpg',quality:92});
  const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll('#pack[open],#pack-body section,#pack-body button,.mast'))
    .filter(n=>n.scrollWidth>n.clientWidth+2 || n.getBoundingClientRect().right>innerWidth+1)
    .map(n=>n.id||n.className));
  assert.deepEqual(overflow,[],id+' width');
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
  await key('3');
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
  await key('k');
  await click('pack-board');
  await p.waitForFunction(()=>journey.motion.body.mode==='walk' && !journey.motion.transitioning);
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
  await tap('items-tab');
  await shot(m,'narrow-items');
  await readHere(m,true);
  await m.route('**/digital-study/api/books',route=>route.fulfill({json:[]}));
  await m.reload({waitUntil:'domcontentloaded'});
  await tap('pack-open');
  await tap('item-book');
  await tap('use-item');
  await m.waitForSelector('.tr-body article h1');
  assert.equal(await m.innerText('.tr-body article h1'),'最后一张车票');
  await m.tap('.tr-reader [data-leave]:visible');
  assert.ok(!await m.evaluate(()=>document.querySelector('#train').inert));
  assert.deepEqual(errors,[]);
  console.log('Mobile touch controls, tea, zoom, locked livery and UFO preview, 320px layout OK');
} finally {await browser.close();}
