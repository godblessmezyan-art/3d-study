import {capitals,closest} from '../atlas.js';
import {forts,gates} from './outposts.js';
import * as valley from '../valley/plan.js';
import * as shire from '../country/plan.js';
import {landmarks} from '../saints/plan.js';
import {roads as eastRoads} from '../marches/plan.js';
import {destinations} from '../marches/plan.js';

export const nations={};
function realm(id,crest,dye,special,model,army,air,wealth,population,magic,stability,influence) {
  const {name,capital,color}=capitals[id];
  nations[id]={id,name,capital,color,crest,dye,special,model,army,air,wealth,population,magic,stability,influence,
    military:Math.round((army*2+air+magic)/4)};
}
realm(0,'☀','#234ea1','日冕骑士','warship',82,70,86,92,71,82,90);
realm(4,'◆','#ac3422','砂海枪骑','sail',95,65,96,83,58,75,82);
realm(1,'✧','#177e9b','长空术士','ring',58,99,82,61,98,80,86);
realm(2,'♧','#1f7648','翠林神射','sail',77,59,71,73,92,94,73);
realm(3,'❄','#486482','霜冠重卫','warship',92,64,66,67,80,89,61);
realm(5,'✷','#983849','黑曜巨像','shade',97,78,62,56,86,58,48);
realm(6,'≋','#11658d','潮汐弩手','skiff',66,94,99,81,75,79,94);
realm(7,'☾','#693d87','沉默星使','shade',69,81,58,53,99,63,57);
export const roles=['自由旅人','皇家骑士','佣兵','天空海盗','跨国商人','领主候选'];
export const pair=(a,b)=>a<b?a+'-'+b:b+'-'+a;
const fort=destinations.find(p=>p.key==='fort');
export const posts=[{id:'east',name:fort.name,x:fort.entrance[0],z:fort.entrance[1]+7,home:0,rival:4,kind:'要塞'},
  ...forts,...gates.map(([x,z],home)=>({x,z,home,id:'keep'+home,name:capitals[home].capital+'外卫',kind:'王城'}))];
export const places=new Map(posts.map(p=>[p.id,p]));
export const range=(p,q)=>p&&q?Math.hypot(p.x-q.x,p.z-q.z):Infinity;
export const ranks=['见习','卫士','军士','尉官','统领'];
export const rank=rep=>ranks[[0,15,45,100,200].filter(v=>v<=Math.max(0,rep)).length-1];
export function district(x,z) {
  const n=closest(x,z);
  if(n.id!==capitals[n.kind].id)return;
  const pos={x,z};
  let best=places.get('keep'+n.kind),distance=range(pos,best);
  for(const p of posts)if(p.home===n.kind||p.rival===n.kind) {
    const d=range(pos,p);
    if(d<distance&&d<2250){distance=d;best=p;}
  }
  return best;
}
export const sites=[];
function connect({x,z,name},kind) {
  const post=district(x,z)?.id;
  if(post)sites.push({x,z,name,kind,post});
}
for(const p of [...valley.settlements,...shire.settlements,...destinations,...landmarks])connect(p,p.rarity||'聚落');
for(const p of [...valley.bridges,...shire.bridges])connect({...p,name:'驿道桥梁'},'桥梁');
for(const r of [...valley.roads,...eastRoads,...shire.roads])if(r.kind!=='street'&&r.points.length){
  const [x,z]=r.points[Math.floor(r.points.length/2)];
  connect({x,z,name:'商队驿道'},'道路');
}
for(const p of posts)p.links=sites.filter(t=>t.post===p.id).length;
export function frontier(s,p) {
  if(p.kind!=='王城')return p.rival;
  const owner=s.lands[p.id].owner;
  if(owner!==p.home)return owner;
  return posts.find(q=>q.home===p.home&&q.rival!=null&&s.lands[q.id].owner!==p.home)?.rival;
}

export const occupiedTowns=sites.filter(t=>['聚落','山地聚落','地方城市','村庄','集镇','次级城市'].includes(t.kind));

// The detail budget may change the uniform mesh, never the route or ID.
export function* sentries(p,t,state){
  if(state)for(const q of occupiedTowns){
    const nation=state.lands[q.post].owner;
    if(nation!==0&&range(q,p)<90)yield {id:'occupation/'+q.x+','+q.z,x:q.x+1.2,z:q.z,yaw:Math.PI,nation,model:'knight'};
  }
  for(const q of posts)if(q.id!==state?.war?.post&&range(q,p)<160){
    const land=state?.lands[q.id],count=Math.min(5,Math.ceil((land?.guard??18)/9));
    for(let k=0;k<count;k++){
      const a=t*.39+k*Math.PI*2/count;
      yield {id:'post/'+q.id+'/'+k,x:q.x+Math.cos(a)*4,z:q.z+Math.sin(a)*3,yaw:Math.PI-a,
        nation:land?.owner??q.home,model:k?'soldier':'knight'};
    }
  }
}
