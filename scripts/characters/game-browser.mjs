import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from '../skybound-fixture.mjs';
import {heroes} from '../../apps/web/train/characters/appearance.js';
import {site} from '../../apps/web/train/atlas.js';
import {capitalPose} from '../../apps/web/train/ecology/people.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const context=await browser.newContext({viewport:{width:1024,height:640}});
const errors=[];
const wait=(page,f,a)=>page.waitForFunction(f,a,{timeout:75000});
try{
  await mkdir('.shots',{recursive:true});
  const game=await context.newPage(),gallery=await context.newPage();
  for(const p of [game,gallery]){
    p.on('pageerror',e=>{console.log(e.stack);errors.push(e.message);});
    p.on('console',m=>{if(m.type()==='error'||/PropertyBinding|Retrying character/.test(m.text())){
      console.error(m.text().slice(0,250));errors.push(m.text());}});
    await localBookFixture(p,url);
  }
  await game.addInitScript(()=>{
    localStorage.setItem('train2.quality','low');
    localStorage.setItem('train2.combatView','third');
  });
  await game.goto(url,{waitUntil:'domcontentloaded'});
  await wait(game,()=>window.journey&&document.querySelector('#train.rendered'));
  assert(await game.evaluate(()=>Number.isFinite(journey.world.weather.precipitation)));
  await gallery.goto(url+'?characters');
  const choose=async id=>{
    await gallery.locator('nav button[data-id="'+id+'"]').click();
    await wait(gallery,()=>!document.querySelector('#wear').disabled);
    await gallery.locator('#wear').click();
    assert.match(await gallery.locator('#wear').innerText(),/已装备/);
  };
  const stats=()=>game.evaluate(()=>journey.world.battle.stats());
  await wait(gallery,()=>document.querySelector('#wear')?.textContent.includes('已装备'));
  await choose('female-knight');
  await game.bringToFront();
  await game.locator('#spar-start').click();
  await wait(game,()=>journey.world.battle.stats().first||journey.world.battle.stats().local);
  if((await stats()).first)await game.keyboard.press('Tab');
  await wait(game,()=>{const s=journey.world.battle.stats();return s.hero==='female-knight'&&s.companion&&s.weapon;});
  const first=await stats();
  assert(['barbarian','druid'].includes(first.companion));
  console.log('Arena',first.hero,first.companion,first.weapon);
  await game.screenshot({path:'.shots/hero-arena.jpg',quality:92});
  await choose('hooded-rogue');
  await wait(game,()=>journey.world.battle.stats().hero==='hooded-rogue');
  await game.screenshot({path:'.shots/hero-swap.jpg',quality:92});
  await game.locator('#duel-leave').click();
  await wait(game,()=>!journey.combat.active);
  const city=site(0,0);
  const guard=capitalPose(city,await game.evaluate(()=>journey.world.wild.animalTime),1);
  await game.evaluate(({x,z,yaw})=>{
    journey.settings.reduced=true;
    journey.go('field');
    journey.motion.restore({x:x+4*Math.sin(yaw),z:z+4*Math.cos(yaw),y:22,yaw,pitch:-.14});
  },{x:city.x+guard.px,z:city.z+guard.pz,yaw:guard.yaw});
  console.log('Field',await game.evaluate(()=>journey.motion.location()));
  await wait(game,()=>journey.world.wild.characters().some(a=>a.role==='watch'&&a.ready));
  console.log('Town',await game.evaluate(()=>journey.world.wild.characters()));
  await game.screenshot({path:'.shots/hero-town.jpg',quality:92});
  await game.evaluate(()=>journey.motion.restore({x:315,z:46,y:80,yaw:1.2,pitch:0}));
  await game.keyboard.press('z');
  await game.click('#ride-vehicle');
  await wait(game,()=>journey.world.rides().local==='bike');
  await game.screenshot({path:'.shots/hero-bike.jpg',quality:92});
  for(const id of heroes.filter(id=>!['female-knight','hooded-rogue'].includes(id)))await choose(id);
  await gallery.reload();
  await wait(gallery,()=>document.querySelector('#wear')?.textContent.includes('已装备'));
  assert.equal(await gallery.locator('nav [aria-pressed=true]').getAttribute('data-id'),heroes.at(-1));
  assert.deepEqual(errors,[]);
  console.log('All six choices, persistence, live swap, third person, sparring, watch and mount OK');
}finally{await browser.close();}
