import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='AIR'+Date.now().toString(36),gpu=!!process.env.SKYBOUND_GPU;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:[
  ...(gpu?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[],pages=[];
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:90000});
const both=(fn,arg)=>Promise.all(pages.map(p=>wait(p,fn,arg)));
const step=(...a)=>console.log(new Date().toISOString(),...a);
const shot=(p,key)=>p.screenshot({path:'.shots/fleet-'+key+'.jpg',quality:86});
async function click(p,key){
  const scope=await p.locator('#air-panel').isVisible()?'#air-panel':'#aero';
  const b=p.locator(scope+' [data-air="'+key+'"]:visible').first();
  if(p===pages[1])await b.tap();else await b.click();
}
async function menu(p,key) {
  await click(p,'menu');
  await click(p,key);
}
async function open(mobile) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:920,height:610},isMobile:mobile,hasTouch:mobile});
  pages.push(p);p.setDefaultTimeout(60000);
  p.on('pageerror',e=>{step(e.message);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){step(m.text().slice(0,300));errors.push(m.text().slice(0,300));}});
  await p.addInitScript(quality=>{
    localStorage.setItem('train2.quality',quality);
    const Original=WebSocket;
    window.WebSocket=class extends Original {
      constructor(...args){super(...args);if(this.url.includes('/train-multiplayer?'))window.link=this;}
      send(packet) {
        if(window.weak&&typeof packet==='string'&&packet.includes('"type":"air"')) {
          const m=JSON.parse(packet);
          if(m.action==='input'&&++window.inputNo%4===0){window.drops++;return;}
          return setTimeout(()=>{if(this.readyState===1)super.send(packet);},125);
        }
        super.send(packet);
      }
    };
  },mobile?'low':process.env.SKYBOUND_AIR_QUALITY||'low');
  await localBookFixture(p,url);
  await p.goto(url+(solo?'':'#room='+room),{waitUntil:'domcontentloaded'});
  await wait(p,offline=>window.journey&&(offline||journey.multiplayer.connected)&&document.querySelector('#train.rendered'),solo);
  await p.evaluate(gpu=>{
    const {world}=journey,draw=world.draw;
    let last=0;
    window.timings=[];
    world.draw=(...args)=>{
      const now=performance.now();
      args[4]&&=gpu||now-last>1600||!!window.forceDraw;
      if(args[4]){last=now;window.forceDraw=false;}
      const result=draw(...args);
      if(result)timings.push({ms:performance.now()-now,at:now,boss:journey.air.state.job?.state==='active',
        calls:world.stats().calls,particles:world.air.stats().particles});
      return result;
    };
  },gpu);
  step('rendered',mobile?'touch':'desktop');
  return p;
}
async function capture(p,name) {
  await p.evaluate(()=>{window.forceDraw=true;});
  await wait(p,()=>!window.forceDraw);
  await shot(p,name);
}
async function holdTouch(p,code,condition,arg) {
  const session=await p.context().newCDPSession(p);
  const {x,y,width,height}=await p.locator('[data-hold="'+code+'"]').boundingBox();
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
  try{await wait(p,condition,arg);}
  finally{
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await session.detach();
  }
}
const solo=process.argv.includes('--solo');
async function checkSolo(){
  const p=await open(false);
  for(const model of ['skiff','warship','ring','sail','shade']){
    await p.keyboard.press('y');
    await click(p,'deploy/'+model);
    await wait(p,id=>journey.air.ship?.model===id&&journey.world.air.stats().loaded>=7,model);
    await p.keyboard.down('w');
    await wait(p,()=>journey.air.ship.speed>2);
    await p.keyboard.up('w');
    await p.mouse.move(530,285);await p.mouse.down();await p.mouse.move(400,327,{steps:4});await p.mouse.up();
    await capture(p,'solo-'+model);
    await p.keyboard.press('c');
    await wait(p,()=>journey.world.air.state.inside);
    if(model==='warship')await capture(p,'solo-bridge');
    await menu(p,'return');
    await wait(p,()=>!journey.air.ship&&journey.life.canDrive()&&journey.world.air.stats().ships===0);
  }
  assert.deepEqual(errors,[]);
  step('Offline flight, orbit, cockpit and return OK for all five aircraft');
}
try {
  await mkdir('.shots',{recursive:true});
  if(solo)await checkSolo();
  else {
  const a=await open(false),b=await open(true);
  assert.notEqual(a.context(),b.context());
  await both(()=>journey.life.cabin.people.length===2);
  await a.keyboard.press('y');await click(a,'deploy/skiff');
  await wait(a,()=>journey.air.ship?.model==='skiff');
  await b.locator('#pack-open').tap();await b.locator('#fleet-tab').tap();await b.locator('#pack-hangar').tap();
  await click(b,'deploy/skiff');
  await both(()=>journey.air.state.ships.filter(s=>!s.npc).length===2);
  for(const [width,height] of [[320,568],[667,375],[390,844]]){
    await b.setViewportSize({width,height});
    await b.waitForTimeout(180);
    const covered=await b.evaluate(()=>[...document.querySelectorAll('#aero button')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width&&!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(el=>el.textContent));
    assert.deepEqual(covered,[],width+' touch controls');
  }
  const [one,two]=await Promise.all(pages.map(p=>p.evaluate(()=>journey.air.ship.id)));
  assert.notEqual(one,two);
  await a.evaluate(()=>{window.weak=true;window.drops=window.inputNo=0;});
  await a.keyboard.down('w');await wait(a,()=>journey.air.ship.position.z< -6&&drops>0);await a.keyboard.up('w');
  await wait(b,id=>journey.air.state.ships.find(s=>s.id===id).position.z< -6,one);
  await holdTouch(b,'KeyQ',()=>journey.air.ship.position.y>90);
  await a.evaluate(()=>{window.weak=false;});
  await menu(a,'target/'+two);
  await a.keyboard.press('Space');
  await a.waitForTimeout(650);
  assert.equal(await b.evaluate(()=>journey.air.ship.shield),100);
  await capture(a,'skiff');
  step('independent control, delayed / dropped input and peace',await a.evaluate(()=>({drops})));
  await menu(a,'invite/'+two);await click(b,'accept');
  await both(()=>!!journey.air.state.duel);
  await menu(b,'target/'+one);
  await b.locator('[data-hold=Space]').tap();
  await wait(a,()=>journey.air.ship.shield<100);
  await a.keyboard.down('f');
  await wait(b,()=>journey.air.ship.hull<180);
  await a.keyboard.up('f');
  await both(id=>journey.air.state.ships.find(s=>s.id===id).damage.engine>0,two);
  await a.keyboard.down('Space');
  await both(()=>!!journey.air.state.result?.winner);
  await a.keyboard.up('Space');
  assert.equal(await b.evaluate(()=>journey.air.ship.hull),0);
  step('duel resolved, shields, hull and engine damage synchronized');
  await menu(a,'return');await b.waitForTimeout(2800);await menu(b,'return');
  await both(()=>!journey.air.ship);
  step('returned to train');
  await a.keyboard.press('y');await click(a,'deploy/warship');
  await wait(a,()=>journey.air.ship?.model==='warship');
  const id=await a.evaluate(()=>journey.air.ship.id);
  await b.locator('#pack-open').tap();await b.locator('#fleet-tab').tap();await b.locator('#pack-hangar').tap();
  await click(b,'board/'+id);
  await both(()=>journey.air.ship?.crew.length===2);
  step('same warship');
  await wait(b,()=>journey.air.member.role==='gunner');
  await menu(b,'role/walk');await wait(b,()=>journey.air.member.role==='walk');
  await a.keyboard.down('w');
  await holdTouch(b,'KeyD',()=>journey.air.member.x>-.45);
  await holdTouch(b,'KeyS',()=>journey.air.member.z> -4.3);
  await wait(a,()=>journey.air.ship.position.z< -4&&journey.air.ship.crew.some(c=>c.role==='walk'&&c.z> -4.3));
  await a.keyboard.up('w');
  await capture(b,'cabin');
  step('walking');
  await menu(b,'role/engineer');
  await menu(b,'power/weapons');await both(()=>journey.air.ship.allocation.weapons===70);
  await menu(b,'shield');await both(()=>!journey.air.ship.shieldOn);
  await menu(b,'shield');await both(()=>journey.air.ship.shieldOn);
  await menu(a,'handover');await wait(b,()=>journey.air.member.role==='captain');
  await menu(b,'handover');await wait(a,()=>journey.air.member.role==='captain');
  await menu(b,'role/gunner');await wait(b,()=>journey.air.member.role==='gunner');
  step('moving cabin, engineer, shield, power and command handover');
  await click(a,'missions');await click(a,'mission/boss');
  await both(()=>journey.air.state.job?.state==='active');
  const uid=await b.evaluate(()=>{window.old=link;link.close();return journey.multiplayer.id;});
  await wait(b,()=>link!==old&&journey.multiplayer.connected&&journey.air.ship?.crew.length===2);
  assert.deepEqual(await b.evaluate(()=>[journey.multiplayer.id,journey.air.member.role,journey.air.state.job.key]),[uid,'gunner','boss']);
  await both(()=>!journey.air.state.paused);
  await a.waitForTimeout(3250);
  await capture(a,'warship');
  await holdTouch(b,'Space',()=>journey.air.state.job?.state==='complete');
  await both(()=>journey.air.state.job?.state==='complete'&&journey.combat.state.fighters.every(f=>f.learn.xp>=60));
  await capture(b,'boss');
  step('boss completed, XP, same ship and gunner after reconnect');
  for(const p of pages)step(await p.evaluate(()=>{
    const samples=timings.filter(t=>t.boss);
    const gaps=samples.slice(1).map((t,i)=>t.at-samples[i].at).sort((a,b)=>a-b);
    return {air:journey.world.air.stats(),bossFrames:samples.length,
      median:gaps[Math.floor(gaps.length*.5)],p95:gaps[Math.floor(gaps.length*.95)],
      maxCalls:Math.max(...samples.map(t=>t.calls)),maxParticles:Math.max(...samples.map(t=>t.particles))};
  }));
  assert.deepEqual(errors,[]);
  }
} catch(error) {
  for(const [i,p] of pages.entries()){
    step(await p.evaluate(()=>({mode:window.journey?.motion.body.mode,ship:window.journey?.air.ship,
      dialog:document.querySelector('dialog[open]')?.id,info:document.querySelector('#air-error')?.textContent,
      state:window.journey?.air.state.job,tip:document.querySelector('#tip')?.textContent})).catch(()=>null));
    await shot(p,'failure'+i).catch(()=>{});
  }
  throw error;
} finally {await browser.close();}
