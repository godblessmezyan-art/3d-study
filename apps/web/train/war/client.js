import './style.css';
import {places,posts,nations,roles,rank,range,pair,district,sites,frontier} from './atlas.js';
import {town} from '../valley/plan.js';
import {city} from '../marches/plan.js';
import {vehicleModels} from '../vehicle/flight.js';
const $=id=>document.getElementById(id);
const badge=n=>'<i style="--dye:'+n.dye+';color:'+n.color+'">'+n.crest+'</i>';
const button=(action,label,lock=false)=>'<button data-order="'+action+'" '+(lock?'disabled':'')+'>'+label+'</button>';
const events={
  escort:['战略物资护送','目标上空出航，按 M 完成护送商队，抵港时留在目标 480 米内。'],
  pirate:['空中海盗','在目标 480 米内出航，按 M 完成破晓清剿。'],
  boss:['世界首领入侵','前往赤焰火口，下车后用 V 讨伐熔焰古龙。'],
  muster:['军事集结','下车到军旗 16 米内报到，协助整队。'],
  raid:['边境袭击','下车到军旗 16 米内报告敌情，补回损失。'],
  conference:['外交会议','下车到目标 16 米内递交使团国书。']
};
const nationList=Object.values(nations);
function trade(s,me){
  const changes={};
  for(const [key,{x,z}] of Object.entries({town,city})) {
    const id=district(x,z).id,l=s.lands[id];
    const closed=!me.peace&&me.wanted[l.owner]>=20;
    const war=s.war?.post===id||l.owner!==0;
    changes[key]={tariff:war?2:0,supply:war?-1:l.caravans>=6&&l.stock>80?1:0,closed};
  }
  return changes;
}
export function createWarClient({client,world,notice,release,visit,combat}) {
  const panel=document.createElement('dialog');
  panel.id='campaign';panel.className='panel';panel.setAttribute('aria-label','八国纷争');
  panel.innerHTML=`<header><div><small>晨星大陆　/　军情图志</small><h2>八国纷争</h2></div>
    <div id="allegiance"></div><button class="dismiss" data-order="close" aria-label="关闭">×</button></header>
    <nav>${button('front','边境战报')}${button('countries','国家关系')}${button('quests','国家委托')}</nav>
    <div id="war-filter"><select aria-label="选择据点" id="war-post">${posts.map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('')}</select>
    <select aria-label="选择国家" id="war-country">${nationList.map(n=>'<option value="'+n.id+'">'+n.name+'</option>').join('')}</select>
    <select aria-label="选择身份" id="war-role">${roles.slice(1).map(r=>'<option>'+r+'</option>').join('')}</select></div>
    <section id="war-content"></section><footer id="war-hint" role="status"></footer>`;
  document.body.append(panel);
  let s,me,readonly=false,units=[],tab='front',next=0,warned='',feedback=0;
  const post=$('war-post'),country=$('war-country'),role=$('war-role');
  function paint() {
    if(!panel.open)return;
    for(const b of panel.querySelectorAll('nav button'))b.setAttribute('aria-selected',b.dataset.order===tab);
    const p=places.get(post.value),n=nations[+country.value],w=s?.war;
    const connected=!!s&&client.connected;
    post.hidden=tab!=='front';country.hidden=role.hidden=tab!=='countries';
    $('allegiance').textContent=me?(nations[me.nation]?.name||'中立')+' · '+me.role+'　'+me.marks+' 勋章':'离线';
    let body='';
    if(!connected)body='<h3>自由旅人</h3><p>建房后可独自探索，也能邀请一位旅伴。军情随房间保存，默认和平旅行。</p>'+button('connect','创建或连接房间');
    else if(tab==='front') {
      const l=s.lands[p.id],owner=nations[l.owner],enemy=frontier(s,p),local=w?.post===p.id;
      const cooldown=Math.max(0,(s.last?.cooldown||0)-s.time,(s.relations[pair(p.home,enemy)]?.until||0)-s.time);
      const side=army=>'<div>'+badge(nations[army.id])+'<b>'+nations[army.id].name+' · '+army.action+'</b><small>兵力 '+Math.ceil(army.count)+'　士气 '+Math.round(army.morale)+'　补给 '+Math.round(army.supply)+'</small></div>';
      const changed=s.last?.post===p.id;
      body='<div class="war-line">'+badge(owner)+'<div><h3>'+p.name+'</h3><small>'+owner.name+'管辖　·　'+p.kind+'　'+p.x+' / '+p.z+'</small></div>'+button('visit','前往上空')+'</div>'+
        '<p>驻军 '+l.guard+'　防御 '+Math.ceil(l.defense)+'　补给 '+Math.ceil(l.supply)+'　物资 '+Math.ceil(l.stock)+'　繁荣 '+l.prosperity+'　商队 '+l.caravans+'</p>';
      if(local) {
        body+='<div class="war-line"><b>'+w.goal+' · '+w.phase+'</b><small>'+w.terrain+'　'+(w.storm?'风暴':w.night?'夜间':'白昼')+'　余 '+(w.end-s.time)+' 秒</small></div>'+
          '<div class="war-armies">'+side(w.attack)+side(w.defend)+'</div><progress max="100" value="'+l.control+'"></progress>'+
          '<p>攻方控制 '+Math.floor(l.control)+'%　·　个人贡献 '+me.points+'　'+(me.peace?'和平旅行':'⚠ 已应征，迎击后敌军会反击')+'</p>'+
          (me.peace?button('serve','为本国应征',![w.attack.id,w.defend.id].includes(me.nation))+button('countries','选择阵营'):
          button('supply',me.ready>s.time?'整理补给 '+(me.ready-s.time)+' 秒':'运送补给 ＋12',me.ready>s.time)+button('peace','恢复和平'))+
          '<p>下车到军旗 15 米内补给，或按 V 拔出武器，点「迎击」。也可从列车按 Y 出航，再按 M 接边境舰队战。</p>';
      } else {
        if(changed)body+='<p>上次战报　'+nations[s.last.winner].name+'获胜'+(me.paid===s.last.id?'　贡献 '+me.points+'　勋章 +'+me.reward:'')+'</p>';
        body+=w?button('focus','查看战场 · '+places.get(w.post).name):
          enemy==null?'<p>外围防线完好，王城安全。</p>':
          '<p>'+nations[p.home].name+' × '+nations[enemy].name+'　'+s.relations[pair(p.home,enemy)].stance+'</p>'+
          button('muster',cooldown?'休整 '+cooldown+' 秒':'响应边境集结',cooldown>0);
        const localSites=sites.filter(t=>t.post===p.id);
        body+='<p>辖区共 '+p.links+' 处节点　'+localSites.slice(0,5).map(t=>t.name).join(' · ')+'</p>';
      }
    } else if(tab==='countries'){
      const a=s.states[n.id];
      body='<div class="war-line">'+badge(n)+'<div><h3>'+n.name+' · '+a.order+'</h3><small>'+n.special+'　'+vehicleModels[n.model].name+'</small></div></div>'+
        '<p>军力 '+n.military+'　陆军 '+n.army+'　空军 '+n.air+'　魔法 '+n.magic+'　人口 '+n.population+
        '<br>经济 '+n.wealth+'　资源 '+Math.floor(a.resources)+'　稳定 '+Math.floor(a.stability)+'　影响 '+n.influence+'</p>'+
        '<div class="war-pairs">'+nationList.filter(b=>b!==n).map(b=>'<span>'+b.name+' <b>'+s.relations[pair(n.id,b.id)].stance+'</b></span>').join('')+'</div>'+
        '<p>'+rank(me.rep[n.id])+' · 声望 '+me.rep[n.id]+'　通缉 '+me.wanted[n.id]+'　'+(me.peace?'和平通行':me.wanted[n.id]>=20?'贸易管制':'可通行')+'</p>'+
        button('join','加入或转职',me.side!=null)+button('leave','退出阵营',me.nation==null||me.side!=null)+button('pardon','赦免 · 10 勋章',me.marks<10)+
        (me.peace?'':button('peace','恢复和平'))+'<p>和平旅行每 15 秒降低 1 点通缉。通缉达到 20 或声望低于 −10 时暂停征召。停战后可退出。</p>';
    } else {
      const e=s.event,[title,hint]=events[e.kind],accepted=me.quest===e.id;
      body='<div class="war-line">'+badge(nations[e.nation])+'<div><h3>'+title+'</h3><small>'+e.name+'　'+e.weather+'　余 '+(e.end-s.time)+' 秒</small></div></div>'+
        '<p>'+hint+'</p><p>奖励　声望 +12　勋章 +15　通缉 −12</p>'+
        (me.completed===e.id?'<b>本期委托已结算</b>':accepted?button('destination','前往目标')+(['raid','conference','muster'].includes(e.kind)?button('report','交付委托'):''):button('accept','接取委托'));
    }
    const main=$('war-content');
    if(main.innerHTML!==body)main.innerHTML=body;
    if(readonly)$('war-hint').textContent='存档异常，阵营操作暂停';
    else if(performance.now()>feedback)$('war-hint').textContent=connected?'国家战争与自由对战分开结算。和平旅人可绕行或观战。':'按 N 或从航图进入军情图志';
  }
  function open(page='front',focus=s?.war?.post){
    if(combat.active)return notice('请先撤离战斗');
    $('route').close();release();tab=page;
    if(focus)post.value=focus;
    if(me?.nation!=null)country.value=me.nation;
    if(!panel.open)panel.showModal();
    paint();
  }
  panel.onchange=paint;
  panel.onclick=e=>{
    const cmd=e.target.closest('button')?.dataset.order;
    if(!cmd)return;
    if(cmd==='close')return panel.close();
    if(cmd==='connect'){client.join(client.room);return;}
    if(['front','countries','quests'].includes(cmd)){tab=cmd;paint();return;}
    if(cmd==='focus'){post.value=s.war.post;paint();return;}
    if(cmd==='visit'||cmd==='destination'){panel.close();return visit(cmd==='visit'?places.get(post.value):s.event);}
    client.war({action:cmd,post:post.value,war:s.war?.id,nation:cmd==='serve'||cmd==='supply'?me.nation:+country.value,
      role:role.value,event:s.event.id});
  };
  $('war-open').onclick=()=>open();
  function handle(e) {
    if(e.type==='army'){units=e.units;return;}
    if(e.type==='denied'&&panel.open){feedback=performance.now()+3500;$('war-hint').textContent=e.reason;return;}
    if(e.type==='war') {
      if(me&&e.me.marks>me.marks)notice('阵营奖励　勋章 +'+(e.me.marks-me.marks));
      s=e.frame;me=e.me;
      readonly=e.readonly;
    } else if(!client.connected){s=me=null;units=[];readonly=false;}
    world()?.adventure.economy.marketsAtWar(s?trade(s,me):{});
    paint();
  }
  function update(){
    const view=world().war;
    view.frame=s;view.me=me;view.units=units;
    if(!s||performance.now()<next)return;
    next=performance.now()+600;
    const p=world().motion.location(),site=district(p.x,p.z);
    const owner=site&&s.lands[site.id].owner;
    const threat=!me.peace&&(me.wanted[owner]>=20||s.war&&owner!==me.side&&range(p,places.get(s.war.post))<180);
    if(threat&&warned!==site?.id)notice('⚠ '+nations[owner].name+' 敌对地区　按 N 可恢复和平');
    warned=threat?site?.id:'';
  }
  function dialogue(p,line) {
    const area=district(p.x,p.z),l=area&&s?.lands[area.id];
    if(!l)return line;
    return line+'　'+nations[l.owner].name+'驻防。'+(s.war?.post===area.id?'前线缺人手，商队停运了。':l.stock<35?'物资短缺，行商正等援军。':'商路畅通。');
  }
  return {open,handle,update,dialogue,get state(){return s;},get me(){return me;},get units(){return units;}};
}
