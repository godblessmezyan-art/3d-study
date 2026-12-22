import {landmarks as original} from './plan.js';
import {landmarks as east,settlements} from '../marches/plan.js';
import {WORLD_ID} from '../atlas.js';
import {WORLD_CONFIG,worldId,stableEntityId,chunkOf} from '../world-config.js';
import {district} from '../valley/plan.js';
import {settlements as country,seed} from '../country/plan.js';
import {countryMap} from '../country/map.js';

const chapters=[original,east,settlements,country],places=chapters.flat();
const pictures=import.meta.glob(['./*.jpg','../marches/*.jpg'],{query:'?url',import:'default',eager:true});
const distance=(p,[x,z])=>Math.hypot(p.x-x,p.z-z);
const directions=['北','东北','东','东南','南','西南','西','西北'];
const $=id=>document.getElementById(id);

export function createJournal(chart,player,depart,notify,network) {
  const panel=$('saints'),cards=$('saints-cards'),go=$('saints-go'),guide=$('trail-guide');
  const key='skybound.saints.'+WORLD_ID,seen=new Set();
  const countryKey='skybound.country.'+WORLD_ID+'.'+seed;
  const atlas=$('country-map');
  let showMap;
  const tabs=Array.from($('saints-sections').children);
  let selected=original[0],target=null,last=-Infinity,route=null;
  try {
    const saved=localStorage.getItem(key);
    const ids=JSON.parse(saved || '[]');
    for(const p of places) if(!p.country&&ids.includes(p.id)) seen.add(p.id);
    if(saved===null && WORLD_CONFIG.generatorVersion===7) {
      // The six existing shrines kept their position, but versioned IDs changed.
      const config={...WORLD_CONFIG,generatorVersion:6};
      const old=JSON.parse(localStorage.getItem('skybound.saints.'+worldId(config))||'[]');
      for(const p of original) {
        const prior=stableEntityId({regionId:district,chunkId:chunkOf(p.x,p.z).id,
          entityType:'landmark',localOrdinal:p.key,config});
        if(old.includes(prior)) seen.add(p.id);
      }
      if(seen.size) localStorage.setItem(key,JSON.stringify([...seen]));
    }
  } catch { /* Private session. */ }
  try {
    const ids=JSON.parse(localStorage.getItem(countryKey)||'[]');
    for(const p of country)if(ids.includes(p.id))seen.add(p.id);
  } catch { /* Private session. */ }
  const progress=(outer=false)=>{
    const list=outer?country:places.filter(p=>!p.country);
    return list.filter(p=>seen.has(p.id)).length+' / '+list.length;
  };
  function count() {
    $('saints-count').textContent='已发现 '+progress(!atlas.hidden);
    $('saints-open').textContent='✧　圣辉巡礼　'+progress()+'　›';
  }
  count();
  function select(p) {
    selected=p;
    if(p.country)showMap(p);
    for(const button of cards.children) {
      button.setAttribute('aria-pressed',String(button.dataset.landmark===p.key));
    }
    const visitor=player(),d=Math.round(distance(visitor,p.entrance));
    $('saints-place').textContent=p.name+'　·　'+p.rarity+'　·　相距 '+d+' m';
    $('saints-lore').textContent=p.country?p.lots.length+' 栋建筑　·　'+p.lore:p.lore;
    go.textContent=visitor.walking?(p===target?'取消引路':'步行引路'):'俯瞰此地';
  }
  function chapter(index,choice=chapters[index][0]) {
    tabs.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    cards.replaceChildren();
    atlas.hidden=chapters[index]!==country;
    count();
    if(!atlas.hidden){
      showMap??=countryMap(atlas,player,seen,select);
      return select(choice);
    }
    cards.classList.toggle('towns',choice.town===true);
    for(const site of chapters[index]) {
      const button=document.createElement('button');
      button.dataset.landmark=site.key;
      const image=document.createElement('img'),label=document.createElement('span');
      image.src=pictures[(index?'../marches/':'./')+site.key+'.jpg'];
      image.alt='';
      label.textContent=site.name;
      button.append(image,label);
      button.onclick=()=>select(site);
      cards.append(button);
      button.classList.toggle('discovered',seen.has(site.id));
      button.setAttribute('aria-label',site.name+(seen.has(site.id)?'，已发现':'，待发现'));
    }
    select(choice);
  }
  tabs.forEach((button,i)=>{button.onclick=()=>chapter(i);});
  function open() {
    chart.close();
    const site=target??selected;
    chapter(chapters.findIndex(group=>group.includes(site)),site);
    panel.showModal();
    panel.scrollTop=0;
  }
  function cancel() {
    guide.hidden=true;
    target=route=null;
  }
  $('saints-open').onclick=open;
  $('saints-back').onclick=()=>{panel.close();chart.showModal();};
  guide.onclick=cancel;
  go.onclick=()=>{
    panel.close();
    if(player().walking) {
      if(target===selected) return cancel();
      target=selected;
      route=network().walkGuide(selected.entrance);
      last=-Infinity;
    } else {
      cancel();
      depart(selected,true,'landmark');
    }
  };

  function guideTo(p) {
    const step=route(p);
    if(!step) {
      cancel();
      return notify('当前位置没有通往地标的陆路');
    }
    const {next,remaining}=step;
    const heading=Math.round(Math.atan2(next[0]-p.x,p.z-next[1])*4/Math.PI);
    guide.textContent=target.name+'　'+directions[(heading+8)%8]+'　约 '+Math.round(remaining)+' m　×';
    guide.hidden=false;
  }
  function update(p) {
    const now=performance.now();
    if(now-last<240) return;
    last=now;
    if(target && !p.walking) cancel();
    for(const site of places) {
      const d=distance(p,site.entrance);
      if(d>27 || Math.abs(p.y-site.y)>site.height+18) continue;
      if(!seen.has(site.id)) {
        seen.add(site.id);
        const ids=places.filter(p=>!!p.country===!!site.country&&seen.has(p.id)).map(p=>p.id);
        try {localStorage.setItem(site.country?countryKey:key,JSON.stringify(ids));} catch { /* Private session. */ }
        count();
        notify((site.town||site.country?'发现聚落':'发现地标')+'　✦　'+site.name+'　'+progress(site.country));
      }
      if(target===site && d<5) {
        cancel();
        notify('已抵达　✦　'+site.name);
      }
    }
    if(target) guideTo(p);
  }
  return {update,cancel};
}
