// Reproducible in-engine art review. Uses the Vite-only journey handle and
// the unmodified game renderer. No camera controls are shipped to players.
import {bell,vista} from '../apps/web/train/bell/grade.js';
import {cx as frostX,cz as frostZ} from '../apps/web/train/frost/plan.js';
import { createRequire } from 'node:module';
import { localBookFixture } from './skybound-fixture.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const address=process.env.SKYBOUND_URL || 'http://127.0.0.1:5196/train-3D-2/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(address).hostname));
const [pass='review',...selected]=process.argv.slice(2);
assert.match(pass,/^[A-Za-z0-9-]+$/);
const series=process.env.FRAME_SET || 'dawn';
assert.match(series,/^[A-Za-z0-9-]+$/);
const dir='.shots/'+series+'/'+pass;
await mkdir(dir,{recursive:true});
// Survey positions in metres, independent of the capital's local origin.
const mere=(x,y,z,a,b,c,fov=52,hour=15.3)=>[395+x,y-14,48+z,395+a,b-14,48+c,fov,hour];
// The survey origin lies in the pass north of Frostcrown's level city apron.
const [fx,fz]=process.env.FRAME_OLD_ATLAS==='1'?[-2189,-2261]:[frostX,frostZ];
const frost=(x,y,z,a,b,c,fov=52,hour=9.6)=>mere(x+fx,y,z+fz,a+fx,b,c+fz,fov,hour);
const east=offset=>[offset,221,0,offset+250,12,0,57,9.6];
const flowers=(s,y,z,a,b,c,fov=54,hour=10.3)=>mere(vista.x-s,14+y,vista.z+z,vista.x-a,14+b,vista.z+c,fov,hour);
const cameras={
  bridgeBell:flowers(267,31,-.55,338,48,9,61),
  courtBell:flowers(491,228,61,507,234,77,63),
  arcadesBell:flowers(504.42,227.65,62,504.9,229.5,74,65),
  poolBell:flowers(12,1.62,1.31,16.7,1.02,-.95,51),
  nightBell:flowers(0,1.65,0,100,1.65+100*Math.tan(vista.pitch),0,vista.fov,20.2),
  gateBell:flowers(209,13.7,0,245,21,0,51),
  midBell:flowers(111,6.4,1,162,11,0,53),
  bell:flowers(0,1.65,0,100,1.65+100*Math.tan(vista.pitch),0,vista.fov),
  florist:flowers(1,1.71,-.6,12,2.9,5.7,55),
  tavern:flowers(3,1.7,.88,14,3.92,-6,58),
  foothill:flowers(185,87,85,379,113,36,57),
  shrine:flowers(389,266,-63,533,277,33,55),
  airBell:[...flowers(-112,184,-130,168,116,10,58),22,{x:vista.x+84,y:179,z:vista.z-106,yaw:1.65}],
  imperial:[915,315,-130,-604,138,0,51,8.6],
  highBridge:[-1049,148,175,-1030,79,562,52,9.1],
  forum:[-758,154,538,-1360,156,568,59,8.3],
  harbourFlight:[649,128,-319,-437,139,-49,46,8.2],
  dawnFleet:[512,142,114,-705,129,-110,53,7.43],
  lightwell:[460,188,-162,-516,116,1,53,9.14],
  airRoad:[1100,242,475,-740,141,-30,46,8.3],
  palaceRoad:[-670,236,-738,-1420,209,-212,54,9.1],
  royalGardens:[-1303,187,-228,-1550,239,-248,68,9.7],
  panorama:[1156,495,-320,-577,92,0,55,7.8],
  royalApproach:[912,206,82,-345,103,-20,49,9.3],
  dawnKingdom:[558,263,245,-460,81,-30,51,8.45],
  sunriseFlight:[687,187,-415,-420,86,0,47,7.25],
  moonrise:[497,205,216,-455,89,0,47,19.62],
  twinFalls:[-143,205,262,-700,106,135,51,9.4],
  lakeBasin:[675,421,-141,-475,63,-25,51,10.3],
  boulevard:[73,96,-691,-315,20,-66,56,8.7],
  glacierBridge:[-482,11,152,-486,13,198,67,9.2],
  vassal:mere(-2200,121,-2820,-2412,30,-2910,52,9.6),
  citadel:[-397,147,303,-835,179,-17,59,9.3],
  waterfall:[-357,102,223,-687,64,153,58,9.3],
  westgate:[-478,10.8,0,-570,21,0,72,9.2],
  upperCity:[-82,445,-640,-647,134,-16,58,15.2],
  // Saintlight terrain, V12.1. Survey in world space, with the same
  // ground height, lens and look direction across material revisions.
  gravel:mere(81.3,2.11,111.8,75.33,-1.09,103.78,76,8.6),
  boulder:mere(-353,32.05,1444,-362.55,29.6,1441.04,76,8.6),
  pasture:mere(-194,12.93,-962,-198.53,9.95,-970.92,76,8.6),
  range:mere(-325,207,1510,-575,154,1344,57,8.6),
  prairie:mere(-192,78,-960,-48,-6,-1100,57,8.6),
  honey:mere(336.4,6.82,359.12,333.08,6.17,364,48,9.6),
  barrel:mere(336.2,6.88,369.5,333.03,6.22,364,45,9.6),
  noticeboard:mere(235.94,18.55,306.08,233,18.28,301.4,48,9.6),
  inscription:mere(710.4,24.53,-205.6,713.11,23.97,-211,51,10),
  watch:mere(1772,12.22,-6,1766,11.67,-9,46,20.6),
  wagon:mere(1779.5,12.29,-3.6,1775.5,11.68,-8,49,9.6),
  relay:mere(490,7.25,246.9,497.5,6.53,248,49,9.6),
  crossing:mere(1139,53.54,173,1144,51.63,181,46,15.6),
  trade:mere(345,7.73,363,331,6.18,364,58,9.6),
  stall:mere(333.3,6.91,362.3,331,6.55,357.8,56,9.6),
  closed:mere(333.3,6.91,362.3,331,6.55,357.8,56,19.05),
  merchants:mere(1822,12.45,-5,1813,12,-15,58,9.6),
  nightwatch:mere(1822,12.45,-5,1813,12,-15,58,20.5),
  wayfarers:mere(1784,12.52,-5,1775,11.92,-8,46,9.6),
  city:mere(1931,103,139,1826,17,-14,50,9.6),
  mount:mere(2806,138,-2,2756,104,-90,45,9.6),
  goddess:mere(2164,97,9,2152,96,-80,49,9.6),
  garden:mere(1502,62,22,1474,57,-52,42,10),
  skybridge:mere(1247,92,253,1144,50,186,46,10),
  fort:mere(3596,96,238,3544,71,142,43,10),
  lotus:mere(28,15,-75,6,14,-104,44,10),
  port:mere(1856,45,-40,1826,38,-126,42,10),
  souk:mere(1825,14,17,1824,18,-10,65,15.3),
  lodgeway:mere(2759,101.8,-82,2737,105,-94,56,10),
  pilgrim:mere(1191,90,112,1162,88,34,48,10),
  equinox:mere(597,94,881,568,89,830,43,15.5),
  gilt:mere(224,64,781,253,68,708,49,10),
  requiem:mere(1074,41,489,1056,35,429,42,9.6),
  relics:mere(716,31,-182,710,33,-223,49,10),
  sails:mere(846,66,442,804,37,357,48,15.6),
  ravine:mere(1244,78,238,1144,42,185,50,10),
  jade:mere(429,154,552,453,13,285,55,9.5),
  bazaar:mere(365,11,364,302,7,364,58,9.7),
  golden:mere(546,68,340,627,23,257,54,15),
  ferry:mere(436,12,393,403,2,359,51,10),
  viaduct:mere(484,18,306,475,4,248,55,15),
  ...Object.fromEntries([1850,3100,3900,4600,5300,6100,7400].map(m=>['east'+m,east(m)])),
  road:frost(-72,135.82,-14,-66,147,-40,71,10.5),
  frostgate:frost(64,120,54,54,121,29,59,9.75),
  ruins:frost(86,136,-39,87,136,-58,68,15.7),
  porch:frost(-67,137,-18,-67,140,-29,62,10.2),
  lodge:frost(66,123,94,76,123,73,53,10.2),
  pass:frost(74,179,131,-17,118,-21,53),
  snowbridge:frost(9,106,42,0,117,0,61),
  vigil:frost(-38,140,-7,-67,150,-39,61),
  winter:frost(37,145,88,-27,123,-26,55,19.3),
  orrery:frost(-95,178,-72,-117,188,-96,56),
  innfire:frost(64,119,96,76,119,73,52,17.6),
  mere:mere(-84,94,20,99,15,-103,49),
  arches:mere(-15,14,-56,31,8,-104,52),
  silk:mere(39,7,-94,6,11,-104,47),
  town:mere(44,63,-65,155,14,-110,52),
  weir:mere(98,17,-28,163,17,-54,50),
  highroad:mere(158,57,-210,219,45,-143,54),
  estate:mere(61,25,-140,118,15,-175,51),
  moonmere:mere(-38,28,-21,64,6,-104,50,19.65),
  isle:mere(29,6.35,-104,5,13,-104,62,9.3),
  falls:mere(77,45,9,177,32,-49,49,15.9),
  tower:mere(236,89,-184,267,89,-206,46,8.7),
  inn:mere(185,39,-132,211,39,-153,54,15.5),
  meadow:mere(129,20,-18,164,34,-59,64,14.3),
  jetty:mere(64,5,-190,94,6,-193,48,16.4),
  approachEast:mere(-71,71,-138,93,18,-86,47,16.6),
  kingdom:[487,436,-314,-43,10,0,54,9.35],
  crown:[292,242,387,-70,26,0,53,8.84],
  palace:[-168,1.87,82,-222,23,107,65,8.8],
  court:[-129,58,46,-228,23,107,66,9.5],
  weavers:[86,1.82,166,107,4,187,65,9.5],
  lanterns:[86,1.82,166,107,4,187,65,19.46],
  guild:[-62,1.84,191,-81,11,231,64,8.92],
  landing:[188,1.84,4,146,9,20,66,8.8],
  vintner:[115.7,2.06,324.6,68,15,232,61,9.12],
  vinery:[178,10.4,-331,139,6,-266,60,9.66],
  laundry:[130,1.81,123,118,4.6,129,66,9.1],
  courtwide:[-159,3,75,-222,29,108,73,9.24],
  bookstall:[-82,1.76,-185,-90,2.6,-193,66,9.06],
  metropolis:[384,369,242,-42,13,-6,55,8.79],
  skyline:[355,195,124,-56,40,-4,57,8.82],
  south:[-164,107,368,-84,41,4,55,8.65],
  grove:[193,6,13,122,18,31,68,9],
  arcade:[60,1.86,-8,50,6,-17,71,8.76],
  portal:[60,1.94,3,35,12,0,59,8.8],
  streetfront:[94,1.83,23,102,7,32,68,8.8],
  lamplight:[94,1.83,23,102,7,32,68,19.75],
  market:[102,1.77,2.8,95,3.5,8.4,62,8.9],
  fruit:[93.95,1.73,4.39,95,1.66,9,59,9.28],
  produce:[110,1.85,-2.6,115,2.4,-9,57,9.45],
  nightmarket:[110,1.85,-2.6,115,2.4,-9,57,19.28],
  stalls:[108,1.83,-2,75,8,-10,56,19.25],
  foothills:[350,68,-115,-70,51,32,49,9.1],
  morning:[137,12,0,55,29,0,56,6.82],
  nightwalk:[122,2,2,30,26,0,63,20.4],
  avenue:[105,1.83,-3,121,6,-15,63,9.33],
  choir:[-110,48,47,-27,38,-5,61,15.7],
  bluehour:[118,1.88,-2,38,27,0,69,19.15],
  orchard:[184,34,148,-5,35,-12,59,8.93],
  ascent:[96.5,1.8,1.1,47,27,0,69,8.13],
  overlook:[291,102,-133,-6,65,0,53,9.1],
  gallery:[51.2,1.81,-21,51,3,13,68,8.35],
  walk:[51.2,1.76,-20,51,2,9,66,9.2],
  rooftops:[139,38,-69,31,19,-48,55,8.73],
  lane:[96.5,1.84,3,93,5,29,70,10.4],
  cloister:[86,22,31,28,17,-8,62,8.55],
  terrace:[-161,63,138,-33,29,43,54,15.9],
  gate:[167,1.9,-4,0,31,0,62,8.4],
  street:[122,2,2,30,26,0,63,9.6],
  harbor:[270,122,192,-10,36,0,53,8.9],
  aerial:[300,298,-179,0,18,0,57,9.4],
  lake:[360,-9,107,0,45,-19,52,8.1],
  approach:[415,65,40,0,38,-25,49,15.87],
  ridge:[-164,133,-256,-515,88,-200,64,8.6],
  dusk:[185,43,105,0,40,0,55,17.41],
  mill:[149,19,335,201,10,273,63,8.95],
  abbey:[202,54,-128,0,63,0,52,9.35],
  valley:[269,37,-91,-120,50,-24,49,8.2],
  fly:[423,85,68,0,44,10,52,9.32],
  falcon:[104,86,-148,79.2,68.85,-148.16,39,8.8,0],
  shore:[367,-12,-117,0,29,79,47,9.6],
  reeds:[265,-13.25,66,268,-12.1,19,61,8.6],
  inlet:[272,-13.8,-10,243,-3,-87,57,8.7],
  banks:[278,-13.7,85,224,15,47,57,8.7],
  spruce:[271,-12,91,260.06,-10,93.22,54,9.4],
  crest:[-213,231,-9,-530,163,-36,46,9.4],
  quay:[256,6,52,330,0,-50,58,9.43],
  path:[258,15,101,150,27,16,58,9.14],
  spires:[-117,112,111,10,62,-18,52,16.38],
  sunset:[-208,87,142,0,61,5,54,7.02],
  square:[77,2.05,-4,105,6,3,63,9.3],
  night:[200,90,-85,0,35,0,59,21],
};
const width=Number(process.env.FRAME_WIDTH)||1280;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SOFTWARE_GL ? ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] : ['--enable-gpu']});
try {
  const page=await browser.newPage({viewport:{width,height:Number(process.env.FRAME_HEIGHT)||Math.round(width*9/16)}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,2600));}});
  page.on('response',r=>{if(r.status()>=400) {errors.push([r.status(),new URL(r.url()).pathname]);console.error(errors.at(-1));}});
  page.setDefaultTimeout(90000);
  await page.routeWebSocket('**/*',()=>{});
  await localBookFixture(page,address);
  await page.addInitScript(q=>{localStorage.setItem('train2.quality',q);localStorage.setItem('train2.cycle','0')},process.env.QUALITY||'high');
  if(process.env.NO_HDR) await page.addInitScript(()=>{
    const proto=WebGL2RenderingContext.prototype, get=proto.getExtension;
    proto.getExtension=function(name){
      return name==='EXT_color_buffer_float' ? null : get.call(this,name);
    };
  });
  await page.goto(address,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.journey || document.querySelector('#train.limited'));
  const device=await page.evaluate(async ()=>{
    const {surface}=await import('./navigation.js');
    const gl=document.querySelector('#scene').getContext('webgl2');
    const {motion,world}=journey;
    if(!gl || !world) throw new Error('WebGL2 unavailable');
    const draw=world.draw;
    world.draw=()=>false;
    document.querySelector('#reveal').style.display='none';
    document.querySelector('#train').classList.add('clean','rendered');
    motion.body.mode='field';
    const originalTrain={...journey.train};
    window.frameAt=([u,h,v,tx,ty,tz,fov,hour,time=22,train],render)=>{
      if(train||window.surveyTrain)Object.assign(journey.train,train||originalTrain);
      window.surveyTrain=!!train;
      const yaw=Math.atan2(u-tx,v-tz);
      const pitch=Math.atan2(ty-h,Math.hypot(u-tx,v-tz));
      const y=h<3 && Math.hypot(u,v)<136?surface(-395+u,-48+v)+h:14+h;
      motion.update=()=>({x:-395+u,y,z:-48+v,fov,yaw,pitch});
      draw(.016,time,journey.pose,hour,render);
      return world.stats();
    };
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    return {gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      hdr:!!gl.getExtension('EXT_color_buffer_float'),samples:[gl.RGBA16F,gl.DEPTH_COMPONENT24]
        .map(format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]))};
  });
  const samples=Number(process.env.FRAME_SAMPLES)||0;
  const report={device,width,quality:process.env.QUALITY||'high',samples,frames:{}};
  console.log(device);
  if(process.env.FRAME_APPROACH){
    // Cross the skyline/detail threshold once, without waiting for the
    // worker queue to empty between frames. Time the presented intervals,
    // including the first frame after each LOD change and the final frame.
    const route=process.env.FRAME_APPROACH;
    const [start,offset]=route==='border'?[east(4320),[640,0,0]]:
      route==='frost'?[frost(80,200,184,-73,143,-56,56,9.6),[-105,-48,-169]]:
      route==='mere'?[mere(-85,97,32,285,20,-134,55,15.3),[288,-46,-127]]:
      [[705,126,40,0,47,0,57,9.4],[-560,-71,-52]];
    await page.evaluate(args=>frameAt(args,false),start);
    await page.waitForFunction(()=>journey.world.stats().pending===0 && journey.world.stats().ready && journey.world.stats().highCity!=='loading' && journey.world.stats().mere!=='loading' && journey.world.stats().frost!=='loading' && journey.world.stats().saints!=='loading' && journey.world.stats().marches!=='loading' && journey.world.stats().crossings!=='loading');
    report.approach=await page.evaluate(async ({start,offset})=>{
      const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
      const frames=480, deltas=[];
      for(let i=0;i<25;i++){frameAt(start,true);await tick();}
      let previous=performance.now(), maxPending=0;
      for(let i=1;i<=frames;i++){
        const t=i/frames, data=start.slice();
        for(let j=0;j<3;j++)data[j]+=offset[j]*t;
        data[8]=22+i/60;
        const stats=frameAt(data,true);
        if(!stats.ready || stats.failed) throw Error('Terrain unavailable on approach');
        maxPending=Math.max(stats.pending,maxPending);
        const now=await tick();
        deltas.push(now-previous);
        previous=now;
      }
      const fps=1000*frames/deltas.reduce((a,b)=>a+b,0);
      const slowestFrame=deltas.indexOf(Math.max(...deltas))+1;
      deltas.sort((a,b)=>a-b);
      const round=n=>Number(n.toFixed(2));
      return {frames,fps:round(fps),p95:round(deltas[Math.ceil(.95*frames)-1]),
        max:round(deltas.at(-1)),slowestFrame,over50:deltas.filter(t=>t>50).length,maxPending};
    },{start,offset});
    console.log('Moving approach',report.approach);
  }
  for(const name of selected.length?selected:Object.keys(cameras)){
    const data=cameras[name];assert.ok(data,name);
    await page.evaluate(args=>frameAt(args,false),data);
    if(Math.abs(data[0]+395-bell.x)<1800)await page.waitForFunction(args=>frameAt(args,false).bell==='ready',data);
    await page.waitForFunction(()=>journey.world.stats().pending===0 && journey.world.stats().ready && journey.world.stats().highCity!=='loading' && journey.world.stats().mere!=='loading' && journey.world.stats().frost!=='loading' && journey.world.stats().saints!=='loading' && journey.world.stats().marches!=='loading' && journey.world.stats().crossings!=='loading');
    await page.evaluate(args=>frameAt(args,true),data);
    await page.waitForTimeout(450);
    // Let outstanding depth queries resolve before measuring submission.
    const stats=await page.evaluate(async args=>{
      for(let i=0;i<12;i++){
        frameAt(args,true);
        await new Promise(requestAnimationFrame);
      }
      return frameAt(args,true);
    },data);
    if(device.hdr && report.quality==='high' && ['street','grove','lake'].includes(name)){
      assert.equal(stats.mirrored,name==='lake',name+' reflection visibility');
    }
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:process.env.FRAME_THUMBNAIL?83:96});
    const timing=samples?await page.evaluate(async ({data,samples})=>{
      const deltas=[];
      let previous;
      // Include presentation, shadows, water and the HDR passes. Skip shader warm-up.
      for(let i=-25;i<samples;i++){
        const t=await new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
        if(i>=0) deltas.push(t-previous);
        previous=t;
        frameAt([...data.slice(0,8),22+(i+25)/60],true);
      }
      const fps=samples*1000/deltas.reduce((a,b)=>a+b,0);
      deltas.sort((a,b)=>a-b);
      const rounded=n=>Number(n.toFixed(2));
      return {fps:rounded(fps),p50:rounded(deltas[Math.floor(samples*.5)]),p95:rounded(deltas[Math.ceil(samples*.95)-1])};
    },{data,samples}):{};
    const {calls,triangles,geometries,textures}=stats;
    report.frames[name]={calls,triangles,geometries,textures,mirrored:stats.mirrored,...timing};
    console.log(name,calls,triangles,geometries,textures,timing);
    assert.deepEqual(errors,[]);
  }
  assert.deepEqual(errors,[]);
  await writeFile(dir+'/metrics.json',JSON.stringify(report,null,2));
} finally {await browser.close();}
