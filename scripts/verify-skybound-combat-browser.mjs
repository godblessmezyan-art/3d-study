import {menuTool,equipFromPack} from './skybound-controls.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='DUEL'+Date.now().toString(36);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:[...(process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[],pages=[];
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:35000});
async function shot(page,id) {
  await page.waitForTimeout(process.env.SKYBOUND_GPU?520:1500);
  await page.screenshot({path:'.shots/combat-'+id+'.jpg',quality:88});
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
          if(m.type==='combat')actions.push([m.phase,...m.fighters.map(f=>[f.action?.kind,f.health,f.id])]);
        });
      }}
    };
  });
  await localBookFixture(p,address);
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

const phase=(page,value)=>wait(page,value=>journey.combat.state?.phase===value,value);
const ready=(page,id)=>wait(page,id=>!document.getElementById('duel-'+id).disabled,id);
const health=(page,limit)=>wait(page,limit=>journey.motion.body.health<=limit,limit);
async function mobileAttack(host,guest) {
  const client=await guest.context().newCDPSession(guest);
  const touch=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function point(selector,id) {
    const {x,y,width,height}=await guest.locator(selector).boundingBox();
    return {id,x:x+width/2,y:y+height/2};
  }
  const stick=await point('#joystick',1),thumb=await point('#duel-attack',2);
  const count=()=>guest.evaluate(()=>inputs.filter(row=>row[1]==='attack').length);
  assert.equal(await count(),1,'tap fires once');
  await Promise.all([host,guest].map(p=>p.evaluate(remote=>{
    window.armSamples=[];
    function sample() {
      const stats=journey.world.battle.stats();
      armSamples.push(remote?stats.peerArm:stats.arm);
      if(armSamples.length<300)window.armFrame=requestAnimationFrame(sample);
    }
    sample();
  },p===host)));
  await touch('touchStart',[stick]);
  await touch('touchStart',[stick,thumb]);
  await touch('touchMove',[{...stick,x:stick.x+6},thumb]);
  await guest.waitForFunction(()=>journey.motion.stick.x>.1&&document.getElementById('duel-attack').classList.contains('pressed'),null,{timeout:2000});
  await touch('touchMove',[stick,thumb]);
  await wait(guest,()=>inputs.filter(row=>row[1]==='attack').length===4);
  await touch('touchEnd',[]);
  await wait(guest,()=>!document.getElementById('duel-attack').classList.contains('pressed'));
  await guest.waitForTimeout(850);
  assert.equal(await count(),4,'release stops the chain');
  for(const p of [guest,host]) {
    const travel=await p.evaluate(()=>{
      cancelAnimationFrame(armFrame);
      const range=joint=>Math.max(...armSamples.map(frame=>Math.hypot(...frame[joint].map((v,i)=>v-armSamples[0][joint][i]))));
      return [range('hand'),range('elbow')];
    });
    assert.ok(travel[0]>.32&&travel[1]>.13,'visible arm motion '+travel);
  }
  await touch('touchStart',[thumb]);
  await wait(guest,()=>inputs.filter(row=>row[1]==='attack').length===5);
  await touch('touchMove',[{...thumb,y:thumb.y-110}]);
  await guest.waitForTimeout(825);
  await touch('touchEnd',[]);
  assert.equal(await count(),5,'dragging away cancels without starting another attack');
  await guest.locator('#duel-attack').tap();
  await wait(guest,()=>document.querySelector('#duel-attack').disabled);
  await touch('touchStart',[thumb]);
  await guest.waitForFunction(()=>inputs.filter(row=>row[1]==='attack').length===7,null,{timeout:3200});
  await touch('touchCancel',[]);
  await guest.waitForTimeout(850);
  assert.equal(await count(),7,'hold through recovery and stop when the OS cancels the gesture');
  await client.detach();
  step('Single tap, joystick + held attack, cooldown, release, drag, OS cancellation and both arm poses OK');
}
async function position(p,z,yaw) {
  await p.evaluate(([z,yaw])=>{
    journey.motion.restore({x:160,y:22.65,z,yaw,pitch:-.14});
    journey.life.sendState(true);
  },[z,yaw]);
}
try {
  await mkdir('.shots',{recursive:true});
  const a=await open(false),b=await open(true);
  assert.notEqual(a.context(),b.context());
  await wait(a,()=>journey.combat.state?.fighters.length===2);
  await menuTool(a,'#sound');
  // The guest swings at the seated host in a flying train. Only the guest
  // switches on damage. The host never opens a battle menu before being hit.
  await menuTool(b,'[data-action=combat]',true);
  await wait(b,()=>journey.motion.body.mode==='walk'&&!document.querySelector('#duel-attack').disabled);
  await b.locator('#duel-attack').tap();
  await wait(a,()=>journey.combat.state.fighters.some(f=>f.action?.kind==='attack'));
  await ready(b,'attack');
  assert.ok(await a.evaluate(()=>journey.motion.body.health===100&&journey.motion.body.mode==='seat'));
  await mobileAttack(a,b);
  await wait(b,()=>journey.combat.state.fighters.every(f=>f.stamina>=65));
  await b.locator('#duel-free').tap();
  await wait(b,()=>document.querySelector('#duel-free').getAttribute('aria-pressed')==='true');
  await b.locator('#duel-attack').tap();
  await Promise.all(pages.map(p=>phase(p,'fight')));
  await health(a,77);
  assert.equal(await a.evaluate(()=>journey.combat.state.space),'walk');
  await Promise.all(pages.map(p=>wait(p,()=>journey.motion.body.mode==='walk'&&
    journey.world.battle.stats().peer==='GEO-sword'&&journey.world.battle.stats().locked)));
  await ready(a,'attack');
  await a.keyboard.press('f');
  await wait(b,()=>journey.combat.state.fighters.some(f=>f.action?.kind==='attack'));
  await ready(a,'attack');
  assert.equal(await b.evaluate(()=>journey.motion.body.health),100);
  await shot(a,'carriage');
  await shot(b,'carriage-touch');
  await a.keyboard.press('p');
  await wait(b,()=>journey.combat.state.fighters.every(f=>f.free));
  await b.locator('#duel-free').tap();
  await wait(a,()=>journey.combat.state.fighters.filter(f=>f.free).length===1);
  assert.equal(await a.evaluate(()=>journey.motion.body.health),77);
  await a.keyboard.press('f');
  await health(b,77);
  await a.keyboard.press('p');
  await Promise.all(pages.map(p=>phase(p,'peace')));
  for(const p of pages)assert.ok(await p.evaluate(()=>journey.motion.body.mode==='walk'&&
    journey.motion.body.health===100&&journey.combat.state.fighters.every(f=>!f.free)));
  step('Carriage practice, seated target, independent damage switches and peace OK');
  await a.keyboard.press('m');
  await a.locator('#arena-view').click();
  await wait(a,()=>journey.train.z===82);
  await a.keyboard.press('l');
  await Promise.all(pages.map(p=>wait(p,()=>journey.train.landed)));
  step('Chart and landing OK');
  for(const p of pages){
    await p.evaluate(()=>journey.life.disembark());
    await wait(p,()=>journey.motion.onFoot && journey.life.me.field);
  }
  await position(a,68,0);await position(b,65.95,Math.PI);
  await wait(a,()=>journey.world.peer()?.visible);
  await shot(a,'south');
  await b.locator('#pack-open').tap();
  await b.locator('#item-shield').tap();
  await b.locator('#use-item').tap();
  await wait(b,()=>journey.world.adventure.inventory.weapon==='shield');
  await b.locator('#pack .dismiss').tap();
  await b.locator('#slot-weapon').tap();
  await a.keyboard.press('v');
  await wait(a,()=>journey.world.battle.stats().peer==='GEO-shield');
  await a.locator('#duel-invite').click();
  await b.locator('#duel-accept').tap();
  await phase(a,'countdown');
  assert.equal(await a.evaluate(()=>journey.combat.state.mode),'field');
  await Promise.all(pages.map(p=>phase(p,'fight')));
  await wait(b,()=>journey.world.battle.stats().peer==='GEO-sword'&&journey.world.battle.stats().locked);
  await b.locator('#duel-block').tap();
  await a.keyboard.press('f');
  await wait(b,()=>journey.combat.state.fighters.some(f=>f.action?.kind==='attack'));
  await wait(a,()=>journey.world.battle.stats().sparks);
  assert.equal(await b.evaluate(()=>journey.motion.body.health),100);
  step('Invitation, countdown, weapons and shield block OK');
  await ready(b,'attack');
  await b.locator('#duel-attack').tap();
  await health(a,83);
  await wait(a,()=>journey.world.battle.stats().sparks);
  // Replay a real, resolved input with bogus result fields after recovery.
  await ready(b,'attack');
  await b.evaluate(()=>{
    const {match,fighters}=journey.combat.state;
    const {seq}=fighters.find(f=>f.id===journey.multiplayer.id);
    testSocket.send(JSON.stringify({type:'combat',match,seq,action:'attack',damage:999,winner:journey.multiplayer.id}));
  });
  await a.waitForTimeout(410);
  assert.equal(await a.evaluate(()=>journey.motion.body.health),83);
  const old=await a.evaluate(()=>{testSocket.close();return journey.multiplayer.id;});
  await wait(b,()=>journey.combat.state.paused);
  await wait(a,old=>journey.multiplayer.connected && journey.multiplayer.id===old && journey.combat.active && journey.motion.body.health===83,old);
  await wait(b,()=>!journey.combat.state.paused);
  step('Touch attack, hit reaction and real WebSocket resume OK');
  await ready(b,'dodge');
  await b.locator('#duel-dodge').tap();
  await wait(b,()=>journey.motion.location().z<65);
  await wait(a,()=>journey.world.peer().target.z<65);
  await equipFromPack(a,'spear');
  await wait(b,()=>journey.world.battle.stats().peer==='GEO-spear');
  await wait(a,()=>journey.world.adventure.inventory.weapon==='spear');
  await ready(a,'heavy');
  await a.keyboard.press('r');
  await wait(b,()=>actions.some(([, ...fighters])=>fighters.some(([kind])=>kind==='heavy')));
  await health(b,55);
  await ready(a,'attack');
  await equipFromPack(a,'bow');
  await wait(b,()=>journey.world.battle.stats().peer==='GEO-bow');
  await wait(a,()=>journey.world.adventure.inventory.weapon==='bow');
  for(let i=0;i<3;i++) {
    await ready(a,'attack');await a.keyboard.press('f');await health(b,Math.max(0,35-i*20));
  }
  await phase(a,'result');
  await phase(b,'result');
  assert.equal(await a.evaluate(()=>journey.combat.state.winner===journey.multiplayer.id),true);
  await shot(a,'victory');
  await Promise.all(pages.map(p=>phase(p,'peace')));
  assert.equal(await b.evaluate(()=>journey.motion.body.health),100);
  step('Dodge, charged thrust, arrows, defeat and revival OK');
  await position(a,45,0);await position(b,43,Math.PI);
  await a.keyboard.press('v');
  await equipFromPack(a,'sword');
  await wait(a,()=>journey.world.adventure.inventory.weapon==='sword');
  await a.locator('#duel-invite').click();
  await b.locator('#duel-accept').tap();
  await phase(a,'fight');
  assert.equal(await a.evaluate(()=>journey.combat.state.mode),'arena');
  await shot(a,'arena');await shot(b,'touch');
  for(const viewport of [{width:320,height:568},{width:568,height:320},{width:667,height:375},{width:390,height:844}]) {
    await b.setViewportSize(viewport);
    const landscape=viewport.width>viewport.height;
    await wait(b,enabled=>document.querySelector('#train').classList.contains('fps')===enabled,landscape);
    const primary=await b.locator(landscape?'#pads [data-pad=fire]':'#duel-attack').boundingBox();
    assert.ok(primary.width>=72&&primary.height>=72);
    const covered=await b.evaluate(landscape=>[...document.querySelectorAll(landscape?
      '#field-kit button:not([hidden]),#joystick':'#combat button:not([hidden])')].filter(button=>{
      const r=button.getBoundingClientRect();
      return r.left<0||r.right>innerWidth||r.bottom>innerHeight||
        !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(button=>button.id||button.dataset.pad||button.dataset.pick||button.dataset.weapon),landscape);
    assert.deepEqual(covered,[]);
  }
  await a.keyboard.down('w');
  await wait(a,()=>journey.motion.location().z<44.7);
  await a.keyboard.up('w');
  await wait(b,()=>journey.world.peer().target.z<44.8);
  for(let i=1;i<=5;i++) {
    await ready(a,'attack');await a.keyboard.press('f');await health(b,Math.max(0,100-23*i));
  }
  await phase(b,'result');await phase(a,'result');
  assert.equal(await b.evaluate(()=>journey.combat.state.winner!==journey.multiplayer.id),true);
  await phase(a,'peace');
  await phase(b,'peace');
  assert.deepEqual(errors,[]);
  assert.equal(await a.evaluate(()=>journey.world.adventure.inventory.honors.data.wins),2);
  assert.equal(await b.evaluate(()=>journey.world.adventure.inventory.honors.data.wins),0);
  step('Arena melee KO and persistent honors confirmed on both clients');
  await position(a,48,0);await position(b,40,Math.PI);
  await menuTool(b,'[data-action=combat]',true);
  await equipFromPack(b,'staff',true);
  await wait(a,()=>journey.world.battle.stats().peer==='GEO-staff');
  await b.locator('#duel-invite').tap();
  await a.locator('#duel-accept').click();
  await phase(b,'fight');
  await b.locator('#duel-attack').tap();
  await health(a,await a.evaluate(()=>journey.motion.body.caps.health-27));
  assert.ok(await b.evaluate(()=>journey.motion.body.mana<journey.motion.body.caps.mana));
  await equipFromPack(b,'dual',true);
  await wait(a,()=>journey.world.battle.stats().peer==='GEO-dual');
  await equipFromPack(b,'great',true);
  await wait(a,()=>journey.world.battle.stats().peer==='GEO-great');
  await b.locator('#duel-yield').tap();
  await b.locator('#duel-yield').tap();
  await phase(a,'result');
  assert.equal(await a.evaluate(()=>journey.combat.state.reason),'认输');
  assert.deepEqual(errors,[]);
  step('Mobile invitation, mana, spell, paired blades, greatsword and concession OK');
  await Promise.all(pages.map(p=>phase(p,'peace')));
  // Both travellers stand in a capital's protected district. Use the regular
  // controls from this point, including a real socket drop during free combat.
  for(const p of pages) {
    await p.evaluate(first=>{
      journey.motion.restore({x:-335,y:26.25,z:first?-48:-50,yaw:first?0:Math.PI,pitch:-.14});
      journey.life.sendState(true);
    },p===a);
    await wait(p,()=>journey.world.blocked(-395,-48));
    assert.ok(await p.evaluate(()=>{
      const {x,z}=journey.motion.location();
      return !journey.world.blocked(x,z);
    }));
  }
  await a.keyboard.press('v');
  await menuTool(b,'[data-action=combat]',true);
  await ready(a,'attack');
  await ready(b,'attack');
  assert.ok(await a.locator('#duel-invite').isHidden());
  await b.locator('#duel-free').tap();
  await wait(b,()=>document.querySelector('#duel-free').getAttribute('aria-pressed')==='true');
  await b.locator('#duel-attack').tap();
  await Promise.all(pages.map(p=>phase(p,'fight')));
  assert.equal(await b.evaluate(()=>journey.combat.state.space),'field');
  await health(a,await a.evaluate(()=>journey.motion.body.caps.health-34));
  const prior=await a.evaluate(()=>journey.motion.body.health);
  await b.evaluate(()=>testSocket.close());
  await wait(a,()=>journey.combat.state.paused);
  await wait(b,()=>journey.multiplayer.connected&&journey.combat.active);
  await wait(a,()=>!journey.combat.state.paused);
  assert.equal(await a.evaluate(()=>journey.motion.body.health),prior);
  await ready(b,'attack');
  assert.equal(await b.evaluate(()=>journey.combat.state.fighters.find(f=>f.id!==journey.multiplayer.id).health),prior);
  await shot(b,'capital');
  assert.equal(await a.locator('#duel-free').getAttribute('aria-pressed'),'false');
  await b.locator('#duel-free').tap();
  await Promise.all(pages.map(p=>phase(p,'peace')));
  assert.deepEqual(errors,[]);
  step('Capital free combat and socket recovery OK');
} catch(error) {
  for(const p of pages) {
    console.log(await p.evaluate(()=>JSON.stringify({message:document.querySelector('#message')?.textContent,
      phase:window.journey?.combat.state,mode:window.journey?.motion.body.mode,
      inputs:window.inputs?.slice(-16),recent:window.actions?.filter(([, ...fighters])=>fighters.some(([action])=>action)).slice(-3)})).catch(()=>null));
    await p.screenshot({path:'.shots/combat-error-'+pages.indexOf(p)+'.jpg',timeout:4000}).catch(()=>{});
  }
  throw error;
} finally {await browser.close();}
