import {menuTool} from './skybound-controls.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='MAGE'+Date.now().toString(36),pages=[],errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...(process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:30000});
async function shot(p,name){
  await p.screenshot({path:'.shots/magic-'+name+'.jpg',quality:91});
}
async function open(mobile) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1100,height:700},hasTouch:mobile,isMobile:mobile});
  pages.push(p);
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,550));errors.push(m.text());}});
  await p.addInitScript(quality=>{
    localStorage.setItem('train2.quality',quality);
    localStorage.setItem('train2.motion','0');
    window.events=[];
    window.mine=()=>journey.combat.state?.fighters.find(f=>f.id===journey.multiplayer.id);
    const Original=WebSocket;
    window.WebSocket=class extends Original {
      constructor(...args){super(...args);
        if(this.url.includes('/train-multiplayer?')){
          window.socket=this;
          this.addEventListener('message',e=>{
            const m=JSON.parse(e.data);
            if(m.type==='combat'&&m.event)events.push(m.event);
            if(m.type==='denied')events.push(m);
          });
        }
      }
    };
  },mobile?'low':process.env.SKYBOUND_MAGIC_QUALITY||'low');
  await localBookFixture(p,url);
  await p.goto(url+'#room='+room,{waitUntil:'domcontentloaded'});
  await wait(p,()=>window.journey?.multiplayer.connected&&document.querySelector('#train.rendered')&&mine()?.learn);
  return p;
}
async function position(p,x,z,yaw=0,pitch=-.1) {
  await p.evaluate(({x,z,yaw,pitch})=>{
    journey.motion.restore({x,z,yaw,pitch});
    journey.life.sendState(true);
  },{x,z,yaw,pitch});
  await p.waitForTimeout(300);
}
const command=(p,name,key)=>p.locator('[data-magic="'+name+'"]'+(key!=null?'[data-key="'+key+'"]':''));
const ready=(p,i=0)=>wait(p,i=>!document.querySelector('#runes').hidden&&!document.querySelectorAll('[data-magic=cast]')[i].disabled,i);
async function sample(p,casting){
  return p.evaluate(async casting=>{
    const spans=[],calls=[],triangles=[],particles=[],world=journey.world;
    const draw=world.draw;
    let prev,peak=0;
    world.draw=(...args)=>{
      const result=draw(...args);
      if(result){
        const t=performance.now(),stats=world.stats(),m=world.magic.stats();
        if(prev)spans.push(t-prev);
        prev=t;
        calls.push(stats.calls);triangles.push(stats.triangles);particles.push(m.particles);
        peak=Math.max(peak,m.active);
      }
      return result;
    };
    try {
      const start=performance.now();
      let n=0;
      while(performance.now()-start<3600){
        if(casting){
          const b=document.querySelectorAll('[data-magic=cast]')[n%2];
          if(!b.disabled){b.click();n++;}
        }
        await new Promise(requestAnimationFrame);
      }
    }finally{world.draw=draw;}
    spans.sort((a,b)=>a-b);
    return {samples:spans.length,msP50:spans[Math.floor(spans.length*.5)],msP95:spans[Math.floor(spans.length*.95)],
      maxCalls:Math.max(...calls),triangles:Math.max(...triangles),particles:Math.max(...particles),peak,quality:journey.settings.quality};
  },casting);
}
try {
  await mkdir('.shots',{recursive:true});
  const a=await open(false),b=await open(true);
  await wait(a,()=>journey.combat.state.fighters.length===2);
  await menuTool(a,'#sound');
  await a.keyboard.press('m');
  await a.locator('#academy-view').click();
  await wait(a,()=>journey.world.magic.stats().campus&&journey.train.x===496.25);
  await a.waitForTimeout(1300);await shot(a,'academy');
  await a.keyboard.press('l');
  await Promise.all(pages.map(p=>wait(p,()=>journey.train.landed)));
  for(const p of pages) {
    await p.evaluate(()=>journey.life.disembark());
    await wait(p,()=>journey.motion.onFoot&&journey.life.me.field);
  }
  console.log('Academy reached from chart, both landed and on foot');
  await menuTool(b,'[data-action=growth]',true);
  await command(b,'vocation','warrior').waitFor();
  assert.ok(!await b.evaluate(()=>mine().drawn));
  await command(b,'close').tap();
  await a.keyboard.press('u');
  await command(a,'vocation','mage').waitFor();
  await a.keyboard.press('u');
  await a.locator('#grimoire').waitFor({state:'hidden'});
  await position(a,500,-455,0,.24);
  await shot(a,'entrance');
  await a.keyboard.down('w');
  try{await wait(a,()=>journey.motion.location().z< -469);}
  finally{await a.keyboard.up('w');}
  await shot(a,'hall');
  await a.keyboard.press('v');
  await menuTool(b,'[data-action=combat]',true);
  await Promise.all(pages.map(p=>ready(p)));
  for(const [width,height] of [[320,568],[667,375],[390,844]]){
    await b.setViewportSize({width,height});await b.waitForTimeout(180);
    const covered=await b.evaluate(()=>Array.from(document.querySelectorAll('#runes button,#duel-actions button,#hotbar button')).filter(btn=>{
      const r=btn.getBoundingClientRect();
      return r.width&&!btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(btn=>btn.textContent));
    assert.deepEqual(covered,[],width+' touch controls');
  }
  await command(b,'open').tap();
  await command(b,'page',2).tap();
  assert.match(await b.locator('#grimoire header').innerText(),/一阶 · 魔法师/);
  assert.equal(await b.locator('#grimoire .career li').count(),10);
  assert.match(await b.locator('#grimoire .career li').last().innerText(),/战神\s+十阶\s+Lv\.10\s+×41\s+法神/);
  assert.ok(await command(b,'vocation','warrior').isDisabled());
  for(const [width,height] of [[320,568],[667,375],[390,844]]){
    await b.setViewportSize({width,height});
    assert.ok(await b.locator('#grimoire .folio').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await shot(b,'career-touch');
  await command(b,'page',1).tap();
  await shot(b,'book');
  await command(b,'slot',2).tap();await command(b,'slotSpell','lamp').tap();
  await ready(b,2);await command(b,'cast',2).tap();
  await wait(a,()=>journey.combat.state.magic.some(e=>e.kind==='lamp'));
  await shot(b,'touch');
  await position(b,485,-471);
  for(let n=0;n<10;n++){
    const xp=await b.evaluate(()=>mine().learn.xp);
    if(xp>=40)break;
    await ready(b);
    await wait(b,()=>mine().stamina>=15);
    await b.locator('#duel-attack').tap();
    await wait(b,xp=>mine().learn.xp===xp+4,xp);
  }
  await ready(b);
  await command(b,'open').tap();await command(b,'page',2).tap();
  await command(b,'vocation','warrior').tap();
  await wait(b,()=>mine().learn.vocation==='warrior');
  await wait(b,()=>journey.motion.body.health===140&&document.querySelector('#stamina').getAttribute('aria-valuemax')==='124');
  assert.deepEqual(await b.evaluate(()=>mine().caps),{health:140,mana:112,stamina:124});
  assert.match(await b.locator('#grimoire .career').innerText(),/下阶提升\s+生命 \+80\s+魔力 \+24\s+精力 \+48/);
  await command(b,'attribute','strength').tap();
  await wait(b,()=>mine().learn.attributes.strength===1);
  assert.ok(await command(b,'vocation','mage').isDisabled());
  await shot(b,'warrior');await command(b,'close').tap();
  await position(b,497,-468);
  await command(b,'open').tap();await command(b,'page',2).tap();
  await command(b,'vocation','mage').tap();
  await wait(b,()=>mine().learn.vocation==='mage'&&mine().learn.attributes.strength===1);
  await wait(b,()=>journey.motion.body.health===120&&document.querySelector('#mana').getAttribute('aria-valuemax')==='150');
  await command(b,'retrain').tap();
  await wait(b,()=>mine().learn.attributes.strength===0);
  await command(b,'vocation','warrior').tap();
  await wait(b,()=>mine().learn.vocation==='warrior');
  await command(b,'close').tap();
  console.log('Unarmed menu, first tier, touch training, warrior oath, strength and mentor OK');
  await position(a,500,-491);
  await a.keyboard.press('u');await command(a,'portal','trial').click();
  await wait(a,()=>journey.motion.location().x>514);
  await a.keyboard.press('u');await command(a,'trial').click();
  await wait(a,()=>mine().trial?.count===0);
  for(const [key,count] of [['z',1],['c',2],['y',3]]){
    await ready(a,'zcny'.indexOf(key));await a.keyboard.press(key);
    await wait(a,count=>mine().trial?.count===count,count);
  }
  await ready(a);await a.keyboard.press('u');
  await command(a,'page',0).click();await command(a,'element','wind').click();
  await command(a,'slot',3).click();await command(a,'slotSpell','wind0').click();
  await ready(a,3);await a.keyboard.press('y');
  await wait(a,()=>mine().learn.trials===1);
  await ready(a);
  await a.keyboard.press('u');await command(a,'page',2).click();
  await shot(a,'choice');
  await command(a,'vocation','mage').click();
  await wait(a,()=>mine().learn.vocation==='mage');
  await wait(a,()=>document.querySelector('#health').getAttribute('aria-valuemax')==='120');
  await a.locator('#grimoire .mage[aria-current=step]').waitFor();
  assert.match(await a.locator('#grimoire header').innerText(),/二阶 · 大魔法师/);
  assert.match(await a.locator('#grimoire .career').innerText(),/下阶提升\s+生命 \+40\s+魔力 \+100\s+精力 \+20/);
  await shot(a,'mage');
  await command(a,'attribute','focus').click();
  await wait(a,()=>mine().learn.attributes.focus===1);
  await shot(a,'growth');await command(a,'close').click();
  console.log('Touch loadout, replicated lamp, portal, trial and attribute point OK');
  await position(a,485,-471,-.6);
  await a.waitForTimeout(1200);
  const idle=await sample(a,false),active=await sample(a,true);
  console.log('Academy frame timings',JSON.stringify({idle,active}));
  assert.ok(active.particles>0&&active.particles<=768&&active.samples>8);
  await a.waitForTimeout(1600);
  assert.equal(await a.evaluate(()=>journey.world.magic.stats().active),0);
  await wait(a,()=>mine().learn.affinity.fire>=3);
  await position(a,485,-489);
  await shot(a,'library');
  await a.keyboard.press('u');
  await command(a,'element','fire').click();await command(a,'learn','fire3').click();
  await wait(a,()=>mine().learn.skills.includes('fire3'));
  await command(a,'close').click();
  await position(a,515,-489);
  await a.keyboard.press('u');await command(a,'page',0).click();
  await command(a,'specialize','fire.swift').click();
  await wait(a,()=>mine().learn.branches?.fire==='swift');
  await command(a,'close').click();
  const worldSpell=async id=>{
    await ready(b,2);await command(b,'open').tap();await command(b,'page',1).tap();
    await command(b,'slot',2).tap();await command(b,'slotSpell',id).tap();
    await ready(b,2);await command(b,'cast',2).tap();
    await wait(b,id=>events.some(e=>e.kind==='spell'&&e.spell===id),id);
  };
  await position(a,159,45);await position(b,160,45);
  await worldSpell('bridge');
  await wait(a,()=>journey.world.magic.floor(160,39)>21);
  await a.keyboard.down('w');
  try{await wait(a,()=>journey.motion.location().z<39);}
  finally{await a.keyboard.up('w');}
  assert.ok((await a.evaluate(()=>journey.motion.location().y))>22.7);
  await shot(a,'bridge');
  await worldSpell('anchor');
  await position(b,165,45);
  await worldSpell('recall');
  await wait(b,()=>Math.abs(journey.motion.location().x-160)<.1);
  await wait(b,()=>mine().mana>=30);
  await worldSpell('soar');
  await wait(b,()=>journey.motion.location().y>28);
  await wait(a,()=>journey.world.peer().target?.y>26);
  await shot(b,'wind');
  await wait(b,()=>journey.motion.location().y<23);
  console.log('Research branch, shared walkable ice, anchor, recall and replicated wind flight OK');
  for(const [i,p] of pages.entries())await position(p,-817,-344+i*1.2,-Math.PI/2);
  await Promise.all(pages.map(p=>wait(p,()=>journey.world.wild.stats().some(t=>t.species==='titan'&&t.details))));
  await a.locator('#duel-hunt').click();
  await wait(b,()=>journey.combat.state.mode==='hunt');
  await b.locator('#duel-hunt').tap();
  await Promise.all(pages.map(p=>wait(p,()=>journey.combat.state.members.length===2&&journey.world.battle.stats().locked)));
  await ready(a);await ready(b,1);
  await a.keyboard.press('z');await b.waitForTimeout(160);await command(b,'cast',1).tap();
  await Promise.all(pages.map(p=>wait(p,()=>events.some(e=>e.reaction?.name==='融解'&&e.reaction.owners.length===2))));
  await shot(a,'combo');await shot(b,'combo-touch');
  const before=await b.evaluate(()=>{socket.close();return {id:mine().id,mastery:mine().learn.mastery.ice0};});
  await wait(a,()=>journey.combat.state.paused);
  await wait(b,before=>journey.multiplayer.connected&&mine().id===before.id&&mine().learn.mastery.ice0===before.mastery&&journey.combat.active,before);
  await wait(a,()=>!journey.combat.state.paused);
  console.log('Two contexts, Titan melt and reconnect OK');
  await a.locator('#duel-yield').click();await a.locator('#duel-yield').click();
  await wait(a,()=>journey.combat.state.phase==='peace');
  await position(a,160,45);await position(b,160,40,Math.PI);
  await a.keyboard.press('v');await menuTool(b,'[data-action=combat]',true);
  await ready(a);await ready(b);
  await a.locator('#duel-invite').click();await b.locator('#duel-accept').tap();
  await wait(a,()=>journey.combat.state?.phase==='fight');
  await ready(a);await a.keyboard.press('z');
  await wait(b,()=>mine().health<mine().caps.health);
  await ready(b,1);await command(b,'cast',1).tap();
  await wait(a,()=>mine().health<mine().caps.health);
  console.log('Arena duel damage in both directions OK');
  await a.evaluate(()=>journey.multiplayer.leave());
  await a.evaluate(()=>journey.multiplayer.join('NEW'+Date.now().toString(36)));
  await wait(a,()=>journey.multiplayer.connected&&mine()?.learn.vocation==='mage'&&mine().learn.skills.includes('fire3')&&mine().learn.attributes.focus===1&&mine().learn.branches?.fire==='swift');
  console.log('Profile restored across rooms');
  assert.deepEqual(errors,[]);
} catch(error) {
  for(const [i,p] of pages.entries()){
    await shot(p,'failure-'+i).catch(()=>{});
    console.error(await p.evaluate(()=>({pos:window.journey?.motion.location(),phase:window.journey?.combat.state?.phase,
      trial:window.journey&&mine()?.trial,events:events.slice(-4)})).catch(()=>{}));
  }
  throw error;
} finally {await browser.close();}
