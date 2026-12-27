import './hud.css';
import {createSpellBook} from '../magic/book.js';
import {spellFor} from '../magic/spells.js';
import {level,career,pointBudget,resolve} from '../magic/growth.js';
import {baseCaps,refill,setCaps} from '../vitals.js';
import {creature} from '../ecology/registry.js';
import {weaponFor,skill,bowCharge,magazine,fireModes} from './armory.js';
import {stanceHeight} from './stance.js';
import {creatureAim,hurtbox} from './target.js';
import {zone,modes} from './zones.js';
import {doors,inRange} from '../cabin.js';
import {lockMouse} from '../desktop/preferences.js';

const $=id=>document.getElementById(id);
const buttons={attack:['左键 · F','轻击'],heavy:['右键 · R','重击'],block:['Q','格挡'],dodge:['X','闪避'],tech:['E','武技']};
const hotkeys={KeyF:'attack',KeyR:'heavy',KeyQ:'block',KeyX:'dodge',KeyT:'lock',KeyV:'draw',KeyE:'tech',Tab:'perspective'};
const label=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
function flag(id,prop,value){
  const el=$(id);
  if(el[prop]!==!!value)el[prop]=!!value;
}
const hide=(id,value)=>flag(id,'hidden',value);
const disable=(id,value)=>flag(id,'disabled',value);
const button=(id,name)=>'<button type="button" id="duel-'+id+'" data-command="'+id+'">'+name+'</button>';

