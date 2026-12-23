import './hud.css';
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
      <button id="duel-door" data-command="door" hidden>开门 E</button>
      <div id="duel-options">${button('hunt','讨伐')}${button('rescue','救援')}${button('invite','邀请决斗')}${button('accept','应战')}${button('decline','谢绝')}${button('lock','锁定 T')}${button('yield','认输')}${button('draw','收起 V')}</div>
    </section>
    <div id="duel-call" role="status"></div>
    <div id="duel-belt" class="glass">${weapons.map((w,i)=>`<button data-weapon="${w.key}" aria-label="${w.name}" title="${w.name}">${itemArt(w.key).replaceAll('url(#brass)','#e9ba6c').replaceAll('url(#jade)','#258b8a').replaceAll('url(#oxblood)','#93334d')}<kbd>${i+1}</kbd></button>`).join('')}</div>
    <div id="duel-actions">${Object.entries(buttons).map(([id,[key,text]])=>button(id,`<kbd>${key}</kbd>${text}<small></small>`)).join('')}</div>`;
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
  const inventory=()=>world().adventure.inventory;
  const clock=()=>snapshot?snapshot.at+(snapshot.paused || !client.connected?0:performance.now()-received):performance.now();
  function send(action,extra={}) {
    if(!client.connected||!snapshot)return;
    aim();
    life.sendState(true);
    seq++;
    if(action==='equip' && active) {
      // The peer may render a swap before this socket receives its own ack.
      pendingGear=seq;
      update();
    }
    client.combat({seq,match:snapshot.match,action,...extra});
  }
  function equip(weapon) {
    if(weapon!==null&&!weaponFor(weapon))return '未收录该武器';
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
    if(world() && active)Object.assign(world().motion.body,{combat:false,immobilized:false,health:100,stamina:100,exhausted:false});
    active=show=locked=false;
    snapshot=me=foe=ally=offline=null;
    world()?.wild.disconnect();
    pendingGear=seq=0;receiptId=undefined;loot='';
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
    b.combatRevision=me.revision;
    b.combat=active;
    if(active && me.pose && (!was || prev?.revision!==me.revision || e.paused))motion.restore(me.pose,true);
    const hit=e.event;
    if(hit && active) {
      const self=hit.id===me.id;
      const who=self?'受击  ':hunting()&&!hit.beast?'旅伴受击  ':'命中  ';
      call=hit.kind==='miss'?'闪避':hit.kind==='guard'?'格挡  −'+hit.damage:who+'−'+hit.damage;
      callUntil=received+550;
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
    if(button.dataset.weapon) {
      if(button.dataset.weapon!==inventory().weapon)equip(button.dataset.weapon);
    } else command(button.dataset.command);
    button.blur();
  };
  function key(e) {
    if(!world()||!walking(world().motion))return false;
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
    if(!show)return;
    const area=zone({...positionOf(motion),mode:b.mode,grounded:b.grounded}),rule=modes[snapshot?.mode||area];
    const invitee=waiting && snapshot.members[0]!==me.id;
    const secs=Math.ceil(((snapshot?.until||0)-now)/1000);
    const position=positionOf(motion);
    const dist=foe?.pose?Math.hypot(foe.pose.x-position.x,foe.pose.z-position.z):0;
    near=field&&!active&&!waiting?wild.nearest(position,hunt?snapshot.targets:null):null;
    const def=creature((fighting?foe:near)?.species);
    const showHunt=!!near && (!snapshot||phase==='peace'||hunt&&phase==='fight');
    const inviteOnline=client.connected&&online.paired;
    const waitWeapon=!battle.weaponsReady&&(!!mine?.weapon||invitee);
    const waitCreature=showHunt&&(hunt?snapshot.targets.some(t=>t.health&&!wild.modelReady(t.species)):!wild.modelReady(near.species));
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
    if(showHunt)label('duel-hunt',!client.connected?'建房讨伐':hunt?'加入讨伐':'讨伐');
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
    label('duel-lock',locked?'已锁定 T':'锁定 T');
    label('duel-yield',(performance.now()<confirmUntil?'确认':'')+(hunt?'撤离':'认输'));
    $('duel-belt').hidden=waiting||phase==='result';
    for(const el of $('duel-belt').children) {
      el.setAttribute('aria-pressed',el.dataset.weapon===mine.weapon);
      el.disabled=frozen||!!pendingGear||phase==='countdown'||!!me?.action||me?.ready>snapshot?.at;
    }
    $('duel-actions').hidden=(!active&&!practice)||phase==='result'||!mine.weapon;
    if(active||practice)for(const id of Object.keys(buttons)) {
      const el=$('duel-'+id),cool=Math.max(me.ready||0,me.cd[id]||0,id==='dodge'?me.rootUntil||0:0)-now;
      // Client interpolation only paints the countdown. Wait for the
      // authoritative recovery frame before accepting another action.
      el.disabled=frozen||waitWeapon||!!pendingGear||(!practice&&phase!=='fight')||!!me.action||me.ready>snapshot.at||cool>0;
      el.lastElementChild.textContent=cool>0?(cool/1000).toFixed(1):'';
    }
    const victory=snapshot?.winner===mine.id && !!mine.id;
    label('duel-call',frozen?'连接中断 · 对局暂停':phase==='countdown'?String(Math.max(1,secs)):
      phase==='result'&&free?(victory?'击倒旅伴':'倒地')+' · 即将恢复和平':
      phase==='result'&&hunt?(active?snapshot.reason+(loot?'\n'+loot:''):''):phase==='result'?(snapshot.winner?(victory?'胜利':'落败'):'平局')+' · '+snapshot.reason+'　'+me.score+' ∶ '+foe.score+(victory?'\n'+inventory().honors.title:''):
      performance.now()<callUntil?call:'');
  }
  return {handle,key,update,equip,command,get active(){return active;},get state(){return snapshot;},
    get practice(){return show&&snapshot?.phase==='peace'&&me?.drawn?me:null;}
  };
}
