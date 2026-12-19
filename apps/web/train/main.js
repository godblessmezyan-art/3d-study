import './style.css';
import { gsap } from 'gsap';
import { icon } from './icons.js';
import { createReader } from './reader.js';
import { createFlightControl, distance } from './navigation.js';
import { createChart } from './chart.js';
import { overlook as frostView } from './frost/plan.js';
import { overlook } from './mere/plan.js';
import { createAmbience } from './ambience.js';
import { createOnline } from './online.js';
import { createMusic } from './music.js';

const $ = id => document.getElementById(id);
const root = $('train'), canvas = $('scene');
const drive = createFlightControl(notice), {train} = drive;
const audio = createAmbience();
const pose = {page:0,desk:0,close:0};
function pref(key,fallback) {
  try {return localStorage.getItem('train2.'+key) ?? fallback;} catch {return fallback;}
}
function save(key,value) {
  try {localStorage.setItem('train2.'+key,value);} catch { /* This session only. */ }
}
const settings = {
  weather:"auto",
  quality:pref('quality','auto'),
  reduced:pref('motion',matchMedia('(prefers-reduced-motion: reduce)').matches?'0':'1')==='0',
};
let hour = 8.6, cycle = +pref('cycle',1);
let world, motion, title='无尽旅途', mode='seat', lastView='seat';
const music = createMusic({
  volume:+pref('musicVolume',.56), saveVolume:v=>save('musicVolume',v),
  send:state=>{if(multiplayer.connected) multiplayer.sendMusic(state);},notice,releaseInput,
});
const online=createOnline({scene:()=>world,music,notice,releaseInput,meet:()=>act('lounge')});
const multiplayer=online.client;
const touch = matchMedia('(pointer:coarse)');
const fingers = new Map();
let peeking=false, busy=false, feedback, menu='', pendingExit=false;
let time=0, prev=performance.now(), lastDraw=0, costly=0, firstFrame=false;
const stopped = () => train.landed;
const chart=createChart(drive,()=>motion?.location()||train, (region,warp,view)=>{
  if(!motion || mode==='field' || peeking) return;
  if(view==='mere' || view==='frost') {
    const frost=view==='frost';
    drive.overlook(frost?frostView:overlook);
    if(mode==='view') motion.go('view',true);
    else go('view');
    motion.drag(frost ? 1.02 : .96,frost ? .127 : .095);
    motion.zoom(frost?22:17);
    return notice(frost?'霜冠峡谷 · 过雪桥，沿西坡古道登上观星台':'银镜湖 · 东岸村落沿山路通向驿站和观景亭');
  }
  if(warp) {
    drive.approach(region);
    go('seat');
    canvas.animate([{opacity:0},{opacity:1}],{duration:settings.reduced?0:1250});
    notice('抵达 '+region.name+' · '+region.capital+' 上空');
  } else {
    drive.navigate(region);
    if(mode==='door') go('cab');
  }
},notice);
const duration = seconds => settings.reduced || !world ? 0 : seconds;
function notice(text) {
  clearTimeout(feedback);
  $('tip').textContent=text;
  feedback=setTimeout(()=>{$('tip').textContent='';},3000);
}
$('jump').onclick=()=>{ if (mode==='walk' || mode==='field') motion?.jump(); };
function occupy(value) {
  root.classList.toggle('occupied',value);
  root.inert=value;
  motion?.clear();drive.clear();
  fingers.clear();
}

