import data from './survey.json' with {type:'json'};
import {WORLD_ID,randomAt} from '../atlas.js';
import {WORLD_CONFIG} from '../world-config.js';
import {identify} from '../valley/plan.js';
import {createSurvey,fade} from '../survey.js';

export const currentMarches=data.world===WORLD_ID;
const {sites}=data;
export const {city,mount,skybridge,lotus}=sites;
const profiles={
  skybridge:['圣辉天穹长桥','传奇',33,'八道石拱跨过雾谷。桥顶的金索连着两座钟门，守桥人靠钟声传递山口的风讯。'],
  garden:['皇家空中花园','传奇',48,'王室园丁将藤蔓从空中引向泉池。每一层花台都栽着一位远行者带回的异乡花木。'],
  port:['圣辉天空港','稀有',57,'绯帆号停在北门外的高桅旁。皮货、茶叶和观星师的信件从这里飞往群山。'],
  goddess:['圣辉女神巨像','传奇',71,'女神托举破晓的第一缕火光。石匠把东行商旅的誓言封在长袍下的十三层石基中。'],
  fort:['圣辉边境要塞','稀有',48,'这里是东行驿道的尽头。守军在四座角塔轮值，遥望琥珀城方向的烽火。'],
  lotus:['圣镜湖心亭','稀有',26,'越过白石长堤，湖心的双月与金莲相映。清晨的第一班列车总在这里放慢速度。'],
  city:['曦门城','次级城市',45,'走进南门，商队在十字广场卸货。北街的钟楼报时，出北门就是天空港。'],
  mount:['松阶村','山地聚落',27,'石匠把山坡凿成三层台地，木栈道串起坡屋。穿过村中驿道，东面就是边关。'],
};
export const destinations=Object.entries(profiles).map(([key,[name,rarity,height,lore]])=>{
  const p=sites[key],town=key==='city'||key==='mount';
  const entrance=key==='lotus'?[6,-104,3.6]:key==='skybridge'?[p.x,p.z,p.y]:data.roads[key+'Walk'].at(-1);
  return {...p,name,rarity,height,lore,entrance,town,id:identify(town?'settlement':'landmark',key,p.x,p.z)};
});
export const landmarks=destinations.filter(p=>!p.town);
export const settlements=destinations.filter(p=>p.town);
export const structures=[],roads=[],buildings=[];
function road(key,points,width,kind='street') {
  roads.push({key,points,width,kind,id:identify(kind,key,...points[0])});
}
for(const [key,points] of Object.entries(data.roads)) {
  const street=['grandWay','portLane','cityWalk','ridgeWay','mountWalk'].includes(key);
  road(key,points,street?3.2:key.endsWith('Path')?1.7:2.45,
    key==='lotusPath'?'existing':street?'street':'trail');
}

function part(p,key,model,u,v,dy=0,angle=0,scale=1) {
  const x=p.x+u,z=p.z+v;
  const item={model,x,z,y:p.y+dy,scale,angle,owner:p.key,id:identify(model,p.key+'/'+key,x,z)};
  structures.push(item);
  return item;
}
const houseSizes={baker:[5.6,5.1,13],croft:[6.1,5.5,13],guilder:[6.8,5.9,16],
  stable:[7.2,4.7,11],guild:[6.6,5.7,18],chapel:[11,8.7,38],chalet:[7.5,7,17]};
