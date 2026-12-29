import './hotbar.css';
import {weaponFor} from '../combat/armory.js';
import {groundVehicle} from './fleet.js';
import {itemArt,vehicleArt} from './pack-art.js';

const $=id=>document.getElementById(id);
const atDesk=b=>b.mode==='seat'||b.mode==='look'||b.place==='desk';
const vacant='<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" aria-hidden="true"><rect x="5" y="5" width="30" height="30" rx="7" stroke-dasharray="3 3"/><path d="M12 20h16M20 12v16" stroke-width="2"/></svg>';
const art=svg=>svg.replaceAll('url(#brass)','#efc477').replaceAll('url(#jade)','#379b90')
  .replaceAll('url(#oxblood)','#b95842').replaceAll('url(#flame)','#ffe3a0');

export function createHotbar({world,pack,combat,life,act,notice,available}){
  const bar=$('hotbar'),buttons=Array.from(bar.children),hint=$('held-read'),speed=$('ride-speed');
  let pending=0,book=false,custom,painted,selected,locked;
  buttons[4].querySelector('i').innerHTML=art(itemArt('book'));
  function tile(n,svg,name,title){
    const button=buttons[n-1];
    button.querySelector('i').innerHTML=art(svg);
    button.querySelector('span').textContent=name;
    button.title=title;
    button.setAttribute('aria-label',n+' · '+title);
  }
  function refresh(inventory,vehicle){
    const weapon=weaponFor(inventory.weapon),tool=inventory.shortcut;
    tile(2,weapon?itemArt(weapon.key):vacant,weapon?.short||'武器',weapon?.name||'在背包装备武器');
    tile(3,vehicleArt(vehicle.id),vehicle.id==='bike'?'摩托':'机甲',vehicle.name+' · 打开背包召唤，骑乘时收起');
    tile(4,tool?itemArt(tool.key):vacant,tool?.key==='lantern'?'提灯':tool?.name||'自定义',
      tool?.name||'在背包中指定装备');
  }
  function read(){
    const motion=world()?.motion;
    if(!available()||!motion.body.holdingBook||life.pending||combat.armed)return;
    if(!motion.body.grounded||motion.transitioning||motion.crossing)return notice('站稳后即可阅读');
    act('portable');
  }
  function select(n){
    if(!available()||life.pending||combat.active||combat.state?.phase==='invite')return;
    const {motion,adventure:{inventory}}=world(),b=motion.body;
    if(n===2&&!inventory.weapon)return pack.open('items','weapon');
    if(n===4&&!inventory.data.shortcut)return pack.open('items','custom');
    if(n===3&&b.mode!=='field')return pack.open('fleet','ground');
    if(n===3&&(!motion.onFoot||world().rooms.inside(motion.location())))return notice('请到户外空地使用载具');
    if(n===5&&atDesk(b))return act('read');
    if(n===5&&book)return read();
    if(n===2&&combat.selected)return;
    pending=0;
    book=b.holdingBook=false;
    if(n!==4&&inventory.zoom)inventory.use('glass');
    if(n!==4&&custom==='lantern'&&inventory.data.lantern)inventory.use('lantern');
    if(n!==4)custom=null;
    if(b.mount){
      motion.mount(null);
      life.sendState(true);
      if(n===3)return;
    }
    combat.setDrawn(n===2);
    if(n===1||n===2)return;
    // A room may acknowledge sheathing only after the current animation.
    // Queue just the latest selection while waiting for the weapon to stow.
    pending=n;
  }
  function update(){
    const {motion,adventure:{inventory,fleet}}=world(),b=motion.body;
    const blocked=combat.active||combat.state?.phase==='invite';
    const visible=available()&&!['cab','view'].includes(b.mode);
    if(bar.hidden===visible)bar.hidden=!visible;
    if(atDesk(b)){
      book=false;
      if(pending===5)pending=0;
    }
    if(blocked||combat.selected||b.mount){
      book=false;
      custom=null;
      pending=0;
    }
    if(pending&&visible&&!life.pending&&!combat.armed&&!document.querySelector('dialog[open]')){
      const n=pending;
      pending=0;
      if(n===3&&motion.onFoot)pack.open('fleet','ground');
      if(n===4&&inventory.data.shortcut){
        custom=inventory.data.shortcut;
        pack.use(custom);
      }
      if(n===5)book=true;
    }
    if(custom&&(custom!==inventory.data.shortcut||!(custom==='glass'?inventory.zoom:
      custom==='lantern'?inventory.data.lantern:inventory.crown===custom)))custom=null;
    b.holdingBook=book&&visible&&!combat.armed&&!atDesk(b);
    if(hint.hidden===b.holdingBook)hint.hidden=!b.holdingBook;
    const velocity=visible&&b.mount?Math.round(b.speed*3.6)+' km/h':'';
    if(speed.textContent!==velocity)speed.textContent=velocity;
    if(!visible)return;
    const vehicle=b.mount||fleet.data.ground;
    const desk=atDesk(b);
    if(inventory.weapon!==painted?.weapon||vehicle!==painted?.vehicle||inventory.data.shortcut!==painted?.tool||desk!==painted?.desk){
      refresh(inventory,groundVehicle(vehicle));
      buttons[4].title=desk?'翻开桌上的书':'捧起随身书 · 点击画面阅读';
      buttons[4].querySelector('span').textContent=desk?'阅读':'随身书';
      painted={weapon:inventory.weapon,vehicle,tool:inventory.data.shortcut,desk};
    }
    const n=pending||(combat.selected?2:b.mount?3:custom?4:book?5:1);
    if(selected===n&&locked===blocked)return;
    selected=n;locked=blocked;
    for(const [i,button] of buttons.entries()){
      button.setAttribute('aria-pressed',String(n===i+1));
      button.disabled=blocked&&i!==1;
    }
  }
  bar.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    button.blur();
    select(+button.dataset.slot);
  };
  hint.onclick=read;
  return {select,update,read};
}
