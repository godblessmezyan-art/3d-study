// A deterministic atlas shared by workers, flight control and the map.
// Rendering, navigation, and worker code import the same seed.
import {WORLD_CONFIG, worldId} from './world-config.js';

export const WORLD = WORLD_CONFIG.world;
export const SEED = WORLD_CONFIG.seed;
export const GENERATOR_VERSION = WORLD_CONFIG.generatorVersion;
export const WORLD_ID = worldId(WORLD_CONFIG);
// Site indices identify kingdoms, not terrain tiles. A province spans the
// old flight interval. Keep capital IDs stable when changing this spacing.
export const PROVINCE = 1850;
export const ACROSS = 5;
export const SCALE = PROVINCE*ACROSS;
export const MARCH = 1150;
export const cultures = [
  ['圣辉王国','曙光王都','日冕大教堂',14,'#f8cf80','白石拱廊沿山脊通向王宫，西风吹拂城外的麦田。'],
  ['苍穹之境','云上庭','长空港',205,'#a8edff','瀑布从悬岛下坠。沿着浮石之间的灯火，可以找到空港。'],
  ['永恒之森','翡翠树庭','世界树',22,'#95e1a1','精灵在千年古木下筑城，萤火沿着祭道升起。'],
  ['凛冬王国','霜冠堡','极光要塞',72,'#c4dcff','穿过雪线，夜晚的冰穹上会浮现北极光。'],
  ['黄金帝国','琥珀城','砂海金殿',9,'#ffc062','沙丘间的绿洲滋养了集市，金色穹顶与金字塔遥遥相望。'],
  ['熔火之域','烬都','黑曜龙巢',47,'#ff9471','火山灰覆盖了古堡，赤翼巨龙沿着岩浆河巡视领地。'],
  ['蔚蓝海境','潮汐城','远洋灯塔',3,'#80d5e5','桅杆和灯塔标记深水航道，巨鲸在群岛上空洄游。'],
  ['失落之地','遗忘神都','沉默巨像',24,'#dfb7ff','崩塌的石柱之间，古代神像依旧面朝黎明。'],
];
const home = [0,1,2,3,4,5,6,7];
const first = [[0,0],[0,-1],[-1,0],[-1,-1],[1,0],[1,1],[0,1],[-1,1]];
const named = new Map(first.map(([i,j],k)=>[i+','+j,home[k]]));
const memo = new Map();
export function randomAt(x,z,s=0) {
  let n = Math.imul(x,0x3f271) ^ Math.imul(z,0x45d9f3b) ^ SEED ^ s;
  n = Math.imul(n^(n>>>16),0x7feb352d);
  n = Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
export function site(i,j) {
  const id=i+','+j;
  if(memo.has(id)) return memo.get(id);
  const kind = named.get(id) ?? (i===1 && j===-1?1:Math.floor(randomAt(i,j)*8));
  let [name,capital,landmark,y,color,lore] = cultures[kind];
  if(!named.has(id)) {
    const choose=(a,n)=>a[Math.floor(randomAt(i,j,n)*a.length)];
    const root=i===1 && j===-1 ? '东岚' :
      choose('白碧暮晓赤晴绯霜月青玄星墨银风苍幽翠烬洛镜',251)+choose('棘羽泽岚潮松砂湾海溪翼泉岩辉森丘原帆铃岬屿',387);
    name=root+['公国','群岛','林地','雪境','行省','荒境','海湾','古国'][kind];
    capital=root+['堡','港','庭','城','都','关','城','遗址'][kind];
    landmark=root+['礼拜堂','空港','圣树','冰宫','金殿','龙巢','灯塔','石像'][kind];
  }
  if(id==='-2,0'){
    landmark='白崖圣殿';
    lore='洛铃堡的花市开在东港。沿花藤长街向西，越过石桥，山道通向白崖圣殿。';
  }
  const x=i*SCALE-395+(i||j ? Math.round(420*randomAt(i,j,61)-210):0);
  const z=j*SCALE-48+(i||j ? Math.round(420*randomAt(i,j,57)-210):0);
  const ci=Math.floor((i+1)/3),cj=Math.floor((j+1)/3);
  const continent = !ci && !cj ? '晨星大陆' : '远陆 '+ci+'·'+cj;
  const region = {id,i,j,kind,name,capital,landmark,x,z,y,color,lore,continent,
    kingdom:continent+'/'+name,world:WORLD,port:{x:x+172,y,z},seed:randomAt(i,j,37)};
  if (memo.size>=256) memo.delete(memo.keys().next().value);
  memo.set(id,region);
  return region;
}
export const capitals=first.map(([i,j])=>site(i,j));
export function nearby(x,z,radius) {
  const res=[], r=radius+211;
  for(let i=Math.ceil((x+395-r)/SCALE);i<=Math.floor((x+395+r)/SCALE);i++) {
    for(let j=Math.ceil((z+48-r)/SCALE);j<=Math.floor((z+48+r)/SCALE);j++) {
      const a=site(i,j);
      if((a.x-x)**2+(a.z-z)**2<=radius*radius) res.push(a);
    }
  }
  return res;
}
// A single, gently warped coordinate system for the chart, flight and
// biome boundaries. The cross-shears are invertible, even at four-way joins.
export function east(x,z) { return x+395+321*Math.sin(z/1880)+137*Math.sin(z/903); }
export function south(u,z) { return z+48+325*Math.sin(u/1780)+119*Math.sin(u/843); }
export function closest(x,z) {
  const u=east(x,z);
  return site(Math.round(u/SCALE),Math.round(south(u,z)/SCALE));
}
export function provinceAt(x,z) {
  const u=east(x,z),v=south(u,z);
  const i=Math.round(u/SCALE),j=Math.round(v/SCALE);
  const a=Math.round(u/PROVINCE)-ACROSS*i || 0,b=Math.round(v/PROVINCE)-ACROSS*j || 0;
  const capital=site(i,j);
  return {id:capital.id+'/'+a+','+b,a,b,capital,kingdom:capital.kingdom,kind:capital.kind};
}
function fringe(distance) {
  const t=.5*(1-distance/MARCH);
  return t*t*(3-2*t);
}
// Away from a frontier there is no secondary allocation. At a corner the
// tensor product blends all four profiles, combining identical climates.
export function territory(x,z) {
  const u=east(x,z),v=south(u,z);
  const i=Math.round(u/SCALE),j=Math.round(v/SCALE),capital=site(i,j);
  const dx=u-i*SCALE,dz=v-j*SCALE;
  const a=SCALE*.5-Math.abs(dx),b=SCALE*.5-Math.abs(dz);
  if(a>=MARCH && b>=MARCH)return {capital,weights:null};
  const f=a<MARCH?fringe(a):0,g=b<MARCH?fringe(b):0;
  const weights=[0,0,0,0,0,0,0,0];
  weights[capital.kind]=(1-f)*(1-g);
  const ni=i+Math.sign(dx),nj=j+Math.sign(dz);
  if(f)weights[site(ni,j).kind]+=f*(1-g);
  if(g)weights[site(i,nj).kind]+=(1-f)*g;
  if(f && g)weights[site(ni,nj).kind]+=f*g;
  return {capital,weights};
}
export function influence({kind,weights},target) {
  return weights?weights[target]:Number(kind===target);
}
export function blended({kind,weights},values) {
  if(!weights)return values[kind];
  let y=0;
  for(let i=0;i<8;i++)if(weights[i])y+=weights[i]*values[i];
  return y;
}