function house(p,address,model,u,v,dy,side,size) {
  const [rx,rz,height]=houseSizes[model];
  const angle=(side===1?0:Math.PI)+.058*(randomAt(p.x+u,p.z+v,738)-.5);
  const obj=part(p,address,model,u,v,dy,angle,size);
  Object.assign(obj,{rx,rz,height,borrowed:['baker','croft','guilder','stable'].includes(model)});
  buildings.push(obj);
  return obj;
}
function street(p,k,coords,level,width=1.75) {
  road(p.key+k,coords.map(([u,v])=>[p.x+u,p.z+v,p.y+level]),width);
}
// Merchants face the broad cross street. Cottages back onto the wall.
// The reserved double plot in the northwest belongs to the bell church.
const sides=[-1,1];
for(const sign of sides) {
  const v=sign*22,w=sign*41;
  street(city,'Row'+sign,[[-62,v],[0,v],[62,v]],0,2.25);
  street(city,'Wall'+sign,[[-63,w],[0,w],[63,w]],0);
  for(const i of sides) {
    street(city,'Link'+sign+i,[[i*63,w],[i*64,w],[i*64,v],[i*62,v]],0,1.25);
    for(const [index,streetZ] of [0,v,w].entries()) for(const a of [14,29,44,57]) {
      const u=i*a;
      if(!index && a===14 || sign<0 && i<0 && index===1 && a<=29) continue;
      const n=randomAt(city.x+u,city.z+streetZ,154);
      const model=(!index?['guild','guilder','guild']:index===1?['baker','guild','guilder']:['croft','stable','baker'])[Math.floor(3*n)];
      const scale=.78+n*.12,offset=index===2?7.5:index===1?9:11;
      const row=house(city,'block'+sign+'/'+index+'/'+u,model,u,streetZ+sign*offset,0,-sign,scale);
      street(city,'Door'+sign+'/'+index+'/'+u,[[u,streetZ],[u,streetZ+sign*(offset-row.rz*scale-.65)]],0,1.05);
    }
    part(city,'tower'+sign+i,'tower',69*i,57*sign);
    part(city,'stall'+sign+i,'stall',i*10,sign*9,0,sign>0?Math.PI:0);
    part(city,'stallBack'+sign+i,'stall',i*17,sign*9,0,sign>0?Math.PI:0);
    for(let a=1;a<=5;a++) part(city,'rampart'+sign+i+a,'wall',i*12*a,57*sign);
    for(let a=1;a<=4;a++) part(city,'curtain'+sign+i+a,'wall',69*i,12*a*sign,0,Math.PI/2);
  }
  part(city,'gateNS'+sign,'gateway',0,57*sign,0,sign>0?0:Math.PI);
  part(city,'gateEW'+sign,'gateway',69*sign,0,0,sign*Math.PI/2);
}
house(city,'bells','chapel',-22,-31,0,1,1);
part(city,'rose','square',0,0);
const trees=[];
for(const s of sides) for(const t of sides) {
  for(const [x,z] of [[9,16],[6,28],[6,36],[6,47],[36.5,16],[64,13],[64,50]]) {
    const scale=.61+.14*randomAt(s*x,t*z,163);
    // Keep the crown clear of the slate eaves, including wider stables.
    if(buildings.some(b=>Math.abs(city.x+s*x-b.x)<b.rx*b.scale+4*scale &&
        Math.abs(city.z+t*z-b.z)<b.rz*b.scale+4*scale)) continue;
    trees.push(part(city,'tree'+s*x+'/'+t*z,'parterre',s*x,t*z,0,.6*s*t,scale));
  }
}
for(const side of sides) for(const u of [-52,-23,23,52]) part(city,'lamps'+side+u,'lamp',u,side*5);
for(let tier=-1;tier<=1;tier++) {
  const v=tier*24,h=-tier*5;
  if(tier) street(mount,'Terrace'+tier,[[-46,v],[0,v],[46,v]],h,2.1);
  for(const u of [-39,-18,18,39]) {
    const n=randomAt(mount.x+u,mount.z+v,48);
    const model=n<.26?'croft':'chalet';
    house(mount,'pine'+tier+u,model,u,v-10,h,1,.85+n*.14);
    street(mount,'porch'+tier+u,[[u,v],[u,v-2.5]],h,1.1);
  }
  for(const s of sides) for(const x of [9,29,50]) {
    const scale=.64+.45*randomAt(s*x,tier,816);
    trees.push(part(mount,'pine'+s*x+'/'+tier,'fir',s*x,v-8,h,s*1.6,scale));
  }
  if(tier===1) continue;
  for(const side of sides) for(let j=0;j<4;j++)
    part(mount,'ledge'+tier+side+j,'ledge',side*(13+j*12),v+5,h);
}
road('upperRamp',[[mount.x,mount.z-24,mount.y+5],[mount.x,mount.z,mount.y]],2.1);
for(const s of settlements) s.lots=buildings.filter(p=>p.owner===s.key);
for(const p of landmarks) part(p,'main',p.key,0,0);

