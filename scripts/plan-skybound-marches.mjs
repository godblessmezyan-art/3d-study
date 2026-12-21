// The east road is surveyed once against bedrock. Land coordinates are [x,z,y].
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {naturalGround as ground,region,WATER} from '../apps/web/train/land.js';
import {zoneAt} from '../apps/web/train/valley/regions.js';
import {WORLD_ID,randomAt} from '../apps/web/train/atlas.js';
import {path,grade} from './plan-skybound-valley.mjs';
import saints from '../apps/web/train/saints/survey.json' with {type:'json'};

const round=n=>Math.round(n*100)/100;
const bounds=[
  // Centre of search, half footprint, required clearance and relief limit.
  ['garden',1450,20,32,29,18,19],
  ['city',1810,0,78,66,3,27],
  ['goddess',2160,-104,27,23,43,15],
  ['mount',2780,-60,56,42,62,35],
  ['fort',3520,30,41,37,44,24],
];

function choose([key,cx,cz,rx,rz,min,maxRelief]) {
  const choices=[];
  for(let x=cx-152;x<=cx+152;x+=8) for(let z=cz-160;z<=cz+160;z+=8) {
    const h=ground(x,z),zone=zoneAt(x,z,region(x,z),h);
    if(h<min || key==='mount' && zone!=='mountain' || key==='fort' && zone!=='frontier') continue;
    const heights=[];
    for(let i=-4;i<=4;i++) for(let j=-4;j<=4;j++) heights.push(ground(x+i*rx/4,z+j*rz/4));
    const low=Math.min(...heights),high=Math.max(...heights),relief=high-low;
    if(low<WATER+3 || relief>maxRelief) continue;
    const fall=ground(x,z-rz)-ground(x,z+rz);
    if(key==='mount' && (fall<8 || fall>24)) continue;
    if(key==='city' && [0,-35,35].some(u=>ground(x+u,z-117)<1)) continue;
    const y=round(heights.reduce((a,b)=>a+b)/heights.length);
    const view=key==='city'?0:Math.min(1,h/100);
    const gradeFit=key==='mount'?Math.abs(fall-13)/20:0;
    const score=.72-.41*relief/maxRelief+.22*view-.13*gradeFit
      -.00069*Math.hypot(x-cx,z-cz)+.015*randomAt(x,z,806);
    choices.push({key,x,z,y,zone,rx,rz,relief:round(relief),score:round(score)});
  }
  if(!choices.length) throw Error('No suitable ground for '+key);
  return choices.sort((a,b)=>b.score-a.score)[0];
}
export function planMarches() {
  if(saints.world!==WORLD_ID) throw Error('Refresh the pilgrimage survey first');
  const sites=Object.fromEntries(bounds.map(b=>[b[0],choose(b)]));
  const {city,mount,garden,goddess,fort}=sites;
  const roads={};
  const pt=(s,i,j,h=0)=>[s.x+i,s.z+j,round(s.y+h)];
  const port=sites.port={key:'port',x:city.x,z:city.z-118,y:round(city.y+4),rx:33,rz:24};
  // A dry platform in front of every attraction, including the two towns.
  for(const p of Object.values(sites)) {
    const cityGate=p===city,terrace=p===mount;
    const dist=p.rz+(p===port?5:10);
    const target=pt(p,0,dist,terrace?-5:0);
    const end=pt(p,0,({city:0,mount:0,port:16,garden:25,goddess:14,fort:27})[p.key]);
    const [dx,dz]=({port:[54,16],city:[36,106],mount:[42,71],garden:[42,69],
      goddess:[-26,50],fort:[30,65]})[p.key];
    const x=p.x+dx,z=p.z+dz,side=Math.sign(dx);
    const y=round(Math.min(target[2]+(p===port?1:5),Math.max(target[2]-6,ground(x,z))));
    p.stop={x,z,y,yaw:side>0?Math.PI:0};
    roads[p.key+'Path']=[[x-4.5*side,z-3*side,y],[x-12*side,z-3,y],[(x-12*side+p.x)/2,(z-3+target[1])/2,round((y+target[2])/2)],target];
    roads[p.key+'Walk']=terrace?[target,pt(p,0,24,-5),end]:
      cityGate?[target,pt(p,0,60),pt(p,0,41),pt(p,0,22),end]:[target,end];
  }
  roads.portLane=[pt(city,0,0),pt(city,0,-22),pt(city,0,-41),pt(city,0,-60),pt(city,0,-70),roads.portPath.at(-1)];
  const connect=(key,a,b)=>{
    const line=path(a,b,(x,z)=>x>a[0] && x<=b[0] && z>Math.min(a[1],b[1])-260 && z<Math.max(a[1],b[1])+260 &&
      (key!=='royalWay' || x>1200 || z>=61) && (key!=='ridgeRoad'||x>a[0]+20||z<=a[1]));
    roads[key]=grade(line,.27);
  };
  // Feed long approaches through the two gatehouses, tangent to the walls.
  const west=pt(city,-88,0),east=pt(city,88,0);
  const arrival=pt(mount,-64,0),exit=pt(mount,64,0);
  const [abbey]=saints.roads.abbeyWalk;
  const approach=pt(garden,-55,garden.rz+10);
  connect('royalWay',[abbey[0]+36,abbey[1],abbey[2]],approach);
  roads.royalWay.unshift(abbey);
  roads.gardenLane=[approach,roads.gardenWalk[0],pt(garden,52,garden.rz+10)];
  connect('gardenRoad',roads.gardenLane.at(-1),west);
  roads.grandWay=[west,pt(city,-72,0),pt(city,-35,0),pt(city,0,0),pt(city,35,0),pt(city,72,0),east];
  const before=pt(goddess,-40,goddess.rz+10),after=pt(goddess,40,goddess.rz+10);
  connect('quarryRoad',east,before);
  roads.sunLane=[before,roads.goddessWalk[0],after];
  connect('ridgeRoad',after,arrival);
  roads.ridgeWay=[arrival,pt(mount,-40,0),pt(mount,0,0),pt(mount,40,0),exit];
  connect('frontierRoad',exit,pt(fort,-52,fort.rz+10));
  roads.passGate=[roads.frontierRoad.at(-1),roads.fortWalk[0]];
  // Approach the old viaduct from the south bank and the rotunda along
  // the existing causeway. Do not grade the island or the lake.
  const span=saints.roads.skySpan;
  const [bx,bz,by]=span[0];
  const x=bx+26,z=bz+38,y=round(ground(x,z));
  sites.skybridge={key:'skybridge',x:bx,z:bz-48,y:by,stop:{x,z,y,yaw:Math.PI}};
  roads.skybridgePath=[[x-4.5,z-3,y],[x-11,z-6,y],[bx+6,bz+21,round((by+y)/2)],saints.roads.cloister.at(-3)];
  sites.lotus={key:'lotus',x:6,z:-104,y:3.6,stop:{x:206,z:-98,y:27,yaw:0}};
  roads.lotusPath=[[210.5,-95,27],[215,-105,27],[201,-113,26],[183,-103,22]];
  return {world:WORLD_ID,sites,roads};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const data=planMarches();
  writeFileSync(new URL('../apps/web/train/marches/survey.json',import.meta.url),JSON.stringify(data)+'\n');
  console.table(Object.values(data.sites).map(({stop,...rest})=>rest));
}
