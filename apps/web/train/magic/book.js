import './book.css';
import {WORLD_ID} from '../atlas.js';
import {elements,spellFor,spells,tiers} from './spells.js';
import {attributes,paths,talents,specializations,level,points,talentPoints,rank,has,resolve,equipped,
  vocations,ranks,career,bonuses,vocationIssue,pointBudget,nextPoint,weaponDamage,capsFor,vitalCaps} from './growth.js';
import {skill,weaponFor} from '../combat/armory.js';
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
const pools={health:'生命',mana:'魔力',stamina:'精力'};

function crest(side) {
  const emblem=side==='warrior'?
    '<path d="M24 5 29 13 26 32H22L19 13Z M24 12V31 M14 30Q24 34 34 30L35 34 24 36 13 34Z M24 36V41 M22 42H26"/>':
    '<path d="M17 10A10 10 0 1 0 31 10Q37 22 24 23Q11 22 17 10Z M24 4 26 12 32 14 26 16 24 22 22 16 16 14 22 12Z M24 27V43 M21 30H27"/>';
  return '<svg aria-hidden="true" viewBox="0 0 48 48" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+
    '<circle cx="24" cy="24" r="18" stroke-width=".7" opacity=".42" stroke-dasharray="2 2"/>'+emblem+'</svg>';
}

