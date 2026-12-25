import './hud.css';
import {createSpellBook} from '../magic/book.js';
import {spellFor} from '../magic/spells.js';
import {creature} from '../ecology/registry.js';
import {weapons,weaponFor,skill} from './armory.js';
import {zone,modes} from './zones.js';
import {itemArt} from '../adventure/pack-art.js';
import {doors,inRange} from '../cabin.js';

const $=id=>document.getElementById(id);
const buttons={attack:['F','攻击'],heavy:['R','蓄力'],block:['Q','格挡'],dodge:['X','闪避']};
const hotkeys={KeyF:'attack',KeyR:'heavy',KeyQ:'block',KeyX:'dodge',KeyT:'lock',KeyV:'draw'};
const label=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
const button=(id,name)=>'<button type="button" id="duel-'+id+'" data-command="'+id+'">'+name+'</button>';

export function createCombatClient({world,client,life,notice,online,audio}) {
  const root=$('train'),hud=$('combat');
  hud.innerHTML=`
    <section id="duel-header" class="glass">
      <div><strong id="duel-title"></strong><span id="duel-distance"></span></div>
      <div id="duel-enemy"><i></i><b></b></div>
      <div id="hunt-status" hidden></div>
      <div id="duel-loading" role="status" hidden></div>
      <div id="free-row">
        <button id="duel-free" data-command="free" aria-pressed="false" title="自由对战 (P)">自由对战</button>
        <span id="free-status" role="status"></span>
      </div>
      <button id="duel-door" data-command="door" hidden>开门<kbd>E</kbd></button>
      <div id="duel-options">${button('hunt','讨伐')}${button('rescue','救援')}${button('invite','邀请决斗')}${button('accept','应战')}${button('decline','谢绝')}${button('lock','锁定')}${button('yield','认输')}${button('draw','收起<kbd>V</kbd>')}</div>
    </section>
    <div id="duel-call" role="status"></div>
    <div id="duel-belt" class="glass">${weapons.map((w,i)=>`<button data-weapon="${w.key}" aria-label="${w.name}" title="${w.name}">${itemArt(w.key).replaceAll('url(#brass)','#e9ba6c').replaceAll('url(#jade)','#258b8a').replaceAll('url(#oxblood)','#93334d')}<kbd>${i+1}</kbd></button>`).join('')}</div>
    <div id="duel-actions">${Object.entries(buttons).map(([id,[key,text]])=>button(id,`<kbd>${key}</kbd>${text}${id==='attack'?'<span class="hold-hint">长按连击</span>':''}<small></small>`)).join('')}</div>`;
  const book=createSpellBook({world,send,notice,online,client,hud});
  let snapshot=null,me=null,foe=null,name='旅伴',received=0,seq=0,locked=false,active=false;
  let pendingGear=0,ally,near,loot='',receiptId;
  const hunting=()=>snapshot?.mode==='hunt';
  const freeFight=()=>snapshot?.mode==='free';
  const walking=motion=>motion.onFoot||motion.body.mode==='walk'&&motion.body.grounded&&!motion.transitioning;
  const positionOf=motion=>motion.body.mode==='walk'?motion.body:motion.location();
  function closedDoor() {
    const {motion,rooms}=world();
    if(motion.body.mode==='walk')return Object.keys(doors).find(id=>!life.cabin.fixtures[id]&&inRange(motion.body,id));
    const pos=motion.location();
    if(rooms.action(pos)==='openRoom')return rooms.room?.key;
  }
  let syncGear=false,offline=null,offlineAt=0,call='',callUntil=0,localSerial=0,show=false,confirmUntil=0;
  const actions=$('duel-actions'),attack=$('duel-attack');
  let press=null,awaiting=0,ackDeadline=0;
  function release(e) {
    if(!press || (e?.pointerId!=null&&e.pointerId!==press.id))return;
    const {id,button}=press;
    press=null;
    button.classList.remove('pressed');
    if(actions.hasPointerCapture(id))actions.releasePointerCapture(id);
  }
  // The button itself becomes disabled on cooldown. Keep capture on its
  // parent so the same finger can release it while the joystick stays active.
  actions.onpointerdown=e=>{
    if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
    const button=e.target.closest('button');
    if(!button||button.disabled&&button!==attack)return;
    e.preventDefault();
    if(button!==attack) {
      release();
      return command(button.dataset.command);
    }
    if(press||!me||actions.hidden||!battleReady())return;
    actions.setPointerCapture(e.pointerId);
    button.classList.add('pressed');
    press={id:e.pointerId,button,weapon:me.weapon,free:me.free,match:snapshot.match,
      start:performance.now()};
    if(!button.disabled)command('attack');
  };
  actions.onpointermove=e=>{
    if(e.pointerId!==press?.id)return;
    const r=attack.getBoundingClientRect();
    if(Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)>r.width*.85)release(e);
  };
  actions.onpointerup=actions.onpointercancel=actions.onlostpointercapture=release;
  actions.oncontextmenu=e=>e.preventDefault();
  window.addEventListener('blur',release);
  window.addEventListener('pagehide',release);
  document.addEventListener('visibilitychange',release);
  function battleReady() {
    return client.connected&&!snapshot.paused&&world().battle.weaponsReady&&
      (snapshot.phase==='fight'||snapshot.phase==='peace');
  }
  function repeatAttack() {
    if(!press)return;
    if(!client.connected||snapshot.paused||actions.hidden||pendingGear||life.pending||
      !me?.health||me.weapon!==press.weapon||me.free!==press.free||!walking(world().motion)||
      root.inert||document.hidden)return release();
    if(snapshot.match!==press.match) {
      // The initial swing may have started free combat itself.
      if(!freeFight()||!me.free||snapshot.match!==press.match+1)return release();
      press.match=snapshot.match;
    }
    if(attack.disabled||performance.now()-press.start<320||awaiting)return;
    const ability=skill(weaponFor(me.weapon),'attack');
    if(me.stamina<ability.cost || me.mana<(ability.mana||0))return;
    command('attack');
  }
  const inventory=()=>world().adventure.inventory;
  const clock=()=>snapshot?snapshot.at+(snapshot.paused || !client.connected?0:performance.now()-received):performance.now();
  function send(action,extra={}) {
    if(!client.connected||!snapshot)return;
    aim();
    life.sendState(true);
    seq++;
    if(action in buttons) {
      awaiting=seq;
      ackDeadline=performance.now()+1800;
      for(const button of actions.children)button.disabled=true;
    }
    if(action==='equip' && active) {
      // The peer may render a swap before this socket receives its own ack.
      pendingGear=seq;
      update();
    }
    client.combat({seq,match:snapshot.match,action,...extra});
  }
  function equip(weapon) {
    if(weapon!==null&&!weaponFor(weapon))return '未收录该武器';
    if(world().motion.body.mount)world().motion.mount(null);
    if(active&&!weapon)return '对局中请使用快捷栏切换武器';
    if(client.connected) {
      if(pendingGear||!me||snapshot.paused||me.action||me.ready>snapshot.at||!['peace','fight'].includes(snapshot.phase))return '动作结束后可换装';
      send('equip',{weapon});
      return '等待房间确认';
    }
    if(active)return '正在重连';
    inventory().equip(weapon);
    if(world().motion.onFoot||offline?.drawn)preview(!!weapon);
    return weapon?'已装备「'+weaponFor(weapon).name+'」':'武器已卸下';
  }
  function preview(drawn) {
    offlineAt=performance.now();
    offline={weapon:inventory().weapon||offline?.weapon,drawn,
      action:{kind:drawn?'draw':'sheathe',start:offlineAt,end:offlineAt+490,serial:++localSerial}};
  }
  function aim() {
    if(!active||!locked||!foe?.pose)return;
    const {motion}=world(),p=positionOf(motion),b=motion.body;
    const dx=p.x-foe.pose.x,dz=p.z-foe.pose.z;
    if(Math.hypot(dx,dz)>.05)b.yaw+=Math.atan2(Math.sin(Math.atan2(dx,dz)-p.yaw),Math.cos(Math.atan2(dx,dz)-p.yaw));
    b.pitch=-.16+Math.atan2(foe.pose.y-p.y,Math.hypot(dx,dz)+3);
  }
  function reset() {
    release();
    if(world() && active)Object.assign(world().motion.body,{combat:false,immobilized:false,health:100,stamina:100,exhausted:false});
    active=show=locked=false;
    snapshot=me=foe=ally=offline=null;
    book.close();
    world()?.magic.reset();
    world()?.wild.disconnect();
    awaiting=pendingGear=seq=0;receiptId=undefined;loot='';
    hud.hidden=true;
    root.classList.remove('armed');
  }
  function handle(e) {
    if(e.type==='room' && !client.connected)return reset();
    if(e.type==='welcome'){
      reset();
      syncGear=!e.resumed;
      return;
    }
    if(e.type==='peer-name'||e.type==='peer-present'||e.type==='peer-joined'){name=e.name;return;}
    if(e.type==='wild')return world()?.wild.sync(e);
    if(e.type!=='combat'||!world())return;
    const {motion,battle}=world(),b=motion.body,was=active,prev=me;
    received=performance.now();
    snapshot=e;
    me=e.fighters.find(p=>p.id===client.id);
    if(!me)return reset();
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
    world().wild.connect(e);
    seq=Math.max(seq,me.seq);
    if(me.seq>=awaiting)awaiting=0;
    if(me.seq>=pendingGear || e.phase!=='fight')pendingGear=0;
    inventory().honors.record(e,me.id);
    if(syncGear && e.phase==='peace' && inventory().weapon!==me.weapon) {
      syncGear=false;
      send('equip',{weapon:inventory().weapon});
    } else {
      syncGear=false;
      inventory().equip(me.weapon);
    }
    active=e.members.includes(me.id)&&['countdown','fight','result'].includes(e.phase);
    if(active!==was) {
      confirmUntil=0;
      callUntil=0;
      locked=active;
      motion.clear();
      if(inventory().zoom)inventory().use('glass');
      if(!active)Object.assign(b,{health:100,stamina:100,exhausted:false});
    }
    world().magic.sync(e,me.id);
    if(me.warp&&prev?.warp!==me.warp&&me.pose&&b.mode==='field')motion.restore(me.pose,true);
    b.combatRevision=me.revision;
    b.combat=active;
    if(b.mount && (active||me.drawn||e.phase==='invite'))motion.mount(null);
    if(active && me.pose && (!was || prev?.revision!==me.revision || e.paused))motion.restore(me.pose,true);
    const hit=e.event;
    if(hit?.kind==='spell') {
      if(hit.id===me.id&&hit.travelHeal&&e.phase==='peace')b.health=Math.min(100,b.health+hit.travelHeal);
      if(hit.id===me.id&&hit.note){call=hit.note;callUntil=received+1350;}
    } else if(hit && active) {
      const self=hit.id===me.id;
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
      if(action && action.start===e.at && (action.kind==='attack'||action.kind==='heavy'))
        audio.effect('combat',{kind:'swing',self:f===me});
    }
    update();
  }
  function command(action) {
    if(!world()||!walking(world().motion)||life.rest||life.pending)return;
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
    if(action==='draw') {
      if(active||snapshot?.phase==='invite')return;
      if(!inventory().weapon)return notice('按 I 打开背包，先装备一件武器');
      if(world().motion.body.mount)world().motion.mount(null);
      if(!client.connected)return preview(!offline?.drawn);
      if(!snapshot)return notice('中继尚未启用比武，请更新联机服务');
    }
    if(action==='hunt') {
      if(!client.connected)return online.open();
      if(near&&!$('duel-hunt').disabled)send('hunt',{target:near.id});
      return;
    }
    if(action==='lock'){locked=!locked;return;}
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
      if(!me?.weapon||!show||$('duel-'+action).disabled||$('duel-actions').hidden)return;
      const ability=skill(weaponFor(me.weapon),action);
      if(me.stamina<ability.cost || me.mana<(ability.mana||0)) {
        call=me.stamina<ability.cost?'精力不足':'魔力不足';
        callUntil=performance.now()+550;
        return;
      }
    }
    send(action);
  }
  hud.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    // Touch actions already ran on pointerdown. Keep keyboard and mouse clicks.
    if(actions.contains(button)&&(e.pointerType==='touch'||e.pointerType==='pen'||e.sourceCapabilities?.firesTouchEvents))return;
    if(!actions.contains(button))release();
    if(button.dataset.weapon) {
      if(button.dataset.weapon!==inventory().weapon)equip(button.dataset.weapon);
    } else command(button.dataset.command);
    button.blur();
  };
  function key(e) {
    if(!world()||!walking(world().motion))return false;
    if(show&&book.key(e))return true;
    if(show&&(e.code==='KeyP'||e.code==='KeyE'&&!$('duel-door').hidden)) {
      e.preventDefault();
      if(!e.repeat)command(e.code==='KeyP'?'free':'door');
      return true;
    }
    const digit=+e.code.replace('Digit','');
    const action=hotkeys[e.code];
    if(e.code==='KeyV' || (show && (action||weapons[digit-1]))) {
      e.preventDefault();
      if(!e.repeat) {
        if(action)command(action);
        else if(!$('duel-belt').children[digit-1].disabled)equip(weapons[digit-1].key);
      }
      return true;
    }
    return (active||show&&world().motion.body.mode==='walk')&&['KeyE','Space','Escape'].includes(e.code);
  }
  function update() {
    const {motion,battle,wild}=world(),b=motion.body;
    if(awaiting&&performance.now()>=ackDeadline) {
      awaiting=0;
      release();
    }
    if(!['field','walk'].includes(b.mode))offline=null;
    const mine=me||offline,phase=snapshot?.phase??'peace',now=clock(),waiting=phase==='invite';
    const frozen=active && (!client.connected || snapshot.paused);
    b.immobilized=active && (frozen || phase!=='fight' || now<me.rootUntil || ['hit','dodge','down','revive'].includes(me.action?.kind));
    if(active) {
      Object.assign(b,{health:me.health,stamina:me.stamina,exhausted:me.exhausted,mana:me.mana});
      aim();
    } else b.mana=100;
    const cabin=b.mode==='walk',field=b.mode==='field'&&!b.dropping&&!life.rest;
    const combatSpace=field||cabin&&!life.rest&&!motion.transitioning;
    if((field||cabin&&client.connected)&&mine?.weapon)battle.loadWeapons();
    show=combatSpace && (active||waiting||!!mine?.drawn);
    const hunt=hunting(),fighting=hunt&&active;
    battle.frame={mine,foe:ally,target:foe,crown:inventory().crown,now,field:combatSpace,cabin,fixtures:life.cabin.fixtures,active,locked,mode:snapshot?.mode,center:snapshot?.center,shots:snapshot?.shots||[]};
    root.classList.toggle('armed',show);
    hud.hidden=!show;
    world().magic.time(now);
    book.update(show&&field&&!waiting&&phase!=='result',me,snapshot,now,!frozen&&!pendingGear&&battle.weaponsReady&&(phase==='peace'||active&&phase==='fight'),foe);
    if(!show)return release();
    const area=zone({...positionOf(motion),mode:b.mode,grounded:b.grounded}),rule=modes[snapshot?.mode||area];
    const invitee=waiting && snapshot.members[0]!==me.id;
    const secs=Math.ceil(((snapshot?.until||0)-now)/1000);
    const position=positionOf(motion);
    const dist=foe?.pose?Math.hypot(foe.pose.x-position.x,foe.pose.z-position.z):0;
    near=field&&!active&&!waiting?(world().war?.nearest(position,hunt?snapshot.targets:null)??wild.nearest(position,hunt?snapshot.targets:null)):null;
    const subject=fighting?foe:near;
    const def=subject?.military?{name:subject.label,rank:'敌对军团'}:creature(subject?.species);
    const showHunt=!!near && (!snapshot||phase==='peace'||hunt&&phase==='fight');
    const inviteOnline=client.connected&&online.paired;
    const waitWeapon=!battle.weaponsReady&&(!!mine?.weapon||invitee);
    const waitCreature=showHunt&&!near.military&&(hunt?snapshot.targets.some(t=>t.health&&!wild.modelReady(t.species)):!wild.modelReady(near.species));
    $('duel-hunt').disabled=client.connected&&(waitWeapon||waitCreature);
    $('duel-invite').disabled=inviteOnline&&waitWeapon;
    $('duel-accept').disabled=invitee&&waitWeapon;
    const free=freeFight(),practice=phase==='peace'&&client.connected&&!!me?.drawn;
    $('free-row').hidden=phase!=='peace'&&!(free&&phase==='fight');
    $('duel-free').hidden=$('free-row').hidden;
    $('duel-free').disabled=me?.free?!client.connected:waitWeapon;
    $('duel-free').setAttribute('aria-pressed',String(!!me?.free));
    label('duel-free',me?.free?'关闭伤害':'自由对战');
    label('free-status',!mine.weapon?'请选择武器':me?.free?(ally?.free?'双方可造成伤害':'你的攻击有伤害'):
      ally?.free?'你可受伤 · 反击无伤害':'你的攻击无伤害');
    $('duel-door').hidden=!((phase==='peace'||free&&phase==='fight')&&closedDoor());
    const loading=waitWeapon?'正在加载武器模型…':waitCreature?'正在加载生物模型…':'';
    const showLoading=!!loading&&!active&&(invitee||!waiting);
    $('duel-loading').hidden=!showLoading;
    label('duel-loading',showLoading?loading:'');
    $('duel-hunt').hidden=!showHunt;
    if(showHunt)label('duel-hunt',!client.connected?'建房讨伐':near.military?'迎击':hunt?'加入讨伐':'讨伐');
    $('duel-rescue').hidden=!(fighting&&phase==='fight'&&me.health&&ally?.health===0);
    $('hunt-status').hidden=!fighting;
    hud.classList.toggle('boss',!!(fighting&&def?.rank.includes('首领')));
    if(fighting) {
      const partner=ally&&snapshot.members.includes(ally.id);
      const warning=snapshot.targets.find(t=>t.warning)?.warning;
      const cue=phase==='result'?snapshot.reason:!me.health?'倒地 · 等待救援':now<me.rootUntil?'缠根 · 无法移动':
        warning?'⚠ '+warning.name+' '+Math.max(0,(warning.due-now)/1000).toFixed(1)+' s':
        foe.state==='block'?'盾防 · 绕后攻击':foe.target===me.id?'正向你进攻':def.rank;
      const remaining=snapshot.targets.filter(t=>t.health).length;
      label('hunt-status',(remaining>1?'余 '+remaining+'　':'')+cue+
        (partner?'　·　旅伴 '+(ally.health||'倒地'):'　·　等待旅伴'));
    }
    label('duel-title',fighting?def.name+(foe.phase===2?' · 狂怒':''):showHunt?def.name+' · 危 '+near.danger:active?name+' · '+rule.label:waiting?(invitee?name+' 邀你比武':'等待应战'):(me?.free?'自由对战':rule?.label||'旅行')+' · '+(weaponFor(mine.weapon)?.short||'未装备'));
    label('duel-distance',free?dist.toFixed(1)+' m':active?dist.toFixed(1)+' m  ·  '+Math.max(0,secs)+' s':showHunt?Math.round(Math.hypot(near.pose.x-position.x,near.pose.z-position.z))+' m':waiting?Math.max(0,secs)+' s':rule?'相距 '+rule.invite+' 米内':cabin?'车厢':'和平');
    $('duel-enemy').hidden=!active;
    if(active) {
      $('duel-enemy').firstElementChild.style.width=(100*foe.health/(foe.max||100))+'%';
      $('duel-enemy').lastElementChild.textContent=foe.health;
    }
    $('duel-accept').hidden=!invitee;
    $('duel-decline').hidden=!waiting;
    label('duel-decline',invitee?'谢绝':'取消');
    $('duel-draw').hidden=waiting||active;
    $('duel-invite').hidden=waiting||active||!rule||hunt;
    label('duel-invite',!client.connected||!online.paired?'联机比武':area==='arena'?'邀请竞技':'邀请决斗');
    $('duel-lock').hidden=!active||phase==='result';
    $('duel-yield').hidden=free||$('duel-lock').hidden;
    label('duel-lock',locked?'已锁定':'锁定');
    label('duel-yield',(performance.now()<confirmUntil?'确认':'')+(hunt?'撤离':'认输'));
    $('duel-belt').hidden=waiting||phase==='result';
    for(const el of $('duel-belt').children) {
      el.setAttribute('aria-pressed',el.dataset.weapon===mine.weapon);
      el.disabled=frozen||!!pendingGear||phase==='countdown'||!!me?.action||me?.ready>snapshot?.at;
    }
    actions.hidden=(!active&&!practice)||phase==='result'||!mine.weapon;
    if(active||practice)for(const id of Object.keys(buttons)) {
      const el=$('duel-'+id),cool=Math.max(me.ready||0,me.cd[id]||0,id==='dodge'?me.rootUntil||0:0)-now;
      // Client interpolation only paints the countdown. Wait for the
      // authoritative recovery frame before accepting another action.
      el.disabled=frozen||waitWeapon||!!pendingGear||!!awaiting||(!practice&&phase!=='fight')||!!me.action||me.ready>snapshot.at||cool>0;
      const timer=cool>0?(cool/1000).toFixed(1):'';
      if(el.lastElementChild.textContent!==timer)el.lastElementChild.textContent=timer;
    }
    repeatAttack();
    const victory=snapshot?.winner===mine.id && !!mine.id;
    const channel=spellFor(me?.action?.spell);
    label('duel-call',frozen?'连接中断 · 对局暂停':phase==='countdown'?String(Math.max(1,secs)):
      phase==='result'&&free?(victory?'击倒旅伴':'倒地')+' · 即将恢复和平':
      phase==='result'&&hunt?(active?snapshot.reason+(loot?'\n'+loot:''):''):phase==='result'?(snapshot.winner?(victory?'胜利':'落败'):'平局')+' · '+snapshot.reason+'　'+me.score+' ∶ '+foe.score+(victory?'\n'+inventory().honors.title:''):
      performance.now()<callUntil?call:channel&&now<me.action.start+me.action.windup?'凝聚 · '+channel.name:'');
  }
  return {handle,key,update,equip,command,get active(){return active;},get state(){return snapshot;},
    get armed(){return active||snapshot?.phase==='invite'||!!(me||offline)?.drawn||!!pendingGear;},
    get practice(){return show&&snapshot?.phase==='peace'&&me?.drawn?me:null;}
  };
}