const pads=Object.values(sites).filter(p=>p.rx).flatMap(p=>[
  {...p,model:p.key,angle:0,scale:1},{...p.stop,model:'stop',rx:10,rz:15,angle:0,scale:1},
]);
pads.push({...skybridge.stop,model:'stop',rx:10,rz:15,angle:0,scale:1});
const lanes=roads.filter(r=>r.kind!=='existing');
const measure=createSurvey(pads,lanes.map(r=>Object.assign([...r.points],{halfWidth:r.width})),()=>({}));
const {size}=WORLD_CONFIG.chunk;
const tiles=new Set();
function mark(x,z,w,d) {
  for(let i=Math.floor((x-w)/size);i<=Math.floor((x+w)/size);i++)
    for(let j=Math.floor((z-d)/size);j<=Math.floor((z+d)/size);j++) tiles.add(i*128+j);
}
for(const p of pads) mark(p.x,p.z,p.rx+32,p.rz+32);
for(const r of lanes) for(const [x,z] of r.points) mark(x,z,36,36);
export const detailedTile=(i,j)=>j>=-8 && j<8 && tiles.has(i*128+j);
const near=(x,z)=>detailedTile(Math.floor(x/size),Math.floor(z/size));
export const verge=(x,z)=>near(x,z)?measure(x,z).verge:100;
export function reserved(x,z,margin=0) {
  if(!near(x,z)) return false;
  const {edge,verge}=measure(x,z);
  return edge<margin || verge<margin;
}
export function shape(x,z,h) {
  if(!near(x,z)) return h;
  const {edge,verge,course,floor}=measure(x,z);
  const u=Math.abs(x-mount.x),v=z-mount.z;
  let level=floor;
  if(u<74 && Math.abs(v)<53) {
    const stepped=5*(1-fade(-20,-18,v)-fade(4,6,v));
    const ramp=Math.max(-5,Math.min(5,-v*5/24));
    level=mount.y+stepped+(ramp-stepped)*fade(8,3,u);
    if(u<=64 && Math.abs(v)<4) level=mount.y;
  }
  h+=(level-h)*fade(17,1,edge);
  // Cut back the ridge between the north gate and the airship quay.
  const approach=city.z-z;
  if(approach>66 && approach<94) {
    const grade=city.y+(sites.port.y-city.y)*fade(68,92,approach);
    h+=(grade-h)*fade(53,22,Math.abs(x-city.x))*fade(66,72,approach)*fade(94,90,approach);
  }
  h+=(course-h)*fade(6,.2,verge)*fade(1,5,edge);
  return h;
}

export function blocked(x,z,margin=0,overCounter=false) {
  const lakeX=x-lotus.x,lakeZ=z-lotus.z;
  if(Math.abs(lakeZ)>2 && Math.abs(Math.hypot(lakeX,lakeZ)-8.4)<1.18+margin) return true;
  if(!near(x,z)) return false;
  const u=Math.abs(x-city.x),v=Math.abs(z-city.z);
  if(u<75+margin && v<63+margin) {
    if((Math.abs(u-69)<2.3+margin && v>3.55-margin)||(Math.abs(v-57)<2.3+margin && u>3.55-margin)) return true;
    if(Math.hypot(u-69,v-57)<4.6+margin || !overCounter && Math.abs(v-9)<1.98+margin &&
        (Math.abs(u-10)<2.8+margin || Math.abs(u-17)<2.8+margin)) return true;
    if(Math.abs(v-5)<.55+margin && (Math.abs(u-23)<.55+margin || Math.abs(u-52)<.55+margin)) return true;
  }
  if(Math.abs(x-mount.x)<56+margin && Math.abs(x-mount.x)>6.7-margin &&
    [5.44,-18.56].some(d=>Math.abs(z-mount.z-d)<.72+margin)) return true;
  for(const p of buildings) {
    if(Math.abs(x-p.x)<p.rx*p.scale+margin && Math.abs(z-p.z)<p.rz*p.scale+margin) return true;
  }
  for(const p of trees) if((x-p.x)**2+(z-p.z)**2<((p.model==='fir'?.75:1.9)*p.scale+margin)**2) return true;
  for(const p of landmarks) {
    const a=Math.abs(x-p.x),b=z-p.z;
    if(p.key==='goddess' && (Math.hypot(a,b)<12.64+margin ||
      Math.hypot(x-p.x+12.73,b-5.21)<1.34+margin)) return true;
    if(p.key==='garden' && Math.hypot(a,b)<21.5+margin) return true;
    if(p.key==='port' && a<28+margin && Math.abs(b)<12.5+margin) return true;
    if(p.key==='fort' && a<35+margin && b<25+margin && b>-26-margin) return true;
  }
  return false;
}
export function rooftop(x,z) {
  let top=-Infinity;
  for(const p of destinations) {
    if(Math.abs(x-p.x)<(p.rx??11)+6 && Math.abs(z-p.z)<(p.rz??48)+6)
      top=Math.max(top,p.y+p.height);
  }
  return top;
}
