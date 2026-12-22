import {capitals} from '../atlas.js';
import {settlements,roads,seed} from './plan.js';
import {paths} from '../saints/plan.js';
import {roads as oldRoads} from '../valley/plan.js';
import {roads as east} from '../marches/plan.js';

const order=['city','town','village','farm','house'];
const colors=['#ffd27c','#f49870','#9ad6a7','#92c8df','#d1d8d8'];
const markers=['地方城市','集镇','村庄','农庄','独栋民居'];
const cx=x=>(x+5600)/20,cz=z=>(z+5240)/20;
const position=p=>[cx(p.x),cz(p.z)];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const bearing=(p,q)=>['北','东北','东','东南','南','西南','西','西北'][
  (Math.round(Math.atan2(q.x-p.x,p.z-q.z)*4/Math.PI)+8)%8];

export function countryMap(panel,player,seen,select){
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const menu=panel.querySelector('select'),labels=panel.querySelector('ul');
  panel.querySelector('output').textContent='地貌与聚落种子　'+seed;
  const chart=document.createElement('canvas');
  chart.width=chart.height=canvas.width;
  const base=chart.getContext('2d');
  base.scale(2,2);
  for(let n=10;n<520;n+=50){
    base.fillStyle='#9fcac81a';base.fillRect(n,0,.8,520);base.fillRect(0,n,520,.8);
  }
  for(const lines of [roads,[...paths,...oldRoads,...east]]){
    base.beginPath();
    for(const r of lines)if(r.kind!=='street'){
      r.points.forEach(([x,z],i)=>i?base.lineTo(cx(x),cz(z)):base.moveTo(cx(x),cz(z)));
    }
    base.lineWidth=lines===roads?1.6:3;
    base.strokeStyle=lines===roads?'#9ab59c99':'#c5b593';
    base.stroke();
  }
  const home=position(capitals[0]);
  base.font='19px sans-serif';base.fillStyle='#ffe0a2';
  base.fillText('北 ↑',455,34);base.fillText('1 km',18,487);base.fillRect(18,494,50,2);
  base.fillText('★ 王都',home[0]-9,home[1]+6);
  const options=new Map();
  for(const [i,type] of order.entries()){
    const li=document.createElement('li'),group=document.createElement('optgroup');
    li.style.setProperty('--dot',colors[i]);
    labels.append(li);
    group.label=li.textContent=markers[i];
    for(const p of settlements.filter(p=>p.type===type)){
      const option=new Option(p.name,p.key);
      group.append(option);options.set(p,option);
    }
    menu.append(group);
  }
  menu.onchange=()=>select(settlements.find(p=>p.key===menu.value));
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*520/rect.width,z=(e.clientY-rect.top)*520/rect.height;
    let nearest,range=24;
    for(const p of settlements){
      const d=Math.hypot(cx(p.x)-x,cz(p.z)-z);
      if(d<range){nearest=p;range=d;}
    }
    if(nearest)select(nearest);
  };
  return selected=>{
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(chart,0,0);
    ctx.save();ctx.scale(2,2);
    const here=player();
    for(const p of settlements){
      const i=order.indexOf(p.type),[x,z]=position(p);
      ctx.fillStyle=colors[i];ctx.strokeStyle='#0e2932';ctx.lineWidth=1.6;
      ctx.beginPath();
      if(i<2){const r=i===0?6:5;ctx.rect(x-r,z-r,r*2,r*2);}
      else ctx.arc(x,z,[0,0,5,4,3.5][i],0,Math.PI*2);
      ctx.fill();ctx.stroke();
      options.get(p).textContent=(seen.has(p.id)?'✦ ':'')+p.name+'　'+bearing(here,p)+' · '+Math.round(distance(p,here))+' m';
    }
    menu.value=selected.key;
    ctx.beginPath();ctx.arc(...position(selected),12,0,Math.PI*2);
    ctx.lineWidth=3;ctx.strokeStyle='#fff2bb';ctx.stroke();
    ctx.fillStyle='#71f8ff';ctx.font='22px sans-serif';
    ctx.fillText('▲',cx(here.x)-10,cz(here.z)+7);
    ctx.restore();
  };
}
