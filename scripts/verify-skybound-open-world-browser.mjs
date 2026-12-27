import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {localBookFixture} from './skybound-fixture.mjs';
import {equipFromPack} from './skybound-controls.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='ROAM'+Date.now().toString(36);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[],pages=[];
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:35000});
async function open(touch){
  const p=await browser.newPage({viewport:touch?{width:412,height:860}:{width:1024,height:680},hasTouch:touch,isMobile:touch});
  pages.push(p);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120));});
  await p.addInitScript(()=>{
    localStorage.setItem('train2.quality','low');
    localStorage.setItem('train2.motion','0');
  });
  await localBookFixture(p,url);
  await p.goto(url+'#room='+room,{waitUntil:'domcontentloaded'});
  await wait(p,()=>window.journey?.multiplayer.connected&&document.querySelector('#train.rendered'));
  return p;
}
try{
  const a=await open(false),b=await open(true);
  await wait(a,()=>journey.combat.state.fighters.length===2);
  await a.keyboard.press('m');
  await a.click('#arena-view');
  await wait(a,()=>journey.train.z===82);
  await a.keyboard.press('l');
  const target='orbit/butterfly/-699,-272/0';
  for(const p of pages){
    await wait(p,()=>journey.train.landed);
    await p.evaluate(()=>journey.life.disembark());
    await wait(p,()=>journey.motion.onFoot&&journey.life.me.field);
    // Only place the clients at the regression site. All subsequent movement,
    // aiming and damage travel through the real controls and room.
    await p.evaluate(z=>{
      journey.motion.restore({x:-699,z,yaw:0,pitch:0});
      journey.life.sendState(true);
    },p===a?-272:-266);
    await wait(p,id=>journey.world.wild.candidates(journey.motion.location()).some(f=>f.id===id),target);
    if(p===a)await p.keyboard.press('v');
    else {
      await p.tap('#slot-weapon');
      await equipFromPack(p,'bow',true);
    }
    await wait(p,()=>journey.combat.visible&&!document.querySelector('#duel-attack').disabled);
  }
  for(const p of pages){
    assert.ok(await p.evaluate(id=>{
      for(let i=0;i<180&&journey.combat.target?.id!==id;i++)journey.combat.command('lock');
      return journey.combat.target?.id===id;
    },target));
    if(p===a)await p.click('#duel-hunt');
    else await p.tap('#duel-hunt');
    await wait(p,()=>journey.combat.active);
  }
  await wait(a,()=>journey.combat.state.members.length===2);
  await a.evaluate(()=>{
    journey.combat.unlock();
    const q=journey.motion.location();
    journey.motion.body.yaw-=q.yaw;
    journey.motion.body.pitch=0;
    window.run=[];
    function sample(){
      run.push([journey.motion.location().z,journey.combat.fighter.revision]);
      if(run.length<1600)requestAnimationFrame(sample);
    }
    sample();
  });
  await a.keyboard.down('Shift');
  await a.keyboard.down('w');
  await wait(a,()=>journey.motion.location().z< -281);
  await a.keyboard.press('Space');
  await wait(a,()=>journey.motion.location().z< -313);
  await a.keyboard.up('w');
  await a.keyboard.up('Shift');
  await wait(b,()=>journey.combat.ally.pose.z< -312);
  const samples=await a.evaluate(()=>run);
  assert.equal(new Set(samples.map(q=>q[1])).size,1,'no correction');
  assert.ok(samples.every(([z],i)=>i===0||z<=samples[i-1][0]+.01),'no backwards steps');
  await b.tap('#duel-attack');
  for(const p of pages)await wait(p,()=>journey.combat.state.targets?.some(t=>t.state==='dead'&&!t.health));
  assert.deepEqual(errors,[]);
  console.log('Desktop sprint+jump, phone ally pose, touch bow kill and shared death OK',
    {samples:samples.length,metres:samples[0][0]-samples.at(-1)[0],corrections:0});
  await wait(a,()=>journey.combat.state.phase==='peace');
  // Reposition both clients between test cases. Check the real city batch
  // and ordinary FPS first strike, without injecting a target or damage.
  for(const p of pages)await p.evaluate(x=>{
    journey.motion.restore({x,z:-54,yaw:0,pitch:-.25});
    journey.life.sendState(true);
  },p===a?-220:-218);
  const npc='npc/0,0/0';
  await wait(a,id=>journey.world.wild.candidates(journey.motion.location()).some(f=>f.id===id),npc);
  if(!await a.evaluate(()=>journey.combat.visible))await a.keyboard.press('v');
  await wait(a,()=>journey.combat.visible&&!document.querySelector('#duel-attack').disabled);
  await a.keyboard.press('Space');
  await a.keyboard.press('f');
  for(const p of pages)await wait(p,id=>journey.combat.state.targets?.some(f=>f.id===id&&f.health===19),npc);
  assert.ok(await a.evaluate(()=>journey.combat.fighter.wanted>journey.combat.state.at));
  assert.ok(await b.evaluate(()=>!journey.combat.fighter.wanted));
  await wait(b,()=>journey.combat.state.targets.some(f=>f.species==='watch'&&f.target===journey.combat.ally.id));
  assert.deepEqual(errors,[]);
  console.log('Jump melee in capital, witness sync, guard targeting and offender isolation OK');
} catch(e){
  console.error(errors);
  for(const p of pages)console.error(await p.evaluate(()=>({p:window.journey?.motion.location(),
    phase:journey.combat.state?.phase,weapon:journey.combat.fighter?.weapon,
    target:journey.combat.target?.id,action:journey.combat.fighter?.action,revision:journey.combat.fighter?.revision,
    hp:journey.combat.target?.health,tip:document.querySelector('#duel-title')?.textContent})).catch(()=>null));
  throw e;
}finally{await browser.close();}
