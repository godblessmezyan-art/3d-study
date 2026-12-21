import {goods,markets} from './economy.js';
import {currentMarket,hoursText} from './ledger.js';
import {marketOpen,onDuty,freightHours} from '../valley/daily.js';
import river from './stall.jpg';
import gate from './merchants.jpg';

const names={town:'翡翠溪',city:'曦门城'};
const images={town:river,city:gate};
const item=key=>goods.find(g=>g.key===key);
const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
const $=id=>document.getElementById(id);
function change(id,text) {
  if($(id).textContent!==text)$(id).textContent=text;
}
export function updateTimers(economy,hour) {
  change('rotation','换单 '+clock(economy.remaining));
  const cart=economy.incoming();
  if(!cart)return;
  const g=item(cart.item);
  change('arrival',onDuty(hour,freightHours)?
    cart.origin+' → '+names[g.from]+'　'+g.name+'　'+clock(cart.seconds)+' 后到货':
    '商队休整中，06:00 继续行车');
}

export function renderGuild(root,game,p,hour,actions) {
  const {economy,state}=game,{active,latest,rep}=economy.data;
  const rank=economy.rank(),market=currentMarket(p);
  const progress=rank.next?(rank.points-rank.min)/(rank.next-rank.min)*100:100;
  const summary=rank.next?'距晋升还差 '+(rank.next-rank.points)+' 点声望':'已获最高商阶';
  const banner='<header class="rank"><div class="guild-star" aria-hidden="true">✦</div>'+
    '<div><strong>'+rank.title+'</strong>　<span>商阶 '+rank.level+'　·　行囊 '+rank.slots+' 格</span>'+
    '<div class="rep-track"><i style="width:'+progress+'%"></i></div>'+
    '<span>总声望 '+rank.points+'　·　'+summary+'</span></div></header>';
  function card(m) {
    const job=economy.order(m),g=item(job.item),held=state.bag[g.key];
    const level=rep[m]>=9?'盟友':rep[m]>=3?'熟客':'初识';
    const goal=game.destination();
    let label='接下委托',action='accept',disabled=false;
    if(job.done) {label='本期已交付';action='filled';disabled=true;}
    else if(job.pinned) {
      if(market===goal.owner) {
        if(!marketOpen(market,hour)) {label='休市 · '+hoursText({owner:market});disabled=true;}
        else if(held>=job.units) {label='交付 '+job.units+' 件';action='deliver';}
        else {label='前往采购';action='shop';}
      } else {
        label=p.walking?'引路至'+names[goal.owner]:'前往'+names[goal.owner];
        action='travel';
      }
    } else if(active) {label='已有委托';disabled=true;}
    return '<article data-owner="'+m+'"><div class="guild-place">'+
      '<img src="'+images[m]+'" alt=""><strong>'+markets[m]+'</strong>'+
      '<small>'+level+'　·　声望 '+rep[m]+'</small></div>'+
      '<section><div class="request"><strong>'+g.name+' × '+job.units+'</strong>'+
      '<b>'+job.pay+' 辉币</b></div><p>货源　'+names[g.from]+'　·　持有 '+held+' 件</p>'+
      '<p>'+(job.done?'已获声望 +3':'当地声望 +3')+(job.extra?'　·　含礼金 '+job.extra+' 辉币':'')+'</p>'+
      '<footer>'+(job.pinned?'<button data-do="cancel">撤单</button>':'')+
      '<button data-do="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button></footer></section></article>';
  }
  const last=latest && (latest.byPlayer?'护送':'商队')+'补给　'+item(latest.item).name+
    (latest.units?' +'+latest.units:' · 已满仓');
  const {transit,stored}=economy.relay.totals(),{last:imported}=economy.data.relay;
  root.innerHTML=banner+'<div class="guild-heading"><strong>两地征购</strong><span id="rotation"></span></div>'+
    '<div class="orders">'+card('town')+card('city')+'</div>'+
    '<p class="guild-rule">'+(active?'当前委托已保留，换单后仍可交货。':'每五分钟换单，每地每期收货一次。')+
    '当地声望达 3 / 9 点，交货多得 2 / 5 辉币。</p>'+
    '<div class="freight-news"><span id="arrival"></span><span>'+(last||'等待首批到货')+'</span></div>'+
    '<div class="freight-news"><span>跨城转运　车上 '+transit+' 件　驿仓 '+stored+' 件</span><span>'+
    (imported?'上批外地货抵达'+names[imported]:'首批外地货在途')+'</span></div>';
  for(const button of root.querySelectorAll('[data-do]')) {
    const owner=button.closest('article').dataset.owner,id=economy.order(owner).id;
    const op=button.dataset.do;
    button.onclick=()=>op==='shop'?actions.shop():op==='travel'?actions.travel():actions.contract(op,id);
  }
  updateTimers(economy,hour);
}
