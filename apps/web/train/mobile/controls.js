import './controls.css';
import {stickVector} from '../player-input.js';
import {weaponFor} from '../combat/armory.js';
import {itemArt} from '../adventure/pack-art.js';
import {createLayout,clamp} from './layout.js';
import {createRadar} from './radar.js';

const $=id=>document.getElementById(id);
const label=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
export function isHandheld(){
  return matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&
    (matchMedia('(any-pointer:coarse) and (hover:none)').matches||/Android|iPhone|iPad|Macintosh|Mobile/i.test(navigator.userAgent));
}
export function createMobile(options){
  const {root,canvas,world,combat,train,config,input,settings,notice,releaseInput,available,interact}=options;
  const joy=$('joystick'),menu=$('fps-menu'),help=$('rotate-help'),bar=$('loadout');
  const pointers=new Map(),fires=new Set();
  const radar=createRadar($('radar'),$('squad'));
  const command=input.command;
  let fps=false,immersive=false,gyroOn=false,lastSample=0,gyroTimer,prevWeapon='rifle',lastWeapon;
  let requesting=false,focused=true;
  const landscape=matchMedia('(orientation:landscape)');
  const fullscreenElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
  function rotateHelp(){help.hidden=!immersive||innerWidth>=innerHeight;}
  function unlock(){
    immersive=false;
    try{screen.orientation?.unlock?.();}catch{}
    rotateHelp();
  }
  async function fullscreen(){
    releaseInput();
    if(fullscreenElement()){
      unlock();
      try{await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document);}catch{}
      return;
    }
    immersive=true;
    rotateHelp();
    const html=document.documentElement;
    try{await (html.requestFullscreen||html.webkitRequestFullscreen)?.call(html);}catch{}
    rotateHelp();
    try{if(immersive)await screen.orientation?.lock?.('landscape');}catch{}
    if(!immersive)return unlock();
    rotateHelp();
    if(landscape.matches&&!fps&&['seat','walk','field','lounge'].includes(world()?.motion.body.mode))
      notice('横屏已就绪 · 点第 2 格拔出武器，再点「步枪」');
    else if(!fullscreenElement()&&landscape.matches)notice('已进入横屏操作 · 浏览器保留工具栏');
  }
  const change=()=>{releaseInput();if(!fullscreenElement())unlock();resize();};
  for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,change);
  $('landscape').onclick=fullscreen;
  help.querySelector('button').onclick=()=>{unlock();if(fullscreenElement())void fullscreen();};
  root.classList.toggle('handheld',settings.mobile);
  $('touch-options').hidden=!settings.mobile;
  function sensor(e){
    const rate=e.rotationRate;
    if(!rate||!Number.isFinite(rate.beta)||!Number.isFinite(rate.gamma))return;
    if(!lastSample){
      clearTimeout(gyroTimer);label($('gyro-note'),'陀螺仪已连接 · 仅横屏战斗生效');
    }
    const dt=clamp((e.timeStamp-lastSample)/1000,0,.04),prev=lastSample;
    lastSample=e.timeStamp;
    if(!fps||!prev||dt<=0||!focused||document.hidden||!available()||root.classList.contains('orders')||document.querySelector('dialog[open]'))return;
    const angle=(screen.orientation?.angle??window.orientation??90)*Math.PI/180;
    const c=Math.cos(angle),s=Math.sin(angle);
    const turn=v=>Math.abs(v)<.55?0:clamp(v,-300,300)*dt*Math.PI/180;
    input.look(turn(s*rate.beta-c*rate.gamma),turn(-c*rate.beta-s*rate.gamma),'gyro');
  }
  function gyroOff(text){
    clearTimeout(gyroTimer);
    gyroOn=false;lastSample=0;
    window.removeEventListener('devicemotion',sensor);
    label($('gyro-toggle'),'启用陀螺仪');label($('gyro-note'),text);
  }
  async function gyro(){
    if(requesting)return;
    if(gyroOn)return gyroOff('陀螺仪已关闭');
    const api=window.DeviceMotionEvent;
    if(!window.isSecureContext||!api)return gyroOff('需要 HTTPS 和支持运动传感器的设备');
    try{
      requesting=true;
      if(api.requestPermission&&await api.requestPermission()!=='granted')return gyroOff('未获运动权限，请在浏览器设置中允许');
      gyroOn=true;lastSample=0;
      window.addEventListener('devicemotion',sensor,{passive:true});
      label($('gyro-toggle'),'关闭陀螺仪');label($('gyro-note'),'正在检测传感器…');
      gyroTimer=setTimeout(()=>gyroOff('未检测到角速度数据，已保留触屏瞄准'),3000);
    }catch{gyroOff('传感器权限不可用');}
    finally{requesting=false;}
  }
  const {resize,nodes}=createLayout({...options,gyro,fullscreen});
  const presets=['rifle','sword','bow'];
  function tile(id){
    const art=itemArt(id).replaceAll('url(#brass)','#f0c171').replaceAll('url(#jade)','#45a89a').replaceAll('url(#oxblood)','#a85842');
    return '<button data-pick="'+id+'" aria-label="'+weaponFor(id).name+'">'+art+'<span>'+weaponFor(id).short+'</span></button>';
  }
  function choose(key){
    if(!key||!weaponFor(key)||key===combat.fighter?.weapon)return;
    command('aim',false);
    const result=command('equip',key);
    if(result&&!result.includes('已装备')&&!result.includes('等待房间'))notice(result);
  }
  function drawer(open){
    root.classList.toggle('orders',open);
    menu.setAttribute('aria-expanded',String(open));
  }
  let forcedMenu=false;
  menu.onclick=()=>{releaseInput();drawer(forcedMenu||!root.classList.contains('orders'));};
  $('combat').addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(button&&!['yield','free'].includes(button.dataset.command))drawer(false);
  });
  function clearStick(){
    if(!world())return;
    command('move',{x:0,y:0,running:false});
    joy.style.transform=joy.firstElementChild.style.transform='';
    joy.classList.remove('sprinting','moving');
  }
  function reset(){
    for(const [id,p] of pointers){
      p.button?.classList.remove('held');
      if(p.owner.hasPointerCapture(id))p.owner.releasePointerCapture(id);
    }
    pointers.clear();fires.clear();lastSample=0;
    clearStick();
  }
  let resizing=0,previousWidth=innerWidth,wasLandscape=landscape.matches;
  function resized(e){
    if(!settings.mobile)return;
    // A collapsing Safari toolbar changes the visual viewport height mid-swipe.
    // Preserve all live contacts unless the coordinate system actually changed.
    if(e.type==='orientationchange'||e.target===screen.orientation||previousWidth!==innerWidth||wasLandscape!==landscape.matches)releaseInput();
    previousWidth=innerWidth;wasLandscape=landscape.matches;
    // WebKit may report the old layout viewport during orientationchange.
    // Coalesce the follow-up visual viewport and media-query notifications.
    cancelAnimationFrame(resizing);
    resizing=requestAnimationFrame(()=>{
      rotateHelp();resize();
      for(const p of pointers.values())if(p.role==='stick'&&joy.classList.contains('moving')){
        joy.style.transform='';
        const r=joy.getBoundingClientRect();
        joy.style.transform='translate('+(p.x-r.x-r.width/2)+'px,'+(p.y-r.y-r.height/2)+'px)';
      }
    });
  }
  window.addEventListener('orientationchange',resized);
  screen.orientation?.addEventListener?.('change',resized);
  window.addEventListener('blur',()=>{focused=false;});
  window.addEventListener('focus',()=>{focused=true;lastSample=0;});
  window.addEventListener('pageshow',()=>{focused=true;lastSample=0;rotateHelp();});
  window.addEventListener('pagehide',releaseInput);
  window.addEventListener('resize',resized);
  window.visualViewport?.addEventListener('resize',resized);
  landscape.addEventListener?.('change',resized);
  root.addEventListener('contextmenu',e=>{if(settings.mobile)e.preventDefault();});
  root.addEventListener('gesturestart',e=>{if(settings.mobile)e.preventDefault();},{passive:false});
  root.addEventListener('dblclick',e=>{if(settings.mobile)e.preventDefault();});
  // A contact has exactly one owner until release. Crossing other pads does
  // not synthesize another action, and a second fire finger keeps the burst alive.
  function has(role){
    for(const p of pointers.values())if(p.role===role)return true;
    return false;
  }
  function stick(p,e){
    if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>=8)p.tap=false;
    const v=stickVector(e.clientX-p.x,e.clientY-p.y,p.width,world().motion.stick.running,landscape.matches?.055:0);
    command('move',v);
    if(!fps)joy.classList.toggle('sprinting',v.running);
    joy.firstElementChild.style.transform='translate('+v.x*p.width*.31+'px,'+v.y*p.width*.31+'px)';
  }
  function down(e){
    if(e.button!==0||!world()||!available()||document.hidden||!help.hidden||pointers.has(e.pointerId))return;
    const button=e.target.closest('[data-pad],[data-pick]');
    let role=button?.dataset.pad||(button?'pick':e.target===joy?'stick':null);
    const m=world().motion;
    if(!role&&e.target===canvas&&e.pointerType!=='mouse'&&settings.mobile&&landscape.matches&&
       ['walk','field'].includes(m.body.mode)&&!m.transitioning&&!m.crossing){
      if(fps&&root.classList.contains('orders')){
        if(!forcedMenu)drawer(false);
        e.preventDefault();e.stopPropagation();return;
      }
      if(e.clientX<innerWidth*.41&&e.clientY>innerHeight*(fps?.23:.46)&&!m.body.holdingBook)role='stick';
      else if(fps)role='look';
    }
    if(!role)return;
    e.preventDefault();e.stopPropagation();
    if(has(role))return;
    const owner=button||e.target;
    try{owner.setPointerCapture(e.pointerId);}catch{return;}
    const p={role,owner,button,x:e.clientX,y:e.clientY};
    pointers.set(e.pointerId,p);
    button?.classList.add('held');
    if(role==='stick'){
      const r=joy.getBoundingClientRect();
      p.width=r.width;
      const cx=r.x+r.width/2,cy=r.y+r.height/2;
      if(fps||e.target===canvas){
        p.tap=!fps&&pointers.size===1;
        joy.classList.add('moving');
        joy.style.transform='translate('+(p.x-cx)+'px,'+(p.y-cy)+'px)';
      }else{p.x=cx;p.y=cy;}
      stick(p,e);
    }else if(role==='left'||role==='fire'||role==='heavy'&&combat.fighter?.weapon==='bow'){
      if(!fires.size)command('fire',role==='heavy'?'strongBow':'touch');
      fires.add(e.pointerId);
    }else if(role==='aim')command(config.hold?'holdAim':'aim',config.hold||!input.aiming);
    else if(role==='pick')choose(button.dataset.pick);
    else if(role==='swap')choose(prevWeapon);
    else if(role==='interact')interact();
    else if(role!=='look')command(role);
  }
  function move(e){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    e.stopPropagation();
    if(p.role==='stick')return stick(p,e);
    if(!['look','fire','aim'].includes(p.role)&&!(p.role==='heavy'&&fires.has(e.pointerId)))return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    // Keep tiny thumb motion on a button from moving the reticle.
    if(p.role!=='look'&&!p.dragging&&dx*dx+dy*dy<9)return;
    p.dragging=true;
    p.x=e.clientX;p.y=e.clientY;
    if(p.role!=='look'&&has('look')||p.role==='aim'&&has('fire'))return;
    // Reject discontinuities from OS gestures and viewport changes.
    if(Math.abs(dx)<innerWidth*.43&&Math.abs(dy)<innerHeight*.55)input.look(dx,dy,'touch');
  }
  function up(e){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    pointers.delete(e.pointerId);
    p.button?.classList.remove('held');
    if(p.role==='stick'){
      clearStick();
      if(p.tap&&e.type==='pointerup'&&!fps&&available()&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<8)
        options.sceneTap(p);
    }
    if(fires.delete(e.pointerId)&&!fires.size)command('release',e.type==='pointerup');
    if(p.role==='aim'&&(config.hold||e.type!=='pointerup'))command(config.hold?'holdAim':'aim',false);
  }
  root.addEventListener('pointerdown',down,true);
  root.addEventListener('pointermove',move,true);
  // Detached weapon tiles deliver lostpointercapture to the document.
  for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,up,true);
  function update(now){
    if(!settings.mobile)return;
    const enabled=landscape.matches&&combat.visible;
    if(enabled!==fps){
      fps=enabled;
      reset();combat.stopInput();drawer(false);forcedMenu=false;
      $('pads').hidden=bar.hidden=false;
      if(fps)combat.unlock();
      root.classList.toggle('fps',fps);
      resize();
    }
    if(!fps)return;
    if(pointers.size&&(!available()||document.querySelector('dialog[open]')))releaseInput();
    const me=combat.fighter,key=me?.weapon;
    if(!me)return;
    if(key!==lastWeapon){
      prevWeapon=lastWeapon||(key==='rifle'?'sword':'rifle');lastWeapon=key;
      const choices=key&&!presets.includes(key)?['rifle','sword',key]:presets;
      if(bar.lastElementChild?.dataset.pick!==choices[2])bar.innerHTML=choices.map(tile).join('');
      label(nodes.swap.querySelector('span'),weaponFor(prevWeapon)?.short||'切换');
      label(nodes.heavy.querySelector('span'),key==='bow'?'强射':key==='rifle'?'重弹':'重击');
      nodes.fire.setAttribute('aria-label',weaponFor(key)?.light||'射击');
      nodes.reload.hidden=key!=='rifle';
      for(const el of bar.children)el.setAttribute('aria-pressed',String(el.dataset.pick===key));
    }
    const paused=$('duel-actions').hidden;
    if(bar.hidden!==paused){
      $('pads').hidden=bar.hidden=paused;
      if(!paused)resize();
    }
    if(paused!==forcedMenu){
      forcedMenu=paused;
      drawer(paused);
      if(paused)releaseInput();
    }
    if(!paused){
      joy.classList.toggle('sprinting',!!world().motion.body.running&&has('stick'));
      nodes.aim.classList.toggle('selected',input.aiming);
      nodes.crouch.classList.toggle('selected',world().motion.body.crouched);
      nodes.reload.classList.toggle('selected',me.action?.kind==='reload');
      nodes.reload.classList.toggle('urgent',key==='rifle'&&me.ammo<=3&&me.action?.kind!=='reload');
      label(nodes.zoom.querySelector('span'),input.zoom+'×');
      for(const name of ['heavy','tech','dodge','block']){
        const source=$('duel-'+name);
        label(nodes[name].lastChild,source.lastElementChild.textContent);
        nodes[name].classList.toggle('cool',source.disabled);
      }
      label(nodes.interact.querySelector('span'),!$('duel-door').hidden?'开门':!$('duel-rescue').hidden?'救援':!$('duel-hunt').hidden?$('duel-hunt').textContent:'交互');
    }
    radar(now,world(),combat,train);
  }
  return {reset,update,radar};
}
