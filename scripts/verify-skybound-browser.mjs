import { createRequire } from 'node:module';
import { localBookFixture } from './skybound-fixture.mjs';
import { leaveTrain,menuTool } from './skybound-controls.mjs';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');

async function verifyCabinTaps(page) {
  const centre=()=>page.touchscreen.tap(page.viewportSize().width/2,page.viewportSize().height/2);
  async function aim(x,z,yaw,pitch,hit,prompt) {
    await page.evaluate(pose=>journey.motion.restore(pose),{x,z,yaw,pitch});
    await page.waitForFunction(([hit,prompt])=>
      journey.world.hit(innerWidth/2,innerHeight/2)===hit &&
      document.querySelector('#context-action').dataset.action===prompt,
      [hit,prompt],{timeout:6000});
  }
  async function miss() {
    await centre();
    assert.deepEqual(await page.evaluate(()=>[
      journey.motion.body.mode,journey.life.me.place,document.querySelector('dialog[open]')?.id,
      journey.world.cabDoorOpen,journey.world.lampOn,journey.world.curtainsClosed,
    ]),['walk',null,undefined,false,true,false]);
  }
  await page.waitForFunction(()=>journey.world.coach.cabDoor.gap===0);
  // Standing to the left of the aisle used to open the radio on a door tap.
  await aim(-.42,-4.55,0,-.1,'cabDoor','cabDoor');
  await centre();
  await page.waitForFunction(()=>journey.world.cabDoorOpen && journey.world.coach.cabDoor.gap>.62);
  await centre(); // The open gap is not a door leaf.
  assert.ok(await page.evaluate(()=>journey.world.cabDoorOpen && !document.querySelector('dialog[open]')));
  await page.locator('#context-action').tap();
  await page.waitForFunction(()=>journey.world.coach.cabDoor.gap===0);
  await aim(-.42,-4.55,.54,-.32,'music','music');
  await centre();
  await page.locator('#music-panel .dismiss').tap();
  await aim(-.42,-4.55,.23,-.1,null,'music'); // door jamb
  await miss();
  await aim(-.42,-4.45,0,-.1,'cabDoor','music'); // door beyond reach
  await miss();
  assert.match(await page.locator('#tip').textContent(),/靠近门/);
  await aim(0,-7.14,0,-.85,'helm','helm');
  await aim(.25,.7,Math.PI/2,-.54,'desk','desk');
  await aim(.25,.13,Math.PI/2,-.5,'read','desk');
  await aim(.25,3,-Math.PI/2,-.1,'door','door');
  // The upper windows share floor coordinates with the seats and bed.
  for(const [x,z,yaw,id,pitch] of [[0,-4.2,-Math.PI/2,'starboard',-.76],[.35,7,Math.PI/2,'bed',-.67]]) {
    await aim(x,z,yaw,pitch,id,id);
    await aim(x,z,yaw,.1,null,id);
    await miss();
  }
  await aim(0,5.3,Math.PI/2,-.31,'lamp','lamp');
  await centre();
  assert.equal(await page.evaluate(()=>journey.world.lampOn),false);
  await centre();
  await aim(0,5.3,Math.PI/2,.25,null,'lamp');
  await miss();
  await aim(.35,7,-Math.PI/2,-.85,'sofa','sofa');
  const original=page.viewportSize();
  for(const [width,height] of [[320,640],[844,390],[667,375]]) {
    await page.setViewportSize({width,height});
    const clear=await page.evaluate(()=>{
      const button=document.querySelector('#context-action');
      const r=button.getBoundingClientRect();
      return r.top>innerHeight*.6 && r.bottom<=innerHeight &&
        r.left>document.querySelector('#joystick').getBoundingClientRect().right &&
        r.right<document.querySelector('#jump').getBoundingClientRect().left &&
        button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    });
    assert.ok(clear,'action prompt overlaps the scene or controls at '+width);
  }
  await page.setViewportSize(original);
  console.log('Door, gap, jamb, windows, furniture and touch prompts OK');
}

