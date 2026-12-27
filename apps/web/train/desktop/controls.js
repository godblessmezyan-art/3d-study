import './hud.css';
import {keyName,bindings,leftCode} from './preferences.js';
import {desktopSettings} from './settings.js';
import {weaponFor,rifleSpread,magazine} from '../combat/armory.js';

const $=id=>document.getElementById(id);
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const movement=new Set(['forward','back','left','right','sprint']);
const actions=Object.keys(bindings);

export function createDesktop(options){
  const {config,root,canvas,world,combat,input,train,radar,nearby}=options;
  const held=new Map();
  const reticle=$('duel-reticle'),vitals=$('vitals');
  vitals.insertAdjacentHTML('afterbegin','<strong id="pc-stance"></strong>');
  $('duel-header').insertAdjacentHTML('beforeend','<button id="pc-gear">键鼠设置 <kbd>F2</kbd></button>');
  $('combat').insertAdjacentHTML('beforeend',`
    <aside id="pc-weapon"><div><strong></strong><span></span></div>
      <div id="pc-rounds"><b></b><small></small></div><div id="pc-cells"></div><small id="pc-help"></small>
    </aside>
    <div id="pc-use"></div><div id="pc-guide"></div>`);
  root.querySelector('.hud').insertAdjacentHTML('beforeend','<output id="pc-perf" hidden></output>');
  const name=$('pc-weapon').querySelector('strong'),mode=$('pc-weapon').querySelector('span');
  const count=$('pc-rounds').firstChild,capacity=count.nextSibling,perf=$('pc-perf');
  const cells=$('pc-cells'),use=$('pc-use'),guide=$('pc-guide'),help=$('pc-help');
  const keyLabel=id=>keyName(config.bindings[id]);
  const labels={};
  function apply(){
    root.style.setProperty('--pc-opacity',config.opacity/100);
    root.style.setProperty('--pc-size',config.scale/100);
    reticle.style.setProperty('--pc-color',config.color);
    reticle.style.setProperty('--pc-mark',config.reticle/100);
    reticle.dataset.shape=config.shape;
    perf.hidden=!config.fps;
    for(const k of actions)labels[k]=keyLabel(k);
    for(const id of ['attack','block','dodge'])$('duel-'+id).querySelector('kbd').textContent=labels[id];
    $('duel-door').querySelector('kbd').textContent=labels.interact;
  }
  const open=desktopSettings(options,apply);
  $('pc-gear').onclick=()=>open();
  apply();
  function interaction(){
    if(!$('duel-door').hidden)return ['door','开门'];
    if(!$('duel-rescue').hidden)return ['rescue','救援旅伴'];
    if(!$('duel-hunt').hidden&&!$('duel-hunt').disabled)return ['hunt',$('duel-hunt').textContent];
    const site=!combat.active&&nearby();
    if(site)return ['interact',site];
  }
  function key(e){
    if(e.code==='F2'){
      e.preventDefault();
      if(!e.repeat)open();
      return true;
    }
    const body=world().motion.body;
    if(!['walk','field'].includes(body.mode))return false;
    const code=leftCode(e.code);
    if(!combat.visible){
      if(code==='ControlLeft'){
        e.preventDefault();
        if(!e.repeat){held.set(e.code,'crouch');input.command('holdCrouch',true);}
        return true;
      }
      if(!e.ctrlKey||!['KeyW','KeyA','KeyS','KeyD','Space'].includes(code))return false;
      e.preventDefault();
      if(!e.repeat)code==='Space'?input.command('jump'):input.command('key',code);
      return true;
    }
    if(e.code==='KeyB'&&e.shiftKey&&config.bindings.mode==='KeyB')return false;
    const id=actions.find(k=>config.bindings[k]===code);
    if(!id){
      // Do not let a displaced default shortcut fall through to travel controls.
      if(!actions.some(k=>bindings[k][1]===code))return false;
      e.preventDefault();return true;
    }
    const rifle=combat.fighter?.weapon==='rifle';
    if(id==='mode'&&!rifle&&code==='KeyB')return false;
    e.preventDefault();
    if(e.repeat)return true;
    held.set(e.code,id);
    if(movement.has(id))input.command('key',bindings[id][1]);
    else if(id==='jump')input.command('jump');
    else if(id==='crouch')input.command('holdCrouch',true);
    else if(id==='interact'&&rifle){
      const [action]=interaction()||['tech'];
      if(action==='interact')combat.setDrawn(false);
      input.command(action);
    }else if(id!=='mode'||rifle){
      combat.key({code:bindings[id][1],shiftKey:e.shiftKey,repeat:false,preventDefault(){}});
    }
    return true;
  }
  function up(code){
    const id=held.get(code);
    if(!id)return false;
    held.delete(code);
    if([...held.values()].includes(id))return true;
    if(id==='crouch')input.command('holdCrouch',false);
    if(movement.has(id))input.command('up',bindings[id][1]);
    combat.keyUp(bindings[id][1]);
    return true;
  }
  document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)held.clear();});
  let previous=0,total=0,frames=[],nextHint=0,previousAmmo,heat=0,heatAt=0;
  function monitor(now){
    if(!config.fps){previous=0;return;}
    const span=now-previous;
    previous=now;
    if(span<=0||span>1000){frames=[];total=0;return;}
    frames.push(span);total+=span;
    if(total<800)return;
    const fps=Math.round(1000*frames.length/total);
    frames.sort((a,b)=>a-b);
    text(perf,fps+' FPS　 P95 '+frames[Math.floor(frames.length*.95)].toFixed(1)+' ms　 '+canvas.width+' × '+canvas.height);
    frames=[];total=0;
  }
  function update(now){
    monitor(now);
    const captured=document.pointerLockElement===canvas;
    root.classList.toggle('pc-locked',captured);
    if(!combat.visible)return;
    const b=world().motion.body,me=combat.fighter;
    const weapon=weaponFor(me.weapon),rifle=me.weapon==='rifle';
    const loading=me.action?.kind==='reload';
    const paused=$('duel-actions').hidden;
    root.classList.toggle('pc-paused',paused);
    radar(now,world(),combat,train);
    text($('pc-stance'),!me.health?'倒地':!b.grounded?'腾空':b.crouched?'蹲伏':b.running?'冲刺':b.walking?'移动':'站立');
    text(name,weapon?.name||'空手');
    text(mode,rifle?combat.fireMode+'　'+input.zoom+'×':weapon?.light||'');
    if(rifle&&!paused){
      const remaining=combat.reloadRemaining;
      text(count,loading?(remaining/1000).toFixed(1)+' s':String(me.ammo).padStart(2,'0'));
      text(capacity,loading?'换弹中':'/ '+magazine);
      const spent=loading?100*remaining/(me.action.end-me.action.start)+'%':100*(1-me.ammo/magazine)+'%';
      if(cells.style.getPropertyValue('--spent')!==spent)cells.style.setProperty('--spent',spent);
      $('pc-weapon').classList.toggle('low',!loading&&me.ammo<=3);
      $('pc-weapon').classList.toggle('loading',loading);
      if(previousAmmo>me.ammo)heat=Math.min(1,heat+.44);
      previousAmmo=me.ammo;
      heat=Math.max(0,heat-(now-heatAt)/870);
      heatAt=now;
      const cone=rifleSpread(b,b.scopeBlend||0,heat);
      const focal=innerHeight/(2*Math.tan(config.fov*Math.PI/360));
      const gap=Math.min(28,Math.round(4+cone*focal));
      if(reticle.style.getPropertyValue('--gap')!==gap+'px')reticle.style.setProperty('--gap',gap+'px');
    }else{
      previousAmmo=undefined;heat=0;
      reticle.style.removeProperty('--gap');
    }
    root.classList.toggle('pc-rifle',rifle);
    text(help,(rifle?labels.reload+' 换弹　'+labels.mode+' 模式　':'')+labels.swap+' 切换武器');
    text(guide,paused?'':captured?'Esc  释放鼠标　·　F2  设置':rifle?'左键射击　·　右键开镜　·　滚轮调倍':'点击画面锁定视角　·　Tab 切换视角');
    if(now<nextHint)return;
    nextHint=now+90;
    const hint=paused?null:rifle?interaction():!$('duel-door').hidden?['door','开门']:null;
    text(use,hint?'[ '+labels.interact+' ]　'+hint[1]:'');
    text($('duel-tech').querySelector('kbd'),hint?'中键':labels.interact);
    text($('duel-heavy').querySelector('kbd'),(rifle?'Shift + ':'')+labels.reload);
  }
  return {key,up,update,clear:()=>held.clear()};
}