const reader = createReader({
  onBook(book) {
    title=book.title;
    world?.setTitle(title);
    $('read').setAttribute('aria-label','翻开《'+title+'》');
  },
  onSelect:openBook,
  onLook() {
    if (!motion || busy || peeking) return;
    peeking=true;
    root.classList.add('glancing');
    reader.peek(true);
    occupy(false);
    go('look');
    gsap.to(pose,{desk:0,close:0,duration:duration(.72),overwrite:true});
  },
  onClose() {
    peeking=false;
    root.classList.remove('glancing');
    if (!pose.page) return occupy(false);
    busy=true;
    pose.desk=0;
    gsap.timeline({onComplete(){busy=false; occupy(false);}})
      .to(pose,{page:0,duration:duration(.53),overwrite:true})
      .to(pose,{close:0,duration:duration(.7)},duration(.27));
  },
});
function openBook() {
  if (busy || mode==='field') return;
  busy=true;
  occupy(true);
  const far = mode!=='seat' && mode!=='look';
  go('seat');
  gsap.killTweensOf(pose);
  gsap.timeline({onComplete(){
    busy=false;
    void reader.open();
    gsap.to(pose,{desk:1,duration:duration(.38)});
  }})
    .to(pose,{close:1,duration:duration(.95),ease:'power2.inOut'},duration(far ? .55 : 0))
    .to(pose,{page:1,duration:duration(.78),ease:'power2.inOut'},duration(far ? .95 : .35));
}
function resume() {
  if(!peeking) return;
  occupy(true);
  peeking=false;
  root.classList.remove('glancing');
  go('seat');
  gsap.killTweensOf(pose);
  reader.peek(false);
  gsap.to(pose,{close:1,desk:1,duration:duration(.56)});
}
function go(next) {
  pendingExit=false;drive.clear();fingers.clear();
  if(next==='view') lastView=mode;
  mode=root.dataset.view=next;
  root.classList.remove('turned');
  motion?.go(mode,settings.reduced);
  menu='';
  controls();
}
const actions = {
  seat:['seat','书桌'], look:['window','看窗外'], walk:['walk','漫步'],
  cab:['cab','驾驶'], bed:['bed','休息'], door:['exit','车门'],
  exit:['exit','下车'], stop:['stop','悬停'], land:['dawn','降落'],lounge:['window','观景厅'],music:['music','音箱'],coop:['users','互动'],map:['compass','航图'],talk:['book','交谈'], view:['view','车外'],
  back:['prev','返回'], board:['seat','上车'], return:['cab','回车旁'],
  sleep:['dawn','睡到清晨'], resume:['book','继续阅读'], read:['book','阅读'],
};
function near() {
  if (mode==='field') return motion.distance<3.55?'board':world.creatures.near(motion.location())?'talk':'return';
  if (mode!=='walk') return null;
  const {x,z} = motion.body;
  if (motion.nearCabDoor) return 'cabDoor';
  if (z>=-6 && Math.hypot(x+1.126,z+5.724)<1.82) return 'music';
  if (z<-6) return 'cab';
  if (z>8.45 || (Math.abs(x)>.85 && !(x>0 && Math.abs(z-3)<.8))) return 'curtains';
  if (z>5) return 'bed';
  if (Math.abs(z+4.2)<1.2) return 'lounge';
  if (Math.abs(z-3)<1.1 && x>-.52) return 'door';
  if (world?.peerClose()) return 'coop';
  if (Math.abs(z)<1.45) return 'seat';
  return null;
}
function controls() {
  const nearby=near();
  const buttons = {
    seat:['look','curtains','walk','cab','view'],
    look:peeking?['resume','curtains']:['seat','curtains','walk','cab'],
    walk:[nearby,'seat','cab','lounge','bed','door','curtains'],
    lounge:['music',online.paired?'coop':'look','walk','seat','bed','curtains'],
    cab:['seat','walk','view','cabDoor','door'],
    bed:['sleep','curtains','walk','seat','door'],
    view:['back','cab',stopped()?'door':'map'],
    door:[stopped()?'exit':'land','walk','seat','cab','curtains'],
    field:[nearby,world?.peerClose()?'coop':null,'map',nearby==='talk'?'return':null],
  }[mode];
  const closed=world?.curtainsClosed;
  const names=[...new Set(buttons.filter(Boolean))], key=mode+names.join('-')+closed+world?.cabDoorOpen;
  if (menu===key) return;
  menu=key;
  $('tour').replaceChildren(...names.map(name=>{
    const b=document.createElement('button');
    b.dataset.action=name;
    if (name==='cabDoor') {
      const verb=world.cabDoorOpen?'关':'开';
      b.title=b.ariaLabel=verb+'驾驶舱门';
      b.innerHTML=icon('cabDoor')+verb+'舱门';
    } else if (name==='curtains') {
      const verb=closed?'拉开':'合上';
      b.title=verb+'窗帘 (C)';
      b.setAttribute('aria-label',verb+'窗帘');
      b.innerHTML=icon(closed?'drawn':'curtains')+'<span><span class="verb">'+verb+'</span>窗帘</span>';
    } else b.innerHTML=icon(actions[name][0])+actions[name][1];
    b.onclick=()=>act(name);
    return b;
  }));
  $('library').hidden=mode==='field' || peeking;
  $('library').style.display=$('library').hidden?'none':'';
}
function act(name) {
  if (busy) return;
  if(name==='resume') return resume();
  if(name==='read') return openBook();
  if (!motion) return notice('三维模式需要支持 WebGL 2 的浏览器');
  if (name==='back') return go(lastView);
  if(name==='map') return $('destination').click();
  if(name==='music') return music.open();
  if(name==='coop') return online.open();
  if(name==='talk') return notice(world.creatures.near(motion.location())?.line || '旅人已走远');
  if(name==='cabDoor') {
    const open=world.toggleCabDoor();
    if (multiplayer.connected) multiplayer.sendCabDoor(open);
    controls();
    return notice(open ? '驾驶舱门已打开' : '驾驶舱门将在门口无人时关闭');
  }
  if(name==='curtains') {
    const closed = world.toggleCurtains();
    if (multiplayer.connected) multiplayer.sendCurtains(closed);
    controls();
    return notice(closed ? '窗帘已合上' : '窗帘已打开');
  }
  if(name==='stop') return drive.stop();
  if(name==='land') return drive.land();
  if(name==='sleep') {
    hour=6.45;
    go('bed');
    return notice(world.curtainsClosed ? '天亮了，窗帘仍然合着' : '清晨的第一缕阳光照进了车厢');
  }
  if(name==='return') {
    motion.go('field',true);
    motion.drag(-Math.PI,0);
    return;
  }
  if(name==='board') {
    if(motion.distance>3.55) return;
    return go('walk');
  }
  if(name==='exit') {
    if(!stopped()) return act('stop');
    if(motion.transitioning || Math.abs(motion.eye.z-3)>.5) {
      pendingExit=true;
      return;
    }
    go('field');
    notice(touch.matches?'左下摇杆行走，靠近车门上车':'WASD 行走，靠近车门按 E 上车');
    return;
  }
  if(name==='door' && !stopped()) notice('车门已锁定，降落后才可下车');
  go(name);
  if(name==='walk') notice(touch.matches?'左下摇杆行走，拖动环顾':'WASD 行走，Shift 跑动，Space 跳跃，E 互动');
  if(name==='view') notice(touch.matches?'拖动环绕列车，双指缩放':'拖动环绕列车，滚轮缩放');
}
function interact() {
  if(mode==='seat') return openBook();
  if(mode==='cab') return drive.land();
  act(near() || ({lounge:'music',bed:'sleep',door:stopped()?'exit':'land',view:'back',look:'seat'})[mode] || 'walk');
}
$('read').onclick=openBook;
$('library').onclick=()=>{occupy(true);void reader.shelf();};
async function toggleSound() {
  try {
    const on=await audio.toggle();
    $('sound').innerHTML=icon(on?'sound':'mute');
    $('sound').setAttribute('aria-pressed',String(on));
    return on;
  } catch {notice('此设备暂不支持环境音');}
}
$('sound').onclick=toggleSound;
$('clean').onclick=()=>root.classList.add('clean');
$('reveal').onclick=()=>root.classList.remove('clean');

