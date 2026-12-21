import data from './survey.json' with {type:'json'};
import {WORLD_ID} from '../atlas.js';
import {WORLD_CONFIG} from '../world-config.js';
import {identify} from '../valley/plan.js';
import {createSurvey,fade} from '../survey.js';

// The single royal inventory is shared by every chunk and every view.
// Heights include the moving parts. Site origins are on the ground, in metres.
const profiles={
  abbey:['云巅修道院','传奇',56,'石匠把日轮嵌进玫瑰窗。旧时山口起雾，双塔的钟声为商队指路。'],
  orrery:['星辰观测台','传奇',34,'观星师曾在星环上刻下第一条夜航线。最亮的一颗星，指向王都。'],
  tree:['黄金圣树','传奇',53,'迁徙的林民在这里点亮第一盏灯。每到丰收节，村民便在枝头再挂一盏。'],
  memorial:['英灵纪念谷','稀有',33,'十六块石碑守着旧关道。守谷人把最后一柄长剑铸入了金翼。'],
  temple:['失落圣殿','稀有',24,'长藤侵入断拱，祭坛上的翡翠依然朝着北方。石阶尽头曾是王国的旧驿道。'],
  mill:['黄金风车原野','稀有',30,'来自金穗村的麦粒在此磨成面粉。帆布上的红带是河谷磨坊行会的印记。'],
};
export const landmarks=data.sites.map(p=>{
  const [name,rarity,height,lore]=profiles[p.key];
  const walk=data.roads[p.key+'Walk'];
  return {...p,name,rarity,height,lore,entrance:walk.at(-1),
    id:identify('landmark',p.key,p.x,p.z)};
});
export const currentSites=data.world===WORLD_ID;
// Matching lanterns mark the ceremonial entrance, leaving the entire aisle open.
export const markers=landmarks.flatMap(p=>[-1,1].map(side=>{
  const x=p.x+side*4.65,z=p.z+p.rz-1;
  return {x,z,y:p.y,angle:0,scale:.87,id:identify('waystone',p.key+side,x,z)};
}));
export const paths=Object.entries(data.roads).map(([key,points])=>{
  const [x,z]=points[0];
  const width=key.endsWith('Path')?1.65:key.endsWith('Walk')?2.6:2.18;
  const kind=key==='skySpan'?'bridge':'trail';
  return {key,id:identify(kind,key,x,z),kind,width,points};
});
const spans=data.roads.skySpan;
export const viaduct={x:spans[0][0],y:spans[0][2],south:spans[0][1],north:spans.at(-1)[1]};
export const piers=spans.slice(1).map(([x,z,y],i)=>({
  x,z:z+6,y,angle:Math.PI/2,scale:1,id:identify('span','sky'+i,x,z+6)
}));
export function bridgeDeck(x,z) {
  const b=viaduct;
  return Math.abs(x-b.x)<=2.5 && z>=b.north && z<=b.south ? b.y:null;
}
export const windmills=[[0,0,1,0],[-31,-14,.81,.27],[31,-7,.9,-.34]];
export const meadow=landmarks.find(p=>p.key==='mill');
export const wheat=[];
for(const side of [-1,1]) {
  for(const [u,v,w,d] of [[13,22,18,28],[36,23,22,26],[14,-23,17,25],[36,-29,23,14],[15,-3,11,10]]) {
    const x=meadow.x+u*side,z=meadow.z+v;
    wheat.push({x,z,y:meadow.y,w,d,id:identify('wheat',u+','+v+','+side,x,z)});
  }
}

const pads=landmarks.flatMap(p=>[
  {...p,model:p.key,scale:1,angle:0},
  {...p.stop,model:'stop',rx:10,rz:15,scale:1,angle:0},
]);
const measure=createSurvey(pads,paths.filter(r=>r.kind==='trail')
  .map(r=>Object.assign([...r.points],{halfWidth:r.width})),()=>({}));
