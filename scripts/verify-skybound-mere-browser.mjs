// Run against the local Vite dev server. Both tabs use actual room signalling.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {localBookFixture} from './skybound-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.SKYBOUND_URL || 'http://127.0.0.1:5188/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const region=process.argv[2]||'mere';
assert.ok(['mere','frost'].includes(region));
const address=base+'#room='+region.toUpperCase()+Date.now();
const dir='.shots/'+region+'/ride';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
async function arrive(quality){
  const p=await browser.newPage({viewport:quality==='low'?{width:390,height:844}:{width:1366,height:768}});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,512));});
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
  await localBookFixture(p,address);
  await p.addInitScript(q=>{
    localStorage.setItem('train2.quality',q);
    localStorage.setItem('train2.cycle','0');
  },quality);
  p.setDefaultTimeout(60000);
  await p.goto(address,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#train.rendered');
  await p.click('#destination');
  if(region==='frost')await p.click('#plane button[data-id="-1,-1"]');
  await p.waitForSelector('#'+region+'-view');
  await p.screenshot({path:dir+'/chart-'+quality+'.jpg',quality:94});
  await p.click('#'+region+'-view');
  await p.waitForFunction(r=>journey.world.stats()[r]==='ready' && !journey.world.stats().pending && journey.motion.body.mode==='view',region);
  await p.waitForTimeout(900);
  await p.screenshot({path:dir+'/ride-'+quality+'.jpg',quality:96});
  return p;
}
try {
  const a=await arrive('high'),b=await arrive('low');
  for(const p of [a,b]) await p.waitForSelector('#multiplayer.lit',{state:'attached'});
  const trace=p=>p.evaluate(async r=>{
    const {parts,routes}=await import('./'+r+'/plan.js'),{ground}=await import('./land.js');
    const {train:t}=journey;
    return {parts,ways:routes.flat().map(([x,z])=>ground(x,z)),train:[t.x,t.y,t.z,t.yaw]};
  },region);
  const [aa,bb]=await Promise.all([trace(a),trace(b)]);
  assert.deepEqual(aa,bb);
  console.log('Two clients at',aa.train,'identical',aa.parts.length,'structures and',aa.ways.length,'road anchors');
  await a.click('[data-action="back"]');
  await b.click('[data-action="back"]');
  await a.click('[data-action="walk"]');
  await a.keyboard.down('w');
  await a.waitForTimeout(540);
  await a.keyboard.up('w');
  assert.equal(await b.evaluate(()=>journey.motion.body.mode),'seat');
  await a.keyboard.press('c');
  await b.waitForFunction(()=>journey.world.curtainsClosed);
  await a.keyboard.press('c');
  await b.waitForFunction(()=>!journey.world.curtainsClosed);
  await a.evaluate(()=>journey.go('cab'));
  await a.waitForFunction(()=>!journey.motion.transitioning);
  await a.waitForTimeout(630);
  await a.screenshot({path:dir+'/cab.jpg',quality:96});
  await a.evaluate(()=>journey.drive.speed(30));
  await a.waitForFunction(()=>journey.train.speed>6);
  await a.evaluate(()=>journey.drive.stop());
  await a.waitForFunction(()=>journey.train.speed===0);
  await b.close();
  await a.evaluate(async r=>{
    const {capitals}=await import('./atlas.js');
    journey.drive.approach(capitals[r==='frost'?0:3]);
  },region);
  await a.waitForFunction(r=>journey.world.stats()[r]==='unloaded',region);
  // Use the normal landing search, not a manually assigned landed flag.
  await a.evaluate(async r=>{
    const {clearing,overlook}=await import('./'+r+'/plan.js');
    journey.drive.overlook(r==='frost'?overlook:{...clearing,y:65,yaw:0});
  },region);
  await a.waitForFunction(r=>journey.world.stats()[r]==='ready' && !journey.world.stats().pending,region);
  const landing=await a.evaluate(()=>{
    const {drive,train}=journey;
    drive.land();
    for(let i=0;i<600&&!train.landed;i++) drive.update(.04);
    return {x:train.x,y:train.y,z:train.z,landed:train.landed};
  });
  console.log('Wild landing',landing);
  assert.ok(landing.landed);
  assert.deepEqual(errors,[]);
} finally {
  if(errors.length) console.error(errors);
  await browser.close();
}
