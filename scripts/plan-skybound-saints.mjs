// Six authored search areas, scored against the ungraded world. Bake once,
// together with approach paths, to keep Worker load order immaterial.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {naturalGround as ground,woodland,WATER} from '../apps/web/train/land.js';
import {WORLD_ID,randomAt} from '../apps/web/train/atlas.js';
import valley from '../apps/web/train/valley/survey.json' with {type:'json'};
import {grade,path} from './plan-skybound-valley.mjs';

const round=v=>Math.round(v*100)/100;
const profiles=[
  // key, centre, half dimensions, minimum elevation, altitude preference,
  // woodland preference, minimum separation, relief budget.
  ['abbey',1110,94,22,20,60,.09,0,285,20],
  ['orrery',580,850,14,14,62,.08,0,280,15],
  ['tree',313,640,16,16,15,.02,.9,260,11],
  ['memorial',1020,425,21,27,8,-.045,0,210,12],
  ['temple',690,-243,17,17,14,.006,1,300,12],
  ['mill',792,377,50,38,12,-.01,0,180,18],
];

function select([key,cx,cz,rx,rz,min,high,forest,spacing,maxRelief],placed) {
  const choices=[];
  for(let x=cx-100;x<=cx+100;x+=8) for(let z=cz-84;z<=cz+84;z+=8) {
    const y=ground(x,z);
    if(y<min || (key==='mill' && x<760) || (key==='tree' && x>370)) continue;
    if(placed.some(p=>Math.hypot(x-p.x,z-p.z)<Math.max(p.spacing,spacing))) continue;
    const cover=woodland(x,z);
    if(forest && cover<.32) continue;
    const heights=[];
    for(let i=-1;i<=1;i+=.5) for(let j=-1;j<=1;j+=.5)
      heights.push(ground(x+rx*i,z+rz*j));
    const relief=Math.max(...heights)-Math.min(...heights);
    if(Math.min(...heights)<WATER+3 || relief>maxRelief) continue;
    const score=high*y-.32*relief-.017*Math.hypot(x-cx,z-cz)+5*forest*cover
      -.16*Math.abs(ground(x,z+rz+14)-y)+.08*randomAt(x,z,359);
    choices.push({key,x,z,y:round(y),rx,rz,spacing,relief:round(relief),score:round(score)});
  }
  if(!choices.length) throw Error('No site for '+key);
  return choices.sort((a,b)=>b.score-a.score)[0];
}

export function planSaints() {
  if(valley.world!==WORLD_ID) throw Error('Refresh the valley first');
  const sites=[],gates={},roads={};
  for(const profile of profiles) {
    const site=select(profile,sites);
    const {key,x,y,z,rz}=site;
    sites.push(site);
    gates[key]=[x,z+rz+7,y];
    roads[key+'Walk']=[gates[key],[x,z+({abbey:17,orrery:14,tree:11,memorial:8,temple:1,mill:9})[key],y]];
    // Put the coach beside the approach. Keep the first 14 m level at the steps.
    const [dx,dz]={abbey:[26,84],orrery:[60,10],tree:[44,52],
      memorial:[26,60],temple:[26,76],mill:[-26,76]}[key];
    const u=x+dx,v=z+dz,side=Math.sign(dx);
    const height=round(Math.max(y-9,Math.min(y+6,ground(u,v))));
    site.stop={x:u,z:v,y:height,yaw:side>0?Math.PI:0};
    const mid=key==='orrery'?.72:.5;
    roads[key+'Path']=[[u-4.5*side,v-3*side,height],[u-11*side,v-6,height],
      [round((x+u-11*side)/2),round((v-6+gates[key][1])/2),round(height+(y-height)*mid)],gates[key]];
  }
  function way(key,from,to,ok) {
    const line=path(from,to,(x,z)=>ok(x,z) &&
      !sites.some(p=>Math.abs(x-p.x)<p.rx+6 && Math.abs(z-p.z)<p.rz+6));
    roads[key]=grade(line,.34);
  }
  const {x,z,y}=valley.village;
  way('pilgrim',[x,z-48,round(y-48*.032)],gates.temple,
    (a,b)=>a>=540 && a<=820 && b>=gates.temple[1] && b<z-48);
  way('harvest',[x+46,z,y],gates.mill,(a,b)=>a>x+46 && a<840 && b>218 && b<475);
  way('procession',gates.mill,gates.memorial,(a,b)=>a>gates.mill[0] && a<1090 && b>398 && b<530);
  // Eight full 12 m modules over the ravine. Survey both abutments and the
  // full length of every pier before cutting either approach.
  const crossings=[];
  for(let u=1136;u<=1156;u+=2) for(let v=134;v<=142;v+=2) {
    const north=ground(u,v),south=ground(u,v+96),h=round((north+south)/2);
    const bed=Array.from({length:7},(_,i)=>ground(u,v+12*(i+1)));
    if(Math.min(...bed)<h-62 || Math.max(...bed)>h-3 || Math.abs(north-south)>9) continue;
    crossings.push({u,v,h,cost:Math.abs(north-south)+.18*Math.abs(u-1146)+.2*Math.abs(v-138)});
  }
  if(!crossings.length) throw Error('No safe upper bridge');
  const {u,v,h}=crossings.sort((a,b)=>a.cost-b.cost)[0];
  roads.skySpan=Array.from({length:9},(_,i)=>[u,v+96-12*i,h]);
  way('cloister',gates.memorial,roads.skySpan[0],(a,b)=>a>gates.memorial[0] && a<=1240 && b>=v+96 && b<510);
  way('bellPass',roads.skySpan.at(-1),gates.abbey,(a,b)=>a>1100 && a<=gates.abbey[0]-2 && b>=gates.abbey[1] && b<v);
  const south=valley.roads.west.find(([,z])=>z>=352);
  way('amber',south,gates.tree,(a,b)=>a>176 && a<=(b<420?248:370) && b>south[1] && b<gates.tree[1]+24);
  way('meridian',gates.tree,gates.orrery,(a,b)=>a>gates.tree[0] && a<680 && b>gates.tree[1] && b<944);
  return {world:WORLD_ID,sites,roads};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const data=planSaints();
  writeFileSync(new URL('../apps/web/train/saints/survey.json',import.meta.url),JSON.stringify(data)+'\n');
  console.table(data.sites);
}