function careerPage(me,job,station,phase) {
  const p=me.learn,{side,index,next}=job;
  const preview=Math.max(1,index),atMentor=station==='mentor',weapon=weaponFor(me.weapon);
  const caps=me.caps||vitalCaps(p);
  const meters=list(pools,(key,name)=>'<span class="'+key+'">'+name+'上限 <b>'+caps[key]+'</b></span>');
  const hint=!index?'再获 '+(next.xp-p.xp)+' 经验，二阶可选职业':
    !side?'已达'+job.tier+'，请选择职业立誓':
    next?'距'+next.tier+' · '+next[side]+' 还差 '+(next.xp-p.xp)+' 经验':'十阶 · '+job.title+'　已达最高阶';
  const cards=list(vocations,(key,name)=>{
    const effect=bonuses(key,preview),chosen=side===key;
    const limits=capsFor(key,preview);
    const values=list(pools,(stat,name)=>'<span>'+name+' '+limits[stat]+'</span>');
    const stats=(key==='warrior'?'武器伤害':'法术威力')+' <b>×'+ranks[preview].multiplier+'</b><br>'+
      (key==='warrior'?'减伤'+effect.guard+'% · ':'')+'回魔+'+effect.regen+'/s';
    const label=chosen?'已立誓':!index?'二阶解锁':side?(atMentor?'改誓':'导师处改誓'):'立誓';
    const locked=phase!=='peace'||me.free||vocationIssue(p,key,station);
    return '<div class="oath '+key+(chosen?' sworn':'')+'"><strong>'+crest(key)+name+'</strong><small>'+stats+'</small>'+
      '<div class="forecast">'+values+'</div>'+
      button('vocation',label+' · '+ranks[preview][key],key,disabled(locked))+'</div>';
  });
  const rows=ranks.map(({tier,level,title,warrior,mage,multiplier},i)=>{
    const cell=(key,name)=>'<span class="'+key+'" '+(key===side&&index===i?'aria-current="step"':'')+'>'+name+'</span>';
    const names=title?'<span class="origin">'+tier+'　Lv.1　'+title+'</span>':
      cell('warrior',warrior)+'<small>'+tier+'　Lv.'+level+' <b aria-label="职业倍率 '+multiplier+' 倍">×'+multiplier+'</b></small>'+cell('mage',mage);
    return '<li class="'+(i<=index?'attained':'')+'">'+names+'</li>';
  }).join('');
  const note=phase!=='peace'||me.free?'结束交战并关闭自由对战后，可调整职业与修习。':
    atMentor?'在此可改誓或重分属性。等级、法术和熟练度都会保留。':
    '可找学院导师塞蕾娜改誓或重分属性。';
  const growth=side&&next?capsFor(side,index+1):null;
  const previewText=growth?'下阶提升　'+list(pools,(key,name)=>name+' +'+(growth[key]-caps[key])+'　'):'';
  const damage=kind=>weaponDamage(p,skill(weapon,kind).damage);
  const pts=points(p),spent=pointBudget(p)-pts,threshold=nextPoint(p),available=talentPoints(p);
  return '<section class="career"><div class="limits">'+meters+'</div><p role="status">'+hint+'</p><div class="oaths">'+cards+'</div>'+
    '<ol aria-label="职业阶位">'+rows+'</ol><small>'+previewText+note+'</small></section>'+
    '<h3>属性点 · '+pts+'　<small>'+(threshold?'再获 '+(threshold-p.xp)+' 经验可得 1 点':'已获得全部属性点')+'</small></h3>'+
    (weapon?'<small>'+weapon.name+'　普攻 '+damage('attack')+' · 蓄力 '+damage('heavy')+'</small>':'')+
    '<div class="leaves">'+list(attributes,(k,v)=>button('attribute',v+'　'+p.attributes[k],k,disabled(!pts)))+'</div>'+
    (atMentor&&spent?button('retrain','重分属性 · 返还 '+spent+' 点'):'')+
    '<h3>天赋点 · '+available+'</h3><small>三级起每级可领悟一项天赋，最多三项</small><div class="leaves">'+
    list(talents,(k,v)=>button('talent',v+(p.talents.includes(k)?' ✓':''),k,disabled(p.talents.includes(k)||!available)))+'</div>'+
    '<h3>武器流派 · '+paths[p.path][0]+'</h3><small>两侧均可兼修六系。切换流派不会改变职业，装备对应武器激活加成。</small><div class="leaves">'+
    list(paths,(k,[name,desc])=>button('path','<strong>'+name+(equipped(me,k)?' · 生效':'')+'</strong><small>'+desc+'</small>',k,current(p.path===k)))+
    '</div><p>已累计 '+p.xp+' 经验。探索新区域、讨伐或前往学院修习均可获得经验。西翼训练场练武或施法每次 +4，完成六芒试炼另获 +85。</p>';
}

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
  const bookState=()=>JSON.stringify([me.learn,station,me.weapon,me.free,snapshot.phase]);
  function render(){
    if(!me?.learn)return;
    const p=me.learn,site=stations[station],job=career(p);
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
              (s.duration?' · 持续 '+s.duration/1000+' 秒':'')+(v.damage?' · '+v.damage+' 伤害':'')+(v.heal?' · '+v.heal+' 治疗':'')+
              (v.shield?' · '+v.shield+' 护盾':'')+(v.charge?' · 恢复 '+v.charge+' 魔力':'')+
              (v.burn?' · 灼烧 '+v.burnDamage+'/秒 × '+v.burn+' 秒':'')+(v.range?' · '+v.range+' 米':'')+'</small>'+
              '<small>'+(learned?'熟练 '+(p.mastery[s.id]||0):can?'✦ 研习此术':'需 Lv.2 · 亲和 3 · 导师或图书馆')+'</small>',s.id,disabled(!learned&&!can));
          }).join('')+'</div>'+
          (page?'':'<p>技能树　基础修习 → 亲和 3 → 高阶 → 研究室专精</p>'+
          '<div class="leaves">'+list(specializations,(k,v)=>button('specialize',v,element+'.'+k,
            current(p.branches?.[element]===k)+' '+disabled(station!=='lab'||!p.skills.includes(element+'3'))))+'</div>');
      }
      if(page===2)return careerPage(me,job,station,snapshot.phase);
      return '<h3>'+(site?.[2]||'苍穹魔法学院')+'</h3><p>'+(site?.[3]||'从航图选择圣辉王国 → 苍穹魔法学院。下车向北走进拱门，靠近阵纹后打开典籍。')+'</p>'+
        (station==='trial'?button('trial','开始试炼 · 已通过 '+p.trials+' 次'):'')+
        (station==='gate'?'<div class="leaves">'+list(stations,(k,v)=>k==='gate'?'':button('portal',v[2],k))+'</div>':'')+
        (station==='lab'?'<p>切到「六系」，可为已学高阶法术的元素选择迅咏或流转。整系共享该专精，可在此切换。</p>':'')+
        (['mentor','library'].includes(station)?'<div class="leaves">'+list(elements,(k,v)=>button('element',symbol(k)+'　'+v[5]+' · '+(p.affinity[k]||0)+'/3',k))+'</div>':'')+
        '<p>面向正门，西南是训练场，西北是图书馆，东北是研究室，东南是试炼厅。穿过中庭即可到达传送大厅。</p>'+
        '<h3>元素研究 · 组合技</h3><p>在 4.8 秒内命中同一目标。旅伴可接续元素，反应冷却 1.5 秒。</p><div class="leaves">'+
        pairs.map(r=>'<div>'+symbol(r.a)+' + '+symbol(r.b)+'　'+r.name+'<small>+'+r.bonus+' 伤害'+(r.root?' · '+r.root/1000+' 秒控制':'')+(r.radius?' · 范围 '+r.radius+' 米':'')+(r.heal?' · 治愈 '+r.heal:'')+'</small></div>').join('')+'</div>';
    };
    const top=book.querySelector('.folio')?.scrollTop||0,focus=document.activeElement;
    const currentXp=p.xp-job.xp,needed=job.next?job.next.xp-job.xp:0;
    book.innerHTML='<header><div><h2>苍穹典籍</h2><small>Lv.'+job.level+'　'+job.tier+' · '+job.title+'</small></div>'+
      '<small>'+(needed?'经验 '+currentXp+' / '+needed:'已满级')+'</small>'+
      button('close','×','','class="dismiss" aria-label="合上典籍"')+'</header>'+
      '<progress aria-label="等级进度" value="'+(needed?currentXp/needed:1)+'"></progress><nav>'+title.map((v,i)=>
        button('page',v+(i===2&&job.index&&!job.side?' ✦':''),i,current(page===i))).join('')+'</nav><div class="folio">'+body()+'</div>';
    book.querySelector('.folio').scrollTop=top;
    if(book.open&&focus?.dataset.magic){
      const same=[...book.querySelectorAll('button:enabled')].find(b=>
        b.dataset.magic===focus.dataset.magic&&b.dataset.key===focus.dataset.key);
      (same||book.querySelector('nav [aria-pressed=true]')).focus({preventScroll:true});
    }
    signature=bookState();
  }
  function open(growth=false){
    if(!client.connected)return online.open();
    if(!me?.learn)return notice('请更新房间中继');
    if(growth){
      station=stationAt({...world().motion.location(),mode:'field',grounded:true});
      page=2;
    } else if(me.trial)page=0;
    else if(station)page=3;
    world().motion.clear();
    book.className='panel';render();book.showModal();book.querySelector('.folio').scrollTop=0;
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
    if(op==='page'){page=+key;book.querySelector('.folio').scrollTop=0;}
    else if(op==='slot')slot=+key;
    else if(op==='element'){element=key;page=0;}
    else {
      if(snapshot.phase!=='peace'||me.free)return notice('脱离战斗并关闭自由对战后再调整修习');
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
    if(bar.hidden===show)bar.hidden=!show;
    if(!show&&(!book.open||!world().motion.onFoot||world().motion.body.mount||state?.phase!=='peace')){
      if(book.open)book.close();
      return;
    }
    const p=world().motion.location();
    station=stationAt({...p,mode:'field',grounded:world().motion.body.grounded});
    if(book.open&&me?.learn&&signature!==bookState())render();
    if(!show)return;
    ready=!!(canAct&&me?.learn&&!me.action&&me.health&&me.ready<=state.at);
    for(let i=0;i<slots.length;i++){
      const button=bar.children[i+1],cool=(me?.cd?.[slots[i]]||0)-now;
      const blocked=client.connected&&(!ready||cool>0);
      if(button.disabled!==blocked)button.disabled=blocked;
      const tick=cool>0?(cool/1000).toFixed(1):'';
      if(button.lastChild.textContent!==tick)button.lastChild.textContent=tick;
    }
    const t=me?.trial,mark=foe?.mark;
    const caption=t?'试炼 '+Math.max(0,Math.ceil((t.end-now)/1000))+'s · '+t.steps.map((k,i)=>i<t.count?'✓':elements[k][0]).join(' → '):
      station?stations[station][2]+' · 打开典籍':onDeck(p.x,p.z)?'北行入学院 · 靠近法阵':
      mark?.end>now?elements[mark.element][0]+'附着 '+((mark.end-now)/1000).toFixed(1)+'s':me?.buff?.end>now?'强化 '+Math.ceil((me.buff.end-now)/1000)+'s':
      me?.learn&&!me.learn.vocation&&me.learn.xp>=ranks[1].xp&&state.phase==='peace'?'二阶已解锁 · 典籍 → 成长':'';
    if(bar.lastChild.textContent!==caption)bar.lastChild.textContent=caption;
  }
  return {key,update,openGrowth:()=>open(true),close(){book.close();}};
}
