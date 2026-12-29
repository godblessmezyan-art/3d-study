import './style.css';
import {createPlayerInput,preferences} from './player-input.js';
import {desktopPreferences} from './desktop/preferences.js';
import {createDesktop} from './desktop/controls.js';
import {createFrameBudget} from './mobile/performance.js';
import {createWarClient} from './war/client.js';
import {createAirClient} from './vehicle/client.js';
import {createCombatClient} from './combat/client.js';
import { gsap } from 'gsap';
import { icon } from './icons.js';
import { createReader } from './reader.js';
import { createFlightControl, distance, surface } from './navigation.js';
import { landingRange } from './landing.js';
import { createChart } from './chart.js';
import {createPack} from './adventure/pack.js';
import {createHotbar} from './adventure/hotbar.js';
import {createBook} from './adventure/book.js';
import {bell,bellDock} from './bell/grade.js';
import {currentMarket} from './adventure/ledger.js';
import { overlook as frostView } from './frost/plan.js';
import { overlook } from './mere/plan.js';
import { overlook as valleyView } from './valley/plan.js';
import { createAmbience } from './ambience.js';
import { createCabinLife } from './cabin-life.js';
import { places, doors, fixtures, inRange, nearby } from './cabin.js';
import { createOnline } from './online.js';
import { createMusic } from './music.js';
import { createWorldDebugPanel } from './world-debug.js';
import {createMobile,isHandheld} from './mobile/controls.js';

const $ = id => document.getElementById(id);
function hidden(id,value){
  const el=$(id);
  if(el.hidden!==!!value)el.hidden=!!value;
}
const root = $('train'), canvas = $('scene');
const drive = createFlightControl(notice), {train} = drive;
const audio = createAmbience();
const pose = {page:0,desk:0,close:0,rest:0,quiet:0,adapt:0};
function pref(key,fallback) {
  try {return localStorage.getItem('train2.'+key) ?? fallback;} catch {return fallback;}
}
function save(key,value) {
  try {localStorage.setItem('train2.'+key,value);} catch { /* This session only. */ }
}
const settings = {
  mobile:isHandheld(),
  weather:"auto",
  quality:pref('quality','auto'),
  reduced:pref('motion',matchMedia('(prefers-reduced-motion: reduce)').matches?'0':'1')==='0',
};
const desktop=settings.mobile?null:desktopPreferences(pref('desktop.v1','{}'));
settings.desktop=desktop;
let hour = 8.6, cycle = +pref('cycle',1);
let world, motion, title='无尽旅途', mode='seat', lastView='seat';
const worldDebug = createWorldDebugPanel({
  getWorld: () => world,
  getPosition: () => motion?.location?.() || train,
});
const music = createMusic({
  volume:+pref('musicVolume',.56), saveVolume:v=>save('musicVolume',v),
  send:state=>{if(multiplayer.connected) multiplayer.sendMusic(state);},notice,releaseInput,
});
const online=createOnline({scene:()=>world,startAtBell:()=>train.stowed,music,notice,releaseInput,meet:()=>act('lounge'),onLife:event=>life.handle(event),
  onCombat:event=>combat.handle(event),onAir:event=>air.handle(event),onWar:event=>war.handle(event)});
const multiplayer=online.client;
const life=createCabinLife({client:multiplayer,world:()=>world,move,drive,audio,pose,settings,notice,releaseInput});
const config=preferences(pref('controls.v1','{}'));
const input=createPlayerInput({motion:()=>motion,battle:()=>combat,config,desktop,jump,interact,reduced:()=>settings.reduced});
const combat=createCombatClient({world:()=>world,client:multiplayer,life,online,notice,audio,move,pref,save,input,touch:settings.mobile,
  stand(){if(!['walk','field'].includes(mode)&&!reader.active&&!air.ship)go('walk');}});
$('spar-start').onclick=()=>{releaseInput();void combat.spar();};
const air=createAirClient({world:()=>world,client:multiplayer,life,drive,combat,releaseInput,move,notice,
  canOpen:()=>motion&&!busy&&!peeking&&!reader.active&&!life.rest&&!life.pending&&!combat.active&&mode!=='field',toggleSound});
const war=createWarClient({client:multiplayer,world:()=>world,notice,release:releaseInput,combat,visit:p=>{
  if(!life.canDrive()||air.ship)return notice('请坐到驾驶座并等待旅伴上车');
  drive.overlook({x:p.x,z:p.z+13,y:surface(p.x,p.z)+38,yaw:Math.PI/2});
  if(mode==='view')motion.go('view',true);else go('view');
  motion.drag(0,.82);
  notice(p.name+' · 悬停时从车门下车，空格缓降。落地按 N 查看军情');
}});
const touch = {matches:settings.mobile};
const budget=createFrameBudget();
let pendingBudget;
const fingers = new Map();
let peeking=false, busy=false, feedback, menu='', pendingExit=false;
let time=0, prev=performance.now(), lastDraw=0, costly=0, firstFrame=false;
let leverDrag=null, surveyPointer=null, surveyTimer=0, hoverAt=0, surveyBackdrop=null, surveyBackdropKey='';
const stopped = () => train.landed;
// A real arrival on the public apron. No camera lock or world clock
// override. In a shared room only the current pilot can move the train.
function visitBell(start=false){
  if(!start && multiplayer.room){
    drive.navigate(bell);
    return notice('已设航线至洛铃堡东港，停靠后下车向西步行至花街');
  }
  // Outdoor movement uses train-relative coordinates even before summoning.
  drive.overlook(bellDock);
  Object.assign(train,bellDock,{stowed:start});
  drive.stop();
  life.leave();
  move('field',true);
  life.faceMarket();
  if(!start)notice('洛铃堡 · 白崖花都　沿花藤长街向西，过石桥登上圣殿');
}
const chart=createChart(drive,()=>motion?.location()||train, (region,warp,view)=>{
  if(!motion || mode==='field' || peeking || combat.active) return;
  if(!life.canDrive())return notice('请先坐到驾驶座，并等旅伴上车');
  if(view==='bell')return air.ship?notice('请先返回列车再前往洛铃堡'):visitBell();
  if(view==='landform'){
    drive.overlook(region);
    if(mode==='view')motion.go('view',true);
    else go('view');
    const cave=region.key==='cave';
    motion.drag(cave?.94:1.06,cave?.4:.36);
    motion.zoom(cave?29:36);
    if(cave)return notice('溶洞 · 按 L 降落，从车头前方进入洞内');
    const marine=region.key==='sea'||region.key==='fjord';
    return notice(region.name+(marine?' · 沿水面低飞 90 米以下可完成考察':' · 下车探索可点亮航图中的地貌记录'));
  }
  if(view==='landmark') {
    const stop=region.stop,portrait=innerWidth<innerHeight;
    const lift=region.country?region.radius*.62:({city:54,mount:34,lotus:46,skybridge:34,port:32,fort:29})[region.key]??23;
    drive.overlook({...stop,y:region.y+region.height*.43+lift+(portrait?17:0)});
    if(mode==='view') motion.go('view',true);
    else go('view');
    motion.frameLandmark(region);
    if(region.species)return notice(region.name+(region.species==='whale'?' · 跟随迁徙，拖动恢复自由视角':' · 降落后靠近目标，按 V 或从菜单拔剑讨伐'));
    if(region.key==='academy')return notice('苍穹魔法学院 · L 降落，朝北进入金色拱门，在导师旁按 V 再按 U');
    if(region.key==='arena')return notice('日冕骑士竞技场 · 按 L 降落，从南门进入场心，按 V 比武');
    return notice(region.name+' · 按 L 降落，下车后可在巡礼手记开启引路');
  }
  if(view==='valley') {
    drive.overlook(valleyView);
    if(mode==='view') motion.go('view',true);
    else go('view');
    motion.drag(.19,.39);
    motion.zoom(18);
    return notice('南岭驿站 · 按 L 降落，沿车门旁的小路向南前往贸易镇');
  }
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
},notice,()=>world?.stageTwo,war);
const book=createBook({
  world:()=>world,chart,hour:()=>hour,release:releaseInput,notice,
  player:()=>motion.crossing?{...motion.location(),walking:false}:motion.location(),
});
const pack=createPack({world:()=>world,train,life,client:multiplayer,release:releaseInput,notice,book,act,audio,combat});
const hotbar=createHotbar({world:()=>world,pack,combat,life,act,notice,
  available:()=>motion&&!busy&&!peeking&&!reader.active&&!life.rest&&!air.ship&&!root.inert});
