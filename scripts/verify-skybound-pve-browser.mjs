import {menuTool,equipFromPack} from './skybound-controls.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='HUNT'+Date.now().toString(36);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...(process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const dragon=process.env.SKYBOUND_BOSS==='dragon';
const species=dragon?'dragon':'titan',x=dragon?8548:-806,z=dragon?9126:-344;
const hp=dragon?620:340,crown=dragon?'烬翼之冠':'山岳之冠',item=dragon?'熔金龙鳞':'泰坦岩芯';
const errors=[],pages=[];
let releaseModels;
const delayedModels=new Promise(resolve=>{releaseModels=resolve;});
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:35000});
async function shot(page,id) {
  await page.waitForTimeout(process.env.SKYBOUND_GPU?520:1500);
  await page.screenshot({path:'.shots/pve-'+species+'-'+id+'.jpg',quality:88});
}
const step=msg=>console.log(new Date().toISOString(),msg);

async function open(mobile) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:880,height:580},hasTouch:mobile,isMobile:mobile});
  pages.push(p);
  p.setDefaultTimeout(25000);
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,250));errors.push(m.text().slice(0,250));}});
  await p.addInitScript(()=>{
    localStorage.setItem('train2.quality','low');
    localStorage.setItem('train2.motion','0');
    window.actions=[];
    window.inputs=[];
    window.addEventListener('keydown',e=>{
      const local=window.journey?.combat.state?.fighters.find(f=>f.id===journey.multiplayer.id);
      inputs.push([e.code,local?.weapon,local?.action?.kind,document.querySelector('#duel-attack')?.disabled,Math.round(local?.stamina||0)]);
    },true);
    // Drop a real transport without clearing sessionStorage or reloading the page.
    const Original=WebSocket;
    window.WebSocket=class extends Original {
      send(data) {
        if(this.url.includes('/train-multiplayer?')){
          const sent=JSON.parse(data);
          if(sent.type==='combat')inputs.push([sent.seq,sent.action,sent.weapon]);
        }
        super.send(data);
      }
      constructor(...args){super(...args);if(this.url.includes('/train-multiplayer?')){
        window.testSocket=this;
        this.addEventListener('message',e=>{
          const m=JSON.parse(e.data);
          if(m.type==='combat'&&m.mode==='hunt')actions.push({phase:m.phase,hp:m.targets[0].health,
            stage:m.targets[0].phase,id:m.targets[0].id,state:m.targets[0].state,party:m.members.length});
        });
      }}
    };
  });
  await localBookFixture(p,address);
  if(!mobile&&!dragon)await p.route(/\/titan(?:-[\w-]+)?\.glb(?:\?|$)/,async route=>{
    if(['fetch','xhr'].includes(route.request().resourceType()))await delayedModels;
    await route.continue();
  });
  await p.goto(address+'#room='+room,{waitUntil:'domcontentloaded'});
  await wait(p,()=>window.journey?.multiplayer.connected && document.querySelector('#train.rendered'));
  if(!process.env.SKYBOUND_GPU) {
    // Let software rendering share the CPU with the other client. Keep
    // simulation and input at rAF cadence. Only throttle GPU submissions.
    await p.evaluate(()=>{
      const {world}=journey,draw=world.draw;
      let last=performance.now();
      world.draw=(dt,t,pose,hour,render,freight)=>{
        const now=performance.now();
        const submit=render && now-last>1200;
        if(submit)last=now;
        return draw(dt,t,pose,hour,submit,freight);
      };
    });
  }
  step(mobile?'touch client rendered':'desktop client rendered');
  return p;
}

