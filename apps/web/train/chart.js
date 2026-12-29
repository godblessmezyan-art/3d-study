import {bell} from './bell/grade.js';
import {places,posts,nations} from './war/atlas.js';
import {sites} from './ecology/sites.js';
import {highlights} from './ecology/frontier.js';
import {academy} from './magic/campus.js';
import {arena} from './combat/grounds.js';
import { closest, provinceAt, site, capitals, SCALE, randomAt, WORLD } from './atlas.js';
import { distance } from './navigation.js';
import { streetMap } from './heritage/street-map.js';
import { withinCapital } from './heritage/highcity/terraces.js';
import {createJournal} from './saints/journal.js';
import {createExploration} from './geology/exploration.js';

export function createChart(drive, player, onDepart, notify, network, war) {
  const t=drive.train;
  const $=id=>document.getElementById(id);
  const chart=$('route'), plane=$('plane'), found=new Set();
  const journal=createJournal(chart,player,onDepart,notify,network);
  const exploration=createExploration(chart,player,onDepart,notify);
  try {
    for(const id of JSON.parse(localStorage.getItem('skybound.visited') || '[]')) found.add(id);
  } catch { /* Private session. */ }
  let center=capitals[0], selected=center, rows, now, lastDiscovery='';
  let local;
  function toggleCity(show) {
    chart.classList.toggle('local',show);
    $('route-title').textContent=show?'曙光王都':'世界航图';
    $('districts').textContent=show?'世界航图':'王都街图';
    chart.querySelector('.legend span').textContent=show?'▲ 你的位置　·　上北下南':'▲ 所在位置　┄ 商船航线';
    local=show?streetMap(plane,player(),capitals[0]):null;
    if(!show) paint();
  }
  $('districts').onclick=()=>toggleCity(!local);
  function paint() {
    rows=[];
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) rows.push(site(center.i+i,center.j+j));
    const toXY=p=>[(p.x-center.x)/SCALE*186+300,(p.z-center.z)/SCALE*115+186];
    const paths=[], labels=[], contours=[];
    for(const s of rows) {
      const [x,y]=toXY(s);
      for(const [i,j] of [[1,0],[0,1]]) {
        const [u,v]=toXY(site(s.i+i,s.j+j));
        paths.push('<path d="M'+x+' '+y+' Q'+((x+u)/2-20)+' '+((y+v)/2-23)+' '+u+' '+v+'"/>');
      }
      for(let ring=0;ring<6;ring++) {
        let path='';
        for(let k=0;k<80;k++) {
          const a=k*Math.PI/40, r=1+.1*Math.sin(a*4+s.seed*11)+.06*Math.cos(a*7+s.kind)+randomAt(k,ring,s.kind)*.04;
          path+=(k?'L':'M')+(x+(45+ring*11)*r*Math.cos(a)).toFixed(1)+' '+(y+(23+ring*8)*r*Math.sin(a)).toFixed(1);
        }
        contours.push('<path d="'+path+'Z" fill="'+s.color+'" fill-opacity=".021" stroke="'+s.color+'" stroke-opacity=".12" stroke-width=".7"/>');
      }
      labels.push('<button data-id="'+s.id+'" style="--hue:'+s.color+';left:'+x/6+'%;top:'+y/3.72+'%"><i></i>'+s.name+'<small>'+(found.has(s.id)?'✦ ':'')+s.capital+'</small></button>');
    }
    plane.innerHTML='<svg viewBox="0 0 600 372" preserveAspectRatio="none">'+contours.join('')+
      '<g stroke="#f3d697" stroke-dasharray="3 5" opacity=".57" fill="none">'+paths.join('')+'</g></svg>'+
      labels.join('')+'<span id="locator" title="所在位置">▲</span>';
    for(const el of plane.querySelectorAll('button')) el.onclick=()=>choose(rows.find(s=>s.id===el.dataset.id));
    $('continent').textContent=WORLD+'　/　'+center.continent;
    choose(selected);
    now=0;
  }
  function choose(s) {
    selected=s;
    exploration.choose(s);
    for(const b of plane.querySelectorAll('button')) b.setAttribute('aria-current',String(s.id===b.dataset.id));
    $('city').textContent=s.capital;
    $('mere-view').hidden=player().walking || s.id!==capitals[0].id;
    $('academy-view').hidden=$('arena-view').hidden=$('mere-view').hidden;
    $('valley-view').hidden=$('mere-view').hidden;
    $('saints-open').hidden=s.id!==capitals[0].id;
    $('adventure-open').hidden=s.id!==capitals[0].id;
    $('frost-view').hidden=player().walking || s.id!==capitals[3].id;
    $('lore').textContent=s.lore;
    $('wonder').textContent=(found.has(s.id)?'已发现 · ':'待发现 · ')+s.landmark;
    now=0;
  }
  function open() {
    center=closest(player().x,player().z);
    selected=t.destination || center;
    if(t.destination) center=selected;
    const city=player().walking && center.id===capitals[0].id && withinCapital(player().x,player().z);
    $('districts').hidden=!city;
    toggleCity(city);
    $('depart').hidden=$('warp').hidden=player().walking;
    $('bell-view').hidden=player().walking;
    $('abort').hidden=!t.destination;
    chart.showModal();
    update();
  }
  $('depart').onclick=()=>{chart.close();onDepart(selected,false);};
  $('warp').onclick=()=>{chart.close();onDepart(selected,true);};
  $('academy-view').onclick=()=>{chart.close();onDepart(academy,true,'landmark');};
  $('arena-view').onclick=()=>{chart.close();onDepart(arena,true,'landmark');};
  $('bell-view').onclick=()=>{chart.close();onDepart(bell,true,'bell');};
  $('mere-view').onclick=()=>{chart.close();onDepart(capitals[0],true,'mere');};
  $('valley-view').onclick=()=>{chart.close();onDepart(capitals[0],true,'valley');};
  $('frost-view').onclick=()=>{chart.close();onDepart(capitals[3],true,'frost');};
  $('abort').onclick=()=>{chart.close();drive.stop();notify('已取消航线，正在悬停');};
  $('home').onclick=()=>{center=capitals[0];selected=center;paint();};
  $('here').onclick=()=>{center=closest(player().x,player().z);selected=center;paint();};
  for (const el of chart.querySelectorAll('[data-pan]')) el.onclick=()=>{
    const [di,dj]=el.dataset.pan.split(',').map(Number);
    center=site(center.i+di*3,center.j+dj*3);selected=center;paint();
  };
  function update() {
    const p=player(), area=provinceAt(p.x,p.z), s=area.capital;
    journal.update(p);
    exploration.update(p,s);
    if(distance(p,s)<260 && Math.abs(p.y-s.y)<136 && s.id!==lastDiscovery && !found.has(s.id)) {
      found.add(s.id);lastDiscovery=s.id;
      try {localStorage.setItem('skybound.visited',JSON.stringify([...found].slice(-1600)));} catch {}
      notify('发现地标　✦　'+s.landmark);
    }
    if(!chart.open || performance.now()-now<150) return s;
    now=performance.now();
    if(local) {
      local.update(p);
      return s;
    }
    if(center.id===s.id && !local){
      const {a,b}=area;
      const zone=(b<0?'北':b>0?'南':'')+(a<0?'西':a>0?'东':'');
      const outer=Math.max(Math.abs(a),Math.abs(b))===2;
      $('continent').textContent=WORLD+'　/　'+s.continent+'　/　'+(zone?zone+(outer?'境':'部'):'王畿');
    }else $('continent').textContent=WORLD+'　/　'+center.continent;
    if(war?.state){
      const {war:battle,event,lands}=war.state;
      const markers=posts.filter(q=>lands[q.id].owner!==q.home&&q.id!==battle?.post)
        .map(q=>['occupied',q,nations[lands[q.id].owner]]);
      if(battle)markers.push(['battle',places.get(battle.post)]);
      if(event)markers.push(['quest',event]);
      const seen=new Set();
      for(const [kind,point,owner] of markers) {
        const key=owner?point.id:kind;
        let el=plane.querySelector('.war-marker.'+key);
        const x=50+(point.x-center.x)*31/SCALE,y=50+(point.z-center.z)*30.91/SCALE;
        if(x<2||x>98||y<2||y>98)continue;
        if(!el){
          el=document.createElement('span');el.className='war-marker '+key;
          el.textContent=owner?'⚑':kind==='battle'?'⚔':'✧';el.tabIndex=0;el.setAttribute('role','button');
          el.onclick=()=>war.open(kind==='quest'?'quests':'front',owner?.id!=null?key:undefined);
          el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();}};
          plane.append(el);
        }
        seen.add(el);
        if(owner)el.style.background=owner.dye;
        el.title=point.name+(owner?' · '+owner.name+'管辖':'');
        el.setAttribute('aria-label',el.title);
        el.style.left=x+'%';el.style.top=y+'%';
        const overlap=kind==='quest'&&markers.some(([k,q])=>k!=='quest'&&distance(q,point)<800);
        el.style.marginTop=overlap?(y>80?'-31px':'31px'):'';
      }
      for(const el of plane.querySelectorAll('.war-marker'))if(!seen.has(el))el.remove();
    }else for(const el of plane.querySelectorAll('.war-marker'))el.remove();
    const x=50+(p.x-center.x)*31/SCALE, y=50+(p.z-center.z)*30.91/SCALE;
    Object.assign($('locator').style,{left:x+'%',top:y+'%',transform:'translate(-50%,-50%) rotate('+t.heading+'deg)'});
    const d=distance(p,selected.port);
    $('distance').textContent=d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km';
    $('visited').textContent='已发现 '+found.size+' 处地标';
    return s;
  }
  function visitQuest(area) {
    journal.cancel();
    if(area==='valley')onDepart(capitals[0],true,'valley');
    else {
      const site=[...sites,...highlights,...network().landmarks,...network().settlements].find(p=>p.key===area);
      if(site)onDepart(site,true,'landmark');
    }
  }
  return {open,update,visitQuest,cancelGuide:journal.cancel};
}
