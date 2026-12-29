import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {localBookFixture} from './skybound-fixture.mjs';
import {home} from '../apps/web/train/heritage/highcity/terraces.js';

const {chromium,devices}=createRequire(import.meta.url)('playwright');
const url=process.env.SKYBOUND_URL||'http://127.0.0.1:5188/train-3D-2/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[];

// Inspect the actual visible instances from the starting seat. The original
// town lies inside 320 m and the new hillside plots are outside that radius.
async function visible({x,z}){
  // A completed download is installed between frames. Let the stationary
  // camera rebuild the visible instance lists before reading the matrices.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  let skyline=0,houses=0,lower=0;
  journey.world.coach.group.parent.traverseVisible(mesh=>{
    if(!mesh.name.startsWith('highcity-'))return;
    if(mesh.name.startsWith('highcity-citadel-'))skyline+=mesh.count;
    if(!/^highcity-(guild|croft|manor|villa)-/.test(mesh.name))return;
    const a=mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count*16;i+=16){
      if(Math.hypot(a[i+12]-x,a[i+14]-z)<320)lower++;
      else houses++;
    }
  });
  return {skyline,houses,lower};
}
try{
  await mkdir('.shots',{recursive:true});
  for(const fallback of [false,true]){
    const page=await browser.newPage({...devices['Pixel 7'],viewport:{width:400,height:700},deviceScaleFactor:2});
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_CONNECTION_RESET'))errors.push(m.text());});
    await localBookFixture(page,url);
    await page.addInitScript(js=>{
      localStorage.setItem('train2.quality','low');
      if(js)window.WebAssembly=undefined;
    },fallback);
    let attempts=0,airships=0,release;
    if(!fallback){
      // A stalled home, a transient failure on the largest landmark and a
      // permanently missing airship must not block the rest of the hillside.
      const paused=new Promise(resolve=>{release=resolve;});
      await page.route('**/guild.glb',async route=>{await paused;await route.continue();});
      await page.route('**/citadel.glb',route=>++attempts===1?route.abort('connectionreset'):route.continue());
      await page.route('**/aerostat.glb',route=>{airships++;return route.abort('connectionreset');});
    }
    const wait=fn=>page.waitForFunction(fn,null,{timeout:60000});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await wait(()=>window.journey && document.querySelector('#train.rendered'));
    assert.ok(await page.evaluate(()=>journey.settings.mobile && journey.world.low));
    if(!fallback){
      await wait(()=>journey.world.stats().highCityModels===26);
      const early=await page.evaluate(visible,home);
      assert.ok(early.skyline && early.houses && !early.lower,JSON.stringify(early));
      release();
    }
    await wait(()=>journey.world.stats().highCity!=='loading');
    const stats=await page.evaluate(()=>journey.world.stats());
    assert.equal(stats.highCityDecoder,fallback?'JS':'WASM');
    assert.equal(stats.highCity,fallback?'ready':'partial');
    assert.equal(stats.highCityModels,fallback?28:27);
    assert.deepEqual(stats.highCityFailed,fallback?[]:['aerostat']);
    if(!fallback){
      assert.equal(attempts,2);
      assert.equal(airships,3);
    }
    const final=await page.evaluate(visible,home);
    assert.ok(final.skyline && final.houses && final.lower,JSON.stringify(final));
    console.log(stats.highCityDecoder,stats.highCity,stats.highCityModels,final);
    await page.screenshot({path:'.shots/highcity-mobile-'+stats.highCityDecoder+'.jpg',quality:92});
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