for(const button of document.querySelectorAll('#drive [data-key]')) {
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId);drive.keys.add(button.dataset.key);
  };
  button.onlostpointercapture=()=>drive.keys.delete(button.dataset.key);
  button.onclick=e=>{if(!e.detail) {
    drive.keys.add(button.dataset.key);setTimeout(()=>drive.keys.delete(button.dataset.key),320);
  }};
}
$('slow').onclick=()=>drive.speed(train.target-10);
$('fast').onclick=()=>drive.speed(train.target+10);
$('power').onclick=()=>drive.speed(train.target<30 ? 30 : train.target<60 ? 60 : train.target<80 ? 80 : 30);
$('brake').onclick=$('pilot').onclick=()=>{drive.stop();notice('已解除巡航，正在悬停');};
$('land').onclick=()=>drive.land();
$('horn').onclick=async()=>{if($('sound').getAttribute('aria-pressed')==='true'||await toggleSound()) audio.horn();};
$('destination').onclick=()=>{releaseInput();chart.open();};
$('settings').onclick=()=>{releaseInput();$('options').showModal();};
for (const panel of document.querySelectorAll('.panel')) {
  panel.querySelector('.dismiss').onclick=()=>panel.close();
  panel.addEventListener('click',e=>{
    if(e.target!==panel) return;
    const box=panel.getBoundingClientRect();
    if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) panel.close();
  });
}
for (const [key,initial] of [['quality',settings.quality],['cycle',cycle],['motion',+!settings.reduced]]) {
  $(key).value=initial;
  $(key).onchange=e=>{
    const value=e.target.value;
    save(key,value);
    if(key==='cycle') cycle=+value;
    if(key==='motion') settings.reduced=value==='0';
    if(key==='quality') {settings.quality=value;costly=0;world?.limit(false);}
  };
}
$('weather').onchange=e=>{
  settings.weather=e.target.value;
  if(settings.weather==='aurora') hour=22;
};
$('hour').oninput=()=>{hour=+$('hour').value;};

