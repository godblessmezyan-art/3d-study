import {closest, WORLD_ID} from '../atlas.js';
import {seed} from '../country/plan.js';
import {region, landformsAt, caves, ground, WATER} from '../land.js';
import {dominant, names, shares, types} from './landforms.js';

// Only evaluate the cheap regional field while browsing the chart. Query the
// eroded surface once the traveller actually chooses a destination.
const cache=new WeakMap();
export function destinations(capital) {
  if(cache.has(capital))return cache.get(capital);
  const best=new Map();
  function offer(key,x,z,score) {
    if(!best.has(key) || score>best.get(key).score)best.set(key,{key,x,z,score});
  }
  const step=192;
  const cx=Math.round(capital.x/step),cz=Math.round(capital.z/step);
  for(let i=cx-28;i<=cx+28;i++)for(let j=cz-28;j<=cz+28;j++){
    const x=i*step,z=j*step;
    if(closest(x,z).id!==capital.id)continue;
    const r=region(x,z),f=landformsAt(x,z,r);
    if(!f || f.amount<1)continue;
    const key=dominant(f);
    if(f[key]<.55)continue;
    const feature=key==='fjord'?f.inlet:key==='range'?f.spine:key==='basin'?-f.rim:0;
    offer(key,x,z,f[key]+feature*.74-r.d/18500);
    if(key==='karst' && caves.at(x,z))offer('cave',x,z,-r.d);
  }
  const points=types.flatMap((key,i)=>{
    const percent=shares[capital.kind][i];
    return percent && best.has(key)?[{...best.get(key),name:names[key],percent}]:[];
  }).sort((a,b)=>b.percent-a.percent);
  if(best.has('cave'))points.push({...best.get('cave'),name:'溶洞'});
  cache.set(capital,points);
  return points;
}

export function lookout({key,x,z,name}) {
  if(key==='cave'){
    const p=caves.at(x,z);
    return {x:x-5,z:z+43,y:p.y+34,yaw:0,name,key};
  }
  const lift=key==='range'||key==='karst'||key==='fjord'||key==='sea'?141:85;
  // Follow the inlet instead of facing a single wall. On a plateau keep
  // the foreground on the upper terrace so the full width is visible.
  let yaw=0,best=-Infinity;
  if(key==='fjord' || key==='plateau'){
    for(let i=0;i<24;i++){
      const angle=i*Math.PI/12;
      let score=0;
      for(const d of [96,192,288,384]){
        const u=x-Math.sin(angle)*d,v=z-Math.cos(angle)*d;
        const f=landformsAt(u,v,region(u,v));
        if(f)score+=key==='fjord'?f.inlet+.25*f.sea:f.plateau;
      }
      if(score>best){best=score;yaw=angle;}
    }
  }
  return {x,z,y:Math.max(ground(x,z),WATER)+lift,yaw,name,key};
}

export function createExploration(chart,player,depart,notify) {
  const menu=chart.querySelector('#landform'),go=chart.querySelector('#landform-go');
  const label=chart.querySelector('#landform-progress');
  const storage='skybound.landforms.'+WORLD_ID+'.'+seed;
  const seen=new Set();
  try {
    for(const id of JSON.parse(localStorage.getItem(storage)||'[]'))seen.add(id);
  } catch { /* Private session */ }
  let last=-Infinity;
  function choose(capital){
    const places=destinations(capital);
    const found=place=>seen.has(capital.id+'/'+place.key);
    const count=places.filter(found).length;
    label.textContent='地貌考察　'+count+' / '+places.length;
    menu.replaceChildren(...places.map(p=>new Option((found(p)?'✦ ':'')+p.name+
      (p.percent?'　'+p.percent+'%':'　喀斯特区'),p.key)));
    go.hidden=player().walking;
    go.onclick=()=>{
      chart.close();
      depart(lookout(places[menu.selectedIndex]),true,'landform');
    };
  }
  function update(p,capital){
    if(performance.now()-last<350)return;
    last=performance.now();
    const f=landformsAt(p.x,p.z,region(p.x,p.z)),type=dominant(f);
    if(!type || f[type]<.55)return;
    const marine=type==='sea'||type==='fjord';
    if(!p.walking && (!marine || p.y>WATER+90))return;
    const cave=caves.at(p.x,p.z);
    const inside=cave && Math.hypot(p.x-cave.x,p.z-cave.z)<7;
    const key=inside?'cave':type,id=capital.id+'/'+key;
    if(seen.has(id) || !inside && !shares[capital.kind][types.indexOf(key)])return;
    seen.add(id);
    try {localStorage.setItem(storage,JSON.stringify([...seen].slice(-2000)));} catch {}
    notify('实地考察　✦　'+capital.name+' · '+(inside?'溶洞':names[key]));
  }
  return {choose,update};
}
