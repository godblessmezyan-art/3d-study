import {planFor} from './plan.js';
import {localPoint} from './wards.js';
import {plainRadius} from './bounds.js';
import {highCity} from './highcity/plan.js';
import {bend,streamZ,rings,outerDistrict} from './highcity/terraces.js';

const facts=[
  ['织工市集','蓝布和金线织锦挂在喷泉四周。市集往东，穿过林荫大道就能回到空港。'],
  ['谷物会馆','南门的农人带来面包和水果。沿钟楼旁的路出城，可以走到磨坊和葡萄园。'],
  ['王宫前庭','金顶下是王宫的双翼回廊。穿过前庭，沿大道向东回望日冕大教堂。'],
  ['工匠街区','西门北侧，锻炉的烟囱高出红瓦屋顶。铜器和陶罐在喷泉边出售。'],
  ['钟楼书市','从北门往西，拱廊前的书摊上有新装订的游记、地图和星图。'],
  ['鲜花集市','北门和空港之间的花市，清早就有载着鲜花的农人进城。']
];
const $=id=>document.getElementById(id);
const xy=p=>Math.round(p.x)+','+Math.round(p.z);
const rect=({x,z,a,d,w})=>`<rect x="${-d/2}" y="${-w/2}" width="${d}" height="${w}" transform="translate(${x.toFixed(1)} ${z.toFixed(1)}) rotate(${(-a*180/Math.PI).toFixed(1)})"/>`;
const maps=[];
const provinceStops=[
  {x:0,z:0,name:'内城',info:['空港与市集','从日冕大教堂正门向东下坡，两排拱廊之间是回空港的路。']},
  {x:-875,z:0,name:'王堡',info:['王堡前庭','沿着两条溪谷中间的大道，绕过白石圣堂就能到达。']},
  {x:-1460,z:-248,name:'西宫',info:['西侧宫苑','四座高塔守着庭院，东面的门楼朝向驿道。']},
  {x:-1390,z:552,name:'议政宫',info:['五跨长桥','沿着议政宫东门外的长桥，可以直达南岸的高台。']},
  {x:-304,z:-796,name:'北苑',info:['北岸修道院','从修道院向南，穿过环路和农田可以到达老城北门。']},
  {x:-1000,z:-1428,name:'北府',info:['北方行宫','南面是北堂，往西是花园宫苑。']},
  {x:-237,z:1272,name:'南苑',info:['南郊庄园','红屋顶村庄以南的庄园，朝西可望见教堂穹顶。']},
  {x:-1480,z:1090,name:'南堡',info:['南境要塞','圆塔围合的要塞，向北是议政宫和五跨长桥。']}
];
const outerStops=[
  {x:0,z:0,name:'内城',info:['日冕大教堂','从西门沿大道穿过两道城门，可以到达白石圣堂。东门通往空港。']},
  {x:-524,z:0,name:'双门道',info:['王家大道','两道门楼之间，沿横街向南北都可以过桥。继续向西上坡可前往圣堂。']},
  {x:-873,z:0,name:'王堡',info:['王堡前庭','从前庭往东下坡，绕过白石圣堂的南廊或北廊便可回到双门道。']},
  {x:0,z:-522,name:'北苑',info:['北门外城','沿大道向南回到钟楼书市，转入环路可到西面的石脊。']},
  {x:0,z:522,name:'南苑',info:['南门外城','从葡萄园往南，沿环路可以看到穹顶宫殿和沿街的商馆。']},
  {x:-614,z:-340,name:'北堂',info:['北岸教区','从圣堂前的横街向南过桥，沿溪谷前往王家大道。']},
  {x:-566,z:370,name:'南宫',info:['南岸宫苑','穹顶下是南岸宫苑。沿石桥向北，便是通往王堡的坡道。']}
];
function outskirts(home,region){
  const lots=highCity.filter(p=>!p.estate && p.model!=='aerostat' &&
    (region || Math.abs(p.z-home.z)<795 && p.x-home.x> -1230));
  const block=p=>rect({x:p.x-home.x,z:p.z-home.z,d:p.w,w:p.d,a:p.angle});
  const arms=[-1,1].map(side=>{
    const river=[];
    for(let s=405;s<=976;s+=5){
      const z=side*streamZ(s);
      river.push(xy({x:bend(z)-s,z}));
    }
    return 'M'+river.join('L');
  }).join('');
  return `<g fill="none" stroke="#a18e69" stroke-width="7">
    ${rings.map(r=>`<path d="M135 -${r-18}A${r} ${r} 0 0 0 135 ${r-18}"/>`).join('')}
    <path d="M0 -638V638M-382 0H-735V-64H-799V64H-735V0M-799 0H-865"/>
    <path d="${arms}" stroke="#58b7cf" stroke-width="26"/></g>
    <g fill="#ead4a8" opacity=".65">${lots.filter(p=>p.w<46).map(block).join('')}</g>
    <g fill="#cfa363" stroke="#ffe4a5" stroke-width="3">${lots.filter(p=>p.w>=46).map(block).join('')}</g>`;
}
function draw({walls,lanes,roads,fields,lots,wards},size,center,home) {
  const gates=walls.map(p=>(p.last?'L':'M')+xy(p)).join('');
  const avenues=roads.map(r=>'M0 0L'+xy({x:r.finish*Math.cos(r.a),z:r.finish*Math.sin(r.a)})).join('');
  const landmarks=wards.flatMap(ward=>{
    const shape=(x,z,d,w)=>rect({...localPoint(ward,x,z),a:ward.a,d,w});
    if(ward.sector===3) return [shape(43,0,31,83),shape(28,-38,37,13),shape(28,38,37,13)];
    if(ward.sector===2||ward.sector===5) return [shape(35,0,22,45)];
    return [];
  });
  return `<svg viewBox="${center-size/2} ${-size/2} ${size} ${size}" preserveAspectRatio="none" aria-hidden="true">
    ${size>800?outskirts(home,size>1520):''}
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
    <g transform="translate(${center} 0) scale(${size/800})">
    <path d="M330 -342l-11 42 11 -9 11 9Z" fill="#f6dc9a"/>
    <text x="330" y="-351" text-anchor="middle" fill="#f6dc9a" font-size="25">北</text>
    </g>
  </svg>`;
}

