import {nearby,available,hoursText,carried} from './ledger.js';

export function updateTurn(events) {
  const t=events.remaining;
  document.getElementById('event-clock').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}

export function renderEvents(page,game,p,hour,key,{select,visit,act}) {
  const {events,state,economy}=game;
  const e=events.get(key)??events.list()[0];
  const g=e.goal,at=nearby(p,g),ready=available(g,hour),tracked=state.tracking===e.key;
  const rows=events.list().map(item=>{
    const status=item.done?'本轮已完成':item.step?'进行中':available(item.goal,hour)?'可探索':hoursText(item.goal);
    return '<button data-event="'+item.kind+'" aria-pressed="'+(item===e)+'">'+
      '<strong>'+item.type+'</strong><small>'+status+'</small></button>';
  });
  const choices=[];
  if(!e.done) {
    if(at && ready)for(const c of e.choices) {
      let reason='';
      if(c.id==='buy') {
        if(state.coins<e.price)reason='辉币不足';
        else if(carried(state)>=economy.rank().slots)reason='行囊已满';
      }
      if(c.id==='share'&&!state.bag.wine)reason='缺少果酒';
      choices.push('<button data-choice="'+c.id+'" '+(reason?'disabled':'')+'>'+c.label+(reason?' · '+reason:'')+'</button>');
    }
    if(!at || tracked)choices.push('<button id="event-visit">'+
      (p.walking?tracked?'取消引路':'步行引路':'前往'+g.name.split(' · ')[0])+'</button>');
    if(at&&!ready)choices.push('<span>尚未开放</span>');
  }
  const status=e.done?'本轮已完成':(ready?'开放中':'未开放')+'　·　第 '+(e.step+1)+' / '+e.steps+' 步';
  page.innerHTML='<div class="event-list">'+rows.join('')+'</div><article>'+
    '<small>'+status+'　/　累计 '+e.count+' 次</small><h3>'+e.title+'</h3>'+
    '<p>'+(e.done?e.ending:e.story)+'</p><div class="objective"><strong>'+g.name+'</strong><span>'+
    hoursText(g)+(tracked?'　·　正在引路':'')+'</span></div><p class="event-pay">✧　'+e.reward+
    '</p><footer>'+choices.join('')+'</footer></article>'+
    '<aside>下轮 <time id="event-clock"></time>　·　按游玩时间轮换，保留进行中的奇遇。</aside>';
  updateTurn(events);
  for(const b of page.querySelectorAll('[data-event]'))b.onclick=()=>select('event/'+b.dataset.event);
  for(const b of page.querySelectorAll('[data-choice]'))b.onclick=()=>act(e.token,b.dataset.choice);
  const travel=page.querySelector('#event-visit');
  if(travel)travel.onclick=()=>visit(p.walking&&tracked?null:e);
}
