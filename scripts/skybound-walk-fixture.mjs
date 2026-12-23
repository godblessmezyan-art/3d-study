import {leaveTrain,menuTool} from './skybound-controls.mjs';
// Follow the same routes and use the same controls as the player. For long
// walks, run the ordinary movement and escort clocks at fixed time steps.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {inn,at} from '../apps/web/train/rooms/plan.js';
import {createNetwork} from '../apps/web/train/valley/network.js';

const net=createNetwork();
const road=k=>net.roads.find(r=>r.key===k).points;
const fromTrain=(k,to)=>{
  const start=road(k)[0];
  return [start,...net.route(start,to,false).waypoints];
};

const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
export async function runWalk(dir,test) {
  await mkdir(dir,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,550));}});
  const click=sel=>page.click(sel),key=k=>page.keyboard.press(k);
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:91});
  const state=()=>page.evaluate(()=>journey.world.adventure.state);

  async function land(room) {
    await click(typeof room==='string'?room:'[data-venue="'+room.key+'"]');
    await page.waitForFunction(()=>journey.motion.body.mode==='view' && !journey.world.stats().pending &&
      !Object.values(journey.world.stats()).includes('loading'));
    await key('l');
    await page.evaluate(()=>{
      const {train,drive}=journey;
      for(let i=0;i<650 && !train.landed;i++)drive.update(.04);
      if(!train.landed)throw Error('Landing failed');
    });
    await leaveTrain(page);
    await page.waitForFunction(()=>journey.motion.body.mode==='field'&&!journey.motion.transitioning);
    await page.waitForSelector('#errand-guide:not([hidden])');
  }
  async function board() {
    await menuTool(page,'[data-action=return]');
    await click('[data-action="board"]');
    await page.waitForFunction(()=>journey.motion.body.mode!=='field');
  }
  async function walk(points) {
    await page.evaluate(points=>{
      const {train,motion,pose}=journey;
      motion.keys.add('KeyW');
      for(const [x,z] of points) {
        for(let i=0;;i++) {
          const p=motion.location(),dx=x-p.x,dz=z-p.z;
          if(Math.hypot(dx,dz)<.13)break;
          if(i>380)throw Error('Blocked at '+p.x+','+p.z+' towards '+x+','+z);
          motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
          motion.update(.04,pose,false);
        }
      }
      motion.clear();
    },points);
  }
  const action=name=>page.waitForSelector('[data-action="'+name+'"]',{timeout:12000});
  const point=(room,u,v)=>{const p=at(room,u,v);return [p.x,p.z];};
  async function interior(room,...path) {
    await walk(path.map(([u,v])=>point(room,u,v)));
  }
  async function face(room,yaw=0,pitch=-.12) {
    await page.evaluate(([yaw,pitch])=>{
      const {motion,train,pose}=journey;
      motion.body.yaw=yaw-train.yaw;
      motion.body.pitch=pitch;
      for(let i=0;i<25;i++)motion.update(.04,pose,false);
    },[room.lot.angle+yaw,pitch]);
    await page.waitForFunction(()=>!Object.values(journey.world.stats()).includes('loading'));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))));
  }
  async function enter(room) {
    const {key:k,target,depth:d}=room;
    await land(room);
    await page.waitForFunction(()=>journey.world.stats().rooms==='ready');
    await walk(fromTrain(k==='inn'?'stationPath':'cityPath',target.anchor));
    await face(room,0,.09);
    await shot(k+'-outside');
    await interior(room,[0,d+.84]);
    await face(room);
    await action('openRoom');
    assert.equal(await page.evaluate(([x,z])=>journey.world.blocked(x,z),point(room,0,d)),true);
    const sprint=await page.evaluate(()=>{
      const {motion,pose}=journey;
      motion.keys.add('KeyW');motion.keys.add('ShiftLeft');
      for(let i=0;i<3;i++)motion.update(.15,pose,false);
      motion.clear();
      return !!journey.world.rooms.inside(motion.location());
    });
    assert.equal(sprint,false,'closed door blocked a low frame rate sprint');
    await interior(room,[0,d+.84]);
    await face(room);
    await page.evaluate(()=>{journey.settings.reduced=false;});
    if(room===inn)await page.mouse.click(640,400);
    else await key('e');
    await page.waitForFunction(([x,z])=>!journey.world.blocked(x,z),point(room,0,d));
    await interior(room,[0,d]);
    await key('e'); // A walker in the swing must prevent the door closing.
    await action('shutRoom');
    await interior(room,[0,d-2.63]);
    await key('e');
    await action('openRoom');
    await page.evaluate(()=>{journey.settings.reduced=true;});
    await page.waitForFunction(()=>journey.world.adventure.state.tracking===null);
    assert.equal(await page.evaluate(()=>journey.motion.jump()),false);
    assert.equal(await page.evaluate(()=>journey.world.rooms.inside(journey.motion.location())?.key),k);
    console.log('Walked into',room.name);
  }
  async function leave(room) {
    const d=room.depth;
    await interior(room,[0,d-2.65]);
    await action('openRoom');
    await key('e');
    await page.waitForFunction(([x,z])=>!journey.world.blocked(x,z),point(room,0,d));
    await interior(room,[0,d+1.14]);
    await action('shutRoom');
    await key('e');
    await action('openRoom');
    assert.equal(await page.evaluate(()=>!!journey.world.rooms.inside(journey.motion.location())),false);
    await board();
  }
  try {
    await page.routeWebSocket('**/*',()=>{});
    await localBookFixture(page,url);
    await page.addInitScript(()=>{
      localStorage.setItem('train2.cycle','0');
      localStorage.setItem('train2.motion','0');
      localStorage.setItem('train2.quality','high');
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#train.rendered');
    await key('m');
    await click('#adventure-open');
    await shot('routes');
    await page.setViewportSize({width:390,height:844});
    await shot('portrait');
    await page.setViewportSize({width:1280,height:800});
    await test({page,shot,walk,land,board,click,key,action,interior,face,enter,leave,fromTrain,state});
    assert.deepEqual(errors,[]);
  } catch(e) {
    await shot('error');
    console.error(await page.evaluate(()=>({status:window.journey?.world.stats(),p:window.journey?.motion.location(),
      actions:[...document.querySelectorAll('[data-action]')].map(a=>a.dataset.action)})));
    throw e;
  } finally {await browser.close();}
}
