import './book.css';
import {WORLD_ID} from '../atlas.js';
import {elements,spellFor,spells,tiers} from './spells.js';
import {attributes,paths,talents,specializations,level,points,rank,has,resolve,equipped} from './growth.js';
import {pairs} from './reactions.js';
import {stationAt,stations,onDeck} from './campus.js';

const keys=['Z','C','N','Y'];
const title=['六系','探索','成长','学院'];
const storage='skybound.spells.'+WORLD_ID;
const button=(id,label,value='',extra='')=>'<button data-magic="'+id+'" data-key="'+value+'" '+extra+'>'+label+'</button>';
const list=(obj,draw)=>Object.entries(obj).map(([k,v])=>draw(k,v)).join('');
const symbol=element=>'<span style="color:'+elements[element][1]+'">'+elements[element][0]+'</span>';
const disabled=test=>test?'disabled':'';
const current=test=>'aria-pressed="'+test+'"';

export function createSpellBook({world,send,notice,online,client,hud}){
  const bar=document.createElement('div'),book=document.createElement('dialog');
  bar.id='runes';book.id='grimoire';
  book.setAttribute('aria-label','魔法典籍');
  hud.append(bar);document.body.append(book);
  let page=0,element='fire',slot=0,signature='',me,snapshot,station,ready=false;
  const slots=['fire0','ice0','light1','storm2'];
  try {
    const saved=JSON.parse(localStorage.getItem(storage));
    slots.forEach((_,i)=>{if(spellFor(saved?.[i]))slots[i]=saved[i];});
  }catch{}
  function belt(){
    bar.innerHTML=button('open','✧ 典籍 <kbd>U</kbd>')+slots.map((id,i)=>{
      const s=spellFor(id);
      return button('cast','<kbd>'+keys[i]+'</kbd>'+s.name+'<small></small>',i,'style="--rune:'+s.color+'"');
    }).join('')+'<output></output>';
  }
  belt();
  const canLearn=s=>['mentor','library'].includes(station)&&level(me.learn)>=2&&(me.learn.affinity[s.element]||0)>=3;
  function render(){
    if(!me?.learn)return;
    const p=me.learn,lv=level(p),site=stations[station];
    const body=()=>{
      if(page<2) {
        const choices=spells.filter(s=>page?s.world:!s.world&&s.element===element);
        return '<div class="slots">'+slots.map((id,i)=>button('slot',keys[i]+' · '+spellFor(id).name,i,current(slot===i))).join('')+'</div>'+
          (page?'':'<div class="elements">'+list(elements,(k)=>button('element',symbol(k),k,current(element===k)))+'</div>')+
          '<p>选下方技能装入 '+keys[slot]+' 位'+(page?' · 野外探索':'　'+symbol(element)+' 亲和 '+(p.affinity[element]||0))+'</p>'+
          '<div class="leaves">'+choices.map(s=>{
            const learned=has(p,s),v=resolve(me,s,snapshot.at),can=canLearn(s);
            return button(learned?'slotSpell':'learn',
              '<strong>'+symbol(s.element)+'　'+s.name+' <small>'+(tiers[s.tier]||'探索')+' · Lv.'+rank(p,s.id)+'</small></strong>'+
              '<span>'+s.description+'</span><small>'+v.mana+' 魔力 · '+(v.windup/1000).toFixed(2)+' 秒施法 · '+Number((v.cooldown/1000).toFixed(2))+' 秒冷却'+
              (s.duration?' · 持续 '+s.duration/1000+' 秒':'')+(v.damage?' · '+v.damage+' 伤害':'')+(v.range?' · '+v.range+' 米':'')+'</small>'+
              '<small>'+(learned?'熟练 '+(p.mastery[s.id]||0):can?'✦ 研习此术':'需 Lv.2 · 亲和 3 · 导师或图书馆')+'</small>',s.id,disabled(!learned&&!can));
          }).join('')+'</div>'+
          (page?'':'<p>技能树　基础修习 → 亲和 3 → 高阶 → 研究室专精</p>'+
          '<div class="leaves">'+list(specializations,(k,v)=>button('specialize',v,element+'.'+k,
            current(p.branches?.[element]===k)+' '+disabled(station!=='lab'||!p.skills.includes(element+'3'))))+'</div>');
      }
      if(page===2)return '<p>流派随时可换，装备对应武器激活加成。各系法术可混搭。</p><div class="leaves">'+
        list(paths,(k,[name,desc])=>button('path','<strong>'+name+(equipped(me,k)?' · 生效':'')+'</strong><small>'+desc+'</small>',k,current(p.path===k)))+
        '</div><p>属性点 '+points(p)+'　·　升级可分配</p><div class="leaves">'+list(attributes,(k,v)=>button('attribute',v+'　'+p.attributes[k],k,disabled(!points(p))))+
        '</div><p>天赋点 '+Math.max(0,lv-2-p.talents.length)+'　·　三级起每级一点</p><div class="leaves">'+
        list(talents,(k,v)=>button('talent',v+(p.talents.includes(k)?' ✓':''),k,disabled(p.talents.includes(k)||lv<=p.talents.length+2)))+'</div>';
      return '<h3>'+(site?.[2]||'苍穹魔法学院')+'</h3><p>'+(site?.[3]||'从航图选择圣辉王国 → 苍穹魔法学院。下车向北走进拱门，靠近阵纹后打开典籍。')+'</p>'+
        (station==='trial'?button('trial','开始试炼 · 已通过 '+p.trials+' 次'):'')+
        (station==='gate'?'<div class="leaves">'+list(stations,(k,v)=>k==='gate'?'':button('portal',v[2],k))+'</div>':'')+
        (station==='lab'?'<p>切到「六系」，可为已学高阶法术的元素选择迅咏或流转。整系共享该专精，可在此切换。</p>':'')+
        (['mentor','library'].includes(station)?'<div class="leaves">'+list(elements,(k,v)=>button('element',symbol(k)+'　'+v[5]+' · '+(p.affinity[k]||0)+'/3',k))+'</div>':'')+
        '<p>面向正门，西南是训练场，西北是图书馆，东北是研究室，东南是试炼厅。穿过中庭即可到达传送大厅。</p>'+
        '<h3>元素研究 · 组合技</h3><p>在 4.8 秒内命中同一目标。旅伴可接续元素，反应冷却 1.5 秒。</p><div class="leaves">'+
        pairs.map(r=>'<div>'+symbol(r.a)+' + '+symbol(r.b)+'　'+r.name+'<small>+'+r.bonus+' 伤害'+(r.root?' · '+r.root/1000+' 秒控制':'')+(r.radius?' · 范围 '+r.radius+' 米':'')+(r.heal?' · 治愈 '+r.heal:'')+'</small></div>').join('')+'</div>';
    };
    const top=book.scrollTop;
    book.innerHTML='<header><div><h2>苍穹典籍</h2><small>Lv.'+lv+' '+paths[p.path][0]+'　经验 '+p.xp+(lv<31?' / '+lv*lv*40:' · 满级')+'</small></div>'+
      button('close','×','','class="dismiss" aria-label="合上典籍"')+'</header><nav>'+title.map((v,i)=>button('page',v,i,current(page===i))).join('')+'</nav>'+body();
    book.scrollTop=top;
    signature=JSON.stringify([p,station,me.weapon]);
  }
  function open(){
    if(!client.connected)return online.open();
    if(!me?.learn)return notice('请更新房间中继');
    if(station&&!me.trial)page=3;
    if(me.trial)page=0;
    world().motion.clear();
    book.className='panel';render();book.showModal();book.scrollTop=0;
  }
  function cast(i){
    if(!client.connected)return online.open();
    if(!ready||bar.children[i+1].disabled)return;
    const s=spellFor(slots[i]);
    if(!has(me.learn,s))return notice('先到学院研习此术');
    world().magic.predict(s,world().motion.location());
    send('cast',{spell:s.id});
  }
  bar.onclick=book.onclick=e=>{
    e.stopPropagation();
    const b=e.target.closest('[data-magic]');
    if(!b)return;
    const {magic:op,key}=b.dataset;
    if(op==='open')return open();
    if(op==='close')return book.close();
    if(op==='cast')return cast(+key);
    if(op==='slotSpell'){
      slots[slot]=key;
      try {localStorage.setItem(storage,JSON.stringify(slots));}catch{}
      belt();book.close();return;
    }
    if(op==='page')page=+key;
    else if(op==='slot')slot=+key;
    else if(op==='element'){element=key;page=0;}
    else {
      if(snapshot.phase!=='peace')return notice('脱离战斗后再调整修习');
      if(me.action||me.ready>snapshot.at)return notice('动作结束后再修习');
      send(op,{key});
      if(op==='trial'||op==='portal')book.close();
      return;
    }
    render();
  };
  book.onkeydown=e=>{if(e.code==='KeyU'&&!e.repeat){e.preventDefault();book.close();}};
  function key(e){
    if(bar.hidden)return false;
    const i=keys.findIndex(k=>e.code==='Key'+k);
    if(i<0&&e.code!=='KeyU')return false;
    e.preventDefault();
    if(!e.repeat)i<0?open():cast(i);
    return true;
  }
  function update(show,mine,state,now,canAct,foe){
    me=mine;snapshot=state;
    bar.hidden=!show;
    if(!show){if(book.open)book.close();return;}
    const p=world().motion.location();
    station=stationAt({...p,mode:'field',grounded:world().motion.body.grounded});
    if(book.open&&me?.learn&&signature!==JSON.stringify([me.learn,station,me.weapon]))render();
    ready=!!(canAct&&me?.learn&&!me.action&&me.health&&me.ready<=state.at);
    for(let i=0;i<slots.length;i++){
      const button=bar.children[i+1],cool=(me?.cd?.[slots[i]]||0)-now;
      button.disabled=!!(client.connected&&(!ready||cool>0));
      const tick=cool>0?(cool/1000).toFixed(1):'';
      if(button.lastChild.textContent!==tick)button.lastChild.textContent=tick;
    }
    const t=me?.trial,mark=foe?.mark;
    const caption=t?'试炼 '+Math.max(0,Math.ceil((t.end-now)/1000))+'s · '+t.steps.map((k,i)=>i<t.count?'✓':elements[k][0]).join(' → '):
      station?stations[station][2]+' · 打开典籍':onDeck(p.x,p.z)?'北行入学院 · 靠近法阵':
      mark?.end>now?elements[mark.element][0]+'附着 '+((mark.end-now)/1000).toFixed(1)+'s':me?.buff?.end>now?'强化 '+Math.ceil((me.buff.end-now)/1000)+'s':'';
    if(bar.lastChild.textContent!==caption)bar.lastChild.textContent=caption;
  }
  return {key,update,close(){book.close();}};
}
