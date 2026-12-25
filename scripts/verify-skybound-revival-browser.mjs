import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu','--enable-unsafe-swiftshader']});
await mkdir('.shots/revival',{recursive:true});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1050,height:660}});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  page.on('console',m=>{if(m.type()==='error'||/retry|PropertyBinding/.test(m.text())){errors.push(m.text());console.error(m.text().slice(-900));}});
  await localBookFixture(page,url);
  await page.addInitScript(()=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered',{timeout:60000});
  await page.keyboard.press('b');
  await page.click('#hunts-tab');
  await page.click('#visit-bandit');
  await page.waitForFunction(()=>journey.world.wild.stats().some(f=>f.species==='bandit'));
  console.log('Journal → Dawn Road');
  const results={};
  for(const [name,x,z,tx,tz,hour,pitch] of [
    ['lake',56,-106,56,-121,10,-.34],['river',399,360,418,356,12,-.34],
    ['village',618,268,610,270,10,-.16],['road',52,326,61,326,12,-.11],
    ['wreck',59,331,59,337,12,-.22],['woods',355,171,355,166,13,-.16],
    ['cemetery',1075,460,1078,450,12,-.12],['night',1075,460,1078,450,22,-.12],
    ['altar',686,-191,685,-197,22,-.19],['peak',268,-208,308,-185,10,.15],
    ['tree',250,737,245,732,17,-.13]
  ]){
    await page.evaluate(({x,z,tx,tz,hour,pitch})=>{
      const {motion,train}=journey;
      const slider=document.getElementById('hour');
      slider.value=hour;slider.dispatchEvent(new Event('input'));
      Object.assign(train,{x:x-40,z:z+25,yaw:0,speed:0,landed:true});
      Object.assign(motion.body,{mode:'field',x:40,z:-25,yaw:Math.atan2(x-tx,z-tz),pitch,grounded:true,dropping:false});
      Object.assign(motion.eye,{x:40,z:-25,yaw:motion.body.yaw,pitch});
    },{x,z,tx,tz,hour,pitch});
    await page.waitForTimeout(3250);
    const data=await page.evaluate(()=>({loc:journey.motion.location(),hour:journey.hour,records:journey.world.wild.surroundings()}));
    results[name]=data.records;
    console.log(name,data.loc.x,data.loc.z,data.hour,[...new Set(data.records.map(a=>a.species))].join(','));
    await page.screenshot({path:'.shots/revival/'+name+'.jpg',quality:91});
  }
  assert.deepEqual(errors,[]);
  for(const [key,expected] of Object.entries({lake:['silver','carp','bass','trout'],river:['duck','otter','frog'],
    village:['cow','horse'],road:['bandit','patrol'],woods:['camp'],cemetery:['grave','skeleton'],night:['revenant','ghost'],
    peak:['eagle','griffin'],tree:['spirit']}))
    assert.ok(results[key].some(a=>expected.includes(a.species)),key);
} finally {await browser.close();}