function keyboard(e) {
  if(e.defaultPrevented || busy || root.inert || document.querySelector('dialog[open]')) return;
  if(!motion || e.altKey || e.ctrlKey || e.metaKey) return;
  if(e.code==='KeyC' && !e.repeat && !['cab','view','field'].includes(mode)) return act('curtains');
  if(peeking) {if(e.key==='Escape') resume();return;}
  if(reader.active) return;
  const code=e.code;
  if(code==='KeyH' || (code==='Escape' && root.classList.contains('clean'))) {
    if(!e.repeat) root.classList.toggle('clean');
    return;
  }
  if(code==='KeyJ' && !e.repeat) return music.open();
  if(code==='KeyG' && !e.repeat) return online.respond();
  if(['KeyR','KeyM'].includes(code) && !e.repeat) return $('destination').click();
  if(code==='Space') {
    e.preventDefault();
    if(!e.repeat && (mode==='walk' || mode==='field')) return motion.jump();
    if(!e.repeat && !stopped()) drive.stop();
    return;
  }
  if(['cab','view'].includes(mode)) {
    if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','KeyX','KeyZ'].includes(code)) {
      drive.keys.add(code);return;
    }
    if(code==='KeyL' && !e.repeat) return drive.land();
  }
  if (['KeyW','KeyA','KeyS','KeyD'].includes(code) && ['seat','look','bed','lounge'].includes(mode)) go('walk');
  motion.keys.add(code);
  if(e.repeat) return;
  if(code==='KeyE') return interact();
  if(mode==='field') return;
  const keyAction={
    Digit1:'seat',Digit2:'walk',Digit3:'cab',Digit4:'bed',KeyV:mode==='view'?'back':'view',
    Escape:mode==='view'?'back':'seat',
  }[code];
  if(keyAction) act(keyAction);
}
window.addEventListener('keydown',keyboard);
window.addEventListener('keyup',e=>{motion?.keys.delete(e.code);drive.keys.delete(e.code);});
function releaseInput() {
  motion?.clear();
  drive.clear();
  fingers.clear();
  $('joystick').firstElementChild.style.transform='';
}
window.addEventListener('blur',releaseInput);
canvas.onpointerdown=e=>{
  if(e.button!==0 || !motion || busy || fingers.size>=(mode==='view'?2:1)) return;
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
  if(fingers.size===2) for(const p of fingers.values()) p.moved=true;
};
canvas.onpointermove=e=>{
  const drag=fingers.get(e.pointerId);
  if(!motion || !drag) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved && Math.hypot(dx,dy)<4) return;
  drag.moved=true;
  if(fingers.size===2) {
    // Both contacts stay current so lifting either finger resumes orbit smoothly.
    const [a,b]=fingers.values(), other=drag===a?b:a;
    const before=Math.hypot(drag.x-other.x,drag.y-other.y);
    const after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
    motion.zoom(30*Math.log(Math.max(12,before)/Math.max(12,after)));
  } else motion.drag(dx*3.75/Math.min(innerWidth,1200),dy*2.4/innerHeight);
  drag.x=e.clientX; drag.y=e.clientY;
};
canvas.onpointerup=e=>{
  const drag=fingers.get(e.pointerId);
  if(!drag) return;
  const tap=!drag.moved;
  fingers.delete(e.pointerId);
  if(!tap) return;
  if(peeking) return resume();
  if(mode!=='view') {
    const target=world.hit(e.clientX,e.clientY);
    if(target && (target!=='read' || ['seat','walk'].includes(mode))) return act(target);
  }
  if(mode==='seat' || mode==='walk') {
    if(mode==='seat' && e.clientY<innerHeight*.61) return act('look');
    if(mode==='walk' && near()) return interact();
  }
  if(mode==='look') return go('seat');
};
canvas.onpointercancel=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
canvas.onwheel=e=>{if(mode==='view') motion?.zoom(Math.sign(e.deltaY)*1.8);};
const joy=$('joystick');
function moveStick(e) {
  if(!motion || !joy.hasPointerCapture(e.pointerId)) return;
  const r=joy.getBoundingClientRect();
  const x=e.clientX-r.x-r.width/2, y=e.clientY-r.y-r.height/2;
  const size=r.width*.31, scale=Math.max(size,Math.hypot(x,y));
  motion.stick.x=x/scale; motion.stick.y=y/scale;
  joy.firstChild.style.transform='translate('+size*x/scale+'px,'+size*y/scale+'px)';
}
joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);moveStick(e);};
joy.onpointermove=moveStick;
joy.onlostpointercapture=()=>{
  if(motion) motion.stick.x=motion.stick.y=0;
  joy.firstChild.style.transform='';
};