const address=process.env.SKYBOUND_URL || 'http://127.0.0.1:5194/train-3D-2/';
const url=new URL(address);
const local=['127.0.0.1','localhost'].includes(url.hostname);
const mobile=process.argv.includes('--mobile');
const cold=process.argv.includes('--cold');
const prefix=(process.env.SKYBOUND_PREFIX || (local?'verified-':'public-'))+(mobile?'phone-':'');
assert.match(prefix,/^[a-z0-9-]+$/i);
await mkdir('.shots',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:process.env.SKYBOUND_GPU ? ['--enable-gpu','--disable-background-timer-throttling'] : ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-timer-throttling']});
try{
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:760},
    hasTouch:mobile,isMobile:mobile});
  const errors=[];
  let losing=false;
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{
    if(m.type()==='error' && !(losing&&m.text().includes('WebGL context lost'))) errors.push(m.text().slice(0,500));
  });
  p.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+new URL(r.url()).pathname);});
  p.setDefaultTimeout(65000);
  if(local) await p.routeWebSocket('**/*',()=>{});
  await localBookFixture(p,address);
  let releaseImages;
  const masonry=/\/(?:stone_wall_02|cobblestone_floor_03|clay_roof_tiles|medieval_blocks_05)_.*\.jpg$/;
  let requested=0,loaded=0;
  if(cold){
    const hold=new Promise(resolve=>{releaseImages=resolve;});
    await p.route(masonry,async route=>{
      requested++;
      await hold;
      await route.continue();
    });
    p.on('requestfinished',r=>{if(masonry.test(r.url())) loaded++;});
  }
  const click=s=>mobile?p.locator(s).first().tap():p.locator(s).first().click();
  const act=name=>click('[data-action="'+name+'"]');
  const menu=selector=>menuTool(p,selector,mobile);
  const until=condition=>p.waitForFunction(condition);
  async function settle(){
    if(local) await until(()=>{
      const j=window.journey;
      if(!j) return false;
      const {body:b,eye:e}=j.motion;
      return j.world.stats().pending===0 && !j.motion.transitioning && !j.life.pending &&
        (b.mode==='view'||Math.hypot(e.x-b.x,e.y-b.y,e.z-b.z)<.03);
    });
    else await p.waitForTimeout(1800);
  }
  async function shot(name){
    await p.waitForTimeout(650);
    await p.screenshot({path:'.shots/'+prefix+name+'.jpg',quality:94,animations:'disabled'});
    console.log(name,await p.locator('#train').getAttribute('data-view'),errors,local ? await p.evaluate(()=>journey.world.low?'low':'full'):'');
    assert.equal(errors.length,0);
  }
  await p.goto(address,{waitUntil:'domcontentloaded'});
  await until(()=>document.querySelector('#train.rendered,#train.limited'));
  assert.equal(await p.locator('#train.limited').count(),0);
  await settle();
  if(cold){
    await shot('waiting-for-masonry');
    releaseImages();
    assert.equal(requested,12);
    for(let i=0;i<180 && loaded<12;i++) await p.waitForTimeout(250);
    assert.equal(loaded,12);
  }
  await shot('desk');
  assert.equal(await p.locator('.hud button:visible').count(),4);
  assert.equal(await p.locator('.hud [data-action=cab],.hud [data-action=exit],.hud [data-action=combat]').count(),0);
  if(local && !process.argv.includes('--realms')){
    // Check rendered cloth and the sunlit part of the desk independently.
    async function deskBrightness(){
      const patch=await p.screenshot({clip:{x:136,y:553,width:58,height:40}});
      return p.evaluate(async png=>{
        const img=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
        const ctx=new OffscreenCanvas(1,1).getContext('2d');
        ctx.drawImage(img,0,0,1,1);
        img.close();
        const [r,g,b]=ctx.getImageData(0,0,1,1).data;
        return .213*r+.715*g+.072*b;
      },patch.toString('base64'));
    }
    const light=mobile?null:await deskBrightness();
    await menu('[data-action=curtains]');
    await until(()=>journey.world.curtainsClosed && journey.world.hit(innerWidth*.5,innerHeight*.35)==='curtains');
    await shot('curtains');
    if(!mobile) assert.ok(await deskBrightness()<light*.8,'daylight should fade under closed curtains');
    const {width,height}=p.viewportSize();
    if(mobile) await p.touchscreen.tap(width*.5,height*.35);
    else await p.mouse.click(width*.5,height*.35);
    await until(()=>!journey.world.curtainsClosed && journey.world.hit(innerWidth*.5,innerHeight*.35)!=='curtains');

    // Face the closed partition from the cab, then cross it on foot.
    await p.keyboard.press('Shift+3');await settle();await act('walk');await settle();
    await until(()=>journey.world.hit(innerWidth/2,innerHeight/2)==='cabDoor');
    await shot('cab-door');
    if(mobile) await p.touchscreen.tap(width/2,height/2);
    else await p.mouse.click(width/2,height/2);
    await until(()=>journey.world.cabDoorOpen && journey.world.hit(innerWidth/2,innerHeight/2)!=='cabDoor');
    await p.keyboard.down('w');
    try {
      await p.waitForFunction(()=>journey.motion.body.z>-5.5,null,{timeout:10000});
    } finally {await p.keyboard.up('w');}
    await p.evaluate(()=>journey.motion.drag(Math.PI,0));
    await act('cabDoor');
    await until(()=>!journey.world.cabDoorOpen);
    if(mobile)await verifyCabinTaps(p);
    await p.keyboard.press('Shift+1');await settle();
  }
  if(process.argv.includes('--realms')){
    for(const [index,id] of ['0,-1','-1,0','-1,-1','1,0','1,1','0,1','-1,1'].entries()){
      await click('#destination');await click('#home');await click('[data-id="'+id+'"]');await click('#warp');
      await p.waitForTimeout(1800);await settle();await shot('area'+(index+1));
    }
  }else{
    await click('#destination');await shot('map');await click('#route .dismiss');
    await menu('[data-action=view]');await settle();await shot('exterior');
    if(mobile){
      const controls=await p.locator('#drive [data-key]').count();
      assert.equal(controls,6);
      assert.ok(await p.isHidden('#drive-extra'));
      await click('#drive-more');
      if(local){
        const input=await p.context().newCDPSession(p);
        const finger=(id,x,y=365)=>({x,y,id});
        async function touch(type,...touchPoints){await input.send('Input.dispatchTouchEvent',{type,touchPoints});}
        const before=await p.evaluate(()=>Math.hypot(journey.motion.eye.x,journey.motion.eye.z));
        await touch('touchStart',finger(1,140),finger(2,250));
        await touch('touchMove',finger(1,88),finger(2,302));
        await touch('touchEnd');
        await p.waitForFunction(d=>Math.hypot(journey.motion.eye.x,journey.motion.eye.z)<d-4,before);
        const key=await p.locator('[data-key=KeyZ]').boundingBox();
        await touch('touchStart',finger(1,key.x+key.width/2,key.y+key.height/2));
        await until(()=>journey.train.drift<-.5);
        await touch('touchEnd');await until(()=>journey.train.drift===0);
      }
      await p.keyboard.press('Shift+3');await settle();await shot('cab');
      await click('#drive-more');
      await click('#power');
      for(const [width,height] of [[320,640],[844,390],[667,375]]){
        await p.setViewportSize({width,height});await p.waitForTimeout(450);
        assert.ok(await p.evaluate(()=>{
          const r=document.querySelector('#bearing').getBoundingClientRect();
          return r.x>=0 && r.right<=innerWidth;
        }),'flight readings outside viewport');
        const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('#drive button,#tour button,.mast button,#destination')).filter(b=>{
          const r=b.getBoundingClientRect();
          return r.width && (r.left<0||r.right>innerWidth||r.bottom>innerHeight||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
        }).map(b=>b.outerHTML.slice(0,75)));
        await shot('width'+width);assert.deepEqual(bad,[]);
      }
      await click('#brake');
      if(local && process.argv.includes('--arcades')){
        await p.setViewportSize({width:390,height:844});
        await click('#destination');await click('#home');await click('[data-id="0,0"]');await click('#depart');
        await p.evaluate(()=>{const d=journey.drive;for(let i=0;i<600&&!d.train.landed;i++) d.update(.08);});
        await until(()=>journey.train.landed);
        await leaveTrain(p,true);await settle();
        await menu('[data-action=map]');await until(()=>document.querySelector('#route.local[open]'));
        for(const [width,height] of [[390,844],[320,640],[667,375]]){
          await p.setViewportSize({width,height});
          await p.getByRole('button',{name:'金穹宫',exact:true}).tap();
          await shot('districts'+width);
          const fits=await p.evaluate(()=>{
            const bounds=document.querySelector('#plane').getBoundingClientRect();
            const rects=[...document.querySelectorAll('#plane button')].map(el=>el.getBoundingClientRect());
            return bounds.top>=0 && bounds.bottom<=innerHeight && rects.every((a,i)=>a.left>=bounds.left && a.right<=bounds.right &&
              rects.slice(0,i).every(b=>a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top));
          });
          assert.ok(fits,'street map labels overlap at '+width);
        }
        await click('#route .dismiss');
      }
    }else{
      await p.keyboard.press('Shift+3');await settle();await shot('cab');
      await click('#power'); await until(()=>document.querySelector('#airspeed').textContent!=='0 km/h');
      await click('#brake');
      await click('#destination');await click('#home');await click('[data-id="0,0"]');await click('#depart');
      if(local) await p.evaluate(()=>{const d=journey.drive;for(let i=0;i<600&&!d.train.landed;i++) d.update(.08);});
      await p.waitForFunction(()=>document.querySelector('#land').textContent==='起飞',null,{timeout:180000});
      await settle();await shot('port');
      await leaveTrain(p);
      await settle();await shot('field');
      if(local && process.argv.includes('--arcades')){
        await click('#destination');
        await until(()=>document.querySelector('#route.local[open]'));
        assert.equal(await p.locator('#plane button').count(),8);
        await p.getByRole('button',{name:'金穹宫',exact:true}).click();
        assert.equal(await p.locator('#city').textContent(),'金穹宫');
        await shot('city-map');
        await click('#districts');
        assert.equal(await p.locator('#plane [data-id]').count(),9);
        await click('#districts');
        assert.equal(await p.locator('#city').textContent(),'空港');
        await click('#route .dismiss');
        // Walk the real movement controller from the door. The route
        // crosses both porticoes in each direction, then returns on foot.
        const counters=[114.83,94.83,74.83].flatMap(x=>[
          [x,0],[x,6.14,'vendor'],[x,-6.14,'vendor'],[x,0]
        ]);
        const greetings=new Set();
        for(const [u,v,frame] of [[153,-3.75],[153,0],...counters,[51.2,0,'high-street'],
          [51.2,-22,'north-court'],[51.2,22,'south-court'],[51.2,0],
          [153,0],[153,-3.75],[175,-3.75]]){
          const delta=await p.evaluate(([u,v])=>{
            const {train,motion,pose}=journey;
            motion.clear();
            motion.keys.add('KeyW');
            motion.keys.add('ShiftLeft');
            try{
              for(let i=0;i<950;i++){
                const pt=motion.location();
                const dx=u-395-pt.x, dz=v-48-pt.z, d=Math.hypot(dx,dz);
                if(d<.01) return d;
                motion.body.yaw=Math.atan2(-dx,-dz)-train.yaw;
                motion.update(Math.min(1/40,d/8),pose,false);
              }
              return Infinity;
            }finally{motion.clear();}
          },[u,v]);
          assert.ok(delta<.01,'walker blocked before '+u+','+v);
          await settle();
          if(frame==='vendor'){
            const line=await p.evaluate(()=>{
              const person=journey.world.creatures.near(journey.motion.location());
              return person?.vendor && person.line;
            });
            assert.ok(line,'missing vendor at '+u+','+v);
            await act('talk');
            assert.equal(await p.locator('#tip').textContent(),line);
            greetings.add(line);
            if(greetings.size===3) await shot('vendor');
          } else if(frame) await shot(frame);
        }
        assert.equal(greetings.size,6,'each stall has its own greeting');
      }
      await act('board');await settle();
      if(local){
        await p.evaluate(()=>Object.assign(journey.motion.body,{x:0,z:-4.2,yaw:-Math.PI/2}));
        await act('starboard');await settle();await shot('lounge');
      }
      await p.keyboard.press('Shift+4');await settle();await shot('bed');
      if(local){
        await act('sleep');await until(()=>journey.pose.quiet>.99);
        await click('#wake');await settle();
        await p.evaluate(()=>journey.motion.drag(-Math.PI,0));
        await menu('[data-action=curtains]');
        await until(()=>journey.world.hit(innerWidth/2,innerHeight/2)==='curtains');
        await shot('rear-curtains');
        await p.keyboard.press('c');
        await p.evaluate(()=>journey.motion.drag(Math.PI,0));
        await p.keyboard.down('w');
        await until(()=>journey.motion.body.z<4.46);
        await p.keyboard.up('w');
        assert.ok(await p.evaluate(()=>journey.motion.body.z>4.34),'closed bedroom door blocks passage');
        await until(()=>journey.world.hit(innerWidth/2,innerHeight/2)==='bedDoor');
        await p.mouse.click(p.viewportSize().width/2,p.viewportSize().height/2);
        await until(()=>journey.world.bedDoorOpen);
        await p.keyboard.down('w');
        try {
          await p.waitForFunction(()=>journey.motion.body.mode==='walk' && journey.motion.body.z<3.5,null,{timeout:10000});
        } finally {await p.keyboard.up('w');}
        await shot('walk-from-bed');
      }
      await p.keyboard.press('Shift+1');await settle();
      await p.mouse.click(p.viewportSize().width*.49,p.viewportSize().height*.78);
      await until(()=>document.querySelector('.tr-reader.tr-reading:not([hidden])'));await p.waitForTimeout(1600);
      if(process.env.SKYBOUND_FIXTURE) await p.locator('.tr-body article h1').waitFor();
      await shot('reader');
      await click('[data-look]');await act('resume');await click('[data-leave]:visible');
      await until(()=>!document.querySelector('#train').inert);
      await menu('#settings');await p.selectOption('#weather','aurora');await click('#options .dismiss');
      await settle();await shot('aurora');
      if(local){
        losing=true;
        await p.evaluate(()=>{
          window.lose=document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context');
          window.lose.loseContext();
        });
        await until(()=>document.querySelector('#train.limited'));
        await click('#menu-open');
        assert.ok(await p.locator('#library').isVisible());
        if(process.env.SKYBOUND_FIXTURE) {
          await click('#library');
          await click('.tr-titles [data-index]');
          await p.locator('.tr-body article h1').waitFor();
          await click('[data-leave]:visible');
        } else await click('#travel-menu .dismiss');
        await p.waitForTimeout(900);await p.evaluate(()=>window.lose.restoreContext());
        await until(()=>document.querySelector('#train.rendered'));losing=false;await settle();await shot('restored');
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',prefix);
} finally {await browser.close();}