export function streetMap(plane,player,home) {
  const plan=planFor(home);
  const u=player.x-home.x,v=player.z-home.z;
  const level=outerDistrict(u,v)?2:Math.hypot(u,v)>=plainRadius?1:0;
  const size=[800,1520,3840][level],center=[0,-400,-790][level];
  const left=x=>50+100*(x-center)/size+'%';
  const top=z=>50+100*z/size+'%';
  const stops=level===2?provinceStops:level===1?outerStops:[{x:172,z:0,name:'空港',info:['东侧站台','日门外的圆形广场。西行穿过日门是教堂正街，沿拱廊两侧的小路能去外城。']},
    {x:0,z:0,name:'大教堂',info:['内城高台','从空港穿过日门，沿着两排果摊上坡，尽头就是日冕大教堂。']},
    ...plan.wards.map((ward,i)=>({...ward,info:facts[i]}))];
  const svg=maps[level]??=draw(plan,size,center,home);
  plane.innerHTML=svg+stops.map(p=>`<button type="button" style="left:${left(p.x)};top:${top(p.z)};${p.z<0 && p.z> -size*.35?'--above:1':''}">${p.name}</button>`).join('')+
    '<span id="locator" title="所在位置">▲</span>';
  const labels=plane.querySelectorAll('button');
  const range=stop=>Math.hypot(player.x-home.x-stop.x,player.z-home.z-stop.z);
  let target;
  function update(p) {
    player=p;
    Object.assign($('locator').style,{left:left(p.x-home.x),top:top(p.z-home.z),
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
