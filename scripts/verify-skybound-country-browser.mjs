// Start the local train Vite server and set SKYBOUND_URL before running.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {settlements,seed} from '../apps/web/train/country/plan.js';
import {WORLD_ID} from '../apps/web/train/atlas.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const mobile=process.argv.includes('--mobile');
const dir='.shots/country/'+(mobile?'touch':'desktop');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[];
try{
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1080,height:720},hasTouch:mobile});
  page.setDefaultTimeout(90000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await localBookFixture(page,url);
  await page.routeWebSocket('**/*',()=>{});
  await page.addInitScript(low=>{
    localStorage.setItem('train2.cycle','0');
    localStorage.setItem('train2.motion','0');
    localStorage.setItem('train2.quality',low?'low':'high');
  },mobile);
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:93});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#train.rendered');
  console.log('ready');
  async function journal(){
    await page.keyboard.press('m');
    await page.click('#saints-open');
    await page.waitForSelector('#saints[open]');
  }
  for(const type of mobile?['village']:['house','farm','town','village','city']){
    const place=settlements.find(p=>p.type===type);
    await journal();
    const outer=page.locator('#saints-sections button:last-child');
    if(mobile)await outer.tap();
    else await outer.click();
    assert.equal(await page.locator('#country-place option').count(),settlements.length);
    await page.selectOption('#country-place',place.key);
    await shot('map');
    await page.click('#saints-go');
    await page.waitForFunction(urban=>{
      const stats=journey.world.stats();
      return stats.mere==='ready'&&(!urban||stats.marches==='ready')&&stats.ready&&!stats.pending&&journey.motion.body.mode==='view';
    },['city','town'].includes(type));
    await page.waitForTimeout(450);
    await shot(type);
    const info=await page.evaluate(()=>{
      const {world,train}=journey;
      return {x:train.x,z:train.z,people:world.creatures.local.people.filter(p=>p.country).length,
        triangles:world.stats().triangles,low:world.low};
    });
    console.log(place.name,info);
    assert.ok(info.people>0);
    assert.equal(info.x,place.stop.x);
    assert.equal(info.z,place.stop.z);
  }
  await page.keyboard.press('l');
  const landed=await page.evaluate(()=>{
    const {drive,train}=journey;
    for(let i=0;i<850&&!train.landed;i++)drive.update(.04);
    return train.landed;
  });
  assert.ok(landed);
  await page.click('[data-action="door"]');
  await page.click('[data-action="exit"]');
  await page.waitForFunction(()=>journey.motion.body.mode==='field'&&!journey.motion.transitioning);
  await shot('street');
  await journal();
  await page.click('#saints-go');
  await page.waitForSelector('#trail-guide:not([hidden])');
  const target=settlements.find(p=>p.type===(mobile?'village':'city'));
  await page.evaluate(({key,entrance})=>{
    const {world,train,motion,pose}=journey;
    const from=world.stageTwo.roads.find(r=>r.key===key+'/stop').points.at(-1);
    motion.keys.add('KeyW');
    for(const [x,z] of world.stageTwo.route(from,entrance,false).waypoints){
      for(let i=0;;i++){
        const p=motion.location(),dx=x-p.x,dz=z-p.z;
        if(Math.hypot(dx,dz)<.12)break;
        if(i>500)throw Error('Blocked at '+p.x+','+p.z);
        motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
        motion.update(.04,pose,false);
      }
    }
    motion.clear();
  },{key:target.key,entrance:target.entrance});
  await page.waitForSelector('#trail-guide[hidden]',{state:'attached'});
  assert.ok(await page.evaluate(([key,id])=>JSON.parse(localStorage.getItem(key)).includes(id),
    ['skybound.country.'+WORLD_ID+'.'+seed,target.id]));
  await shot('center');
  await page.reload();
  await page.waitForSelector('#train.rendered');
  await journal();
  await page.click('#saints-sections button:last-child');
  assert.match(await page.locator('#country-place option[value="'+target.key+'"]').textContent(),/✦/);
  assert.deepEqual(errors,[]);
  console.log('Country landing, walk to centre and persisted discovery OK');
}finally{await browser.close();}
