// Continuous exterior-camera playback on the local Vite build. Fixed distance
// per sample keeps the same views even when a machine misses a refresh.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {clearance} from '../apps/web/train/airspace.js';
import {worldId} from '../apps/web/train/world-config.js';
import {localBookFixture} from './skybound-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const {CatmullRomCurve3,Vector3}=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const address=process.env.SKYBOUND_URL||'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(address).hostname));
const label=process.argv[2]||'survey',quality=process.env.QUALITY||'high';
assert.match(label,/^[A-Za-z0-9-]+$/);
assert.ok(['high','low'].includes(quality));
const width=Number(process.env.FRAME_WIDTH||1280),height=Math.round(width*9/16);
const rate=Number(process.env.FLIGHT_HZ||30);
assert.ok(rate>=15 && rate<=120);
const dir='.shots/flight/'+label;
await mkdir(dir,{recursive:true});
const curve=new CatmullRomCurve3([
  [-660,30],[-395,-48],[-210,-48],[6,-104],[136,-55],[216,304],[332,360],[616,268],
  [804,357],[1056,429],[1144,186],[1162,34],[1474,-52],[1826,-8],[2152,-80],
  [2756,-84],[3220,12],[3544,142],[4050,110],[4650,0],
].map(([x,z])=>new Vector3(x,0,z)));
curve.arcLengthDivisions=4000;
const metres=Math.round(curve.getLength()),frames=Math.ceil(metres*rate/80);
const path=curve.getSpacedPoints(frames);
// Smooth the height envelope over bends without cutting through a tower.
// Use a fixed spatial window, independent of the browser's frame times.
const heights=path.map(({x,z})=>Math.max(72,clearance(x,z)+38,x>3100?Math.min(292,72+(x-3100)*.28):0));
const route=path.map(({x,z},i)=>{
  const {x:dx,z:dz}=curve.getTangentAt(i/frames);
  let y=0;
  for(let j=Math.max(0,i-5*rate);j<=Math.min(frames,i+5*rate);j++)
    y=Math.max(y,heights[j]-Math.abs(i-j)*32/rate);
  return {x,y,z,yaw:Math.atan2(-dx,-dz)};
});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--enable-gpu']});
try {
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320));});
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname]);});
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,address);
  await page.addInitScript(q=>{
    localStorage.setItem('train2.quality',q);
    localStorage.setItem('train2.cycle','0');
  },quality);
  await page.goto(address,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.journey||document.querySelector('#train.limited'));
  const device=await page.evaluate(({route,rate})=>{
    const {train,world,drive,motion,pose,settings}=journey;
    const gl=document.querySelector('#scene').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const draw=world.draw;
    world.draw=()=>false;
    drive.update=()=>{};
    settings.weather='clear';
    document.querySelector('#reveal').style.display='none';
    document.querySelector('#train').classList.add('clean','rendered');
    motion.go('view',true);
    motion.drag(.82,.24);
    motion.zoom(33);
    window.fly=(i,render=true)=>{
      Object.assign(train,route[i],{speed:80,target:80,landed:false,pitch:0,roll:0});
      const drawn=draw(1/rate,22+i/rate,pose,9.6,render);
      if(render && !drawn) throw Error('No frame at '+i);
    };
    fly(0,false);
    return {gpu:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
      hdr:!!gl.getExtension('EXT_color_buffer_float'),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
  },{route,rate});
  console.log({metres,frames,quality,device});
  await page.waitForFunction(()=>{
    const stats=journey.world.stats();
    return stats.failed || stats.pending===0 && stats.ready && !Object.values(stats).includes('loading');
  });
  const run=await page.evaluate(async count=>{
    const {world}=journey;
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
    for(let i=0;i<30;i++){fly(0);await tick();}
    const records=[],seen=new Set();
    let last=performance.now();
    for(let i=1;i<=count;i++){
      fly(i);
      const s=world.stats(),coverage=world.coverage();
      if(s.failed || !s.ready || Object.values(s).includes('failed')) throw Error('Streaming failed at '+i);
      for(const [key,status] of Object.entries(s)) if(status==='ready')seen.add(key);
      const now=await tick();
      records.push({ms:now-last,calls:s.calls,triangles:s.triangles,tiles:s.tiles,pending:s.pending,
        geometries:s.geometries,textures:s.textures,preloaded:s.preloaded,...coverage});
      last=now;
    }
    return {records,seen:[...seen]};
  },frames);
  await page.waitForFunction(()=>journey.world.stats().pending===0);
  // Capture stills in a separate traversal so readback and JPEG encoding
  // never contaminate timing. Keep the train and orbit from playback.
  if(process.argv.includes('--photos')) {
    for(const [name,x] of Object.entries({palace:-562,lake:-104,river:299,wheat:716,bridge:1130,
      garden:1350,market:1700,shrine:2010,terrace:2650,fort:3405})) {
      const i=route.findIndex(p=>p.x>=x);
      await page.evaluate(i=>fly(i,false),i);
      await page.waitForFunction(()=>{
        const s=journey.world.stats();
        return s.ready && !s.pending && !Object.values(s).includes('loading');
      });
      await page.evaluate(async i=>{
        for(let j=0;j<6;j++){fly(i);await new Promise(requestAnimationFrame);}
      },i);
      await page.screenshot({path:dir+'/ride-'+name+'.jpg',quality:94});
    }
  }
  const round=n=>Number(n.toFixed(2));
  function summarize(rows){
    const n=rows.length,times=rows.map(r=>r.ms).sort((a,b)=>a-b);
    const p=f=>round(times[Math.ceil(f*n)-1]);
    const avg=k=>rows.reduce((s,r)=>s+r[k],0)/n;
    const max=k=>Math.max(...rows.map(r=>r[k]));
    return {frames:n,fps:round(1000/avg('ms')),p50:p(.5),p95:p(.95),p99:p(.99),worst:p(1),
      over50:times.filter(t=>t>50).length,calls:Math.round(avg('calls')),triangles:Math.round(avg('triangles')),
      maxTriangles:max('triangles'),maxPending:max('pending'),maxTiles:max('tiles'),maxGeometries:max('geometries'),
      maxTextures:max('textures'),missingFrames:rows.filter(r=>r.missing).length,coarseFrames:rows.filter(r=>r.coarse).length};
  }
  const {records,seen}=run;
  const sectors={};
  for(const [key,start,end] of [['capital',-Infinity,155],['valley',155,980],['bridge',980,1600],
    ['city',1600,2450],['mountain',2450,3220],['frontier',3220,Infinity]])
    sectors[key]=summarize(records.filter((_,i)=>route[i+1].x>=start && route[i+1].x<end));
  const summary={world:worldId(),metres,rate,quality,width,height,device,seen,preloaded:records.at(-1).preloaded,
    overall:summarize(records),sectors,errors};
  await writeFile(dir+'/flight.json',JSON.stringify(summary,null,2)+'\n');
  await writeFile(dir+'/trace.json',JSON.stringify(records.map((record,i)=>({...route[i+1],...record}))));
  console.table({...sectors,total:summary.overall});
  assert.deepEqual(errors,[]);
  assert.equal(summary.overall.missingFrames,0);
  assert.ok(summary.preloaded>0,'No useful terrain previews');
  for(const key of ['mere','saints','marches','crossings'])assert.ok(seen.includes(key),key);
  if(process.argv.includes('--cruise')) {
    // Start a fresh game. The stock clock, throttle, collision lookahead,
    // automatic weather and frame limiter drive the whole intercity trip.
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#train.rendered');
    await page.waitForFunction(()=>journey.world.stats().pending===0);
    await page.keyboard.press('F3');
    await page.waitForSelector('[data-debug-readout]:has-text("预取命中")');
    await page.keyboard.press('F3');
    const trip=await page.evaluate(async()=>{
      const {site}=await import('./atlas.js');
      const {world,go,drive,train,motion}=journey;
      const destination=site(1,0),{port}=destination;
      go('view');
      motion.drag(.82,.24);
      motion.zoom(33);
      const draw=world.draw,frames=[];
      const framesStart=performance.now();
      let last=framesStart;
      world.draw=(...args)=>{
        const rendered=draw(...args);
        if(rendered) {
          const now=performance.now(),s=world.stats();
          frames.push({ms:now-last,x:train.x,calls:s.calls,triangles:s.triangles,tiles:s.tiles,
            pending:s.pending,geometries:s.geometries,textures:s.textures,...world.coverage()});
          last=now;
        }
        return rendered;
      };
      drive.navigate(destination);
      while(!train.landed && performance.now()-framesStart<215000) {
        await new Promise(requestAnimationFrame);
        if(world.failed||document.querySelector('#train.limited'))throw Error('Cruise interrupted');
      }
      world.draw=draw;
      return {frames,capital:destination.capital,metres:Math.round(train.odometer),landed:train.landed,
        error:Math.hypot(train.x-port.x,train.y-port.y,train.z-port.z),preloaded:world.stats().preloaded};
    });
    const {frames:flight,...details}=trip;
    const cruise={...details,...summarize(flight),slow:flight.filter(f=>f.ms>50).map(f=>[round(f.x),round(f.ms)])};
    console.log(cruise);
    await writeFile(dir+'/cruise.json',JSON.stringify(cruise,null,2)+'\n');
    assert.deepEqual(errors,[]);
    assert.ok(cruise.landed && cruise.error<.1 && cruise.metres>8500);
    assert.equal(cruise.missingFrames,0);
  }
} finally {await browser.close();}