const mobile=createMobile({root,canvas,world:()=>world,combat,train,config,input,settings,budget,notice,releaseInput,sceneTap,
  save:()=>save('controls.v1',JSON.stringify(config)),available:()=>!busy&&!peeking&&!reader.active&&!life.rest&&!life.pending&&!air.ship&&!root.inert,
  interact:()=>{
    if(!$('duel-door').hidden)return combat.command('door');
    if(!$('duel-rescue').hidden)return combat.command('rescue');
    if(!$('duel-hunt').hidden)return combat.command('hunt');
    if(combat.active||!near())return notice('靠近可交互的目标');
    combat.setDrawn(false);input.command('interact');
  }});
const pc=desktop&&createDesktop({config:desktop,root,canvas,world:()=>world,combat,input,train,
  radar:mobile.radar,releaseInput,toggleSound,save:()=>save('desktop.v1',JSON.stringify(desktop)),
  nearby:()=>{const id=near();return id&&prompt(id);}});
const landingDialog=$('landing-chart');
const terrainChart=$('terrain-chart');
const terrainContext=terrainChart.getContext('2d');
const surveyState={yaw:0,selected:null,points:[],origin:{x:0,z:0}};
const yawDegrees=yaw=>((360-yaw*180/Math.PI)%360+360)%360;
function surveyCoordinates(event) {
  const rect=terrainChart.getBoundingClientRect();
  const scale=landingRange/(Math.min(rect.width,rect.height)*.47);
  return {x:(event.clientX-(rect.left+rect.width/2))*scale,z:(event.clientY-(rect.top+rect.height/2))*scale};
}
function surveyBackdropCanvas() {
  if(!surveyBackdrop) {
    surveyBackdrop=document.createElement('canvas');
    surveyBackdrop.width=surveyBackdrop.height=terrainChart.width;
  }
  const key=surveyState.origin.x+','+surveyState.origin.z;
  if(surveyBackdropKey===key) return surveyBackdrop;
  surveyBackdropKey=key;
  const ctx=surveyBackdrop.getContext('2d'), size=surveyBackdrop.width, half=size/2;
  ctx.fillStyle='#0d242c';ctx.fillRect(0,0,size,size);
  const cells=28, step=landingRange*2/cells;
  for(let j=0;j<cells;j++) for(let i=0;i<cells;i++) {
    const x=(i+.5)/cells*landingRange*2-landingRange;
    const z=(j+.5)/cells*landingRange*2-landingRange;
    if(Math.hypot(x,z)>landingRange) continue;
    const h=surface(surveyState.origin.x+x,surveyState.origin.z+z);
    const water=h<-1.4;
    ctx.fillStyle=water?'#17414b':'hsl('+Math.max(28,112-h*2)+' 27% '+Math.max(18,39-h*.08)+'%)';
    ctx.fillRect((x+landingRange)/step*size,(z+landingRange)/step*size,Math.ceil(size/cells)+1,Math.ceil(size/cells)+1);
  }
  ctx.strokeStyle='#d9bd7a55';ctx.lineWidth=2;ctx.beginPath();ctx.arc(half,half,half*.94,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#e9d39433';ctx.beginPath();ctx.moveTo(half,20);ctx.lineTo(half,size-20);ctx.moveTo(20,half);ctx.lineTo(size-20,half);ctx.stroke();
  return surveyBackdrop;
}
function drawSurvey() {
  const ctx=terrainContext, size=terrainChart.width, half=size/2;
  ctx.drawImage(surveyBackdropCanvas(),0,0);
  for(const point of surveyState.points) {
    const px=half+point.x/landingRange*half*.94, pz=half+point.z/landingRange*half*.94;
    ctx.fillStyle=point.issue?'#d76e6077':'#bce9bdcc';
    ctx.beginPath();ctx.arc(px,pz,point.issue?3.2:4.3,0,Math.PI*2);ctx.fill();
  }
  if(surveyState.selected) {
    const {x,z}=surveyState.selected,px=half+x/landingRange*half*.94,pz=half+z/landingRange*half*.94;
    ctx.strokeStyle='#ffd98d';ctx.lineWidth=3;ctx.beginPath();ctx.arc(px,pz,10,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(px-15,pz);ctx.lineTo(px+15,pz);ctx.moveTo(px,pz-15);ctx.lineTo(px,pz+15);ctx.stroke();
  }
  ctx.fillStyle='#ffe5a8';ctx.font='bold 22px Georgia';ctx.textAlign='center';ctx.fillText('▲',half,half-9);
}
function updateSurveyReadout() {
  $('azimuth').value=String(Math.round(yawDegrees(surveyState.yaw))).padStart(3,'0')+'°';
  $('orientation').value=Math.round(yawDegrees(surveyState.yaw));
  const selected=surveyState.selected;
  $('touchdown').disabled=!selected || !!selected.issue;
  $('site-readout').textContent=selected
    ? (selected.issue ? '不可降落 · '+selected.issue : '落点 '+Math.round(selected.x)+' m / '+Math.round(selected.z)+' m · 海拔 '+Math.round(selected.y)+' m')
    : '请选择一个绿色落点';
  drawSurvey();
}
function recheckSelected() {
  if(!surveyState.selected) return;
  const {x,z}=surveyState.selected, center=surveyState.origin;
  surveyState.selected={...drive.checkSite(center.x+x,center.z+z,surveyState.yaw),x,z};
}
function rebuildSurvey() {
  clearTimeout(surveyTimer);
  surveyTimer=0;
  surveyState.points=[];
  const center=surveyState.origin, step=16;
  for(let x=-landingRange;x<=landingRange;x+=step) for(let z=-landingRange;z<=landingRange;z+=step) {
    if(Math.hypot(x,z)>landingRange) continue;
    surveyState.points.push({...drive.checkSite(center.x+x,center.z+z,surveyState.yaw),x,z});
  }
  recheckSelected();
  updateSurveyReadout();
}
function chooseSurveyPoint(event) {
  const {x,z}=surveyCoordinates(event);
  if(Math.hypot(x,z)>landingRange) return;
  surveyState.selected={...drive.checkSite(surveyState.origin.x+x,surveyState.origin.z+z,surveyState.yaw),x,z};
  updateSurveyReadout();
}
function openLandingChart() {
  if(!life.canDrive() || !['cab','view'].includes(mode))return;
  if(!drive.steady || train.landed) return notice('请先悬停，等列车稳定后再选择落点');
  surveyState.origin={x:train.x,z:train.z};
  surveyState.yaw=train.yaw;
  surveyState.selected=null;
  landingDialog.showModal();
  rebuildSurvey();
  terrainChart.focus();
}
function beginLanding() {
  if(!life.canDrive())return notice('请先坐到驾驶座，并等旅伴上车');
  if(train.landed || train.landing) return drive.land();
  drive.land();
  notice('正在减速并寻找附近空地 · 可按「选点」自选降落位置');
}
const duration = seconds => settings.reduced || !world ? 0 : seconds;
function notice(text) {
  clearTimeout(feedback);
  $('tip').textContent=text;
  feedback=setTimeout(()=>{$('tip').textContent='';},3000);
}
function stepAtDoor() {
  const direction=motion.doorDirection;
  if(direction<-.4)go('walk');
  else if((pendingExit || direction>.4) && motion.canExit)act('exit');
}
function jump() {
  if(mode==='door') return act('exit');
  if(mode==='walk' || mode==='field') motion?.jump();
}
// A second finger doesn't generate a click while the joystick is held.
// Handle every pointer on press, reserving click for non-pointer activation.
const jumpButton=$('jump');
jumpButton.onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();
  input.command('jump');
};
jumpButton.onclick=e=>{if(e.detail===0)jump();};
function occupy(value) {
  if(value)combat.stopInput();
  root.classList.toggle('occupied',value);
  root.inert=value;
  motion?.clear();drive.clear();
  fingers.clear();
}

const reader = createReader({
  onBook(book) {
    title=book.title;
    world?.setTitle(title);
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
function openBook(portable=false) {
  if (busy || mode==='field' || life.rest || combat.active) return;
  if(motion && mode!=='seat' && mode!=='look')return life.visit('desk','seat',openBook);
  busy=true;
  occupy(true);
  const far = mode!=='seat' && mode!=='look';
  go('seat');
  gsap.killTweensOf(pose);
  gsap.timeline({onComplete(){
    busy=false;
    if(portable)void reader.openPortable();
    else void reader.open();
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
  if(life.rest||combat.active)return;
  if(train.stowed && next!=='field')return notice('请先在背包的「载具收藏」中召唤列车');
  const id=life.choose(next);
  if(motion && id)return life.visit(id,next);
  life.leave();
  move(next);
}
function move(next,instant=false,place,approach) {
  mobile.reset();input.reset();
  pendingExit=false;drive.clear();fingers.clear();
  clearTimeout(feedback);
  $('tip').textContent='';
  expandDrive(false);
  leverDrag=null;canvas.style.cursor='';
  if(next==='view') lastView=mode;
  mode=root.dataset.view=next;
  if(motion&&(next==='seat'||next==='look'))motion.body.holdingBook=false;
  motion?.go(mode,instant || settings.reduced,place,approach);
  menu='';
  controls();
}
const actions = {
  combat:['swords','拔剑'],growth:['dawn','角色成长'],
  openRoom:['exit','开门'],shutRoom:['exit','关门'],restInn:['dawn','免费住到清晨'],
  innBoard:['book','酒馆告示'],guildBoard:['book','商会委托'],
  journal:['book','冒险手记'],errand:['book','委托'],market:['book','市集'],relic:['book','探索'],
  encounter:['book','奇遇'],
  hours:['book','查看市牌'],
  ferry:['compass','乘渡船'],
  seat:['seat','回到书桌'], walk:['walk','起身'], door:['exit','开车门'],
  music:['music','音箱'],coop:['users','互动'],map:['compass','世界航图'],talk:['book','交谈'], view:['view','车外视角'],
  back:['prev','返回'], board:['seat','上车'], return:['cab','回车旁'],
  quick:['bed','快速休息'],sleep:['dawn','睡到清晨'], resume:['book','继续阅读'], read:['book','阅读'],
};
function near() {
  if(mode==='field' && !motion.onFoot) return null;
  if(mode==='field' && motion.atPier) return 'ferry';
  if (mode==='field') {
    if(motion.canBoard) return 'board';
    const p=motion.location();
    const action=world.rooms.action(p);
    if(action)return action;
    if(world.rooms.inside(p))return world.creatures.near(p)?'talk':null;
    if(world.creatures.sign(p))return 'hours';
    const at=book.context(p);
    if(at?.key==='ruin')return 'relic';
    if(at && !currentMarket(p))return 'errand';
    if(world.adventure.events.near(p,hour))return 'encounter';
    if(world.creatures.near(p))return 'talk';
    return currentMarket(p)?'market':null;
  }
  if (mode!=='walk') return null;
  if(motion.transitioning || life.pending)return null;
  return nearby(motion.body) || (world?.peerClose()?'coop':null);
}
function label(id) {
  if(id==='return' && !stopped())return '返回列车';
  if(id==='walk' && mode==='bed')return '起床';
  if(id==='walk' && mode==='cab')return '离座';
  return actions[id][1];
}
function prompt(id) {
  if(id in doors)return [world[id+'Open']?'关':'开',id==='bedDoor'?'卧室门':'驾驶舱门'].join('');
  if(id==='lamp')return world.lampOn?'关床头灯':'开床头灯';
  if(id==='curtains')return world.curtainsClosed?'拉开窗帘':'合上窗帘';
  if(id==='bed')return '躺下休息';
  if(places[id])return places[id].label+(life.taken(id)?' · 有人':' · 坐下');
  return label(id);
}
function controls() {
  hidden('spar-start',!!multiplayer.room||!motion||!!motion.body.mount||life.pending||motion.transitioning||
    !motion.body.grounded||motion.crossing||!['seat','walk','field','lounge','look'].includes(mode));
  const context=combat.visible||motion?.body.holdingBook?null:near();
  const action=$('context-action');
  const text=context?prompt(context):'';
  if(action.dataset.action!==(context||'') || action.dataset.label!==text) {
    action.dataset.action=context||'';
    action.dataset.label=text;
    action.hidden=!context;
    action.replaceChildren();
    if(context) {
      const key=document.createElement('kbd');
      key.textContent='E';
      action.append(key,text);
      action.onclick=e=>{
        if(e.pointerType!=='touch' && !e.sourceCapabilities?.firesTouchEvents)act(context);
      };
    }
  }
  hidden('ask-wake',!life.companionRest);
  root.classList.toggle('passenger',!life.canDrive());
  if($('hour').disabled!==life.shared)$('hour').disabled=$('cycle').disabled=life.shared;
  const key=mode+peeking;
  if (menu===key) return;
  menu=key;
  const names={
    seat:['walk'],look:[peeking?'resume':'seat'],lounge:['walk'],cab:['walk'],
    bed:['sleep','quick','walk'],view:['back'],
  }[mode]||[];
  $('tour').replaceChildren(...names.map(actionButton));
}
function actionButton(name) {
  const b=document.createElement('button');
  b.dataset.action=name;
  const symbol=name==='curtains'?(world.curtainsClosed?'drawn':'curtains'):name==='lamp'?'dawn':actions[name][0];
  b.innerHTML=icon(symbol);
  b.append(prompt(name));
  b.onclick=()=>act(name);
  return b;
}
const travelMenu=$('travel-menu');
$('menu-open').onclick=()=>{
  releaseInput();
  const walking=mode==='walk',field=mode==='field',out=field && motion.onFoot;
  const names=[];
  if(motion) {
    if((walking && !motion.transitioning && !life.pending && motion.body.grounded) || out)names.push('combat');
    if(out&&!motion.body.mount)names.push('growth');
    if(walking || field)names.push('map');
    names.push('journal');
    if(!field && mode!=='view')names.push('view');
    if(!field && !['view','cab'].includes(mode) && motion.body.z>=doors.cabDoor)names.push('curtains');
    if(mode==='bed')names.push('lamp');
    if(out) {
      const p=motion.location(),context=near();
      if(context==='restInn')names.push('quick');
      if(currentMarket(p) && context!=='market')names.push('market');
      if(book.context(p) && !['errand','relic','innBoard'].includes(context))names.push('errand');
      if(!train.stowed && !motion.canBoard)names.push('return');
    }
  }
  $('situational').replaceChildren(...names.map(actionButton));
  $('library').disabled=!!motion && (!motion.body.grounded || motion.crossing || motion.transitioning || life.pending);
  $('travel-hint').textContent=!motion?'三维场景暂不可用，仍可打开随行书架。':
    field?'在背包的「载具收藏」中召唤列车、摩托或机甲。骑乘时点第 3 格即可收起。':
    mode==='cab'?'点控制栏右端展开方向与速度控制。离座后可在车内走动。':
    '车头是驾驶座，书桌与卧室之间有侧门。点门打开，向外走或跳跃即可离车。';
  travelMenu.showModal();
};
// Close before a tool opens its own modal so focus returns to the menu trigger.
travelMenu.addEventListener('click',e=>{
  if(e.target.closest('nav button'))travelMenu.close();
},true);
function act(name) {
  if(name==='hangar')return air.open();
  if (busy || life.rest || combat.active) return;
  if(name==='growth')return combat.command('growth');
  if(name==='combat') {
    if(!motion||reader.active||air.ship)return;
    return hotbar.select(2);
  }
  if(name==='resume') return resume();
  if(name==='portable') {
    if(mode==='seat'||mode==='look')return openBook(true);
    occupy(true);
    return void reader.openPortable();
  }
  if(name==='read') return openBook();
  if (!motion) return notice('三维模式需要支持 WebGL 2 的浏览器');
  if (name==='back') return go(lastView);
  if(name==='map') return $('destination').click();
  if(['openRoom','shutRoom','restInn','innBoard','guildBoard'].includes(name)) {
    const p=motion.location();
    if(!p.walking || world.rooms.action(p)!==name)return;
    if(name==='innBoard'||name==='guildBoard')return book.open(name==='innBoard'?'jobs':'guild');
    if(name==='restInn')return life.command('sleep','inn');
    return life.command('entrance',world.rooms.room.key,name==='openRoom');
  }
  if(name==='encounter')return book.open('events');
  if(['errand','journal','market','relic'].includes(name))return book.open(name==='market'?'market':undefined);
  if(name==='ferry') {
    if(motion.embark()) notice('渡船启航 · 抵岸后自动下船');
    return;
  }
  if(name==='music') return music.open();
  if(name==='coop') return online.open();
  if(name==='talk') return notice(war.dialogue(motion.location(),world.creatures.near(motion.location())?.line || '旅人已走远'));
  if(name==='hours') return notice(world.creatures.sign(motion.location()) || '市集已经开门了。');
  if(Object.hasOwn(fixtures,name)) {
    if(name in doors && !inRange(motion.body,name))return notice('请靠近门扇再操作');
    const value=!life.cabin.fixtures[name];
    life.command('switch',name,value);
    if(name in doors && !value)notice('门口无人后将自动关好');
    return;
  }
  if(Object.hasOwn(places,name))return life.visit(name);
  if(name==='sleep'||name==='quick')return life.command(name,mode==='field'?'inn':undefined);
  if(name==='return') {
    if(train.stowed || !motion.onFoot)return;
    if(!stopped()) {
      move('walk',true);
      life.sendState(true);
      return notice('已返回车厢');
    }
    motion.go('field',true);
    motion.drag(-Math.PI,0);
    return;
  }
  if(name==='board') {
    if(!motion.canBoard) return;
    return go('walk');
  }
  if(name==='exit') {
    if(mode!=='door')return;
    if(!motion.canExit) {
      pendingExit=true;
      return;
    }
    pendingExit=false;
    life.disembark();
    if(mode!=='field')return;
    if(motion.body.dropping)return notice(touch.matches?'摇杆控制方向，右下角切换缓降':'WASD 调整方向，空格切换缓降');
    notice(touch.matches?'左下摇杆行走，靠近车门上车':'WASD 行走，靠近车门按 E 上车');
    return;
  }
  if(name==='door') {
    if(mode==='door')return go('walk');
    go('door');
    return notice((touch.matches?'向外推摇杆或点跳跃':'向外走或按空格')+'离车，后退关门'+(stopped()?'':' · 离车后列车悬停'));
  }
  go(name);
  if(name==='walk') notice(touch.matches?'左下摇杆行走，拖动环顾，点物品互动':'WASD 行走，E 互动，V 拔剑');
  if(name==='view') notice(touch.matches?'拖动环绕列车，双指缩放':'拖动环绕列车，滚轮缩放');
}
function interact() {
  if(mode==='field' || mode==='walk') {
    const action=near();
    if(action)act(action);
    return;
  }
  if(mode==='seat') return openBook();
  if(mode==='cab') return beginLanding();
  act(({lounge:'music',bed:'sleep',door:'exit',view:'back',look:'seat'})[mode] || 'walk');
}
// Following a camera drag, touch browsers can suppress the synthetic click.
// Commit on release inside the same prompt, and leave keyboard activation intact.
const promptButton=$('context-action');
let pressed=null;
promptButton.onpointerdown=e=>{
  if(e.pointerType==='touch')pressed={pointer:e.pointerId,action:promptButton.dataset.action};
};
promptButton.onpointercancel=()=>{pressed=null;};
promptButton.onpointerup=e=>{
  if(e.pointerId!==pressed?.pointer)return;
  const {action}=pressed;
  pressed=null;
  if(action && action===promptButton.dataset.action && promptButton.contains(document.elementFromPoint(e.clientX,e.clientY)))act(action);
};
$('wake').onclick=()=>life.command('stand');
$('ask-wake').onclick=()=>{life.command('request');notice('已轻声呼唤旅伴');};
$('library').onclick=()=>{
  occupy(true);
  if(motion && mode==='seat')void reader.shelf();
  else void reader.openPortable(true);
};
async function toggleSound() {
  try {
    const on=await audio.toggle();
    $('sound').innerHTML=icon(on?'sound':'mute')+'环境音';
    $('sound').setAttribute('aria-pressed',String(on));
    return on;
  } catch {notice('此设备暂不支持环境音');}
}
$('sound').onclick=toggleSound;
$('clean').onclick=()=>root.classList.add('clean');
$('reveal').onclick=()=>root.classList.remove('clean');

function expandDrive(open) {
  $('drive-extra').hidden=!open;
  $('drive-more').setAttribute('aria-expanded',String(open));
}
$('drive-more').onclick=()=>expandDrive($('drive-extra').hidden);

for(const button of document.querySelectorAll('#drive [data-key]')) {
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId);drive.keys.add(button.dataset.key);
  };
  button.onlostpointercapture=()=>drive.keys.delete(button.dataset.key);
  button.onclick=e=>{if(!e.detail) {
    drive.keys.add(button.dataset.key);setTimeout(()=>drive.keys.delete(button.dataset.key),320);
  }};
}
function nudgeCruise(step) {
  const base=train.governor ? train.target : train.speed;
  const next=base+step;
  drive.speed(next<0 && base>=0 ? 0 : next);
}
// Tap adjusts the cruise target; holding the same button applies traction
// or the service brake, matching the W / S keys for touch screens.
function holdCruise(id,key,step) {
  const button=$(id);
  let timer=0, held=false;
  const release=()=>{
    clearTimeout(timer);
    if(button.classList.contains('held')) {
      button.classList.remove('held');
      drive.keys.delete(key);
    }
  };
  button.onpointerdown=e=>{
    if(e.pointerType==='mouse' && e.button!==0) return;
    held=false;
    button.setPointerCapture(e.pointerId);
    timer=setTimeout(()=>{held=true;drive.keys.add(key);button.classList.add('held');},240);
  };
  button.onpointerup=release;
  button.onpointercancel=release;
  button.onlostpointercapture=release;
  button.onclick=()=>{if(held){held=false;return;}nudgeCruise(step);};
}
holdCruise('slow','KeyS',-10);
holdCruise('fast','KeyW',10);
$('power').onclick=()=>drive.speed(train.target<30 ? 30 : train.target<60 ? 60 : train.target<80 ? 80 : 30);
$('brake').onclick=$('pilot').onclick=()=>{drive.stop();notice('已解除巡航，正在悬停');};
$('land').onclick=beginLanding;
$('pick-site').onclick=openLandingChart;
$('orientation').oninput=e=>{
  surveyState.yaw=(360-Number(e.target.value))*Math.PI/180;
  recheckSelected();
  updateSurveyReadout();
  clearTimeout(surveyTimer);
  surveyTimer=setTimeout(()=>{surveyTimer=0;rebuildSurvey();},140);
};
$('orientation').onchange=rebuildSurvey;
$('nearest').onclick=()=>{
  rebuildSurvey();
  let point=null;
  for(const p of surveyState.points) {
    const r=Math.hypot(p.x,p.z);
    if(p.issue || r<=2 || point && Math.hypot(point.x,point.z)<=r) continue;
    point=p;
  }
  if(point) {surveyState.selected={...point};updateSurveyReadout();}
};
$('touchdown').onclick=()=>{
  const p=surveyState.selected;
  if(!p || p.issue) return;
  const site={x:surveyState.origin.x+p.x,z:surveyState.origin.z+p.z,yaw:surveyState.yaw};
  if(drive.land(site)) {
    landingDialog.close();
    notice('已锁定落点 · 正在平稳进近');
  } else notice('列车仍在移动，请先悬停');
};
$('terrain-chart').onpointerdown=e=>{surveyPointer={x:e.clientX,y:e.clientY};terrainChart.setPointerCapture(e.pointerId);chooseSurveyPoint(e);};
$('terrain-chart').onpointermove=e=>{if(surveyPointer) chooseSurveyPoint(e);};
$('terrain-chart').onpointerup=$('terrain-chart').onpointercancel=()=>{surveyPointer=null;};
terrainChart.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta) return;
  e.preventDefault();
  const step=e.shiftKey?8:1, base=surveyState.selected || {x:0,z:0};
  const x=base.x+delta[0]*step, z=base.z+delta[1]*step;
  if(Math.hypot(x,z)>landingRange) return;
  surveyState.selected={...drive.checkSite(surveyState.origin.x+x,surveyState.origin.z+z,surveyState.yaw),x,z};
  updateSurveyReadout();
};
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
    if(key==='quality') {settings.quality=value;costly=0;budget.reset();pendingBudget=null;world?.limit(false);}
  };
}
$('weather').onchange=e=>{
  settings.weather=e.target.value;
  if(settings.weather==='aurora' && !life.shared) hour=22;
};
$('hour').oninput=()=>{hour=+$('hour').value;};

function keyboard(e) {
  if(life.rest) {
    if(!e.repeat && ['Escape','KeyE','Space'].includes(e.code)){e.preventDefault();life.command('stand');}
    return;
  }
  if($('pack').open && (e.code==='KeyI'||e.code==='KeyK') && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const page=e.code==='KeyI'?'items':'fleet';
    e.preventDefault();
    if($('pack-body').className===page)$('pack').close();
    else pack.open(page);
    return;
  }
  // Refreshing a contract replaces the focused button. A dialog-local
  // handler would lose the next B press when focus falls back to body.
  if(e.code==='KeyB' && $('adventure').open && !e.repeat) {
    e.preventDefault();
    $('adventure').close();
    return;
  }
  if(e.code==='F3' && !e.repeat) {
    e.preventDefault();
    worldDebug.toggle();
    return;
  }
  if(e.defaultPrevented || busy || root.inert || document.querySelector('dialog[open]')) return;
  if(!motion || e.altKey || e.metaKey) return;
  if(pc&&!peeking&&!reader.active&&!air.ship&&pc.key(e))return;
  if(e.ctrlKey)return;
  if(e.code==='KeyC' && !e.repeat && !['cab','view','field'].includes(mode)) return act('curtains');
  if(peeking) {if(e.key==='Escape') resume();return;}
  if(reader.active) return;
  const code=e.code;
  const slot=Number(/^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1]);
  if(slot&&!air.ship){
    e.preventDefault();
    if(e.repeat)return;
    if(e.shiftKey&&slot<5&&mode!=='field'&&!combat.active){
      hotbar.select(1);
      return act(['','seat','walk','cab','bed'][slot]);
    }
    if((mode==='cab'||mode==='view')&&slot>=4&&!combat.active)go('walk');
    return hotbar.select(slot);
  }
  if(motion.body.holdingBook&&code==='KeyE'&&!e.repeat)return hotbar.read();
  if(code==='KeyB'&&e.shiftKey&&!e.repeat)return input.command('crouch');
  if(code==='KeyP'&&!e.repeat&&!root.classList.contains('armed')&&mode!=='view') {
    e.preventDefault();
    return act('combat');
  }
  if(combat.key(e))return;
  if(code==='KeyZ' && mode==='field' && !e.repeat)return hotbar.select(3);
  if(code==='KeyN'&&!e.repeat&&!air.ship)return war.open();
  if(code==='KeyY'&&!e.repeat&&mode!=='field')return air.open();
  if((code==='KeyI'||code==='KeyK') && !e.repeat) {
    e.preventDefault();
    return pack.open(code==='KeyI'?'items':'fleet');
  }
  if(code==='Escape' && !e.repeat && pack.stow())return;
  if(code==='KeyH' || (code==='Escape' && root.classList.contains('clean'))) {
    if(!e.repeat) root.classList.toggle('clean');
    return;
  }
  if(code==='KeyJ' && !e.repeat) return music.open();
  if(code==='KeyB' && !e.repeat) {e.preventDefault();return book.open();}
  if(code==='KeyG' && !e.repeat) return online.respond();
  if(['KeyR','KeyM'].includes(code) && !e.repeat) return $('destination').click();
  if(code==='KeyF' && !e.repeat && ['cab','view'].includes(mode)) return openLandingChart();
  if(mode==='door' && ['KeyW','KeyA','KeyS','KeyD'].includes(code) && !e.repeat) {
    input.command('key',code);
    return stepAtDoor();
  }
  if(code==='Space') {
    e.preventDefault();
    if(['walk','field','door'].includes(mode))return !e.repeat && input.command('jump');
    if(!e.repeat && !stopped() && life.canDrive()) drive.stop();
    return;
  }
  if(['cab','view'].includes(mode) && life.canDrive()) {
    if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','KeyX','KeyZ'].includes(code)) {
      drive.keys.add(code);return;
    }
    if(code==='KeyL' && !e.repeat) return beginLanding();
  }
  if (['KeyW','KeyA','KeyS','KeyD'].includes(code) && ['seat','look','bed','lounge'].includes(mode)) go('walk');
  input.command('key',code);
  if(e.repeat) return;
  if(code==='KeyE') return input.command('interact');
  if(mode==='field') return;
  const keyAction={
    KeyV:mode==='view'?'back':'view',
    Escape:mode==='view'?'back':mode==='door'?'walk':'seat',
  }[code];
  if(keyAction) act(keyAction);
}
window.addEventListener('keydown',keyboard);
window.addEventListener('keyup',e=>{
  if(!pc?.up(e.code)){
    input.command('up',e.code);
    combat.keyUp(e.code);
  }
  drive.keys.delete(e.code);
});
function releaseInput() {
  pc?.clear();
  mobile.reset();
  combat.stopInput();
  pendingExit=false;
  motion?.clear();
  drive.clear();
  fingers.clear();
  leverDrag=null;
  canvas.style.cursor='';
  $('joystick').firstElementChild.style.transform='';
}
window.addEventListener('blur',releaseInput);
document.addEventListener('pointerlockchange',()=>fingers.clear());
canvas.onpointerdown=e=>{
  if(e.defaultPrevented||document.pointerLockElement===canvas)return;
  if(life.rest || e.button!==0 || !motion || busy || fingers.size>=(mode==='view'?2:1)) return;
  if(mode==='cab') {
    const target=world.hit(e.clientX,e.clientY);
    if(target==='master' || target==='helm') {
      leverDrag={pointerId:e.pointerId,target,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
      return;
    }
  }
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false,slop:e.pointerType==='touch'?8:4});
  if(fingers.size===2) for(const p of fingers.values()) p.moved=true;
};
canvas.onpointermove=e=>{
  if(leverDrag?.pointerId===e.pointerId) {
    const dx=e.clientX-leverDrag.x,dy=e.clientY-leverDrag.y;
    if(leverDrag.target==='master') drive.stick.thrust=Math.max(-1,Math.min(1,-dy/92));
    else {
      // Pushing the right lever to the right turns the bow to starboard.
      drive.stick.turn=Math.max(-1,Math.min(1,-dx/92));
      drive.stick.lift=Math.max(-1,Math.min(1,-dy/110));
    }
    return;
  }
  if(document.pointerLockElement===canvas)return;
  if(!fingers.size && world && e.pointerType==='mouse' && !combat.visible) {
    const now=performance.now();
    if(now-hoverAt>80) {
      hoverAt=now;
      const target=world.hit(e.clientX,e.clientY);
      canvas.style.cursor=mode==='cab' && (target==='master'||target==='helm')?'grab':target?'pointer':'';
    }
  }
  const drag=fingers.get(e.pointerId);
  if(!motion || !drag) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved && Math.hypot(dx,dy)<drag.slop) return;
  drag.moved=true;
  if(fingers.size===2) {
    // Both contacts stay current so lifting either finger resumes orbit smoothly.
    const [a,b]=fingers.values(), other=drag===a?b:a;
    const before=Math.hypot(drag.x-other.x,drag.y-other.y);
    const after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
    motion.zoom(30*Math.log(Math.max(12,before)/Math.max(12,after)));
  } else if(combat.visible) {
    if(e.pointerType==='mouse')input.look(dx*.00245,dy*.00245,'mouse');
    else input.look(dx,dy,'touch');
  } else if(e.pointerType==='touch'&&innerWidth>innerHeight&&['walk','field'].includes(mode))input.look(dx,dy,'touch');
  else input.look(dx*3.75/Math.min(innerWidth,1200),dy*2.4/innerHeight,'mouse');
  drag.x=e.clientX; drag.y=e.clientY;
};
canvas.onpointerup=e=>{
  if(leverDrag?.pointerId===e.pointerId) {
    drive.stick.thrust=drive.stick.turn=drive.stick.lift=0;
    leverDrag=null;
    return;
  }
  const drag=fingers.get(e.pointerId);
  if(!drag) return;
  const tap=!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<drag.slop;
  fingers.delete(e.pointerId);
  if(tap)sceneTap(drag);
};
function sceneTap(drag){
  if(combat.visible)return;
  if(motion?.body.holdingBook)return hotbar.read();
  if(peeking) return resume();
  if(mode==='walk' && (motion.transitioning || life.pending))return;
  if(mode!=='view') {
    // Use the initial contact point. A missed tap must never activate the
    // proximity prompt, which has its own button and keyboard shortcut.
    const target=world.hit(drag.x,drag.y);
    if(target && (target!=='read' || ['seat','walk'].includes(mode))) return act(target);
  }
  if(mode==='seat' && drag.y<innerHeight*.61) return act('look');
  if(mode==='look') return go('seat');
}
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(leverDrag?.pointerId===e.pointerId) {
    drive.stick.thrust=drive.stick.turn=drive.stick.lift=0;
    leverDrag=null;
  }
  fingers.delete(e.pointerId);
};
canvas.onwheel=e=>{
  if(mode==='view')motion?.zoom(Math.sign(e.deltaY)*1.8);
  else if(input.aiming&&e.deltaY)input.command('zoom',-e.deltaY);
};

