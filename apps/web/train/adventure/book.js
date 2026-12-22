import './book.css';
import {renderHunts} from '../ecology/journal.js';
import {quests,goods,markets,carried,currentMarket,nearby,available,hoursText} from './ledger.js';
import {questItems} from './inventory.js';
import {stockLimit} from './economy.js';
import {renderGuild,updateTimers} from './guild.js';
import {renderEvents,updateTurn} from './events-page.js';
import {venues} from '../rooms/plan.js';
import {farmTarget} from '../valley/workday.js';
import {marketOpen} from '../valley/daily.js';
import honey from './wagon.jpg';
import pear from './stall.jpg';
import ruin from '../saints/temple.jpg';

const pictures={honey,pear,ruin};
const directions=['北','东北','东','东南','南','西南','西','西北'];
const areas={valley:'翡翠河谷',city:'曦门城',temple:'失落圣殿'};
const $=id=>document.getElementById(id);
const distance=(p,g)=>Math.hypot(p.x-g.x,p.z-g.z);
const button=(id,label,disabled=false)=>'<button id="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const questFor=key=>quests.find(q=>q.key===key);
const destinations=[...venues.map(v=>v.target),farmTarget];

export function createBook({world,chart,player,hour,release,notice}) {
  const panel=$('adventure'),guide=$('errand-guide'),list=$('job-list');
  const data=()=>world().adventure;
  let chosen=quests[0],tab='jobs',route,anchor,last=-Infinity,lastHour,revision;
  let selectedEvent,ambient;
  function message(text='') {
    $('ledger-message').textContent=text+(data().sessionOnly?'　存储不可用，进度仅保留至本次会话结束。':'');
  }
  function context(p) {
    if(!p.walking)return;
    const {steps}=data().state;
    return quests.find(q=>{
      const g=q.stages[steps[q.key]];
      return g && !g.moving && nearby(p,g);
    });
  }
  function track(q) {
    data().track(q?.key??null);
    if(q)chart.cancelGuide();
    anchor=null;
    last=-Infinity;
  }
  function open(page) {
    if(!world())return;
    release();
    const p=player(),at=context(p);
    const active=data().state.tracking==='guild';
    tab=page==='jobs'||page==='guild'?page:page==='market'?'bag':active && (page==='tracked' || !at)?'guild':
      !page && !at && currentMarket(p)?'bag':'jobs';
    const {events,state}=data(),tracked=events.get(state.tracking);
    selectedEvent=(page==='tracked'?tracked:events.near(p,hour()))?.key??tracked?.key??events.near(p,hour(),18)?.key;
    if(page==='events' || (tracked && (page==='tracked' || !page && !at && !currentMarket(p))))tab='events';
    chosen=(page!=='tracked' && at) || questFor(data().state.tracking) || at ||
      quests.find(q=>data().target(q)) || quests[0];
    $('route').close();
    render();
    message();
    panel.showModal();
    panel.scrollTop=0;
  }
  $('adventure-open').onclick=()=>open();
  guide.onclick=()=>open(ambient?'events':'tracked');
  const tabs=['bag','jobs','guild','events','hunts'];
  for(const name of tabs)$(name+'-tab').onclick=()=>{tab=name;render();message();};

  function render() {
    const {state}=data();
    const done=quests.filter(q=>!data().target(q)).length;
    $('balance').textContent=state.coins+' 辉币';
    $('seals').textContent='印记　'+done+' / '+quests.length;
    for(const name of tabs)$(name+'-tab').setAttribute('aria-pressed',String(tab===name));
    $('job-page').hidden=tab!=='jobs';
    $('bag-page').hidden=tab!=='bag';
    $('guild-page').hidden=tab!=='guild';
    $('hunts-page').hidden=tab!=='hunts';
    $('events-page').hidden=tab!=='events';
    lastHour=Math.floor(hour()*2);
    revision=data().economy.revision;
    if(tab==='hunts')renderHunts($('hunts-page'),data(),player(),hour(),site=>{
      panel.close();chart.visitQuest(site.key);
    });
    else if(tab==='bag')renderBag();
    else if(tab==='events')renderEvents($('events-page'),data(),player(),hour(),selectedEvent,{
      select(key){selectedEvent=key;render();message();},
      visit(e){
        track(e);panel.close();
        if(e && !player().walking) {
          chart.visitQuest(e.goal.area);
          notice(e.goal.name+' · 按 L 降落，下车后跟随引路');
        }
      },
      act(token,choice){
        const result=data().events.act(token,choice,player(),hour());
        if(!result || result.error || result.stay) {
          render();message(result?.error||result?.message||'奇遇已变化，请确认位置与开放时段。');
          return;
        }
        chart.cancelGuide();last=-Infinity;anchor=null;
        panel.close();notice(result.message);
      },
    });
    else if(tab==='guild')renderGuild($('guild-page'),data(),player(),hour(),{
      contract(action,id) {
        const result=data().contract(action,id,player(),hour());
        if(result && action==='accept')chart.cancelGuide();
        anchor=null;last=-Infinity;
        render();message(result||'请确认委托、商品数量和收货地点。');
      },
      shop:$('bag-tab').onclick,
      travel(){
        const goal=data().destination();
        if(!goal)return;
        track({key:'guild'});
        panel.close();
        if(!player().walking) {
          chart.visitQuest(goal.area);
          notice(areas[goal.area]+' · 按 L 降落，下车后跟随商会引路');
        }
      },
    });
    else renderQuest();
  }

  function renderQuest() {
    const {state,target}=data(),p=player();
    $('room-routes').replaceChildren(...destinations.map(g=>{
      const b=document.createElement('button'),following=state.tracking===g.key;
      b.dataset.venue=g.key;
      b.textContent=g.name+' · '+(following?'取消引路':p.walking?'步行引路':'前往');
      b.onclick=()=>{
        track(following?null:g);
        panel.close();
        if(following)return;
        if(!p.walking) {
          chart.visitQuest(g.area);
          notice(g.name+' · 按 L 降落，下车后跟随引路');
        }
      };
      return b;
    }));
    list.replaceChildren();
    for(const [i,q] of quests.entries()) {
      const b=document.createElement('button');
      b.dataset.quest=q.key;
      b.setAttribute('aria-pressed',String(chosen===q));
      const status=!target(q)?'已完成':state.tracking===q.key?'引路中':state.steps[q.key]?'进行中':'待探索';
      b.innerHTML='<small>0'+(i+1)+'　'+q.kind+'</small><strong>'+q.title+'</strong><span>'+status+'</span>';
      b.onclick=()=>{chosen=q;renderQuest();message();};
      list.append(b);
    }
    const q=chosen,step=state.steps[q.key],g=target(q),tracked=state.tracking===q.key;
    let story=g?(step && q.clue || q.story):q.ending;
    let action='',label='已收录　·　'+q.seal,sub='酬金已入账';
    if(g) {
      const at=nearby(p,g),ready=available(g,hour());
      label=at && q.key==='honey' && step===0 && world().rooms.inside(p)?'南岭酒馆 · 室内告示板':g.name;
      sub=areas[g.area]+'　·　'+hoursText(g);
      if(g.moving) {
        story='沿驿道陪车走到翡翠溪，离开 10 米车夫就会停车等你。中途离开也能回来继续。';
        label='护送蜂蜜车　'+Math.floor(state.metres/data().length*100)+'%';
        sub='送往翡翠溪河市　·　剩余 '+Math.ceil(data().length-state.metres)+' m';
      } else if(q.key==='honey' && step===2)story='车夫已经在广场边卸货。到河市南排东侧，把蜂蜜交给酿酒人托马。';
      else if(q.key==='pear' && step===1)story='梨篮已封好，不占行囊。可以沿驿道走到曦门城，也可回到列车上，从这页直接前往城外。';
      if(at && !g.moving) {
        action=button('quest-act',ready?g.verb:'未到营业时间',!ready);
        if(g.owner)action=button('quest-shop','查看市集')+action;
      } else if(!p.walking)action=button('quest-visit','前往'+areas[g.area]);
      else {
        action=button('quest-track',tracked?'取消引路':'步行引路');
        if(tracked)action+=button('quest-back','继续探索');
      }
    } else action=button('quest-back','收起手记');
    $('job-detail').innerHTML='<div class="quest-image"><img alt="" src="'+pictures[q.key]+'">'+
      '<div><small>'+q.kind+'　/　'+(g?'第 '+(step+1)+' 步，共 '+q.stages.length+' 步':'已完成')+'</small>'+
      '<h3>'+q.title+'</h3></div></div><p>'+story+'</p>'+
      '<div class="objective"><strong>'+label+'</strong><span>'+sub+'</span></div>'+
      '<footer><span>✧　'+q.pay+' 辉币</span>'+action+'</footer>';
    if($('quest-shop'))$('quest-shop').onclick=$('bag-tab').onclick;
    if($('quest-back'))$('quest-back').onclick=()=>panel.close();
    if($('quest-visit'))$('quest-visit').onclick=()=>{
      track(q);panel.close();chart.visitQuest(g.area);
      notice(areas[g.area]+' · 按 L 降落，下车后跟随手记引路');
    };
    if($('quest-track'))$('quest-track').onclick=()=>{track(tracked?null:q);panel.close();};
    if($('quest-act'))$('quest-act').onclick=()=>{
      const result=data().act(q.key,step,player(),hour());
      if(!result){render();message('请在开放时段靠近目标。');return;}
      chart.cancelGuide();
      last=-Infinity;
      panel.close();
      notice(result);
    };
  }

  function renderBag() {
    const {state,economy}=data(),market=currentMarket(player()),open=market && marketOpen(market,hour());
    const capacity=economy.rank().slots;
    const used=carried(state),cargo=questItems(quests,state.steps).filter(i=>i.type==='委托').map(i=>i.name);
    const heading=market?markets[market]+'　·　'+(open?'营业中':'已收市'):'两地行价';
    const prices=market?'库存随交易和到货变化　·　'+hoursText({owner:market}):'各地买入 / 卖出价，单位为辉币。到营业中的摊位前即可交易。';
    const quotes={};
    function stock(q) {
      return '<small>余 '+q.stock+' 件</small>';
    }
    function cell(g,owner,name) {
      const q=economy.quote(g,owner);
      return '<span>'+name+'　'+q.buy+' / '+q.sell+stock(q)+'</span>';
    }
    const rows=goods.map(g=>{
      let cells,info=(g.from==='city'?'曦门城':'翡翠溪')+'特产';
      if(market) {
        const q=quotes[g.key]=economy.quote(g,market);
        const change=q.delta>0?'较平价 +'+q.delta:q.delta<0?'较平价 '+q.delta:'平价';
        info='余 '+q.stock+' 件 · '+change;
        cells=button('buy-'+g.key,q.stock?'买入 '+q.buy:'售罄',!open || !q.stock || used>=capacity || state.coins<q.buy)+
          button('sell-'+g.key,q.stock===stockLimit?'满仓':'卖出 '+q.sell,!open || !state.bag[g.key] || q.stock===stockLimit);
      } else cells=cell(g,'town','河市')+cell(g,'city','曦门');
      return '<div class="stock"><div><strong>'+g.name+' × '+state.bag[g.key]+'</strong><small>'+
        info+'</small></div>'+cells+'</div>';
    });
    $('bag-page').innerHTML='<div class="bag-title"><strong>'+heading+'</strong><span>行囊　'+used+' / '+capacity+
      '</span></div><p>'+prices+'</p>'+rows.join('')+
      '<button id="open-orders">'+(economy.data.active?data().destination().verb+'　·　查看委托':'商会委托与补货时间')+'　›</button>'+
      '<button id="manage-pack">打开背包使用物品　›</button>'+
      '<p>随身委托物　'+(cargo.join('、')||'暂无')+'</p>'+
      '<p>收藏印记　'+(quests.filter(q=>!data().target(q)).map(q=>q.seal).join('　')||'完成委托后收录')+'</p>';
    $('manage-pack').onclick=()=>{panel.close();$('pack-open').click();};
    $('open-orders').onclick=$('guild-tab').onclick;
    if(market)for(const g of goods)for(const side of ['buy','sell']) {
      $(side+'-'+g.key).onclick=()=>{
        const result=data().trade(g.key,side,player(),hour(),quotes[g.key][side]);
        render();message(result||'本次交易未完成，请确认最新报价和库存。');
      };
    }
  }

  function update() {
    const now=performance.now();
    // Refresh offers immediately when the price or order period changes.
    if(now-last<180 && !(panel.open && tab!=='jobs' && revision!==data().economy.revision))return;
    last=now;
    const {state,target,economy,events}=data(),guild=state.tracking==='guild';
    const venue=venues.find(r=>r.key===state.tracking);
    const q=questFor(state.tracking),g=guild?data().destination():state.tracking===farmTarget.key?
      farmTarget:venue?.target??events.get(state.tracking)?.goal??(q && target(q)),p=player();
    if(g===farmTarget && nearby(p,g)) {
      track(null);guide.hidden=true;
      notice('金穗牧场 · 羊圈东侧留有入口，麦田在路对面');
      return;
    }
    if(venue && p.walking && world().rooms.inside(p)===venue) {
      track(null);guide.hidden=true;
      notice(venue.key==='inn'?'南岭酒馆 · 左侧住宿，右侧查看告示':'曦门商会 · 委托板在柜台左侧');
      return;
    }
    const badge='✧　冒险手记　'+quests.filter(q=>state.steps[q.key]===q.stages.length).length+' / '+quests.length+'　›';
    if($('adventure-open').textContent!==badge)$('adventure-open').textContent=badge;
    if(panel.open) {
      if(Math.floor(hour()*2)!==lastHour || tab!=='jobs' && revision!==economy.revision)render();
      if(tab==='guild')updateTimers(economy,hour());
      if(tab==='events')updateTurn(events);
    }
    ambient=!g && p.walking && $('trail-guide').hidden && !world().rooms.inside(p) && events.near(p,hour(),18);
    if(ambient) {
      guide.hidden=false;
      guide.textContent='附近奇遇　·　'+ambient.title+'　'+Math.ceil(distance(p,ambient.goal))+' m　›';
      return;
    }
    guide.hidden=!p.walking || !g || !$('trail-guide').hidden;
    if(guide.hidden)return;
    const gap=distance(p,g);
    const alongside=g.moving && nearby(p,g);
    if(!g.moving && (guild?currentMarket(p)===g.owner:nearby(p,g))) {
      if(venue) {
        const status=world().stats().rooms;
        guide.textContent=g.name+'　·　'+(status==='failed'?'室内加载失败':status!=='ready'?'正在准备室内':
          world().rooms.action(p)==='shutRoom'?'向前走进门':'按 E 开门');
        return;
      }
      guide.textContent=available(g,hour())?'已抵达　·　'+g.verb+'　›':'开放时间　·　'+hoursText(g);
      return;
    }
    if(g.secret && gap<21) {
      guide.textContent='穿过断拱，寻找祭坛西侧的星芒　›';
      return;
    }
    let next=[g.x,g.z],remaining=gap;
    if(gap>(g.moving?24:g.owner?17:9)) {
      if(anchor!==g.anchor) {
        anchor=g.anchor;
        route=world().stageTwo.walkGuide(anchor);
      }
      const step=route(p);
      if(step && step.remaining>4) {
        next=step.next;
        remaining=step.remaining+Math.hypot(g.x-anchor[0],g.z-anchor[1]);
      }
    }
    const bearing=Math.atan2(next[0]-p.x,p.z-next[1]);
    const heading=Math.round(bearing*4/Math.PI);
    const label=g.moving?'车队等候中':guild?g.verb:g.name.split(' · ').at(-1);
    const arrow=document.createElement('span');
    arrow.textContent='➤';
    arrow.setAttribute('aria-hidden','true');
    arrow.style.transform='rotate('+(bearing+p.yaw-Math.PI/2)+'rad)';
    guide.replaceChildren(arrow,alongside?'随行护送　·　余下 '+Math.ceil(data().length-state.metres)+' m':
      label+'　'+directions[(heading+8)%8]+'　约 '+Math.ceil(remaining)+' m　›');
  }
  function openQuest(key) {
    open('jobs');
    chosen=questFor(key)||chosen;
    renderQuest();
  }
  return {open,openQuest,update,context};
}
