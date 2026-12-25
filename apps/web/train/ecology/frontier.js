import {randomAt} from '../atlas.js';
import {ground,woodland,WATER,SIZE,region} from '../land.js';
import {surface} from '../airspace.js';
import {roads,town,village,post} from '../valley/plan.js';
import {paths} from '../saints/plan.js';
import {roads as east,settlements as marches} from '../marches/plan.js';
import {roads as lanes,settlements} from '../country/plan.js';
import {settlementsBlock} from '../combat/collision.js';
import {course} from '../valley/daily.js';
import {chunkOf} from '../world-config.js';

export const nightAt=hour=>hour<6||hour>=19;
export const range=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const villages=[town,village,post,{x:151,z:-107},...marches,...settlements];
const roadsByCell=new Map();
for(const r of [...roads,...east,...paths,...lanes]){
  if(r.points.length<2||['pier','bridge','ferry'].includes(r.kind))continue;
  const path=course(r.points);
  if(path.length<31)continue;
  // Bound travel to local stretches. Shared shifts use the same distance clock
  // as the relay, even when nobody has the road in view.
  const n=Math.ceil(path.length/120);
  for(let k=0;k<n;k++){
    const start=path.length*k/n,length=path.length/n;
    const mid=path.pose(start+length/2);
    const id=chunkOf(mid.x,mid.z).id;
    if(!roadsByCell.has(id))roadsByCell.set(id,[]);
    const seed=randomAt(mid.x,mid.z,791);
    roadsByCell.get(id).push({...mid,key:r.key,seed,path:{length,pose:(d,s)=>path.pose(start+d,s)}});
  }
}
export function roadSegments(cx,cz){return roadsByCell.get(cx+','+cz)||[];}
const stops=[[82,326,Math.PI],[402,111,Math.PI/2],[1075,477,0],[704,-176,0],[279,-351,Math.PI],[246,778,1.5*Math.PI]];
export const highlights=[
  ['bandit','断辕坡 · 失散的盐商',60,326,'wreck',59,337,'沿车辙找倒下的篷车，商队经过时强盗会离开埋伏处。'],
  ['spider','松林 · 猎人旧帐',365,155,'camp',355,166,'营火已熄，林子里还有东西在动。'],
  ['skeleton','长眠坡 · 无名墓地',1075,455,'grave',1078,450,'纪念碑东侧的断旗旁，入夜后会有亡魂巡行。'],
  ['fallen','失落圣殿 · 断誓祭坛',690,-193,'altar',685,-197,'从星盘向西走，循倒伏的石像找到断誓者。'],
  ['wildwolf','北林 · 兽径',390,-311,'den',400,-306,'兽骨旁有一串新鲜的爪印。'],
  ['sentinel','黄金圣树 · 守誓石',246,732,'shrine',240,732,'石卫守着通往圣树的祈福小径。'],
].map(([species,name,x,z,kind,sx,sz,hint],i)=>({species,name,hint,x,z,y:surface(x,z),height:35,
  key:'dawn-'+species,stop:{x:stops[i][0],z:stops[i][1],yaw:stops[i][2]},story:{kind,x:sx,z:sz,yaw:randomAt(x,z,626)*6.28}}));



