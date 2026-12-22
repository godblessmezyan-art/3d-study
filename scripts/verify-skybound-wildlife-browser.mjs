import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {sites} from '../apps/web/train/ecology/sites.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[];
try {
  await mkdir('.shots',{recursive:true});
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(35000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200));});
  await localBookFixture(p,address);
  await p.goto(address,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#train.rendered');
  for(const {species} of sites.filter(s=>!['titan','dragon'].includes(s.species))) {
    await p.keyboard.press('b');
    await p.locator('#hunts-tab').tap();
    assert.ok(await p.evaluate(()=>document.querySelector('#adventure nav').scrollWidth<=document.querySelector('#adventure').clientWidth));
    await p.locator('#visit-'+species).tap();
    await p.waitForFunction(id=>journey.world.wild.stats().filter(f=>f.species===id&&f.details&&f.clip).length>=(id==='wolf'?3:1),species);
    await p.waitForTimeout(1200);
    const current=await p.evaluate(id=>journey.world.wild.stats().filter(f=>f.species===id),species);
    console.log(species,current);
    assert.equal(new Set(current.map(f=>f.id)).size,current.length);
    if(species==='whale'){
      assert.ok(current.some(f=>f.clip==='Stride'));
      await p.waitForFunction(()=>journey.world.wild.migration()&&journey.motion.eye.fov<=55);
    }
    await p.screenshot({path:'.shots/wild-'+species+'.jpg',quality:90});
    if(species==='whale'){
      await p.keyboard.down('ArrowRight');
      try {await p.waitForFunction(()=>journey.motion.eye.fov>55);}
      finally {await p.keyboard.up('ArrowRight');}
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Mobile offline journey, all four habitats, skins and migration OK');
} finally {await browser.close();}