function hud() {
  const signed=Math.round(train.speed*3.6), speed=Math.abs(signed), goal=Math.round(Math.abs(train.target)*3.6);
  const update=(id,text)=>{if($(id).textContent!==text) $(id).textContent=text;};
  const b=motion.body;
  hidden('vitals',!root.classList.contains('armed') && !b.dropping && b.health===b.caps.health && b.stamina===b.caps.stamina);
  for(const id of ['health','stamina','mana']) {
    const stats=id!=='health'&&combat.practice||b;
    // While practising, travel owns sprint fatigue and the simulation owns
    // weapon costs. Show the resource that currently limits the player.
    const points=id==='stamina'&&desktop?Math.min(stats[id],b[id]):stats[id];
    const gauge=$(id),value=String(Math.ceil(points)),max=String(b.caps[id]);
    if(gauge.getAttribute('aria-valuenow')===value&&gauge.getAttribute('aria-valuemax')===max)continue;
    gauge.setAttribute('aria-valuenow',value);
    gauge.setAttribute('aria-valuemax',max);
    gauge.title=value+' / '+max;
    gauge.style.setProperty('--fill',value/b.caps[id]);
    update(id+'-value',value);
  }
  $('stamina').classList.toggle('exhausted',!!(desktop&&b.exhausted||(combat.practice||b).exhausted));
  root.classList.toggle('dropping',b.dropping);
  hidden('descent',!b.dropping);
  update('jump',b.dropping?(b.gliding?'取消缓降':'缓降'):'跳跃');
  if(b.dropping) {
    update('descent',(b.gliding?'缓降':'下落')+'　↓ '+Math.round(-b.verticalVelocity)+' m/s　离地 '+Math.max(0,Math.ceil(b.y-b.floorY))+' m');
  }
  const region=chart.update();
  book.update();
  update('place',mode==='field'?world.rooms.inside(motion.location())?.name??region.name:region.name);
  update('speed',train.stowed?'背包 · 召唤载具':mode==='field'? Math.ceil(motion.distance)+' m · '+(stopped()?'车门':'悬停列车') : '世界航图  ·  '+(train.landed?'停泊':speed+' km/h'));
  if(train.governor) {
    const still=!speed;
    update('throttle',train.target<-.01?'倒车':Math.abs(train.target)<.01?(still?'悬停':'制动'):'巡航');
    update('target',goal+' km/h');
  } else if(!speed) {
    update('throttle','启航');
    update('target',Math.round(30*3.6)+' km/h');
  } else {
    update('throttle','手动');
    update('target',speed+' km/h');
  }
  update('course','航向 '+String(train.heading).padStart(3,'0')+'°');
  update('alt','离地 '+Math.round(train.altitude)+' m');
  update('airspeed',signed+' km/h');
  update('effort',train.brake>.08?'制动 '+Math.round(train.brake*100)+'%':train.power>.08?'牵引 '+Math.round(train.power*100)+'%':'惰行');
  update('stopping',train.stoppingDistance>1?'制动距 '+Math.ceil(train.stoppingDistance)+' m':'已稳定');
  update('land',train.landed?'起飞':train.landing?'取消':'降落');
  hidden('pilot',!train.destination && !train.landing);
  if(train.destination) update('pilot','巡航至 '+train.destination.capital+' · '+Math.ceil(distance(train,train.destination.port))+' m　×');
  else if(train.landing) update('pilot','正在降落　×');
  if($('options').open) {
    $('hour').value=hour;
    update('clock',String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.floor(hour*60%60)).padStart(2,'0'));
  }
  if(mode==='door' && !busy && !root.inert && !document.querySelector('dialog[open]'))stepAtDoor();
  controls();
  worldDebug.update();

}