function hud() {
  const speed=Math.round(train.speed*3.6), goal=Math.round(train.target*3.6);
  const update=(id,text)=>{if($(id).textContent!==text) $(id).textContent=text;};
  const region=chart.update();
  update('place',region.name);
  update('speed',mode==='field'? Math.ceil(motion.distance)+' m · 车门' : '世界航图  ·  '+(train.landed?'停泊':Math.abs(speed)+' km/h'));
  update('throttle',goal?'巡航':'启航');
  update('target',(goal||108)+' km/h');
  update('course','航向 '+String(train.heading).padStart(3,'0')+'°');
  update('alt','离地 '+Math.round(train.altitude)+' m');
  update('airspeed',speed+' km/h');
  update('land',train.landed?'起飞':'降落');
  $('pilot').hidden=!train.destination && !train.landing;
  if(train.destination) update('pilot','巡航至 '+train.destination.capital+' · '+Math.ceil(distance(train,train.destination.port))+' m　×');
  else if(train.landing) update('pilot','正在降落　×');
  if($('options').open) {
    $('hour').value=hour;
    update('clock',String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.floor(hour*60%60)).padStart(2,'0'));
  }
  if(mode==='seat') root.classList.toggle('turned',Math.abs(motion.body.yaw-1.45)+Math.abs(motion.body.pitch+.177)>.13);
  if(pendingExit && !motion.transitioning && Math.abs(motion.eye.z-3)<.5) act('exit');
  controls();

}

function fallback(error) {
  console.error(error);
  releaseInput();
  world?.dispose();
  world=motion=null;
  root.classList.remove('rendered','clean');
  root.classList.add('limited');
  if(peeking) resume();
  $('message').textContent='三维场景暂不可用，请开启 WebGL 2。仍可打开随行书架。';
  mode=root.dataset.view='seat';
  root.classList.remove('turned');
  $('pilot').hidden=true;
  controls();
}
let frame;
function tick(now) {
  if(!world) return;
  frame=requestAnimationFrame(tick);
  const dt=Math.min(.15,(now-prev)/1000);
  prev=now;
  if(document.hidden) return;
  const focused=reader.active && !peeking;
  const interval=focused?180:world.low?39:16;
  if(!focused && firstFrame && settings.quality==='auto' && !world.low) {
    costly=Math.max(0,costly+(dt>.054?1:-.18));
    if(costly>12 || (dt>=.145 && costly>4)) world.limit();
  }
  if(firstFrame) drive.update(dt);
  hour=(hour+dt*cycle/150)%24;
  time+=dt;
  try {
    const drawn=world.draw(dt,time,pose,hour,now-lastDraw>=interval);
    if(world.failed) throw new Error('Terrain worker failed');
    if(drawn) {
      lastDraw=now;
      if(!firstFrame) {
        firstFrame=true;
        root.classList.add('rendered');
      }
    }
    if (motion && multiplayer.connected) {
      const local = motion.location();
      multiplayer.sendState({
        x: local.x, y: local.y, z: local.z,
        yaw: train.yaw + motion.body.yaw,
        pitch: motion.body.pitch,
        trainX: train.x, trainY: train.y, trainZ: train.z, trainYaw: train.yaw,
        speed: motion.body.speed || 0,
        mode: motion.body.mode,
        grounded: motion.body.grounded,
        running: motion.body.running,
        jumping: !motion.body.grounded,
      });
    }
    hud();
  } catch(e) {fallback(e);}
}
async function boot() {
  try {
    const {createScene}=await import('./scene.js');
    world=createScene(canvas,train,audio,settings,music);
    motion=world.motion;
    drive.blocked=world.blocked;
    world.setTitle(title);
    mode=root.dataset.view='seat';
    $('message').textContent='正在绘制艾瑟兰的星图…';
    controls();
    firstFrame=false;
    root.classList.remove('limited');
    prev=performance.now();
    frame=requestAnimationFrame(tick);
    if (multiplayer.room) multiplayer.connect();
    if(import.meta.env.DEV) window.journey={world,train,motion,pose,drive,settings,go};
  } catch(error) {fallback(error);}
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  cancelAnimationFrame(frame);
  fallback(new Error('WebGL context lost'));
});
canvas.addEventListener('webglcontextrestored',boot);
window.addEventListener('resize',()=>world?.resize());
document.addEventListener('visibilitychange',()=>{prev=performance.now();releaseInput();});
window.addEventListener('pagehide',e=>{
  if(e.persisted) return;
  cancelAnimationFrame(frame);
  music.dispose();
  audio.dispose();
  world?.dispose();
  multiplayer.destroy();
});
controls();
void boot();
