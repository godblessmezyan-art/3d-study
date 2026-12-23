import './style.css';
import {Vector3} from 'three';
import {createAirRoom} from './room.js';
import {elements} from '../magic/spells.js';
import {angle,clamp,distance,fleet,idle,jobs,nearStation,presets,vehicleModels as models} from './flight.js';
import {missions,names,canVisit,reach} from './events.js';

const $=id=>document.getElementById(id);
const label=s=>names[s.npc]||models[s.model].name;
const range=(a,b)=>Math.round(distance(a.position,b.position))+' m';
const btn=(key,title,disabled=false)=>`<button data-air="${key}" ${disabled?'disabled':''}>${title}</button>`;
const hold=(key,title)=>`<button data-hold="${key}">${title}</button>`;
const bar=(key,title)=>`<div>${title}<i><b id="air-${key}"></b></i><span id="air-${key}-value"></span></div>`;
const header=(title,note)=>`<div class="air-title"><small>苍 穹 战 争　 /　 V</small><h2>${title}</h2><p>${note}</p></div>`;
const powerNames={balanced:'均衡',engine:'引擎',weapons:'武器',shield:'护盾'};
const decks=['驾驶室','生活区','引擎室'];
const fresh=()=>({at:0,ships:[],shots:[]});

export function createAirClient({world,client,life,drive,combat,releaseInput,move,notice,canOpen,toggleSound}) {
  const train=$('train'),canvas=$('scene'),hud=document.createElement('section'),panel=document.createElement('dialog');
  hud.id='aero';panel.id='air-panel';panel.setAttribute('aria-label','苍穹战争');
  train.append(hud,panel);
  hud.hidden=true;
  hud.innerHTML=`
    <div id="air-status"><strong id="air-label"></strong><div id="air-speed"></div>
      ${bar('hull','舰体')}${bar('shield','护盾')}${bar('energy','能源')}</div>
    <nav>${btn('view','视角 C')}${btn('menu','舰务 Y')}${btn('missions','任务 M')}</nav>
    <div id="air-goal"></div><div id="air-mark"></div>
    <div id="air-message" role="status"></div>
    <div id="air-track">${btn('lock','切换锁定 T')}<span></span></div>
    <div id="air-pad">${hold('KeyW','前')}${hold('KeyA','左')}${hold('KeyS','后')}${hold('KeyD','右')}${hold('KeyQ','升')}${hold('KeyE','降')}</div>
    <div id="air-arms">${btn('element','火')}${hold('KeyF','副炮 F')}${hold('Space','主炮')}</div>
    <div id="air-action"></div><div id="air-hint"></div>`;
  panel.innerHTML=`<button id="air-close" aria-label="关闭">×</button><div id="air-menu"></div><p id="air-error" role="status"></p>`;
  const menu=$('air-menu'),keys=new Set(),look={yaw:0,pitch:0,zoom:1};
  let frame=fresh(),ship,member,target,lock='',element='fire',offline,inside=false,track=true,player='local';
  let input=idle(),previous='',lastSent=0,lastUI=0,drag,timer,page,signature='',triggers={},lastShot=0;
  const focused=()=>!!ship;
  const local=()=>!client.room&&!life.shared;
  const data={look,project,get ship(){return ship;},get target(){return target;},get member(){return member;},
    get input(){return input;},get inside(){return inside;},get track(){return track;}};
  const contacts=()=>frame.ships.filter(t=>t!==ship&&t.hull).sort((a,b)=>{
    const priority=t=>frame.duel&&!t.npc?0:t.mission&&t.hostile?1:t.mission?2:t.hostile?3:4;
    return priority(a)-priority(b)||distance(ship.position,a.position)-distance(ship.position,b.position);
  });
  const resetView=()=>{Object.assign(look,{yaw:0,pitch:0,zoom:1});track=true;};
  const reset=()=>{keys.clear();drag=null;previous='';triggers={};input=idle();};
  function tell(text) {
    if(panel.open)$('air-error').textContent=text;
    if(!ship)return notice(text);
    clearTimeout(timer);$('air-message').textContent=text;
    timer=setTimeout(()=>{$('air-message').textContent='';},3000);
  }
  function ingest(next) {
    const before=ship,role=member?.role,old=frame;
    frame=next;
    ship=next.ships.find(s=>s.crew.some(c=>c.player===player));
    member=ship?.crew.find(c=>c.player===player);
    if(world()){
      world().air.state=data;
      world().air.ingest(frame);
    }
    if(before?.id!==ship?.id||role!==member?.role) {
      reset();resetView();releaseInput();panel.close();
      train.classList.toggle('airborne',focused());hud.hidden=!ship;
      inside=['walk','engineer','observer'].includes(member?.role);
      signature='';lock='';lastUI=0;$('air-action').replaceChildren();
      if(ship)tell(label(ship)+' · '+jobs[member.role]);
      else if(before)notice('已返回苍穹列车');
    }
    if(!ship) {
      if(panel.open&&page==='hangar'&&old.ships.length!==next.ships.length)render();
      return;
    }
    if(!lock||!next.ships.some(s=>s.id===lock&&s.hull)||next.job?.state==='active'&&old.job?.state!=='active'||next.duel&&!old.duel)
      lock=contacts()[0]?.id;
    target=frame.ships.find(s=>s.id===lock);
    if(old.paused&&!next.paused)tell('连接恢复 · 战斗继续');
    if(next.invitation?.to===ship.id&&!old.invitation)tell('旅伴邀请空战 · 接受后双方才能开火');
    if(next.result&&!old.result)tell(next.result.winner?next.result.winner===ship.id?'空战胜利':'空战落败':'已恢复和平');
    if(next.job?.state==='complete'&&old.job?.state!=='complete')tell('委托完成 · '+missions[next.job.key][0]);
    if(target?.hit&&target.hit.at!==old.ships.find(s=>s.id===lock)?.hit?.at&&target.hit.at>=old.at)
      tell((target.hit.reaction||'命中 '+label(target))+'　−'+target.hit.raw);
    if(ship.hit?.at!==before?.hit?.at&&ship.hit)tell((ship.hit.reaction||'受到攻击')+'　−'+ship.hit.raw);
    if(panel.open&&page==='menu'&&(old.invitation?.to!==frame.invitation?.to||before.docked!==ship.docked))render();
  }
  function handle(event) {
    if(event.type==='air')return ingest(event.frame);
    if(event.type==='denied'&&(ship||panel.open))return tell(event.reason);
    if(event.type==='status'&&event.value!=='connected')reset();
    if(event.type==='welcome'||event.type==='room'||event.value==='replaced'){
      player=client.id||'local';offline=null;ingest(fresh());
    }
  }
  function send(action,params={}) {
    const command={action,vehicleId:ship?.id,...params};
    if(local()) {
      offline??=createAirRoom();
      if(!ship) {
        if(!canOpen())return tell('请先回到车厢');
        life.leave();drive.stop();move('walk',true);
      }
      const error=offline.intent('local',command,drive.train);
      if(error)return tell(error);
      life.me.vehicleId=offline.shipFor('local')?.id;
      if(action!=='input')ingest(offline.snapshot());
    } else if(client.connected) {
      if(!ship)life.sendState(true);
      client.air(command);
    } else tell('正在恢复房间连接');
  }
  function open(which=ship?'menu':'hangar') {
    if(!ship&&!canOpen())return notice('请先回到车厢并结束战斗或休息');
    reset();releaseInput();page=which;render();
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
  }
  function render() {
    $('air-error').textContent='';
    const buttons=items=>'<div class="air-options">'+items.join('')+'</div>';
    const mate=ship?.crew.find(c=>c!==member),pilot=member?.role==='captain',engineer=pilot||member?.role==='engineer';
    if(!ship) {
      const waiting=frame.ships.filter(t=>!t.npc&&canVisit(t)&&t.crew.length<models[t.model].capacity);
      menu.innerHTML=header('空战机库',client.connected?'同房旅伴可在此登舰 · 出航时列车悬停':'单人出航 · 双人请先按 G 加入同一房间')+
        waiting.map(s=>btn('board/'+s.id,'登上旅伴的'+label(s)+'　→')).join('')+
        '<div class="air-list">'+fleet.map((id,i)=>{
          const d=models[id];
          return btn('deploy/'+id,`<i style="--beam:${d.color}">0${i+1}</i><strong>${d.name}<small>${d.job}　·　${d.speed} m/s</small></strong><span>出航　›</span>`);
        }).join('')+'</div><p>W / S 推进与倒车　A / D 转向　Q / E 升降　拖动环顾</p>';
      return;
    }
    const near=contacts().filter(t=>canVisit(t)&&reach(ship,t));
    const opponent=frame.ships.find(s=>s!==ship&&!s.npc&&s.crew.length);
    if(page==='missions') {
      menu.innerHTML=header('天空委托',frame.region?.name+'　·　'+(frame.region?.weather||'晴')+'　·　'+(client.connected?'房间结算魔法经验':'单人演练'))+
        (frame.job?.state==='active'?btn('cancel','放弃当前委托',!pilot||frame.job.leader!==ship.id):'')+
        '<div class="air-list">'+Object.entries(missions).map(([id,[name,desc]])=>btn('mission/'+id,
          '<strong>'+name+'<small>'+desc+'</small></strong><span>接受　›</span>',!pilot||frame.job?.state==='active'||!!frame.duel)).join('')+'</div>';
      return;
    }
    const a=ship.allocation;
    const stats=Object.keys(powerNames).slice(1).map(k=>powerNames[k]+' '+a[k]+'%').join('　');
    menu.innerHTML=header(label(ship),jobs[member.role]+'　·　'+(mate?'旅伴 / '+jobs[mate.role]:'独行')+
      '　·　'+(ship.docked?'停泊中':frame.duel?'决斗中':'和平'))+
      buttons([btn('return',ship.hull?'撤回列车':'紧急撤离'),btn('sound',$('sound').getAttribute('aria-pressed')==='true'?'关闭音效':'开启音效'),
        ...(!ship.npc?[btn('scan','雷达侦察',!pilot&&member.role!=='observer')]:[]),
        ...(ship.docked?[btn('depart','解除停泊')]:[]),
        ...(pilot&&opponent?[frame.duel||frame.invitation?btn('peace','恢复和平'):btn('invite/'+opponent.id,'邀请决斗')]:[]),
        ...(frame.invitation?.to===ship.id?[btn('accept','接受决斗')]:[])])+
      (!ship.npc&&models[ship.model].capacity>1?'<h3>舰内岗位</h3>'+buttons([
        ...Object.keys(jobs).map(k=>btn('role/'+k,jobs[k],member.role===k||k==='captain'&&ship.pilot!==player||k!=='walk'&&mate?.role===k)),
        btn('handover','交接驾驶',!pilot||!mate)])+'<p>向前进入驾驶室，向后穿过生活区到达引擎室。</p>':'')+
      (!ship.npc?'<h3>能源调度</h3><p>'+stats+'</p>'+buttons(Object.entries(powerNames).map(([k,v])=>btn('power/'+k,v,!engineer)))+
        '<h3>维护</h3>'+buttons([btn('shield',ship.shieldOn?'关闭护盾':'开启护盾',!engineer),btn('repair/hull','修复舰体',!engineer),
          ...Object.entries(ship.damage).map(([k,v])=>btn('repair/'+k,powerNames[k]+' 损伤 '+Math.round(v*100)+'%',!engineer||!v))]):'')+
      '<h3>对接 / 转移</h3>'+buttons(near.flatMap(t=>[...(pilot&&!ship.docked?[btn('dock/'+t.id,'停靠 '+label(t))]:[]),
        btn('board/'+t.id,'登上 '+label(t),t.crew.length>=models[t.model].capacity)]))+
      (!near.length?'<p>减速至 2 m/s 以内，靠近港口、要塞或大型舰艇。</p>':'')+
      '<h3>航行目标</h3>'+buttons(contacts().map(t=>btn('target/'+t.id,label(t)+' '+range(ship,t))));
  }
  function act(key) {
    const [action,id]=key.split('/');
    switch(action){
      case 'menu':case 'missions':return open(action);
      case 'sound':return toggleSound().then(render);
      case 'view':inside=!inside;resetView();return;
      case 'target':lock=id;target=frame.ships.find(t=>t.id===id);track=true;panel.close();return;
      case 'lock':{
        const list=contacts();
        if(list.length)act('target/'+list[(list.findIndex(s=>s.id===lock)+1)%list.length].id);
        return;
      }
      case 'element':{
        const ids=Object.keys(elements);
        element=ids[(ids.indexOf(element)+1)%ids.length];return;
      }
      case 'deploy':return send('deploy',{model:id});
      case 'power':{
        const [engine,weapons,shield]=presets[id];
        send(action,{allocation:{engine,weapons,shield}});break;
      }
      case 'role':send(action,{role:id});break;
      case 'mission':send(action,{key:id});break;
      case 'repair':send(action,{system:id});break;
      case 'board':case 'dock':case 'invite':send(action,{target:id});break;
      default:send(action);
    }
    panel.close();
  }
  for(const el of [hud,panel])el.addEventListener('click',e=>{
    const b=e.target.closest('button[data-air]');
    if(b&&!b.disabled)act(b.dataset.air);
  });
  $('air-close').onclick=()=>panel.close();
  panel.addEventListener('close',reset);
  function shoot(code) {
    if(!ship||!target||!ship.hull||frame.paused||!['captain','gunner'].includes(member.role))return;
    if(!target.hostile&&(!frame.duel||target.npc)) {
      if(!triggers.peace||triggers.peace<performance.now()){
        triggers.peace=performance.now()+1800;
        tell(target.npc?'友方与停泊设施不可攻击':'和平模式 · 在舰务中邀请决斗');
      }
      return;
    }
    const kind=code==='Space'?'main':'secondary',now=performance.now();
    if(triggers[kind]>now||ship.cooldown[kind]>frame.at||ship.energy<(kind==='main'?20:4)||now-lastShot<45)return;
    triggers[kind]=now+(kind==='main'?550:150);lastShot=now;
    send('fire',{kind,target:target.id,element});
  }
  function down(code) {
    keys.add(code);
    if(code==='Space'||code==='KeyF')shoot(code);
  }
  hud.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-hold]');
    if(!b)return;
    e.preventDefault();b.setPointerCapture(e.pointerId);
    down(b.dataset.hold);b.classList.add('active');
  });
  hud.addEventListener('lostpointercapture',e=>{
    const b=e.target;
    if(b.dataset.hold){keys.delete(b.dataset.hold);b.classList.remove('active');}
  });
  window.addEventListener('keydown',e=>{
    if(panel.open){
      if(e.code==='KeyY'&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();panel.close();}
      return;
    }
    if(!ship||e.altKey||e.ctrlKey||e.metaKey)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    const action={KeyY:'menu',Escape:'menu',KeyM:'missions',KeyT:'lock',KeyC:'view',KeyR:'element',
      KeyX:'role/walk',KeyG:'scan',KeyZ:$('air-action').querySelector('button')?.dataset.air}[e.code];
    if(action)act(action);else down(e.code);
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','wheel'])canvas.addEventListener(type,e=>{
    if(!ship)return;
    e.stopImmediatePropagation();
    if(type==='wheel'){look.zoom=clamp(look.zoom+.12*Math.sign(e.deltaY),.68,2.6);return;}
    if(type==='pointerdown'){canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};return;}
    if(e.pointerId!==drag?.id)return;
    if(type!=='pointermove'){drag=null;return;}
    look.yaw=angle(look.yaw-(e.clientX-drag.x)*4.5/Math.min(1100,innerWidth));
    look.pitch=clamp(look.pitch-(e.clientY-drag.y)*2.85/innerHeight,-1.2,1.2);
    drag.x=e.clientX;drag.y=e.clientY;track=false;
  },true);
  function project(poses,camera,ox,oz) {
    if(!ship)return;
    const gate=frame.job?.state==='active'&&frame.job.gates?.[frame.job.progress];
    const p=gate||poses.get(lock)?.position,mark=$('air-mark');
    mark.hidden=!p||member.role==='walk'&&inside;
    if(mark.hidden)return;
    const v=new Vector3(p.x-ox,p.y,p.z-oz).project(camera);
    const behind=v.z>1;
    const x=clamp(v.x*(behind?-1:1),-.86,.86),y=clamp(v.y,-.49,.49);
    mark.style.left=(50+50*x)+'%';mark.style.top=(50-50*y)+'%';
    mark.classList.toggle('edge',behind||Math.abs(v.x)>.86||Math.abs(v.y)>.49);
    mark.textContent=behind?'转向':gate?'航门':label(target);
  }
  function display() {
    const d=models[ship.model],pilot=member.role==='captain',walking=member.role==='walk',at=frame.at;
    const gun=member.role==='gunner'||pilot&&!ship.crew.some(c=>c.role==='gunner');
    $('air-label').textContent=label(ship)+' · '+jobs[member.role];
    $('air-speed').textContent=Math.round(ship.speed*3.6)+' km/h　'+Math.round(ship.position.y)+' m　'+(ship.docked?'停泊':frame.duel?'决斗':'和平');
    for(const k of ['hull','shield','energy']) {
      $('air-'+k).style.width=ship[k]/(d[k]||100)*100+'%';
      $('air-'+k+'-value').textContent=k==='shield'&&!ship.shieldOn?'关闭':Math.ceil(ship[k]);
    }
    const {job}=frame;
    const status=!local()&&!client.connected?'连接中断 · 尝试恢复':frame.paused?'战斗暂停 · 等待旅伴重连':
      !ship.hull?'舰体损毁 · 紧急降落':frame.invitation?'空战邀请 · '+(frame.invitation.to===ship.id?'是否接受？':'等待回应'):
      ship.scanUntil>at?contacts().slice(0,4).map(t=>label(t)+' '+range(ship,t)).join('　'):
      frame.storm&&distance(frame.storm.position,ship.position)<frame.storm.radius?'魔力风暴 · 能源流失':
      job?missions[job.key][0]+'　'+(job.state==='active'?missions[job.key][1]+' · '+Math.ceil((job.end-at)/1000)+'s':job.state==='complete'?'委托完成':'委托终止'):
      walking?decks[member.z< -3?0:member.z<3.5?1:2]+'　前往舰首 / 返回舰尾':frame.region?frame.region.name+'领空　·　'+frame.region.weather:'正在起航';
    $('air-goal').textContent=status;
    $('air-track').querySelector('span').textContent=target?label(target)+'　'+range(ship,target)+'　'+
      (target.hostile||!target.npc?'盾 '+Math.ceil(target.shield)+'　体 '+Math.ceil(target.hull):target.state):'无目标';
    $('air-arms').hidden=!gun;$('air-pad').hidden=!pilot&&!walking;
    $('air-pad').classList.toggle('walking',walking);
    const el=hud.querySelector('[data-air=element]');
    el.textContent=elements[element][0]+' · R';el.style.color=elements[element][1];
    for(const [key,type,name] of [['Space','main','主炮'],['KeyF','secondary','副炮']]) {
      const b=hud.querySelector('[data-hold='+key+']'),cd=ship.cooldown[type]-at;
      b.textContent=cd>0?(cd/1000).toFixed(1)+'s':name;
    }
    const station=nearStation(member);
    const action=!ship.hull?btn('return','紧急撤离'):frame.invitation?.to===ship.id?btn('accept','接受决斗')+btn('peace','婉拒'):
      ['wreck','rescue'].includes(ship.npc)&&ship.mission&&job?.state==='active'?btn('inspect',ship.npc==='rescue'?'重启引擎':'调查核心'):ship.docked?btn('depart','离港'):
      walking&&station&&!ship.npc?btn('role/'+station,'操作 · '+jobs[station]):
      target&&canVisit(target)&&reach(ship,target)&&!frame.duel?btn('board/'+target.id,'转移 · '+label(target)):'';
    if(action!==signature){$('air-action').innerHTML=signature=action;}
    $('air-hint').textContent=walking?'WASD 行走　拖动环顾　Z 操作　Y 岗位':pilot?'WASD 驾驶　Q / E 升降　空格主炮　F 连发':'拖动环顾　T 切换锁定　Y 切换岗位';
  }
  function update(dt,hour) {
    const now=performance.now();
    if(offline&&local()) {
      offline.advance(dt*1000,hour);
      if(offline.active)ingest(offline.snapshot());
    }
    if(!ship)return;
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
    const forward=axis('KeyW','KeyS'),turn=axis('KeyA','KeyD');
    input={throttle:forward,turn,climb:axis('KeyQ','KeyE'),forward,right:-turn,yaw:look.yaw};
    if(!panel.open&&ship.hull&&!frame.paused&&(local()||client.connected)) {
      const key=[forward,turn,input.climb,look.yaw].join();
      if(['captain','walk'].includes(member.role)&&now-lastSent>=(key===previous?95:48)){
        lastSent=now;previous=key;send('input',input);
      }
      for(const code of ['Space','KeyF'])if(keys.has(code))shoot(code);
    }
    if(now-lastUI>85){display();lastUI=now;}
  }
  return {update,handle,open,get state(){return frame;},get ship(){return ship;},get member(){return member;}};
}
