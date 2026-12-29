import { gestures, hands, inviteSeconds } from './companions.js';
import { createMultiplayer } from './multiplayer.js';

const $=id=>document.getElementById(id);
export function createOnline({scene,startAtBell,music,notice,releaseInput,meet,onLife,onCombat,onAir,onWar}) {
  const panel=$('online'),status=$('online-status'),hint=$('coop-hint'),game=$('game-hint');
  const invite=$('invitation'),name=$('online-name'),room=$('online-room');
  const highfive=panel.querySelector('[data-coop-action="highfive"]');
  const choices=panel.querySelectorAll('[data-hand]');
  const client=createMultiplayer({onEvent,startAtBell});
  let paired=false,peer='旅伴',round=1,pending=false,waiting=false;
  let incoming=false,expiry,atLounge=false;
  const canMeet=()=>scene() && !['field','lounge'].includes(scene().motion.body.mode);

  function render() {
    const ready=client.connected;
    status.textContent={
      offline:client.room?'连接已断开，正在重试…':'留空创建房间，或输入旅伴的房间号。每间限两人。',
      connecting:'正在连接房间 '+client.room+'…',
      connected:paired?peer+(atLounge?' 在观景厅。':' 已加入房间。'):'房间已创建，把邀请链接发给一位旅伴。',
      full:'房间已满，请换一个房间或稍后重试。',
      incompatible:'地图或联机协议版本不一致。请刷新页面并确认中继已更新。',
      replaced:'此旅人已在另一个标签页恢复。可以重新加入房间。',
    }[client.status];
    $('online-leave').hidden=!client.room;
    $('online-copy').hidden=!ready;
    $('meet-lounge').hidden=!paired || !canMeet();
    $('online-join').disabled=client.status==='connecting';
    $('online-join').textContent=ready?'更新 / 换房':'创建 / 加入';
    $('multiplayer').classList.toggle('lit',paired);
    for (const button of panel.querySelectorAll('[data-coop-action]')) button.disabled=!paired;
    for (const button of choices) button.disabled=!paired || waiting;
    highfive.textContent=incoming?'回应击掌':'击掌';
    invite.hidden=!(incoming || pending);
    invite.textContent=incoming?'回应击掌':'接受猜拳挑战';
  }
  function resetPair(value) {
    paired=value;
    clearTimeout(expiry);
    incoming=pending=waiting=atLounge=false;
    round=1;
    hint.textContent=paired?'挥手或举杯致意。靠近旅伴后，双方在 8 秒内击掌。':'旅伴加入后即可互动。';
    game.textContent='两人都出拳后揭晓结果。每局结束后可直接再出拳。';
    $('game-score').textContent='我　0 ∶ 0　旅伴';
    for (const button of choices) button.removeAttribute('aria-pressed');
    if (!paired) {
      peer='旅伴';
      scene()?.setRemote(null);
    }
    music.setShared(paired);
    scene()?.motion.setPaired(paired);
  }
  function tell(text) {
    hint.textContent=text;
    if (!panel.open) notice(text);
  }
  function onAction({action,phase}) {
    if (phase==='received' || phase==='matched') scene()?.remoteAction(action);
    if (action!=='highfive') return tell(peer+'向你'+gestures[action]);
    clearTimeout(expiry);
    incoming=phase==='received';
    if (phase==='far') tell('请先靠近旅伴，或者一起坐到观景厅。');
    else if (phase==='matched') tell('击掌成功！');
    else {
      tell(incoming?peer+' 邀你击掌':'已伸手，等待旅伴回应');
      expiry=setTimeout(()=>{
        incoming=false;
        hint.textContent='击掌邀请已过期，可以再次发起。';
        render();
      },inviteSeconds*1000);
    }
    render();
  }
  function onRound(event) {
    round=event.round;
    waiting=event.waiting===true;
    pending=event.waiting===false;
    if (waiting) game.textContent='已出拳，等待旅伴。';
    else if (pending) game.textContent=peer+' 已出拳，轮到你了。';
    else {
      for (const button of choices) button.removeAttribute('aria-pressed');
      const {mine,theirs,wins,losses}=event;
      const result=mine===theirs?'平局':(mine+1)%hands.length===theirs?'你赢了':'旅伴赢了';
      game.textContent='第 '+(round-1)+' 局 · 你出'+hands[mine]+'，旅伴出'+hands[theirs]+' · '+result;
      $('game-score').textContent='我　'+wins+' ∶ '+losses+'　旅伴';
    }
    if (!panel.open) notice(game.textContent);
    render();
  }
  function onEvent(event) {
    const world=scene();
    if(['war','army','status','room','denied'].includes(event.type))onWar?.(event);
    if(['war','army'].includes(event.type))return;
    if(['air','status','room','welcome','denied'].includes(event.type))onAir?.(event);
    if(event.type==='air')return;
    if(['room','status','wild','combat','welcome','peer-name','peer-present','peer-joined'].includes(event.type))onCombat(event);
    if(event.type==='combat'||event.type==='wild')return;
    switch(event.type) {
      case 'state': {
        world?.setRemote(event);
        const there=event.state?.mode==='lounge';
        if (there===atLounge) return;
        atLounge=there;
        if (there && canMeet() && !panel.open) notice(peer+' 在观景厅，可从「联机」前往');
        break;
      }
      case 'music': return music.receive(event.music,event.self,event.sync);
      case 'denied':
      case 'flight':
      case 'wake-request':
      case 'life': return onLife(event);
      case 'game': return onRound(event);
      case 'action': return onAction(event);
      case 'welcome':
        world?.syncMere(event.epoch);
        world?.syncFrost(event.epoch);
        world?.motion.setSlot(event.slot);
        onLife(event);
        if (event.count===1 && !event.music) {
          const current=music.snapshot();
          if (current.playing) client.sendMusic(current);
        } else {
          music.receive(event.music||{...music.snapshot(),playing:false,position:0});
        }
        room.value=client.room;
        break;
      case 'peer-joined':
      case 'peer-present':
        peer=event.name;
        resetPair(true);
        break;
      case 'peer-name': peer=event.name; break;
      case 'peer-left':
        resetPair(false);
        notice('旅伴已离开房间');
        break;
      case 'room': room.value=client.room; onLife(event); break;
      case 'status':
        if (event.value!=='connected') {
          resetPair(false);
          if(event.value==='replaced')notice('旅人已转到另一标签页');
          onLife(event);
        }
        break;
    }
    render();
  }
  function open() {
    releaseInput();
    name.value=client.name;
    room.value=client.room;
    render();
    panel.showModal();
  }
  function act(action) {
    if (!paired) return;
    if (action==='highfive' && !scene()?.peerClose()) return tell('再靠近一点，或一起坐到观景厅。');
    client.sendAction(action);
    if (action!=='highfive') tell('你向'+peer+gestures[action]);
  }
  function respond() {
    if (incoming) act('highfive');
    else open();
  }
  $('multiplayer').onclick=open;
  $('meet-lounge').onclick=()=>{
    panel.close();
    if (canMeet()) meet();
  };
  invite.onclick=respond;
  $('online-join').onclick=()=>{
    client.setName(name.value);
    name.value=client.name;
    room.value=client.join(room.value);
  };
  $('online-leave').onclick=()=>client.leave();
  $('online-copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(location.origin+location.pathname+location.search+'#room='+client.room);
      status.textContent='已复制邀请链接';
    } catch {status.textContent='房间号为 '+client.room+'，也可直接复制地址栏链接。';}
  };
  for (const button of panel.querySelectorAll('[data-coop-action]')) {
    button.onclick=()=>act(button.dataset.coopAction);
  }
  for (const button of choices) button.onclick=()=>{
    if (!paired || waiting) return;
    waiting=true;
    button.setAttribute('aria-pressed','true');
    render();
    client.chooseHand(+button.dataset.hand,round);
  };
  resetPair(false);
  render();
  return {client,open,respond,get paired(){return paired;}};
}
