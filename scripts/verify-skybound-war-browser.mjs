import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {equipFromPack} from './skybound-controls.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const room='WAR'+Date.now().toString(36);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:[
  ...(process.env.SKYBOUND_GPU?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const pages=[],errors=[],fleet=process.argv.includes('--fleet');
const wait=(p,fn,timeout=45000)=>p.waitForFunction(fn,null,{timeout});
const both=(fn,ms)=>Promise.all(pages.map(p=>wait(p,fn,ms)));
const shot=(p,key)=>p.screenshot({path:'.shots/war-'+key+'.jpg',quality:90});
const click=(p,key)=>p.locator('#campaign [data-order="'+key+'"]').first()[p===pages[1]?'tap':'click']();
async function open(mobile) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1060,height:690},isMobile:mobile,hasTouch:mobile});
  pages.push(p);p.setDefaultTimeout(18000);
  p.on('pageerror',e=>{console.log(e.message);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,700));errors.push(m.text());}});
  await p.addInitScript(quality=>{
    localStorage.setItem('train2.quality',quality);
    const WS=WebSocket;
    window.WebSocket=class extends WS {
      constructor(...args){super(...args);if(this.url.includes('/train-multiplayer?'))window.link=this;}
    };
  },mobile?'low':process.env.SKYBOUND_WAR_QUALITY||'high');
  await localBookFixture(p,url);
  await p.goto(url+'#room='+room,{waitUntil:'domcontentloaded'});
  await wait(p,()=>window.journey?.war.state&&document.querySelector('#train.rendered'));
  await p.evaluate(()=>{
    const {world}=journey,draw=world.draw;
    window.samples=[];
    world.draw=(...args)=>{
      const at=performance.now(),result=draw(...args);
      if(result&&world.war.stats().active)samples.push({at,calls:world.stats().calls,...world.war.stats()});
      return result;
    };
  });
  console.log('rendered',mobile);
  return p;
}
try{
  await mkdir('.shots',{recursive:true});
  const a=await open(false),b=await open(true);
  await b.keyboard.press('m');
  await b.locator('#war-open').tap();
  await click(b,'countries');await shot(b,'touch');
  await click(b,'close');
  await a.keyboard.press('n');
  await click(a,'countries');
  await a.selectOption('#war-country','4');
  await a.selectOption('#war-role','佣兵');
  await click(a,'join');
  await wait(a,()=>journey.war.me.nation===4);
  await shot(a,'countries');
  await click(a,'front');
  await click(a,'visit');
  await both(()=>journey.train.x===3544&&journey.world.war.stats().loaded);
  await a.waitForTimeout(2200);
  await shot(a,'gate');
  if(!fleet){
    await a.evaluate(()=>journey.life.disembark());
    await wait(a,()=>journey.motion.body.dropping);
    await a.keyboard.press('Space');
    await wait(a,()=>journey.motion.onFoot&&journey.life.me.field);
  }
  console.log('walk',await a.evaluate(()=>journey.motion.location()));
  await a.keyboard.press('n');
  await click(a,'muster');
  await both(()=>journey.war.units.length>=8);
  await click(a,'serve');
  await wait(a,()=>journey.war.me.side===4);
  await a.waitForTimeout(250);
  if(fleet){
    await click(a,'close');
    await a.keyboard.press('y');
    await a.locator('[data-air="deploy/warship"]').click();
    await wait(a,()=>journey.air.ship&&journey.air.state.region);
    await a.locator('#aero [data-air="missions"]').click();
    await a.locator('[data-air="mission/fleet"]').click();
    await both(()=>journey.air.state.ships.filter(v=>v.npc==='raider').length===2);
    await shot(a,'fleet');
    await a.keyboard.down('Space');
    try{await both(()=>journey.air.state.job?.state==='complete',30000);}
    finally{await a.keyboard.up('Space');}
    await wait(a,()=>journey.war.me.points===38);
    console.log('Fleet, wing, hostile ships and contribution verified');
  } else {
    await click(a,'supply');
    await wait(a,()=>journey.war.me.points===12,3500);
    await shot(a,'progress');
    await click(a,'close');
    await shot(a,'army');
    const id=await b.evaluate(()=>{link.close();return journey.multiplayer.id;});
    await b.waitForFunction(id=>journey.multiplayer.connected&&journey.war.units.length&&journey.multiplayer.id===id,id);
    await a.keyboard.press('v');
    await equipFromPack(a,'bow');
    await wait(a,()=>journey.war.state.war?.phase==='争夺');
    await a.locator('#duel-hunt').click();
    await wait(a,()=>journey.combat.state?.targets?.[0]?.military,4000);
    await wait(a,()=>!document.querySelector('#duel-attack').disabled);
    await a.keyboard.press('f');
    await wait(a,()=>journey.war.me.points>12,5000);
    await shot(a,'engage');
  }
  await both(()=>journey.war.state?.last,155000);
  const results=await Promise.all(pages.map(p=>p.evaluate(()=>{
    const intervals=samples.slice(1).map((v,i)=>v.at-samples[i].at).sort((a,b)=>a-b);
    const peak=k=>Math.max(...samples.map(v=>v[k]));
    return {n:intervals.length,median:intervals[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)],
      peakCalls:peak('calls'),peakArmy:peak('active'),detail:peak('detail'),last:journey.war.state.last,
      owner:journey.war.state.lands.east.owner,me:journey.war.me};
  })));
  console.log(JSON.stringify(results));
  assert.deepEqual(results[0].last,results[1].last);
  assert.ok(results.every(r=>r.owner===4&&r.peakArmy<=14&&(fleet||r.peakArmy>=8)));
  assert.ok(results[0].me.marks>0);
  assert.ok(results[1].me.peace&&!results[1].me.marks);
  await b.keyboard.press('m');
  const mark=b.locator('#plane .war-marker.east');
  await mark.waitFor({state:'visible'});
  assert.match(await mark.getAttribute('aria-label'),/黄金帝国管辖/);
  await mark.tap();
  await b.locator('#campaign[open]').waitFor();
  assert.equal(await b.locator('#war-post').inputValue(),'east');
  assert.match(await b.locator('#war-content').textContent(),/黄金帝国管辖/);
  await shot(b,'result');
  console.log('Touch map occupation flag and territorial report verified');
  assert.deepEqual(errors,[]);
} catch(e){
  for(const [i,p] of pages.entries()){
    console.log(await p.evaluate(()=>({hint:document.querySelector('#war-hint')?.innerText,location:window.journey?.motion.location(),
      mode:window.journey?.motion.body.mode,t:window.journey?.war.state?.time,war:window.journey?.war.state?.war,me:window.journey?.war.me})).catch(()=>null));
    await shot(p,'failure'+i).catch(()=>{});
  }
  throw e;
}finally{await browser.close();}
