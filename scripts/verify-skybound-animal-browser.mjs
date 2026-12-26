import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {equipFromPack} from './skybound-controls.mjs';
import {penPoint} from '../apps/web/train/valley/plan.js';
import {creature} from '../apps/web/train/ecology/registry.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1050,height:660}});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:35000});
const shot=name=>page.screenshot({path:'.shots/animal-'+name+'.jpg',quality:88});
const sheep=creature('sheep');
try {
  await mkdir('.shots',{recursive:true});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.quality','low');
    localStorage.setItem('train2.motion','0');
  });
  await page.goto(url+'#room=FAUNA'+Date.now().toString(36),{waitUntil:'domcontentloaded'});
  await wait(()=>window.journey?.multiplayer.connected&&document.querySelector('#train.rendered'));
  await page.keyboard.press('m');
  await page.click('#arena-view');
  await wait(()=>journey.train.z===82);
  await page.keyboard.press('l');
  await wait(()=>journey.train.landed);
  await page.evaluate(()=>journey.life.disembark());
  await wait(()=>journey.motion.onFoot&&journey.life.me.field);

  // Set only the starting pose at the open gate. Target selection, arrows,
  // damage and the despawn all go through the actual room and combat UI.
  await page.evaluate(({x,z})=>{
    journey.motion.restore({x,z,yaw:Math.PI/2,pitch:-.18});
    journey.life.sendState(true);
  },penPoint(8,0));
  await wait(()=>journey.world.wild.candidates(journey.motion.location()).filter(f=>f.species==='sheep').length===9);
  await page.keyboard.press('v');
  await equipFromPack(page,'bow');
  await wait(()=>journey.combat.state.fighters[0].weapon==='bow');
  await page.locator('#duel-lock').click();
  const title=page.locator('#duel-title');
  for(let i=0;i<50&&(await title.textContent())!==sheep.name;i++)await page.keyboard.press('t');
  assert.equal(await title.textContent(),sheep.name);
  const health=page.locator('#duel-enemy b');
  assert.ok(await health.isVisible());
  assert.equal(Number(await health.textContent()),sheep.hp);
  assert.equal(await page.locator('#duel-hunt').textContent(),'狩猎');
  await shot('preview');
  await page.click('#duel-hunt');
  await wait(()=>journey.combat.state.mode==='hunt'&&journey.world.battle.stats().locked);
  const [target]=await page.evaluate(()=>journey.combat.state.targets);
  assert.equal(target.species,'sheep');
  assert.equal(target.health,sheep.hp);
  await page.click('#duel-attack');
  await wait(()=>journey.combat.state.targets[0].health<journey.combat.state.targets[0].max);
  const hp=await page.evaluate(()=>journey.combat.state.targets[0].health);
  assert.ok(hp>0&&hp<sheep.hp);
  assert.equal(Number(await health.textContent()),hp);
  await shot('hit');
  await page.click('#duel-attack');
  await wait(()=>journey.combat.state.phase==='result');
  const result=await page.evaluate(()=>journey.combat.state);
  assert.equal(result.targets.length,1);
  assert.equal(result.targets[0].id,target.id);
  assert.equal(result.targets[0].state,'dead');
  assert.equal(result.targets[0].health,0);
  assert.ok(!result.fighters[0].receipts);
  await shot('dead');
  await wait(()=>journey.combat.state.phase==='peace');
  const remaining=await page.evaluate(()=>journey.world.wild.candidates(journey.motion.location())
    .filter(f=>f.species==='sheep').map(f=>f.id));
  assert.equal(remaining.length,8);
  assert.ok(!remaining.includes(target.id));
  assert.deepEqual(errors,[]);
  console.log('Pasture preview, target switching, locked shots, shared HP',sheep.hp,hp,0,'and individual cooldown OK');
} catch(e) {
  await shot('failure');
  console.error(errors,await page.evaluate(()=>({position:window.journey?.motion.location(),
    phase:window.journey?.combat.state?.phase,header:document.querySelector('#duel-header')?.innerText})));
  throw e;
} finally {await browser.close();}
