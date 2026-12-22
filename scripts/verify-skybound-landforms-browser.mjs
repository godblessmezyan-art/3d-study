// Run with the local Vite server, Playwright and the optional library fixture.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {capitals} from '../apps/web/train/atlas.js';
import {destinations} from '../apps/web/train/geology/exploration.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const mobile=process.argv.includes('--mobile');
const dir='.shots/landforms/'+(mobile?'touch':'desktop');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1080,height:720},hasTouch:mobile});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await localBookFixture(page,url);
  await page.routeWebSocket('**/*',()=>{});
  await page.addInitScript(low=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality',low?'low':'high');
  },mobile);
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  console.log('ready');
  async function open(){
    if(mobile)await page.tap('#destination');
    else await page.keyboard.press('m');
    await page.waitForSelector('#route[open]');
  }
  async function visit(kind,key){
    await open();
    await page.click('#home');
    await page.click('#plane button[data-id="'+capitals[kind].id+'"]');
    await page.selectOption('#landform',key);
    if(key==='cave')await shot('chart');
    if(mobile)await page.tap('#landform-go');
    else await page.click('#landform-go');
    await page.waitForFunction(()=>{
      const s=journey.world.stats();
      return journey.motion.body.mode==='view' && s.ready && !s.pending;
    });
    const {x,z}=await page.evaluate(()=>journey.train);
    const point=destinations(capitals[kind]).find(p=>p.key===key);
    assert.ok(Math.hypot(x-point.x,z-point.z)<48);
    console.log(kind,key,x,z);
    await shot(key);
  }
  if(!mobile)for(const [kind,key] of [[4,'desert'],[6,'fjord'],[0,'plateau'],[0,'steppe'],[0,'marsh'],[0,'karst']])await visit(kind,key);
  await visit(0,'cave');
  await page.keyboard.press('l');
  assert.ok(await page.evaluate(()=>{
    const {drive,train}=journey;
    for(let i=0;i<850&&!train.landed;i++)drive.update(.04);
    return train.landed;
  }));
  await page.click('[data-action="door"]');
  await page.click('[data-action="exit"]');
  await page.waitForFunction(()=>journey.motion.onFoot);
  const cave=destinations(capitals[0]).find(p=>p.key==='cave');
  async function walk(z){
    await page.evaluate(target=>{
      const {motion,pose}=journey;
      motion.keys.add('KeyW');
      for(let i=0;i<500;i++){
        const p=motion.location(),dx=target.x-p.x,dz=target.z-p.z;
        if(Math.hypot(dx,dz)<.16)break;
        motion.body.yaw=Math.atan2(-dx,-dz);
        motion.update(.04,pose,true);
      }
      motion.clear();
      motion.body.yaw=0;
      if(Math.hypot(motion.location().x-target.x,motion.location().z-target.z)>.25)throw Error('Obstructed passage');
    },{x:cave.x,z:cave.z+z});
    await page.waitForTimeout(650);
  }
  await walk(31);
  await shot('mouth');
  await walk(0);
  await shot('interior');
  await walk(-29);
  await page.reload();
  await page.waitForSelector('#train.rendered');
  await open();
  await page.click('#home');
  assert.match(await page.locator('#landform option[value=cave]').textContent(),/✦/);
  assert.deepEqual(errors,[]);
  console.log('Terrain flight, cave landing, walk-through and persisted discovery OK');
}finally{await browser.close();}
