import './pack.css';
import {weaponFor} from '../combat/armory.js';
import {icon} from '../icons.js';
import {carried} from './economy.js';
import {vehicles,groundVehicle,trainPaint,formatDistance} from './fleet.js';
import {enamel,itemArt,vehicleArt} from './pack-art.js';

const $=id=>document.getElementById(id);
const groups=['全部','装备','物资','委托与印记'];
const button=(id,text,disabled=false,cls='')=>
  `<button id="${id}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
const meter=(value,max)=>`<div class="pack-meter"><i style="width:${Math.min(100,100*value/max)}%"></i></div>`;

function itemsPage(adventure,filter,item) {
  const {inventory,state,economy}=adventure;
  const slots=economy.rank().slots,used=carried(state);
  const items=inventory.list().filter(i=>!filter || groups[filter].includes(i.type));
  const selected=items.find(i=>i.key===item)||items[0];
  const tiles=items.map(i=>{
    const active=i.key===inventory.crown||i.key===inventory.weapon || (i.key==='lantern'?inventory.data.lantern:i.key==='glass'?inventory.zoom:false);
    return `<button id="item-${i.key}" data-item="${i.key}" aria-pressed="${i===selected}">
      ${itemArt(i.key)}<span>${i.name}</span>${i.key===inventory.data.shortcut?'<b>第 4 格</b>':i.count?`<b>×${i.count}</b>`:active?'<b>'+(weaponFor(i.key)?'已装备':'使用中')+'</b>':''}</button>`;
  });
  while(tiles.length<8)tiles.push('<span aria-hidden="true"></span>');
  const filters=groups.map((name,i)=>`<button id="group-${i}" data-group="${i}" aria-pressed="${filter===i}">${name}</button>`).join('');
  const detail=selected?inspectItem(selected,inventory):`<div class="empty-bag"><h3>暂未收录</h3>
    <p>${filter===3?'到酒馆接取委托，完成后可收藏印记。':'在河市和曦门城购买物资。'}</p>
    ${button(filter===3?'pack-jobs':'pack-market',filter===3?'冒险手记':'查看市集')}</div>`;
  return `<section>
    <div class="pack-filter">${filters}</div>
    <div class="pack-grid">${tiles.join('')}</div>
    <div class="pack-capacity">货物　${used} / ${slots} ${meter(used,slots)}${button('pack-market-link','行囊与市集　›')}</div>
  </section><section class="pack-detail">${detail}</section>`;
}

function inspectItem(item,inventory) {
  const {key,name,type,count,quest,description}=item;
  const labels={book:'翻开阅读',parcel:'拆开补给',lantern:inventory.data.lantern?'熄灭提灯':'点亮提灯',
    glass:inventory.zoom?'收起远望镜':'使用远望镜',pear:'吃一枚青梨',tea:'饮用春茶'};
  if(item.relic)labels[key]=inventory.crown===key?'摘下头饰':'佩戴头饰';
  if(key==='神器碎片')labels[key]='合成星冕';
  if(weaponFor(key))labels[key]=inventory.weapon===key?'卸下武器':'装备到第 2 格';
  const remaining=(key==='pear'||key==='tea') && inventory.data[key]>0;
  const shortcut=inventory.bindable(item)?button('pin-item',inventory.data.shortcut===key?'移出第 4 格':'设为第 4 格'):'';
  const action=quest?button('pack-quest','查看委托'):labels[key]?
    button('use-item',remaining?'效果生效中':labels[key],remaining,'primary'):item.trophy?'':button('pack-market','查看行情');
  return `<div class="item-portrait">${itemArt(key)}</div>
    <div><small>${type}${count?'　·　持有 '+count+' 份':''}</small><h3>${name}</h3></div>
    ${weaponFor(key)?'<small>'+inventory.honors.caption+'</small>':''}
    <p>${description}</p><div class="pack-actions">${inventory.weapon===key?button('pack-draw','拔出使用',false,'primary'):''}${action}${shortcut}</div>`;
}

function travelControls(motion,landed) {
  if(motion.body.mode==='field') {
    if(!landed)return button('pack-return',motion.body.dropping?'落地后可返回':'返回列车',!motion.onFoot);
    return button('pack-board',motion.canBoard?'登上列车':'靠近车门后上车',!motion.canBoard);
  }
  return button('pack-view',motion.body.mode==='view'?'返回车内':'车外查看');
}

function fleetPage(fleet,model,paint,canSwitch,motion,train) {
  const {active,metres}=fleet.data;
  const current=trainPaint(train.paint)||trainPaint(fleet.data.paint);
  const choices=vehicles.map(v=>{
    const status=v.id===motion.body.mount?'驾驶中':v.id===fleet.data.ground?'已选用':
      v.id===active?(train.stowed?'待召唤':'当前列车'):fleet.owns(v)?'已收藏':icon('lock')+'未解锁';
    return `<button data-model="${v.id}" id="vehicle-${v.id}" aria-pressed="${model===v}">
      ${vehicleArt(v.id,current?.swatch)}<strong>${v.name}</strong><small>${status}</small></button>`;
  }).join('');
  const progress=vehicles[0].paints.find(p=>p.metres>metres);
  const list=`<section class="fleet-list">${choices}<div class="fleet-log">
    <small>累计航程</small><strong id="flight-metres">${formatDistance(metres)}</strong>
    ${meter(metres,progress?.metres||1)}
    <span>${progress?'飞满 '+formatDistance(progress.metres)+' 解锁「'+progress.name+'」':'列车涂装已集齐'}</span>
    ${button('pack-hangar','空战机库 · Y',motion.body.mode==='field')}
  </div></section>`;
  const preview=`<div class="fleet-preview">${vehicleArt(model.id,paint?.swatch)}</div>
    <div class="fleet-title"><h3>${model.name}</h3><small>${model.type}</small></div>`;
  if(!fleet.owns(model))return list+`<section class="fleet-detail mystery">${preview}
    <p>守夜人说，云海深处有一圈青色的光。它悬停在星辰之间，下一秒就越过了整座山脉。</p>
    <div class="pack-actions">${button('vehicle-locked',icon('lock')+'解锁条件　？？？',true)}</div></section>`;
  if(model.ground) {
    const field=motion.body.mode==='field',riding=motion.body.mount===model.id;
    const selected=model.id===fleet.data.ground;
    const label=field?riding?'收起载具':motion.body.mount?'换乘'+model.name:'召唤'+model.name:
      selected?'已设为快捷载具':'设为快捷载具';
    return list+`<section class="fleet-detail">${preview}
      <div class="ride-stats"><span>巡航 <b>${model.speed}</b> m/s</span><span>加速 <b>${model.boost}</b> m/s</span>
        <span>跳高 <b>${(model.jump**2/33).toFixed(1)}</b> m</span></div>
      <p>${model.description}可在水面通行，不消耗精力。</p>
      <small>按 3 或点第 3 格打开背包，骑乘时可直接收起。按住 Shift 或将摇杆推至外圈加速。</small>
      <div class="pack-actions">${button('ride-vehicle',label,field?!motion.onFoot: selected,'primary')}</div></section>`;
  }
  if(train.stowed)return list+`<section class="fleet-detail">${preview}
    <p>列车将停靠洛铃堡东港。召唤后，你会来到车门旁。</p>
    <div class="pack-actions">${button('pack-summon',motion.body.mount?'请先收起载具':'召唤列车',!motion.onFoot||!!motion.body.mount,'primary')}</div>
  </section>`;
  const paints=(model.paints||[]).map(p=>`<button data-paint="${p.id}" id="paint-${p.id}" aria-pressed="${paint===p}">
    <i style="background:${p.swatch}"></i>${p.name}
    <small>${!fleet.unlocked(model,p)?formatDistance(p.metres):p.id===fleet.data.paint?(canSwitch?'已装备':'个人选择'):'已解锁'}</small></button>`).join('');
  const ready=!paint || fleet.unlocked(model,paint),using=model.id===active && paint?.id===fleet.data.paint;
  const label=!canSwitch?'仅驾驶员可切换':!ready?'航程不足':using?'已装备':model.id===active?'切换涂装':'切换载具';
  const shared=canSwitch?'':'<small>房间涂装　'+current.name+'　·　全员上车后可更换</small>';
  return list+`<section class="fleet-detail">${preview}
    <div class="fleet-paints">${paints}</div>
    ${shared}<div class="pack-actions">${travelControls(motion,train.landed)}${button('equip-vehicle',label,!canSwitch||!ready||using,'primary')}</div>
  </section>`;
}

export function createPack({world,train,life,client,release,notice,book,act,audio,combat}) {
  const panel=$('pack'),body=$('pack-body'),message=$('pack-feedback'),status=$('gear-status');
  panel.insertAdjacentHTML('afterbegin',enamel);
  const canSwitch=life.canDrive;
  let viewedWeapon;
  let page,filter=0,item,model,paint,lastControl,previousZoom,walkSeconds,runSeconds;

  function render(feedback='') {
    const {adventure,motion}=world();
    const {inventory,state,fleet}=adventure;
    const focus=document.activeElement.id;
    const gridTop=body.querySelector('.pack-grid')?.scrollTop;
    $('items-tab').setAttribute('aria-pressed',page==='items');
    $('fleet-tab').setAttribute('aria-pressed',page==='fleet');
    $('fleet-count').textContent=vehicles.filter(fleet.owns).length+' / '+vehicles.length;
    $('pack-coins').textContent=state.coins+' 辉币';
    viewedWeapon=inventory.weapon;
    body.className=page;
    body.innerHTML=page==='items'?itemsPage(adventure,filter,item):fleetPage(fleet,model,paint,canSwitch(),motion,train);
    if(page==='items') {
      item=body.querySelector('[data-item][aria-pressed=true]')?.dataset.item;
      if(panel.open && gridTop && !focus.startsWith('group-'))body.querySelector('.pack-grid').scrollTop=gridTop;
    }
    message.textContent=feedback || (adventure.sessionOnly?'当前旅程无法保存到此设备。':'');
    if(panel.open && focus) {
      const next=$(focus);
      (next&&!next.disabled?next:body.querySelector('[aria-pressed=true][data-item],[aria-pressed=true][data-model]'))?.focus({preventScroll:true});
    }
  }
  function open(next='items',focus) {
    if(!world() || life.rest || life.pending)return;
    release();
    page=next;
    const {fleet}=world().adventure;
    model=vehicles.find(v=>v.id===(focus==='ground'?fleet.data.ground:world().motion.body.mount||fleet.data.active));
    paint=trainPaint(fleet.data.paint);
    filter=focus==='weapon'||focus==='custom'?1:0;
    if(focus==='weapon')item=world().adventure.inventory.weapon||'sword';
    if(focus==='custom')item=world().adventure.inventory.data.shortcut||'lantern';
    render(focus==='custom'?'选择提灯、远望镜或已获得的头饰，设为第 4 格':undefined);
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    $(page+'-tab').focus({preventScroll:true});
  }
  function ride(id) {
    const {motion,adventure:{fleet,inventory}}=world();
    const v=groundVehicle(id);
    if(!v||!fleet.owns(v))return;
    if(motion.body.mode!=='field') {
      if(fleet.equip(v.id))render('已选用'+v.name+'，下车落地后即可召唤');
      return;
    }
    if(life.rest||life.pending||!motion.onFoot)return render('请在户外站稳后使用载具');
    if(combat.armed||combat.active)return render('请先结束战斗并收起武器');
    const stow=motion.body.mount===v.id;
    if(!motion.mount(stow?null:v.id))return render('请到户外开阔处召唤载具');
    if(!stow && inventory.zoom)inventory.use('glass');
    if(!stow && fleet.data.ground!==v.id)fleet.equip(v.id);
    if(panel.open)panel.close();
    life.sendState(true);
    audio.effect('lamp',!stow);
    notice(stow?'已收起'+v.name:v.name+' · '+(matchMedia('(pointer:coarse)').matches?'摇杆外圈加速':'Shift 加速，Z 收起'));
  }
  function use(key) {
    const {inventory}=world().adventure;
    if(weaponFor(key)) {
      const next=inventory.weapon===key?null:key;
      return render(combat.equip(next));
    }
    const result=inventory.use(key);
    if(!result?.ok) {
      render(result?.error||'物品暂不可用');
      return;
    }
    if(result.action==='read') {
      const {motion}=world();
      if(combat.active || life.pending || motion.transitioning || motion.crossing || !motion.body.grounded)
        return render('请在安全站稳后阅读。');
      panel.close();
      return act('portable');
    }
    audio.effect('lamp',true);
    if(key==='glass') {
      if(inventory.zoom && world().motion.body.mount)world().motion.mount(null);
      panel.close();
      return notice(inventory.zoom?'远望镜　·　2.8 倍':'已收起远望镜');
    }
    if(key==='parcel')item='pear';
    const notes={parcel:'获得河谷青梨 × 2 和云港春茶 × 1',lantern:inventory.data.lantern?'提灯已点亮':'提灯已熄灭',
      pear:'步行速度提高 20%　·　60 秒',tea:'奔跑速度提高 15%　·　120 秒'};
    render(notes[key]);
  }

  $('pack-open').onclick=()=>open();
  $('items-tab').onclick=()=>open();
  $('fleet-tab').onclick=()=>open('fleet');
  status.onclick=()=>world().adventure.inventory.zoom?use('glass'):open();
  body.onclick=e=>{
    const target=e.target.closest('button');
    if(!panel.open || !target || target.disabled)return;
    const {id,dataset}=target,{inventory,fleet}=world().adventure;
    if(dataset.item)item=dataset.item;
    else if(dataset.group)filter=Number(dataset.group);
    else if(dataset.model) {
      model=vehicles.find(v=>v.id===dataset.model);
      paint=model.paints?.find(p=>p.id===fleet.data.paint)||model.paints?.[0];
    } else if(dataset.paint)paint=model.paints.find(p=>p.id===dataset.paint);
    else if(id==='pin-item'){
      const next=inventory.data.shortcut===item?null:item;
      if(inventory.assign(next))render(next?'已放入第 4 格 · 按 4 使用':'第 4 格已清空');
      return;
    }
    else if(id==='pack-draw'){
      if(!combat.selected)act('combat');
      return panel.close();
    }
    else if(id==='use-item')return use(item);
    else if(id==='ride-vehicle')return ride(model.id);
    else if(id==='pack-summon'){
      const {motion,rooms}=world();
      if(!train.stowed || !motion.onFoot || motion.body.mount || rooms.inside(motion.location()))
        return render('请先收起载具并在户外站稳');
      if(combat.armed || combat.active)return render('请先结束战斗并收起武器');
      if(inventory.zoom)inventory.use('glass');
      panel.close();
      return life.summon();
    }
    else if(id==='equip-vehicle') {
      if(canSwitch() && fleet.equip(model.id,paint?.id)) {
        audio.effect('lamp',true);
        return render('已换上「'+(paint?.name||model.name)+'」');
      }
    } else {
      panel.close();
      if(id==='pack-hangar')return act('hangar');
      if(id==='pack-quest')return book.openQuest(inventory.list().find(i=>i.key===item).quest);
      if(id==='pack-jobs')return book.open('jobs');
      if(id.startsWith('pack-market'))return book.open('market');
      if(id==='pack-view')return act(world().motion.body.mode==='view'?'back':'view');
      if(id==='pack-board' && train.landed)return act('board');
      if(id==='pack-return' && !train.landed)return act('return');
      return;
    }
    render();
  };

  function update() {
    const {adventure,motion}=world();
    const {fleet,inventory}=adventure,{data}=inventory;
    const pilot=canSwitch();
    const b=motion.body;
    if(pilot || (train.stowed && !life.shared))train.paint=fleet.data.paint;
    const source=life.shared?client.room+'/'+life.cabin.pilot:'solo';
    const earned=fleet.record(train.odometer,source,!life.me.vehicleId&&motion.body.mode!=='field' && (!life.shared||client.connected));
    if(earned) {
      const text='航程解锁　·　'+earned;
      if(panel.open)render(text);
      else notice(text);
    }
    if(previousZoom!==inventory.zoom || walkSeconds!==Math.ceil(data.pear) || runSeconds!==Math.ceil(data.tea)) {
      previousZoom=inventory.zoom;
      walkSeconds=Math.ceil(data.pear);
      runSeconds=Math.ceil(data.tea);
      const effects=[];
      if(inventory.zoom)effects.push('收起远望镜');
      if(walkSeconds)effects.push('步行 +20% '+walkSeconds+'s');
      if(runSeconds)effects.push('奔跑 +15% '+runSeconds+'s');
      status.textContent=effects.join('　·　');
      status.hidden=!effects.length;
      if(panel.open && page==='items' && $('use-item')?.disabled && !data[item])render();
    }
    if(!panel.open)return;
    if(life.rest) {panel.close();return;}
    if(viewedWeapon!==inventory.weapon && page==='items')render(inventory.weapon?'已装备「'+weaponFor(inventory.weapon).name+'」':'武器已卸下');
    if(page==='fleet') {
      const control=[pilot,train.paint,train.stowed,train.landed,motion.body.mode,motion.onFoot,motion.canBoard,b.mount].join('/');
      if(lastControl!==control){lastControl=control;render(message.textContent);}
      const log=$('flight-metres'),distance=formatDistance(fleet.data.metres);
      if(log.textContent!==distance) {
        log.textContent=distance;
        const next=vehicles[0].paints.find(p=>p.metres>fleet.data.metres);
        if(next)body.querySelector('.pack-meter i').style.width=100*fleet.data.metres/next.metres+'%';
      }
    }
  }
  return {open,update,use,stow(){if(world().adventure.inventory.zoom){use('glass');return true;}}};
}