function fallback(error) {
  console.error(error);
  releaseInput();
  combat.leaveTraining();
  multiplayer.suspend();
  world?.dispose();
  world=motion=null;
  root.classList.remove('rendered','clean');
  root.classList.add('limited');
  if(peeking) resume();
  $('message').textContent='三维场景暂不可用，请开启 WebGL 2。仍可打开随行书架。';
  mode=root.dataset.view='seat';
  $('pilot').hidden=true;
  controls();
}
let frame;
function tick(now) {
  if(!world) return;
  frame=requestAnimationFrame(tick);
  // A queued animation frame can predate boot or tab restoration. Never
  // run damping backwards and poison the camera, weather and audio state.
  if(now<=prev)return;
  const dt=Math.min(.15,(now-prev)/1000);
  prev=now;
  if(document.hidden) return;
  const focused=reader.active && !peeking;
  const interval=focused?180:combat.visible?0:world.low?(air.ship||war.units.length?31:39):16;
  const render=settings.mobile&&!focused?budget.due(now):now-lastDraw>=interval;
  if(!settings.mobile&&!focused && firstFrame && settings.quality==='auto' && !world.low) {
    const slow=combat.visible ? .035 : .054;
    costly=Math.max(0,costly+(dt>slow?1:-.18));
    if(costly>12 || (dt>=.145 && costly>4)) world.limit();
  }
  hour=life.update(dt,hour,cycle,firstFrame);
  time+=dt;
  try {
    const arrival=!combat.training&&world.adventure.tick($('adventure').open?0:dt,
      motion.onFoot?motion.location():null);
    if(arrival)notice(arrival);
    const freightTime=world.adventure.advance(dt,hour);
    pack.update();
    war.update();
    input.step(dt);
    combat.step(dt);
    combat.update();
    mobile.update(now);
    hotbar.update();
    air.update(dt,hour);
    const {dropping,health}=motion.body;
    // Resizing clears a WebGL drawing buffer. Do it just before repainting.
    if(render&&pendingBudget){
      world.limit(pendingBudget.limited,pendingBudget.scale);
      pendingBudget=null;
    }
    const drawn=world.draw(dt,time,pose,hour,render,freightTime);
    if(drawn)pc?.update(now);
    if(motion.body.dropBlocked) {
      move('walk',true);
      notice('附近没有安全落脚点，已返回车厢');
    } else if(dropping && !motion.body.dropping) {
      const lost=Math.round(health-motion.body.health);
      notice(lost>0?'落地过快，生命 −'+lost+' · 下次可用缓降':'平稳落地 · 可随时返回列车');
    }
    if(world.failed) throw new Error('Terrain worker failed');
    if(drawn) {
      if(settings.mobile&&!focused&&firstFrame&&now-lastDraw<1000&&!document.querySelector('dialog[open]')){
        pendingBudget=budget.sample((now-lastDraw)/1000);
      }
      lastDraw=now;
      worldDebug.frame(now);
      if(!firstFrame) {
        firstFrame=true;
        root.classList.add('rendered');
        if(train.stowed)notice('洛铃堡花街 · 在背包「载具收藏」中召车');
      }
    }
    life.sendState();
    hud();
  } catch(e) {fallback(e);}
}
async function boot() {
  try {
    const {createScene}=await import('./scene.js');
    world=createScene(canvas,train,audio,settings,music);
    motion=world.motion;
    life.resetScene();
    drive.blocked=world.blocked;
    world.setTitle(title);
    mode=root.dataset.view='seat';
    visitBell(true);
    $('message').textContent='正在绘制艾瑟兰的星图…';
    controls();
    firstFrame=false;
    root.classList.remove('limited');
    prev=performance.now();
    frame=requestAnimationFrame(tick);
    if (multiplayer.room) multiplayer.connect();
    if(import.meta.env.DEV) window.journey={world,train,motion,pose,drive,settings,go,worldDebug,life,multiplayer,combat,air,war,input,get hour(){return hour;}};
  } catch(error) {fallback(error);}
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  cancelAnimationFrame(frame);
  fallback(new Error('WebGL context lost'));
});
canvas.addEventListener('webglcontextrestored',boot);
window.addEventListener('resize',()=>world?.resize());
document.addEventListener('visibilitychange',()=>{prev=performance.now();releaseInput();world?.adventure.flush();});
window.addEventListener('pagehide',e=>{
  if(e.persisted) return;
  cancelAnimationFrame(frame);
  music.dispose();
  audio.dispose();
  world?.dispose();
  worldDebug.dispose();
  multiplayer.destroy();
});
controls();
void boot();