// Limit grading, vegetation exclusion and fine terrain to tiles near a route.
const tiles=new Set();
const {size}=WORLD_CONFIG.chunk;
function mark(x,z,rx,rz) {
  for(let i=Math.floor((x-rx)/size);i<=Math.floor((x+rx)/size);i++)
    for(let j=Math.floor((z-rz)/size);j<=Math.floor((z+rz)/size);j++) tiles.add(i*128+j);
}
for(const p of pads) mark(p.x,p.z,p.rx+14,p.rz+14);
for(const r of paths) for(const [x,z] of r.points) mark(x,z,24,24);
export const detailedTile=(i,j)=>j>=-8 && j<12 && tiles.has(i*128+j);
const nearby=(x,z)=>detailedTile(Math.floor(x/size),Math.floor(z/size));
export const pathEdge=(x,z)=>nearby(x,z)?measure(x,z).verge:100;
export function gradeLand(x,z,h) {
  if(!nearby(x,z)) return h;
  const {floor,edge,course,verge}=measure(x,z);
  const road=fade(6,.2,verge);
  const lot=fade(9,1,edge);
  h+=(floor-h)*lot;
  // A 2 m terrain triangle may straddle the foundation. Hold its outer
  // vertex level before blending to the approach beyond the apron.
  h+=(course-h)*road*fade(1,3,edge);
  const b=viaduct,run=Math.min(z-b.north,b.south-z);
  if(run>=0 && Math.abs(x-b.x)<9) {
    const cut=Math.min(h,b.y-.93*run);
    h+=((run===0?b.y:cut)-h)*fade(9,2.8,Math.abs(x-b.x));
  }
  return h;
}
export function reserved(x,z,margin) {
  if(!nearby(x,z)) return false;
  if(Math.abs(x-viaduct.x)<3.5+margin && z>viaduct.north-margin && z<viaduct.south+margin) return true;
  const {edge,verge}=measure(x,z);
  return edge<margin || verge<margin;
}

// Keep the aisle of the ruined temple and the processional walk traversable.
export function obstructed(x,z,margin=0) {
  if(z>=viaduct.north && z<=viaduct.south &&
    Math.abs(Math.abs(x-viaduct.x)-2.29)<.54+margin) return true;
  for(const site of landmarks) {
    const u=x-site.x,v=z-site.z,a=Math.abs(u),b=Math.abs(v);
    if(a>site.rx+margin || b>site.rz+margin) continue;
    if(Math.abs(a-4.65)<.65+margin && Math.abs(v-site.rz+1)<.61+margin) return true;
    const box=(rx,rz)=>a<rx+margin && b<rz+margin;
    switch(site.key) {
      case 'abbey': return box(17,14.2) || (a<5+margin && v>13 && v<16.3+margin);
      case 'orrery': return Math.hypot(u,v)<12.71+margin;
      case 'mill': return windmills.some(([dx,dz,s])=>Math.hypot(u-dx,v-dz)<5.65*s+margin);
      case 'tree':
        if(Math.hypot(u,v)<7.2+margin) return true;
        for(let i=0;i<12;i++) {
          const angle=i*Math.PI/6;
          if(Math.sin(angle)<-.7) continue;
          if(Math.hypot(u-13.25*Math.cos(angle),v+13.25*Math.sin(angle))<.78+margin) return true;
        }
        break;
      case 'temple': return (a>10.8-margin && b<15+margin) ||
        (a>6.1-margin && (Math.abs(v-8)<2.4+margin || Math.abs(v+6)<2.4+margin)) ||
        (a>2.9-margin && a<10+margin && Math.abs(v-(a-5))<1.9+margin) ||
        (v<-6+margin && v>-12-margin && a<5.4+margin);
      case 'memorial':
        if(box(6.64,5.63)) return true;
        for(let i=0;i<4;i++) if(Math.abs(v-9.5-i*5.1)<1.5+margin &&
          (Math.abs(a-8)<1.38+margin || Math.abs(a-14.25)<1.38+margin ||
           (i%2===0 && Math.abs(a-5.56)<.35+margin))) return true;
    }
  }
  return false;
}

export function roof(x,z) {
  if(Math.abs(x-viaduct.x)<9 && z>viaduct.north-7 && z<viaduct.south+7) return viaduct.y+5;
  for(const p of landmarks) {
    const u=Math.abs(p.x-x),v=Math.abs(p.z-z);
    if(p.key==='tree' ? u<39 && v<34 : u<p.rx+6 && v<p.rz+6) return p.y+p.height;
  }
  return -Infinity;
}