export function createCombatClient({world,client,life,notice,online,audio,move,pref,save,stand,input,touch}) {
  const root=$('train'),hud=$('combat');
  const canvas=$('scene');
  let first=pref('combatView','first')!=='third',training,previous,loading=false;
  let solo,wantsWeapon=false,stow=false,nextDraw=0,starting=false;
  const connected=()=>!!training||!!solo||client.connected;
  hud.innerHTML=`
    <section id="duel-header" class="glass">
      <div><strong id="duel-title"></strong><span id="duel-distance"></span></div>
      <div id="duel-enemy"><i></i><b></b></div>
      <div id="hunt-status" hidden></div>
      <div id="duel-loading" role="status" hidden></div>
      <div id="free-row">
        <button id="duel-free" data-command="free" aria-pressed="false" title="自由对战 (P)">自由对战</button>
        <span id="free-status" role="status"></span>
        <button id="duel-pack" data-command="pack">背包</button>
        <button id="duel-arena" data-command="arena">竞技场</button>
      </div>
      <button id="duel-door" data-command="door" hidden>开门<kbd>E</kbd></button>
      <div id="duel-options">${button('perspective','第一人称')}${button('hunt','讨伐')}${button('rescue','救援')}${button('invite','邀请决斗')}${button('accept','应战')}${button('decline','谢绝')}${button('lock','锁定')}${button('yield','认输')}${button('draw','收起<kbd>V</kbd>')}${button('again','再战')}${button('leave','退出竞技场')}</div>
    </section>
    <div id="duel-reticle" aria-hidden="true"><i></i><b></b><svg viewBox="0 0 48 48"><circle pathLength="1" cx="24" cy="24" r="21"/></svg></div>
    <div id="duel-hint"></div>
    <button id="cartridge" data-command="reload" hidden><span></span><i></i></button>
    <div id="duel-skill"></div>
    <div id="duel-call" role="status"></div>
    <div id="duel-actions">${Object.entries(buttons).map(([id,[key,text]])=>button(id,`<kbd>${key}</kbd><span>${text}</span>${id==='attack'?'<span class="hold-hint">长按连击</span>':''}<small></small>`)).join('')}</div>`;
  const book=createSpellBook({world,send,notice,online,client:{get connected(){return connected();}},hud});
  const reticle=$('duel-reticle'),charge=reticle.querySelector('circle');
  const ammo=$('cartridge'),pendingShots=new Map();
  let hitUntil=0,hurtUntil=0,weaponLabel=null,burstUntil=0,reloading=0;
  $('duel-perspective').title='切换第一 / 第三人称 (Tab)';
  let snapshot=null,me=null,foe=null,name='旅伴',received=0,seq=0,locked=false,active=false;
  let pendingGear=0,ally,near,loot='',receiptId;
  let choices=[],selected,cycle=[];
  const hunting=()=>snapshot?.mode==='hunt';
  const freeFight=()=>snapshot?.mode==='free';
  const walking=motion=>motion.onFoot||!motion.transitioning&&!motion.crossing&&
    (motion.body.mode==='walk'||motion.body.mode==='field'&&!motion.body.dropping);
  const positionOf=motion=>motion.body.mode==='walk'?motion.body:motion.location();
  function closedDoor() {
    const {motion,rooms}=world();
    if(motion.body.mode==='walk')return Object.keys(doors).find(id=>!life.cabin.fixtures[id]&&inRange(motion.body,id));
    const pos=motion.location();
    if(rooms.action(pos)==='openRoom')return rooms.room?.key;
  }
  let syncGear=false,call='',callUntil=0,show=false,confirmUntil=0;
  const actions=$('duel-actions'),attack=$('duel-attack');
  const actionKeys=Object.keys(buttons);
  let press=null,awaiting=0,ackDeadline=0,reloadUntil=0;
  let fireMode=0,previousWeapon='rifle',lastWeapon,localShot=0;
  function release(e,fire=false) {
    if(!press || (e?.pointerId!=null&&e.pointerId!==press.id))return;
    if(fire&&press.burst&&press.left>0&&press.left<3){
      press.latched=true;
      return;
    }
    // Save one short click near the end of recovery. Never buffer across
    // a reload, stun, swap or focus change, or repeat it as an automatic shot.
    if(fire&&press.left&&!press.sent&&me?.action?.kind==='attack'&&me.ammo&&
       me.ready-clock()<=110&&performance.now()-press.start<140){
      press.latched=true;
      press.expires=performance.now()+170;
      if(!press.burst)press.left=1;
      return;
    }
    const {id,button,nock,match}=press;
    const loose=fire&&nock&&holding()&&!button.disabled;
    press=null;
    button.classList.remove('pressed');
    if(typeof id==='number'&&actions.hasPointerCapture(id))actions.releasePointerCapture(id);
    if(!nock||match!==snapshot?.match)return;
    if(loose)send(nock.kind,{nock:nock.seq});
    else if(me?.nock?.seq===nock.seq||me?.seq<nock.seq)send('cancelBow',{nock:nock.seq});
  }
  function stopInput(){
    reloadUntil=0;
    release();
    input.reset();
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  function releaseMouse(e){
    if(e.pointerType==='mouse'&&(e.button===2||e.type==='pointercancel')&&me?.weapon==='rifle')input.command('holdAim',false);
    if(e.type==='pointercancel'&&press?.id===null)return release();
    if(e.pointerType==='mouse'&&press?.id===null&&!press.latched)
      release(null,e.type!=='pointercancel'&&e.button===press.mouse);
  }
  function look(dx,dy){
    if(!show||!world())return;
    if(Math.abs(dx)+Math.abs(dy)>.001)locked=false;
    world().motion.drag(dx,dy);
  }
  // Slow a manual swipe slightly inside a narrow cone. No steering, snapping
  // or changes to the ray sent to the relay, including when fingers are idle.
  function friction(){
    const target=active?foe:near;
    if(!target?.pose||!target.health||locked)return 0;
    const m=world().motion,p=positionOf(m),q=target.pose;
    const dx=p.x-q.x,dz=p.z-q.z,d=Math.hypot(dx,dz);
    if(d<.5||d>30)return 0;
    const angle=Math.atan2(dx,dz)-p.yaw;
    const pitch=Math.atan2(q.y+stanceHeight(q)-p.y+(m.body.lower||0)-.45,d);
    const offset=Math.hypot(Math.atan2(Math.sin(angle),Math.cos(angle)),pitch-m.body.pitch);
    return Math.max(0,1-offset/.105);
  }
  const bowAttack=kind=>me?.weapon==='bow'&&(kind==='attack'||kind==='heavy');
  function hold(id,button=attack){
    const mine=me;
    if(press||!mine||actions.hidden||!battleReady()||!mouseReady()||life.pending||life.rest)return;
    const kind=button.dataset.command,heavy=kind==='heavy';
    if(bowAttack(kind)){
      if(button.disabled)return;
      if(mine.stamina<skill(weaponFor('bow'),kind).cost)return command(kind);
    }
    button.classList.add('pressed');
    press={id,button,mouse:heavy?2:0,weapon:mine.weapon,free:mine.free,match:snapshot.match,start:performance.now()};
    if(!touch&&mine.weapon==='rifle'){
      press.left=[Infinity,1,3][fireMode];
      press.burst=fireMode===2;
      if(!button.disabled)repeatAttack();
      return;
    }
    if(bowAttack(kind)){
      press.nock={kind,start:clock(),seq:seq+1};
      send('nock',{heavy});
    }else if(!button.disabled)command('attack');
  }
  const captured=()=>document.pointerLockElement===canvas;
  const continuing=()=>me?.direct&&me.health&&snapshot.phase==='result';
  const mouseReady=()=>show&&!stow&&(!snapshot||connected())&&!root.inert&&!document.hidden&&!document.querySelector('dialog[open]')&&
    !snapshot?.paused&&snapshot?.phase!=='result'&&snapshot?.phase!=='invite';
  const aimReady=()=>!!me?.health&&!actions.hidden&&!pendingGear&&mouseReady();
  let recapture=false,requesting=false;
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||!mouseReady()||e.button>2)return;
    e.preventDefault();
    if(!captured()){
      // The pointermove fallback also works if the browser denies pointer lock.
      if(!requesting){
        requesting=true;
        void lockMouse(canvas).finally(()=>{requesting=false;});
      }
      // The click used to return from a menu must not waste ammunition.
      if(recapture&&me?.weapon==='rifle'&&e.button===0){recapture=false;return;}
    }
    if(e.button===0)input.command('fire',null);
    else if(e.button===2&&me?.weapon==='rifle')input.command('holdAim',true);
    else if(e.button===2&&bowAttack('heavy'))hold(null,$('duel-heavy'));
    else {release();command(e.button===2?'heavy':'tech');}
  });
  window.addEventListener('pointerup',releaseMouse);
  window.addEventListener('pointercancel',releaseMouse);
  document.addEventListener('pointermove',e=>{
    // A second mouse button changes the existing pointer, even when the
    // cursor is locked. Only the first button emits pointerdown.
    if(e.pointerType==='mouse'&&me?.weapon==='rifle'&&show&&(captured()||e.target===canvas)){
      if((e.buttons&3)===3&&mouseReady()){
        if(e.button===0)input.command('fire',null);
        if(e.button===2)input.command('holdAim',true);
      }
      if(e.button===2&&!(e.buttons&2))input.command('holdAim',false);
    }
    if(e.pointerType==='mouse'&&press?.id===null&&!(e.buttons&(press.mouse===2?2:1)))releaseMouse(e);
    if(show&&e.pointerType==='mouse'&&(captured()||e.target===canvas&&(e.buttons&3)))
      input.look(e.movementX*.00245,e.movementY*.00245,'mouse');
  });
  document.addEventListener('pointerlockchange',()=>{
    recapture=!captured();
    if(!captured()){reloadUntil=0;release();input.reset();world()?.motion.clear();}
    else if(!mouseReady())stopInput();
  });
  canvas.addEventListener('contextmenu',e=>{if(show)e.preventDefault();});
  // The button itself becomes disabled on cooldown. Keep capture on its
  // parent so the same finger can release it while the joystick stays active.
  actions.onpointerdown=e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled&&button!==attack)return;
    const bow=bowAttack(button.dataset.command);
    if(e.button!==0||(!bow&&e.pointerType!=='touch'&&e.pointerType!=='pen'))return;
    e.preventDefault();
    if(!bow&&button!==attack) {
      release();
      return command(button.dataset.command);
    }
    if(press||actions.hidden||!battleReady())return;
    hold(e.pointerId,button);
    if(press?.id!==e.pointerId)return;
    actions.setPointerCapture(e.pointerId);
    press.x=e.clientX;press.y=e.clientY;
  };
  actions.onpointermove=e=>{
    if(e.pointerId!==press?.id)return;
    if(press.nock){
      // Aim with the same thumb that is holding the string.
      input.look(e.clientX-press.x,e.clientY-press.y,'touch');
      press.x=e.clientX;press.y=e.clientY;
      return;
    }
    const r=attack.getBoundingClientRect();
    if(Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)>r.width*.85)release(e);
  };
  actions.onpointerup=e=>release(e,true);
  actions.onpointercancel=actions.onlostpointercapture=release;
  actions.oncontextmenu=e=>e.preventDefault();
  window.addEventListener('blur',release);
  function keyUp(code){if(press?.id===code)release(null,true);}
  window.addEventListener('pagehide',release);
  document.addEventListener('visibilitychange',release);
  function battleReady() {
    return world().battle.weaponsReady&&connected()&&!snapshot?.paused&&
      (snapshot?.phase==='fight'||snapshot?.phase==='peace');
  }
  function holding() {
    const mine=me;
    if(!battleReady()||actions.hidden||pendingGear||life.pending||
      !mine?.health||mine.weapon!==press.weapon||mine.free!==press.free||!walking(world().motion)||
      root.inert||document.hidden||document.querySelector('dialog[open]'))return false;
    if(press.nock)return snapshot.match===press.match&&!mine.action&&
      (mine.seq<press.nock.seq||mine.nock?.seq===press.nock.seq)&&mine.stamina>=skill(weaponFor('bow'),press.nock.kind).cost;
    if(snapshot?.match!==press.match) {
      if(!(freeFight()&&me.free||hunting()&&me.direct)||snapshot.match!==press.match+1)return false;
      press.match=snapshot.match;
    }
    return true;
  }
  function repeatAttack() {
    if(!press)return;
    if(!holding())return release();
    if(press.nock)return;
    if(press.expires&&(press.expires<performance.now()||me.action&&me.action.kind!=='attack'))return release();
    if(press.burst&&me.action&&me.action.kind!=='attack')return release();
    if(press.left===0)return release();
    if(attack.disabled||awaiting||(!press.left&&performance.now()-press.start<(me.weapon==='rifle'?140:320)))return;
    const mine=me,ability=skill(weaponFor(mine.weapon),'attack');
    if(mine.stamina<ability.cost || mine.mana<(ability.mana||0)){
      if(press.burst)release();
      return;
    }
    if(press.left){
      if(!mine.ammo){
        if(press.left!==Infinity)release();
        return command('reload');
      }
      press.sent=true;
      press.expires=0;
      press.left--;
    }
    command('attack');
  }
  const inventory=()=>world().adventure.inventory;
  const clock=()=>training?.now??solo?.now??(snapshot?snapshot.at+(snapshot.paused || !client.connected?0:performance.now()-received):performance.now());
  function aimed(ability){
    if(!ability?.damage||active&&!hunting()||!choices.length)return;
    const {motion,wild}=world(),p={...motion.location(),pitch:motion.body.pitch,crouched:motion.body.crouched};
    let best,score=Infinity;
    for(const f of choices){
      if(!f.military&&!wild.modelReady(f.species))continue;
      const n=creatureAim(p,f.pose,creature(f.species)||{radius:.55},ability);
      if(n<score){best=f;score=n;}
    }
    return best;
  }
  function send(action,extra={}) {
    if(!connected()||!snapshot)return;
    if(press?.nock&&action!=='nock')release();
    aim();
    if(!training&&!solo)life.sendState(true);
    if((!active||hunting()&&!locked)&&me.drawn&&me.weapon&&choices.length){
      const ability=action==='cast'?resolve(me,spellFor(extra.spell),clock()):skill(weaponFor(me.weapon),action);
      const target=aimed(ability);
      if(target)extra.target=target.id;
    }
    seq++;
    if(action in buttons||action==='reload') {
      awaiting=seq;
      ackDeadline=performance.now()+1800;
      for(const button of actions.children)button.disabled=true;
    }
    if(action==='equip') {
      // The peer may render a swap before this socket receives its own ack.
      pendingGear=seq;
      update();
    }
    const message={seq,match:snapshot.match,action,manual:!locked,...extra};
    // On a networked primary shot only the local muzzle is predicted. Ammo,
    // projectile, hit marker, damage and the next shot all wait for the room.
    if(!training&&!solo&&!touch&&action==='attack'&&me.weapon==='rifle'){
      localShot=seq;
      world().motion.body.shotAt=performance.now();
      feedback();
    }
    if(training||solo)(training||solo).send(message);
    else client.combat(message);
  }
  function equip(weapon) {
    if(weapon!==null&&!weaponFor(weapon))return '未收录该武器';
    if(active&&!weapon)return '对局中不能卸下武器';
    const inHand=!stow&&(wantsWeapon||me?.drawn||active);
    if(connected()) {
      if(pendingGear||!me||snapshot.paused||me.action||me.ready>snapshot.at||!['peace','fight'].includes(snapshot.phase))return '动作结束后可换装';
      if(me.weapon!==weapon){
        release();reloadUntil=0;input.reset();
        send('equip',{weapon,stowed:!inHand});
      }
    }else{
      if(active||client.room)return '正在重连';
      inventory().equip(weapon);
    }
    if(!weapon)setDrawn(false);
    if(client.connected&&me?.weapon!==weapon)return '等待房间确认';
    return weapon?'已装备「'+weaponFor(weapon).name+'」 · 物品栏 2':'武器已卸下';
  }
  function setDrawn(value){
    if(active||snapshot?.phase==='invite')return;
    if(value&&!inventory().weapon)return notice('请先在背包装备武器');
    if(value&&world().motion.body.mount)world().motion.mount(null);
    wantsWeapon=value;
    stow=!value;
    nextDraw=0;
    if(value)stand();
    else stopInput();
  }
  function inDanger(){
    const {wild,motion}=world();
    return motion.body.mode==='field'&&wild.danger(motion.location());
  }
  async function startSolo(){
    starting=true;
    try{
      const {expedition}=await import('./expedition.js');
      if(client.room||training||!world()||(!wantsWeapon&&!inDanger())||!walking(world().motion)||root.inert)return;
      solo=expedition(world(),handle,notice);
      solo.start(inventory().weapon,wantsWeapon);
    }catch(error){
      console.error(error);
      reset();
      notice('战斗模块加载失败，请重新拔出武器');
    }finally{starting=false;}
  }
  function step(dt){
    if(training)return training.step(dt);
    solo?.step();
    if(active||life.rest||life.pending||root.inert||!walking(world().motion)||world().motion.body.mount)return;
    if(!me){
      if(!starting&&!client.room&&(wantsWeapon&&inventory().weapon||inDanger()))void startSolo();
      return;
    }
    if(!connected()||pendingGear||snapshot.paused||!(snapshot.phase==='peace'||hunting()&&snapshot.phase==='fight')||!me.weapon||me.action||me.ready>snapshot.at)return;
    if((stow&&me.drawn||wantsWeapon&&!me.drawn)&&performance.now()>=nextDraw){
      nextDraw=performance.now()+900;
      send('draw',{drawn:!stow});
    }
  }
  function aim() {
    if(!active||!locked||!foe?.pose)return;
    const {motion}=world(),p=positionOf(motion),b=motion.body;
    const dx=p.x-foe.pose.x,dz=p.z-foe.pose.z;
    if(Math.hypot(dx,dz)>.05)b.yaw+=Math.atan2(Math.sin(Math.atan2(dx,dz)-p.yaw),Math.cos(Math.atan2(dx,dz)-p.yaw));
    const targetY=hunting()?hurtbox(creature(foe.species)||{},foe.pose).y:foe.pose.y-.48;
    b.pitch=first||me.weapon==='bow'||hunting()?Math.atan2(targetY-p.y,Math.max(.1,Math.hypot(dx,dz))):
      -.16+Math.atan2(foe.pose.y-p.y,Math.hypot(dx,dz)+3);
  }
  function reset() {
    stopInput();
    pendingShots.clear();
    hitUntil=hurtUntil=burstUntil=reloading=localShot=0;
    choices=[];cycle=[];selected=near=null;
    if(world()){
      const body=world().motion.body;
      body.firstPerson=body.armed=body.busyRifle=false;
      delete body.shotAt;
      if(active){
        refill(body,baseCaps);
        body.combat=body.immobilized=false;
      } else setCaps(body,baseCaps);
    }
    active=show=locked=false;
    solo?.dispose();
    solo=null;
    wantsWeapon=stow=false;
    nextDraw=0;
    snapshot=me=foe=ally=null;
    book.close();
    world()?.magic.reset();
    world()?.wild.disconnect();
    awaiting=pendingGear=seq=reloadUntil=0;receiptId=undefined;loot='';
    hud.hidden=true;
    root.classList.remove('armed');
  }
  async function spar(){
    if(loading||client.room||life.shared||!world())return;
    if(!inventory().weapon){
      notice('进入竞技场前，请先在背包装备武器');
      return $('pack-open').click();
    }
    loading=true;
    try {
      world().battle.loadWeapons();
      const {sparring}=await import('./sparring.js');
      if(!world()||client.room||life.shared||life.rest||life.pending||root.inert||document.querySelector('dialog[open]'))return;
      const {motion}=world(),b=motion.body;
      if(!training){
        if(!b.grounded||motion.transitioning||motion.crossing||b.mount||active)return;
        previous={body:{...b},drawn:!!me?.drawn||wantsWeapon,solo,snapshot};
        solo=null;
      }
      reset();
      stopInput();
      move('field',true);
      training=sparring(world(),handle,notice);
      training.start();
    }catch(error){
      console.error(error);
      leaveTraining();
      notice('竞技场未能加载，请重试');
    }finally{loading=false;}
  }
  function leaveTraining(){
    if(!previous)return;
    training=null;
    reset();
    if(world()){
      move(previous.body.mode,true,previous.body.place);
      const {body,eye}=world().motion;
      Object.assign(body,previous.body);
      Object.assign(eye,body);
      wantsWeapon=previous.drawn;
      if(previous.solo){
        solo=previous.solo;
        handle({...previous.snapshot,event:undefined});
      }
    }
    previous=null;
  }
  function handle(e) {
    if(training&&e.type!=='combat')return;
    if(e.type==='room' && !client.connected)return reset();
    if(e.type==='welcome'){
      reset();
      syncGear=!e.resumed;
      return;
    }
    if(e.type==='peer-name'||e.type==='peer-present'||e.type==='peer-joined'){name=e.name;return;}
    if(e.type==='wild')return world()?.wild.sync(e);
    if(e.type!=='combat'||!world())return;
    const {motion,battle}=world(),b=motion.body,was=active,prev=me,previous=snapshot;
    received=performance.now();
    snapshot=e;
    me=e.fighters.find(p=>p.id===(training?.id??solo?.id??client.id));
    if(!me)return reset();
    setCaps(b,me.caps);
    if(!training&&prev?.learn&&me.learn?.xp>prev.learn.xp){
      const job=career(me.learn),extra=pointBudget(me.learn)-pointBudget(prev.learn);
      if(job.level>level(prev.learn)){
        const caps=me.caps,before=prev.caps;
        const gains=caps&&before?'　生命 +'+(caps.health-before.health)+' · 魔力 +'+(caps.mana-before.mana)+' · 精力 +'+(caps.stamina-before.stamina):'';
        notice('晋升'+job.tier+' · '+(job.side?job.title:'可在典籍「成长」选择职业')+gains);
      } else if(extra)notice('获得 '+extra+' 属性点 · 在「成长」分配');
    }
    const priorFree=ally?.free;
    ally=e.fighters.find(p=>p!==me);
    if(ally?.free&&!priorFree&&!me.drawn)notice('旅伴已开启自由对战，你可能受到伤害');
    const dist=t=>Math.hypot(t.pose.x-me.pose.x,t.pose.z-me.pose.z);
    foe=hunting()&&e.members.includes(me.id)?
      e.targets.filter(t=>t.health).sort((a,b)=>dist(a)-dist(b))[0]||e.targets[0]:ally;
    if(receiptId!==e.match){receiptId=e.match;loot='';}
    for(const r of me.receipts||[]) {
      const result=world().adventure.hunts.grant(me.id,r);
      if(result&&r.match===e.match)loot=result;
    }
    if(!training)world().wild.connect(e,!!solo);
    seq=Math.max(seq,me.seq);
    if(me.seq>=awaiting)awaiting=0;
    if(me.seq>=pendingGear)pendingGear=0;
    if(!training&&!solo)inventory().honors.record(e,me.id);
    if(!training&&syncGear && e.phase==='peace' && inventory().weapon!==me.weapon) {
      syncGear=false;
      send('equip',{weapon:inventory().weapon,stowed:true});
    } else if(!training) {
      syncGear=false;
      inventory().equip(me.weapon);
    }
    const hit=e.event,withdrew=hit?.kind==='withdraw'&&hit.id===me.id;
    active=e.members.includes(me.id)&&['countdown','fight','result'].includes(e.phase);
    if(active!==was) {
      confirmUntil=0;
      callUntil=0;
      locked=active&&!training&&!me.direct&&me.weapon!=='rifle'&&!(touch&&innerWidth>innerHeight)&&!b.aiming;
      if(active&&!me.direct)wantsWeapon=stow=false;
      if(!withdrew&&!me.direct&&!prev?.direct&&!hunting()&&previous?.mode!=='hunt')motion.clear();
      if(!training&&inventory().zoom)inventory().use('glass');
      if(!active)refill(b);
    }
    world().magic.sync(e,me.id);
    if(me.warp&&prev?.warp!==me.warp&&me.pose&&b.mode==='field')motion.restore(me.pose,true);
    b.combatRevision=me.revision;
    b.combat=active;
    if(b.mount && (active||me.drawn||e.phase==='invite'))motion.mount(null);
    if(active && me.pose && (!was&&!me.direct&&!hunting() || prev?.revision!==me.revision || e.paused))motion.restore(me.pose,true);
    if(hit?.kind==='withdraw') {
      if(withdrew){
        release();
        awaiting=0;
        call='已撤离';
        callUntil=received+1250;
      }
    } else if(hit?.kind==='spell'||hit?.kind==='training') {
      if(hit.id===me.id&&hit.travelHeal&&e.phase==='peace')b.health=Math.min(b.caps.health,b.health+hit.travelHeal);
      if(hit.id===me.id&&hit.note){call=hit.note;callUntil=received+1350;}
    } else if(hit && active) {
      const self=hit.id===me.id;
      if(self&&hit.damage)hurtUntil=received+280;
      if(!self&&hit.owner===me.id&&hit.damage){
        hitUntil=received+210;input.pulse(18);
        if(me.weapon==='rifle')audio.effect('combat',{kind:'confirmed',self:true});
      }
      const who=self?'受击  ':hunting()&&!hit.beast?'旅伴受击  ':'命中  ';
      call=hit.kind==='miss'?'闪避':hit.kind==='guard'?'格挡  −'+hit.damage:who+'−'+hit.damage;
      if(hit.reaction)call=(hit.reaction.owners.length>1?'合击 · ':'')+hit.reaction.name+'  −'+hit.damage;
      callUntil=received+(hit.reaction?1200:550);
      if(hit.beast)world().wild.impact(hit);
      else {
        battle.impact(hit,self);
        audio.effect('combat',{kind:hit.kind,self});
      }
    }
    for(const f of e.fighters) {
      const action=f.action;
      if(action&&previous?.fighters.find(other=>other.id===f.id)?.action?.serial===action.serial)continue;
      if(action&&action.start===e.at&&f.weapon==='rifle'&&['attack','heavy','tech','reload'].includes(action.kind)){
        if(action.kind==='reload')audio.effect('combat',{kind:'reload',self:f===me});
        else if(f===me&&action.kind==='attack'&&localShot&&f.seq===localShot)localShot=0;
        else pendingShots.set(f.id,action.serial);
      }else if(action && action.start===e.at && ['attack','heavy','tech'].includes(action.kind))
        audio.effect('combat',{kind:f.weapon==='bow'?'arrow':action.kind==='attack'?'swing':action.kind,
          delay:(action.windup||0)/1000,self:f===me});
    }
    update();
  }
  function command(action) {
    if(!world()||life.rest||life.pending||root.inert)return;
    if(action==='mode'&&show&&me.weapon==='rifle'){
      release();
      fireMode=(fireMode+1)%fireModes.length;
      return;
    }
    if(action==='swap'&&show){
      const key=me.weapon!=='rifle'?'rifle':previousWeapon==='rifle'?'sword':previousWeapon;
      const message=equip(key);
      if(me.weapon!==key&&!pendingGear)notice(message);
      return;
    }
    if(action==='reload'){
      if(!mouseReady()||!battleReady()||pendingGear||!me?.health||me.weapon!=='rifle'||actions.hidden)return;
      // Keep a reload tap made during the last shot's round trip. The relay
      // still decides when recovery ends and whether to accept the reload.
      if(awaiting||me.action?.kind==='attack'){
        reloadUntil=performance.now()+420;
        return;
      }
      if(me.ammo>=magazine||me.action||me.ready>snapshot.at)return;
      if(press?.burst)release();
      reloadUntil=0;
      input.command('lower');
      reloading=seq+1;
      return send('reload');
    }
    if(action==='leave'&&training)return leaveTraining();
    if(action==='again'&&training)return spar();
    if(action==='arena'&&solo&&!active)return spar();
    if(action==='pack'&&!training)return $('pack-open').click();
    if(action==='draw')return setDrawn(!(wantsWeapon||me?.drawn&&!stow));
    if(!walking(world().motion))return;
    if(action==='perspective'){
      first=!first;
      save('combatView',first?'first':'third');
      return;
    }
    if(action==='growth'){
      if(world().motion.onFoot&&!world().motion.body.mount)book.openGrowth();
      return;
    }
    if(action==='door') {
      const id=closedDoor();
      if(id)life.command(id in doors?'switch':'entrance',id,true);
      return;
    }
    if(action==='free') {
      if(!client.connected)return online.open();
      if(!me?.weapon)return notice('请先从快捷栏选择武器');
      if(!me||$('duel-free').disabled||$('free-row').hidden)return;
      return send('free',{enabled:!me.free});
    }
    if(action==='hunt') {
      if(near&&!$('duel-hunt').disabled)send('hunt',{target:near.id});
      return;
    }
    if(action==='lock'){
      if(active)locked=!locked;
      else if(!$('duel-lock').hidden&&choices.length>1){
        // Sample each species before the rest of a flock. Freeze the order
        // between presses so moving animals cannot keep stealing the cursor.
        const ids=new Set(choices.map(f=>f.id));
        cycle=cycle.filter(id=>ids.has(id));
        if(!cycle.length){
          const seen=new Set([near.species]),others=[];
          for(const f of choices)if(f!==near){
            (seen.has(f.species)?others:cycle).push(f.id);
            seen.add(f.species);
          }
          cycle.push(...others,near.id);
        }
        selected=cycle.shift();
        update();
      }
      return;
    }
    if(action==='invite') {
      if(!client.connected || !foe || !online.paired)return online.open();
      if($('duel-invite').disabled)return;
      if(!foe.weapon)return notice('请旅伴先在背包装备武器');
      return send('invite',{target:foe.id});
    }
    if(action==='accept'&&$('duel-accept').disabled)return;
    if(action==='yield' && performance.now()>confirmUntil) {
      confirmUntil=performance.now()+2100;
      return;
    }
    if(action in buttons) {
      const mine=me;
      if(!mine?.weapon||!show||$('duel-'+action).disabled||actions.hidden)return;
      const ability=skill(weaponFor(mine.weapon),action);
      if(mine.weapon==='rifle'&&ability.damage&&!mine.ammo)return command('reload');
      if(mine.stamina<ability.cost || mine.mana<(ability.mana||0)) {
        call=mine.stamina<ability.cost?'精力不足':'魔力不足';
        callUntil=performance.now()+550;
        return;
      }
    }
    send(action);
  }
  hud.onclick=e=>{
    const button=e.target.closest('button');
    if(!button?.dataset.command)return;
    // Touch actions already ran on pointerdown. Keep keyboard and mouse clicks.
    if(actions.contains(button)&&(e.pointerType==='touch'||e.pointerType==='pen'||e.sourceCapabilities?.firesTouchEvents))return;
    if(bowAttack(button.dataset.command)){
      // Pointer attacks already fired on release. Keyboard activation of
      // a focused button is an instantaneous draw and release.
      if(!e.detail&&!press){hold('click',button);release(null,true);}
      return;
    }
    if(!actions.contains(button))release();
    command(button.dataset.command);
    button.blur();
  };
  function key(e) {
    if(!world()||!walking(world().motion))return false;
    if(show&&e.code==='KeyR'&&me.weapon==='rifle'&&!e.shiftKey){
      e.preventDefault();
      if(!e.repeat)input.command('reload');
      return true;
    }
    if(show&&!touch&&(e.code==='KeyL'||me.weapon==='rifle'&&['KeyB','KeyF'].includes(e.code))){
      e.preventDefault();
      if(!e.repeat){
        if(e.code==='KeyF')hold(e.code);
        else command(e.code==='KeyB'?'mode':'swap');
      }
      return true;
    }
    if(show&&e.code==='Space')return false;
    if((captured()||press?.nock)&&e.code==='Escape'){stopInput();return true;}
    if(training&&e.code==='Escape'&&!captured()){leaveTraining();return true;}
    if(training&&snapshot.phase==='result'&&e.code==='Enter'){spar();return true;}
    if(show&&book.key(e))return true;
    if(!show&&e.code==='KeyU'&&world().motion.onFoot){
      e.preventDefault();
      if(!e.repeat)command('growth');
      return true;
    }
    if(show&&(e.code==='KeyP'||e.code==='KeyE'&&!$('duel-door').hidden)) {
      e.preventDefault();
      if(!training&&!e.repeat)command(e.code==='KeyP'?'free':'door');
      return true;
    }
    const action=hotkeys[e.code];
    if(e.code==='KeyV'||show&&action) {
      e.preventDefault();
      if(!e.repeat){
        if(bowAttack(action))hold(e.code,$('duel-'+action));
        else input.command(action);
      }
      return true;
    }
    if(training&&!['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code))return true;
    return (active||show&&world().motion.body.mode==='walk')&&['KeyE','Space','Escape'].includes(e.code);
  }
  function feedback(){
    input.shot();
    burstUntil=performance.now()+90;
    audio.effect('combat',{kind:'rifle',self:true});
  }
  function update() {
    const {motion,battle,wild}=world(),b=motion.body;
    if(awaiting&&performance.now()>=ackDeadline) {
      awaiting=0;
      release();
    }
    const mine=me,phase=snapshot?.phase??'peace',now=clock(),waiting=phase==='invite';
    const frozen=!!snapshot&&(!connected()||snapshot.paused);
    // Run the feedback once at muzzle flash time. An interrupted heavy
    // round never kicks or sounds, even when the windup spans many packets.
    if(pendingShots.size&&!frozen)for(const [id,serial] of pendingShots){
      const action=snapshot.fighters.find(f=>f.id===id)?.action;
      if(action?.serial===serial){
        if(now<action.start+action.windup)continue;
        if(id===mine.id&&show&&!document.hidden)feedback();
        else if(!document.hidden)audio.effect('combat',{kind:'rifle',self:false});
      }
      pendingShots.delete(id);
    }
    b.immobilized=active && (frozen || phase!=='fight'&&!(hunting()&&me.health) || now<me.rootUntil || ['hit','dodge','down','revive'].includes(me.action?.kind));
    if(active) {
      Object.assign(b,{health:me.health,stamina:me.stamina,exhausted:me.exhausted,mana:me.mana});
      aim();
    } else b.mana=b.caps.mana;
    const cabin=b.mode==='walk',field=b.mode==='field'&&!b.dropping&&!life.rest;
    const combatSpace=!root.inert&&(field||cabin&&!life.rest&&!motion.transitioning);
    if((field||cabin)&&mine?.weapon)battle.loadWeapons();
    show=combatSpace && (active||waiting||!!mine?.drawn&&!stow);
    b.armed=show;
    b.busyRifle=!touch&&show&&mine.weapon==='rifle'&&!!(press||awaiting||mine.action);
    if(show&&mine.weapon!==lastWeapon){
      if(lastWeapon)previousWeapon=lastWeapon;
      lastWeapon=mine.weapon;
      if(!touch&&lastWeapon==='rifle')locked=false;
    }
    b.firstPerson=show&&(first||b.aiming)&&(phase!=='result'||!!me.direct);
    if(captured()&&!mouseReady()&&!(continuing()&&show&&!root.inert&&!document.hidden&&!document.querySelector('dialog[open]')))stopInput();
    const hunt=hunting(),fighting=hunt&&active;
    const position=positionOf(motion);
    choices=[];
    if(show&&field&&(!active||hunt)&&!waiting){
      const targets=hunt?snapshot.targets:null;
      const soldiers=client.connected&&world().war?.candidates(position);
      choices=wild.candidates(position,targets);
      if(soldiers)choices.unshift(...soldiers);
    }
    near=choices.find(f=>f.id===selected);
    if(!near){
      selected=null;cycle=[];
      near=hunt&&choices.find(f=>snapshot.targets.some(t=>t.id===f.id&&t.health))||
        choices.length&&mine.weapon&&aimed(skill(weaponFor(mine.weapon),'attack'))||choices[0];
    }
    const showHunt=!!near&&!active && (!snapshot||phase==='peace'||hunt&&phase==='fight');
    const nock=press?.nock;
    battle.frame={mine:nock!==mine?.nock?{...mine,nock}:mine,foe:ally,target:foe,preview:showHunt?near:null,crown:inventory().crown,now,
      at:snapshot?.at,first,result:phase==='result'&&!me.direct,opponent:training?.opponent,
      field:combatSpace&&(!stow||active||waiting),cabin,fixtures:life.cabin.fixtures,active,locked,mode:snapshot?.mode,center:snapshot?.center,shots:snapshot?.shots||[]};
    root.classList.toggle('armed',show);
    if(hud.hidden===show)hud.hidden=!show;
    world().magic.time(now);
    book.update(show&&field&&!waiting&&phase!=='result',me,snapshot,now,!frozen&&!pendingGear&&battle.weaponsReady&&(phase==='peace'||(active||hunt)&&phase==='fight'),foe);
    if(!show)return release();
    const weapon=weaponFor(mine.weapon),a=mine.action,bow=weapon?.key==='bow';
    if(weapon&&weaponLabel!==weapon){
      weaponLabel=weapon;
      $('duel-heavy').querySelector('kbd').textContent=weapon.key==='rifle'?'Shift + R':buttons.heavy[0];
      attack.querySelector('.hold-hint').textContent=bow?'松开发射':'长按连击';
      for(const [id,value] of [['attack',weapon.light],['heavy',weapon.heavy],['tech',weapon.tech]]){
        const el=$('duel-'+id);
        el.querySelector('span').textContent=value;
        el.title=bowAttack(id)?value+' · 按住瞄准，松开发射':buttons[id][1]+' · '+value+(id==='tech'?' · '+weapon.effect:'');
        el.setAttribute('aria-label',el.title);
      }
      label('duel-skill',weapon.tech+' · '+weapon.effect);
    }
    label('duel-perspective',first?'第一人称':'第三人称');
    hide('duel-again',!training||phase!=='result');
    hide('duel-leave',!training);
    hide('duel-perspective',phase==='result');
    hide('duel-skill',!weapon||waiting||phase==='result');
    const rifle=mine.weapon==='rifle';
    hide('cartridge',!rifle||waiting||phase==='result');
    if(rifle&&!ammo.hidden){
      const loading=a?.kind==='reload',mobile=root.classList.contains('fps');
      const readout=loading?'换弹 '+(Math.max(0,a.end-now)/1000).toFixed(1)+' s':
        mine.ammo+' / '+magazine+(mobile?(mine.ammo?'':' · 空匣'):' · 换弹');
      if(ammo.firstChild.textContent!==readout)ammo.firstChild.textContent=readout;
      const fill=loading?Math.min(1,Math.max(0,(now-a.start)/(a.end-a.start))):mine.ammo/magazine;
      const spent=+(100-100*fill).toFixed(1)+'%';
      if(ammo.lastChild.style.getPropertyValue('--spent')!==spent)ammo.lastChild.style.setProperty('--spent',spent);
      ammo.classList.toggle('loading',loading);
      ammo.classList.toggle('empty',!loading&&mine.ammo<=3);
    }
    label('duel-hint',phase==='result'||waiting?'':rifle?'左键连射 · 右键开镜 · 滚轮调倍 · R 换弹':bow?'长按左键拉弓　·　右键强射　·　松开发射':captured()?'Esc 释放鼠标　·　Tab 切换视角':
      '点击画面控制视角　·　左键轻击　右键重击');
    hide('duel-reticle',(!first&&!bow&&!rifle&&!b.aiming)||waiting||phase==='result');
    reticle.classList.toggle('scoped',!!b.aiming);
    reticle.classList.toggle('burst',rifle&&performance.now()<burstUntil);
    reticle.classList.toggle('confirmed',performance.now()<hitUntil);
    if(!touch)hud.classList.toggle('wounded',performance.now()<hurtUntil);
    const tension=nock?bowCharge(nock.kind,now-nock.start):0;
    const charging=a?.windup&&now<a.start+a.windup&&a.kind!=='attack';
    reticle.classList.toggle('charging',!!(nock||charging));
    reticle.classList.toggle('full',tension===1);
    if(nock||charging)charge.style.strokeDashoffset=1-(nock?tension:(now-a.start)/a.windup);
    const area=zone({...positionOf(motion),mode:b.mode,grounded:b.grounded}),rule=modes[snapshot?.mode||area];
    const invitee=waiting && snapshot.members[0]!==me.id;
    const secs=Math.ceil(((snapshot?.until||0)-now)/1000);
    const dist=foe?.pose?Math.hypot(foe.pose.x-position.x,foe.pose.z-position.z):0;
    const subject=fighting?foe:near;
    const def=subject?.military?{name:subject.label,rank:'敌对军团'}:creature(subject?.species);
    const inviteOnline=client.connected&&online.paired;
    const waitWeapon=!battle.weaponsReady&&(!!mine?.weapon||invitee);
    const waitCreature=showHunt&&!near.military&&!wild.modelReady(near.species);
    disable('duel-hunt',waitWeapon||waitCreature);
    disable('duel-invite',inviteOnline&&waitWeapon);
    disable('duel-accept',invitee&&waitWeapon);
    const free=freeFight(),practice=(phase==='peace'||hunt&&!active&&phase==='fight')&&!!mine.drawn;
    hide('free-row',phase!=='peace'&&!(free&&phase==='fight'));
    hide('duel-free',$('free-row').hidden||!!solo);
    const packRow=active?$('duel-options'):$('free-row'),packButton=$('duel-pack');
    if(packButton.parentElement!==packRow)packRow.append(packButton);
    hide('duel-pack',!!training||!(phase==='peace'||active&&phase==='fight'));
    hide('duel-arena',!solo||phase!=='peace');
    disable('duel-free',me?.free?!client.connected:waitWeapon);
    const enabled=String(!!me?.free);
    if($('duel-free').getAttribute('aria-pressed')!==enabled)$('duel-free').setAttribute('aria-pressed',enabled);
    label('duel-free',me?.free?'关闭伤害':'自由对战');
    label('free-status',!mine.weapon?'请选择武器':me?.free?(ally?.free?'双方可造成伤害':'你的攻击有伤害'):
      ally?.free?'你可受伤 · 反击无伤害':showHunt?'瞄准生物直接攻击':solo?(field?'野外可直接攻击生物':'车内可自由出招'):'不会伤害旅伴');
    hide('duel-door',!((phase==='peace'||(free||hunt)&&phase==='fight')&&closedDoor()));
    const techKey=$('duel-tech').firstElementChild,keyName=$('duel-door').hidden?'E':'中键';
    if(touch&&techKey.textContent!==keyName)techKey.textContent=keyName;
    const loading=waitWeapon?'正在加载武器模型…':waitCreature?'正在加载生物模型…':'';
    const showLoading=!!loading&&(!active||!!training)&&(invitee||!waiting);
    hide('duel-loading',!showLoading);
    label('duel-loading',showLoading?loading:'');
    hide('duel-hunt',!showHunt);
    if(showHunt)label('duel-hunt',near.military?'迎击':def.npc?'交战':def.animal?(hunt?'加入狩猎':'狩猎'):hunt?'加入讨伐':'讨伐');
    hide('duel-rescue',!(fighting&&phase==='fight'&&me.health&&ally?.health===0));
    hide('hunt-status',!fighting);
    hud.classList.toggle('boss',!!(fighting&&def?.rank.includes('首领')));
    if(fighting) {
      const partner=ally&&snapshot.members.includes(ally.id);
      const warning=snapshot.targets.find(t=>t.warning)?.warning;
      const cue=phase==='result'?snapshot.reason:!me.health?'倒地 · 等待救援':now<me.rootUntil?'缠根 · 无法移动':
        warning?'⚠ '+warning.name+' '+Math.max(0,(warning.due-now)/1000).toFixed(1)+' s':
        foe.state==='block'?'盾防 · 绕后攻击':foe.target===me.id?'正向你进攻':
        def.animal?(foe.state==='flee'?'正在逃跑':def.hover?'空中目标 · 推荐弓箭':'狩猎'):def.rank;
      const remaining=snapshot.targets.filter(t=>t.health).length;
      label('hunt-status',(me.wanted>now?'卫兵追捕 '+Math.ceil((me.wanted-now)/1000)+'s　':'')+(remaining>1?'余 '+remaining+'　':'')+cue+
        (partner?'　·　旅伴 '+(ally.health||'倒地'):solo?'':'　·　等待旅伴'));
    }
    label('duel-title',training?'竞技场 · '+training.title:fighting?def.name+(foe.phase===2?' · 狂怒':''):showHunt?def.name+(def.animal||def.npc?'':' · 危 '+near.danger):active?name+' · '+rule.label:waiting?(invitee?name+' 邀你比武':'等待应战'):(me?.free?'自由对战':solo?'探索':rule?.label||'旅行')+' · '+(weapon?.short||'未装备'));
    label('duel-distance',free||fighting?dist.toFixed(1)+' m':active?dist.toFixed(1)+' m  ·  '+Math.max(0,secs)+' s':showHunt?Math.round(Math.hypot(near.pose.x-position.x,near.pose.z-position.z))+' m':waiting?Math.max(0,secs)+' s':rule?'相距 '+rule.invite+' 米内':cabin?'车厢':'和平');
    hide('duel-enemy',!active&&!showHunt);
    if(active||showHunt) {
      const target=active?foe:near;
      $('duel-enemy').firstElementChild.style.width=(100*target.health/(target.max||target.caps?.health||baseCaps.health))+'%';
      const number=$('duel-enemy').lastElementChild;
      if(number.textContent!==String(target.health))number.textContent=target.health;
    }
    hide('duel-accept',!invitee);
    hide('duel-decline',!waiting);
    label('duel-decline',invitee?'谢绝':'取消');
    hide('duel-draw',waiting||active);
    hide('duel-invite',waiting||active||!rule||hunt);
    label('duel-invite',!client.connected||!online.paired?'联机比武':area==='arena'?'邀请竞技':'邀请决斗');
    hide('duel-lock',active?phase==='result':!showHunt||choices.length<2);
    hide('duel-yield',!!training||free||!active||phase==='result');
    label('duel-lock',active?(locked?'已锁定':'锁定'):'切换目标');
    label('duel-yield',(performance.now()<confirmUntil?'确认':'')+(hunt?'撤离':'认输'));
    const joining=hunt&&!active&&phase==='fight'&&showHunt;
    const inactive=(!active&&!practice&&!joining)||phase==='result'||!mine.weapon;
    if(actions.hidden!==inactive)actions.hidden=inactive;
    if(active||practice||joining)for(const id of actionKeys) {
      const el=$('duel-'+id),cool=Math.max(mine.ready||0,mine.cd[id]||0,id==='dodge'?mine.rootUntil||0:0)-now;
      // Client interpolation only paints the countdown. Wait for the
      // authoritative recovery frame before accepting another action.
      const disabled=frozen||waitWeapon||!!pendingGear||!!awaiting||(!practice&&phase!=='fight')||!!mine.action||mine.ready>snapshot?.at||cool>0;
      if(el.disabled!==disabled)el.disabled=disabled;
      const timer=cool>0?(cool/1000).toFixed(1):'';
      if(el.lastElementChild.textContent!==timer)el.lastElementChild.textContent=timer;
    }
    if(reloadUntil){
      if(!rifle||performance.now()>reloadUntil||frozen||pendingGear||inactive||a&&a.kind!=='attack')reloadUntil=0;
      else if(!awaiting&&!a&&mine.ready<=snapshot.at){
        reloadUntil=0;
        command('reload');
      }
    }
    repeatAttack();
    const victory=snapshot?.winner===mine.id && !!mine.id;
    const channel=spellFor(me?.action?.spell);
    label('duel-call',frozen?'连接中断 · 对局暂停':phase==='countdown'?String(Math.max(1,secs)):
      training&&phase==='result'?(snapshot.winner?(victory?'胜利':'落败'):'平局')+' · '+snapshot.reason:
      phase==='result'&&free?(victory?'击倒旅伴':'倒地')+' · 即将恢复和平':
      phase==='result'&&hunt?(active?snapshot.reason+(loot?'\n'+loot:''):''):phase==='result'?(snapshot.winner?(victory?'胜利':'落败'):'平局')+' · '+snapshot.reason+'　'+me.score+' ∶ '+foe.score+(victory?'\n'+inventory().honors.title:''):
      performance.now()<callUntil?call:charging?(channel?'凝聚 · '+channel.name:a.kind==='tech'?weapon.tech:weapon.heavy):'');
  }
  return {handle,key,keyUp,update,equip,setDrawn,command,look,stopInput,spar,leaveTraining,touch,friction,
    unlock(){locked=false;},trigger:id=>hold(id,id==='strongBow'?$('duel-heavy'):attack),endTrigger:fire=>release(null,fire),
    get fighter(){return me;},get ally(){return training?null:ally;},get target(){return active?foe:near;},
    get aimReady(){return aimReady();},
    get canAim(){return aimReady()&&me.action?.kind!=='reload'&&(!awaiting||awaiting!==reloading);},
    get firing(){return !!press;},
    get fireMode(){return fireModes[fireMode];},
    get reloadRemaining(){return me?.action?.kind==='reload'?Math.max(0,me.action.end-clock()):0;},
    step,get training(){return !!training;},get visible(){return show;},
    get active(){return active;},get state(){return snapshot;},
    get selected(){return active||snapshot?.phase==='invite'||wantsWeapon||!!me?.drawn&&!stow;},
    get armed(){return active||snapshot?.phase==='invite'||!!me?.drawn||!!pendingGear;},
    get practice(){return show&&!active&&me?.drawn&&snapshot?.phase==='peace'?me:null;}
  };
}
