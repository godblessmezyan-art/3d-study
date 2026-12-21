import {planFor} from './plan.js';
import {localPoint} from './wards.js';

const facts=[
  ['织工市集','蓝布和金线织锦挂在喷泉四周。市集往东，穿过林荫大道就能回到空港。'],
  ['谷物会馆','南门的农人带来面包和水果。沿钟楼旁的路出城，可以走到磨坊和葡萄园。'],
  ['王宫前庭','金顶下是王宫的双翼回廊。穿过前庭，沿大道向东回望日冕大教堂。'],
  ['工匠街区','西门北侧，锻炉的烟囱高出红瓦屋顶。铜器和陶罐在喷泉边出售。'],
  ['钟楼书市','从北门往西，拱廊前的书摊上有新装订的游记、地图和星图。'],
  ['鲜花集市','北门和空港之间的花市，清早就有载着鲜花的农人进城。']
];
const $=id=>document.getElementById(id);
const percent=d=>(50+d/8)+'%';
const xy=p=>Math.round(p.x)+','+Math.round(p.z);
const rect=({x,z,a,d,w})=>`<rect x="${-d/2}" y="${-w/2}" width="${d}" height="${w}" transform="translate(${x.toFixed(1)} ${z.toFixed(1)}) rotate(${(-a*180/Math.PI).toFixed(1)})"/>`;
let drawing;
function draw({walls,lanes,roads,fields,lots,wards}) {
  const gates=walls.map(p=>(p.last?'L':'M')+xy(p)).join('');
  const avenues=roads.map(r=>'M0 0L'+xy({x:r.finish*Math.cos(r.a),z:r.finish*Math.sin(r.a)})).join('');
  const landmarks=wards.flatMap(ward=>{
    const shape=(x,z,d,w)=>rect({...localPoint(ward,x,z),a:ward.a,d,w});
    if(ward.sector===3) return [shape(43,0,31,83),shape(28,-38,37,13),shape(28,38,37,13)];
    if(ward.sector===2||ward.sector===5) return [shape(35,0,22,45)];
    return [];
  });
  return `<svg viewBox="-400 -400 800 800" preserveAspectRatio="none" aria-hidden="true">
    <path d="M270 -260Q220 -140 260 0T280 260Q360 220 400 380V-390Z" fill="#347c8a" opacity=".52"/>
    <g fill="#778463" opacity=".46">${fields.map(rect).join('')}</g>
    <path d="${gates}" stroke="#d6bc80" stroke-width="5" fill="none"/>
    <circle r="137" fill="#84745a" fill-opacity=".23" stroke="#edcd92" stroke-width="4"/>
    <g stroke="#a18e69" fill="none">${[63,97,147].map(r=>`<circle r="${r}" stroke-width="4"/>`).join('')}</g>
    <g fill="#928565" opacity=".58">${lanes.filter(l=>l.urban).map(rect).join('')}</g>
    <path stroke="#d6bb80" stroke-width="6" d="${avenues}"/>
    <g fill="#eed29d" opacity=".46">${lots.filter(l=>l.type!=='garden').map(rect).join('')}</g>
    <g fill="#cfa363" stroke="#ffe4a5" stroke-width="1.5">
      ${landmarks.join('')}<path d="M-40 -18H-21V-39H3V-18H37V18H3V39H-21V18H-40Z"/>
      <circle cx="172" r="27" fill="none" stroke-width="4"/>
    </g>
    <g fill="#f6dc9a">${walls.map(p=>`<circle cx="${p.x}" cy="${p.z}" r="${p.gate?6:3.8}"/>`).join('')}</g>
    <path d="M330 -342l-11 42 11 -9 11 9Z" fill="#f6dc9a"/>
    <text x="330" y="-351" text-anchor="middle" fill="#f6dc9a" font-size="25">北</text>
  </svg>`;
}

export function streetMap(plane,player,home) {
  const plan=planFor(home);
  const stops=[{x:172,z:0,name:'空港',info:['东侧站台','日门外的圆形广场。西行穿过日门是教堂正街，沿拱廊两侧的小路能去外城。']},
    {x:0,z:0,name:'大教堂',info:['内城高台','从空港穿过日门，沿着两排果摊上坡，尽头就是日冕大教堂。']},
    ...plan.wards.map((ward,i)=>({...ward,info:facts[i]}))];
  drawing??=draw(plan);
  plane.innerHTML=drawing+stops.map(p=>`<button type="button" style="left:${percent(p.x)};top:${percent(p.z)};${p.z<0?'--above:1':''}">${p.name}</button>`).join('')+
    '<span id="locator" title="所在位置">▲</span>';
  const labels=plane.querySelectorAll('button');
  const range=stop=>Math.hypot(player.x-home.x-stop.x,player.z-home.z-stop.z);
  let target;
  function update(p) {
    player=p;
    Object.assign($('locator').style,{left:percent(p.x-home.x),top:percent(p.z-home.z),
      transform:'translate(-50%,-50%) rotate('+(-p.yaw)+'rad)'});
    $('distance').textContent='直线 '+Math.round(range(target))+' m';
  }
  function select(stop) {
    target=stop;
    labels.forEach((button,i)=>button.setAttribute('aria-current',String(stops[i]===stop)));
    $('city').textContent=stop.name;
    $('wonder').textContent=stop.info[0];
    $('lore').textContent=stop.info[1];
    update(player);
  }
  $('continent').textContent=home.name+'　/　街区';
  $('visited').textContent='选择地点查看详情';
  labels.forEach((button,i)=>button.onclick=()=>select(stops[i]));
  select(stops.reduce((a,b)=>range(a)<range(b)?a:b));
  return {update};
}