try {
  await mkdir('.shots',{recursive:true});
  const a=await open(false),b=await open(true);
  assert.notEqual(a.context(),b.context());
  await wait(a,()=>journey.combat.state?.fighters.length===2);
  await menuTool(a,'#sound');
  await a.keyboard.press('b');
  await a.locator('#hunts-tab').click();
  await shot(a,'journal');
  await a.locator('#visit-'+species).click();
  await wait(a,x=>journey.train.x===x-24,x);
  await a.keyboard.press('l');
  await Promise.all(pages.map(p=>wait(p,()=>journey.train.landed)));
  step('Journal and landing OK');
  for(const p of pages){
    await p.evaluate(()=>journey.life.disembark());
    await wait(p,()=>journey.motion.onFoot && journey.life.me.field);
    // Walk from the landing step via ordinary input. No position or combat
    // state is injected. Stop outside the boss detection radius to test
    // explicit lock-on and asset gating before the boss discovers the party.
    await p.keyboard.down('w');
    try {await wait(p,x=>journey.motion.location().x>x-19,x);}
    finally {await p.keyboard.up('w');}
    if(p===b){
      await p.keyboard.down('d');
      try {await wait(p,z=>journey.motion.location().z>z+1,z);}
      finally {await p.keyboard.up('d');}
    }
    if(p===b||dragon)await wait(p,s=>journey.world.wild.stats().some(t=>t.species===s&&t.details),species);
  }
  await a.keyboard.press('v');
  await b.locator('#pack-open').tap();
  await b.locator('#item-bow').tap();
  await b.locator('#use-item').tap();
  await b.locator('#pack .dismiss').tap();
  await b.locator('#slot-weapon').tap();
  await equipFromPack(a,'bow');
  await Promise.all(pages.map(p=>wait(p,()=>journey.combat.state.fighters.every(f=>f.weapon==='bow'&&f.drawn))));
  if(!dragon){
    await wait(a,()=>!document.querySelector('#duel-hunt').hidden);
    assert.ok(await a.locator('#duel-hunt').isDisabled());
    assert.match(await a.locator('#duel-loading').innerText(),/正在加载/);
    releaseModels();
    await wait(a,()=>!document.querySelector('#duel-hunt').disabled);
    assert.ok(await a.locator('#duel-loading').isHidden());
  }
  await a.locator('#duel-hunt').click();
  await wait(b,()=>journey.combat.state.mode==='hunt');
  await b.locator('#duel-hunt').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.combat.state.members.length===2&&journey.world.battle.stats().locked)));
  step('Both players engaged');
  await wait(a,()=>!document.querySelector('#duel-attack').disabled);
  await a.keyboard.press('f');
  await b.locator('#duel-attack').tap();
  await wait(a,hp=>journey.combat.state.targets[0].health<hp,hp);
  await wait(b,()=>journey.combat.state.targets[0].warning);
  await Promise.all([shot(a,'boss'),shot(b,'touch')]);
  if(!dragon) {
    const id=await b.evaluate(()=>{testSocket.close();return journey.multiplayer.id;});
    await wait(a,()=>journey.combat.state.paused);
    const before=await a.evaluate(()=>journey.combat.state.targets[0]);
    await wait(b,id=>journey.multiplayer.connected&&journey.multiplayer.id===id&&journey.combat.active,id);
    await wait(a,()=>!journey.combat.state.paused);
    const resumed=await b.evaluate(()=>journey.combat.state.targets[0]);
    assert.equal(before.id,resumed.id);
    assert.equal(before.health,resumed.health);
    step('Real disconnect and resume preserved both boss identity and damage');
  }
  await Promise.all(pages.map(p=>p.evaluate(()=>{
    window.fire=setInterval(()=>{
      if(journey.combat.state.phase!=='fight')return clearInterval(window.fire);
      const snapshot=journey.combat.state;
      const enemy=snapshot.targets[0],warning=enemy.warning;
      // Face the windup and save one recovery window for a timed guard.
      if(enemy.species==='dragon'&&warning&&warning.due-snapshot.at<1260) {
        const block=document.querySelector('#duel-block');
        if(warning.due-snapshot.at<680&&!block.disabled)block.click();
        return;
      }
      const me=snapshot.fighters.find(f=>f.id===journey.multiplayer.id);
      if(enemy.species==='dragon') {
        if(me.weapon==='bow'&&me.mana>=80||me.weapon==='staff'&&me.mana<20) {
          if(!me.action&&me.ready<=snapshot.at){
            document.querySelector('#duel-pack').click();
            document.querySelector(me.weapon==='bow'?'#item-staff':'#item-bow').click();
            document.querySelector('#use-item').click();
            document.querySelector('#pack .dismiss').click();
          }
          return;
        }
        if(me.stamina<32)return;
      }
      const button=document.querySelector('#duel-attack');
      if(!button.disabled)button.click();
    },90);
  })));
  const results=await Promise.all(pages.map(async p=>{
    await p.waitForFunction(()=>journey.combat.state.phase==='result',null,{timeout:68000});
    return p.evaluate(([species,item])=>{
      const {state,hunts}=journey.world.adventure;
      const mine=journey.combat.state.fighters.find(f=>f.id===journey.multiplayer.id);
      return {reason:journey.combat.state.reason,hp:journey.combat.state.targets[0].health,points:mine.receipts?.[0].points,
        material:state.bag[item],coins:state.coins,kills:hunts.data.kills[species],enraged:actions.some(x=>x.stage===2),
        dead:actions.some(x=>x.state==='dead'),warning:actions.some(x=>x.state==='warn'),id:actions[0].id};
    },[species,item]);
  }));
  console.log(results);
  assert.equal(results[0].id,results[1].id);
  for(const r of results){
    if(dragon)assert.ok(r.enraged);
    assert.equal(r.hp,0);assert.equal(r.reason,'讨伐成功');
    assert.ok(r.warning&&r.dead&&r.points>0&&r.coins>69);
    assert.equal(r.kills,1);assert.equal(r.material,1);
  }
  assert.equal(results[0].points+results[1].points,hp);
  await shot(a,'victory');
  await wait(b,()=>journey.combat.state.phase==='peace');
  await b.locator('#pack-open').tap();
  await b.locator('#item-'+crown).tap();
  await b.locator('#use-item').tap();
  await wait(b,crown=>journey.world.adventure.inventory.crown===crown,crown);
  await shot(b,'loot');
  assert.deepEqual(errors,[]);
  step('Two browsers shared one boss, warnings, damage, death and contribution rewards OK');
} catch(error) {
  for(const p of pages) {
    console.log(await p.evaluate(()=>JSON.stringify({message:document.querySelector('#message')?.textContent,
      wild:window.journey?.world.wild.stats(),pos:window.journey?.motion.location(),phase:window.journey?.combat.state,mode:window.journey?.motion.body.mode,
      inputs:window.inputs?.slice(-16),recent:window.actions.slice(-3)})).catch(()=>null));
    await p.screenshot({path:'.shots/pve-error-'+pages.indexOf(p)+'.jpg',timeout:4000}).catch(()=>{});
  }
  throw error;
} finally {releaseModels();await browser.close();}