// A footprint and a local ensemble, never a grab bag of unrelated props.
const scenes={
  grave:[['Banner',-2,0,.3],['Headstone',0,-1,.2],['Headstone',1.9,-.7,-.2],['Stele',-1.1,-2],
    ['Skull',.26,.45,.6],['Bone',.75,.27],['Sword',-.53,.37],['Helmet1',1.7,1.3],['Shield_Heater',1.9,.25]],
  camp:[['Tent',-2,-1,-.4],['Bonfire',0,1],['Crate',1.9,.3],['Barrel',2.6,-.2],
    ['Skull',1.3,.78],['Bone',1.85,1.36],['Bone',1.58,1.22],['Sword',-.8,1.8]],
  wreck:[['Cart',0,0,.32],['Barrel',2,1.1],['Crate',1.4,-1.5],['Crate',2.7,-.9],
    ['Shield_Heater',-1.36,1.3],['Sword',-1.23,.6],['Bone',-.85,1.6],['Skull',-.9,2.1],['Cargo',2,.26]],
  den:[['Den',0,-1],['Ribs',.4,.54],['Skull',.88,1.1],['Bone',-.87,.83],['Bone',-.64,.32],
    ['Tracks',-.5,1.6],['Tracks',-.25,2.1],['Tracks',-.41,2.65],['Nest',1.7,-.2]],
  altar:[['Idol',0,-1],['Stele',-2,.5],['Banner',2.2,.4],['Helmet1',.6,1.2],
    ['Shield_Heater',.14,1.26],['Sword',-.7,1.3],['Skull',-1.2,.26],['Bone',-1.7,1.4]],
  shrine:[['Shrine',0,-1],['Tree',-2.4,-.9],['Bench',1.75,.65,-1.19],['Sign',-1.3,1.6],['Nest',-2,.12]]
};
const widths={Tent:1.18,Cart:1,Barrel:.4,Crate:.46,Den:1.34,Shrine:.76,Tree:.42,Bench:.65,
  Stele:.48,Headstone:.38,Idol:.84,Sign:.16,Banner:.21,Bonfire:.45};
function compose({kind,x,z,yaw}) {
  const parts=[],c=Math.cos(yaw),s=Math.sin(yaw);
  for(const [model,u,v,turn] of scenes[kind]){
    const px=x+c*u+s*v,pz=z+c*v-s*u,y=surface(px,pz);
    if(y<WATER+.18||settlementsBlock(px,pz,widths[model]||.15))continue;
    parts.push({model,x:px,z:pz,y,yaw:yaw+(turn??randomAt(x,z,parts.length+595)*6.28),radius:widths[model]||0});
  }
  return {kind,x,z,parts};
}

const cache=new Map();
export function frontier(cx,cz){
  const key=cx+','+cz;
  if(cache.has(key))return cache.get(key);
  const plots=[],x=cx*SIZE+SIZE/2,z=cz*SIZE+SIZE/2;
  const add=p=>plots.push(compose(p));
  if(region(x,z).dawn){
    for(const h of highlights)if(chunkOf(h.story.x,h.story.z).id===key)add(h.story);
    if(!plots.length){
      const roll=k=>randomAt(cx,cz,9040+k);
      const road=roadSegments(cx,cz).find(r=>r.path.length>65);
      const a=road?.yaw??roll(1)*6.28;
      const px=road?road.x+8*Math.cos(a):x+74*(roll(2)-.5);
      const pz=road?road.z-8*Math.sin(a):z+74*(roll(3)-.5);
      const r=region(px,pz),h=ground(px,pz),woods=woodland(px,pz)>.12;
      if(Math.abs(px-x)<58&&Math.abs(pz-z)<58&&r.dawn&&r.d>455&&h>WATER+1&&roll(4)<(road ? .68 : woods ? .38 : .22)&&
        !villages.some(p=>Math.abs(p.x-px)<55&&Math.abs(p.z-pz)<55)&&
        !highlights.some(p=>range(p,{x:px,z:pz})<48)&&
        [[4,0],[-4,0],[0,4],[0,-4]].every(([u,v])=>Math.abs(ground(px+u,pz+v)-h)<1.3&&!settlementsBlock(px+u,pz+v))){
        const kind=road?(roll(5)<.64?'shrine':'wreck'):woods?(roll(5)<.6?'den':'camp'):roll(5)<.56?'camp':'grave';
        add({kind,x:px,z:pz,yaw:a-Math.PI/2});
      }
    }
  }
  if(cache.size>=160)cache.delete(cache.keys().next().value);
  cache.set(key,plots);
  return plots;
}
export function storyBlocked(x,z,margin=0){
  const {cx,cz}=chunkOf(x,z);
  for(const plot of frontier(cx,cz)){
    if(Math.abs(plot.x-x)>6+margin||Math.abs(plot.z-z)>6+margin)continue;
    if(plot.parts.some(p=>p.radius&&(p.x-x)**2+(p.z-z)**2<(p.radius+margin)**2))return true;
  }
  return false;
}
