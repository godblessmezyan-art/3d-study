// Build the road tree and survey pads once. Runtime and workers use the same
// coordinates, irrespective of tile order. All triples use X,Z,Y metres.
import {writeFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {capitals,closest,provinceAt,SEED,WORLD_ID} from '../apps/web/train/atlas.js';
import {countryRandom} from '../apps/web/train/country/seed.js';
import {createLandscape,woodland,WATER} from '../apps/web/train/land.js';
import * as valley from '../apps/web/train/valley/plan.js';
import * as saints from '../apps/web/train/saints/plan.js';
import * as east from '../apps/web/train/marches/plan.js';

const step=12, side=960, origin=side/2, size=side*side;
const at=(x,z)=>Math.round(x/step)+origin+(Math.round(z/step)+origin)*side;
const X=k=>(k%side-origin)*step, Z=k=>(Math.floor(k/side)-origin)*step;
const axes=[1,-side,-1,side], directions=[...axes,1+side,1-side,-1+side,-1-side];
const round=x=>Math.round(x*100)/100;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const existing=[...valley.roads,...saints.paths,...east.roads];
const protectedPlaces=[...valley.settlements,...saints.landmarks,...east.destinations];
const types=['city','town','village','farm','house'];
const radii=[72,48,48,36,24];

function scan({surveyGround,caves}) {
  const bed=new Float32Array(size).fill(NaN),closed=new Uint8Array(size);
  // Process a narrow strip at a time to stay within the erosion cache.
  for(let i=0;i<side;i+=16)for(let j=0;j<side;j++)for(let n=0;n<16;n++){
    const k=j*side+i+n,x=X(k),z=Z(k);
    if(closest(x,z).id!=='0,0')continue;
    bed[k]=round(surveyGround(x,z));
    if(caves.reserved(x,z,16) || Math.hypot(x-capitals[0].x,z-capitals[0].z)<570 ||
      x>-90 && x<400 && z>-340 && z<430)closed[k]=1;
  }
  function avoid(x,z,r) {
    const c=at(x,z),m=Math.ceil(r/step);
    for(let u=-m;u<=m;u++)for(let v=-m;v<=m;v++)
      if(Math.hypot(X(c)-x+u*step,Z(c)-z+v*step)<r)closed[c+u+side*v]=1;
  }
  for(const p of protectedPlaces){
    avoid(p.x,p.z,Math.max(75,(p.rx??52)+40));
    if(p.stop)avoid(p.stop.x,p.stop.z,39);
  }
  for(const line of existing)for(const [x,z] of line.points)avoid(x,z,22);
  return {bed,closed};
}

function settlementSites({bed,closed},randomAt) {
  const pools=types.map(()=>[]);
  for(let j=12;j<side-12;j+=3)for(let i=12;i<side-12;i+=3){
    const k=i+j*side,h=bed[k],x=X(k),z=Z(k);
    if(closed[k] || !(h>1 && h<135) || Math.hypot(x+395,z+48)<770)continue;
    const province=provinceAt(x,z).id;
    const timber=woodland(x,z);
    let water=240;
    for(let u=-15;u<=15;u++)for(let v=-15;v<=15;v++)
      if(bed[k+u+side*v]<=WATER)water=Math.min(water,step*Math.hypot(u,v));
    for(const [t,r] of radii.entries()){
      if(h>[74,84,102,102,135][t] || water<r+6 || t<2 && water>190)continue;
      const m=r/step,limit=[35,29,26,20,15][t];
      let lo=h,hi=h,sum=0,count=0;
      for(let u=-m;u<=m;u++)for(let v=-m;v<=m;v++){
        const b=k+u+side*v;
        if(closed[b] || !(bed[b]>.25)){lo=-Infinity;continue;}
        hi=Math.max(hi,bed[b]);lo=Math.min(lo,bed[b]);sum+=bed[b];count++;
      }
      if(hi-lo>limit)continue;
      const y=round(sum/count);
      if(axes.some(d=>!Number.isFinite(bed[k+d*(m+5)])))continue;
      const score=1-(hi-lo)/limit*.7+Math.max(0,1-water/200)*.28+
        (t===4?.24:-.16)*timber+randomAt(x,z,764+t)*.49;
      pools[t].push({x,z,y,k,province,score,water,timber});
    }
  }
  const chosen=[],used=new Set();
  const royalRoad=new Set(['0,0/0,0','0,0/1,0','0,0/2,0']);
  const anchors=[capitals[0],...protectedPlaces];
  for(const [t,total] of [6,8,25,16,76].entries()){
    const sites=pools[t],spacing=[1900,1150,670,440,275][t];
    for(let n=0;n<total;n++){
      let best=-Infinity,pick;
      for(const p of sites) {
        if(p.gap===undefined)p.gap=Math.min(...anchors.map(a=>distance(a,p)));
        if(n)p.gap=Math.min(p.gap,distance(p,chosen.at(-1)));
        if(p.gap<spacing)continue;
        const target=spacing*1.36;
        // Prioritise the outer provinces for towns. Small homesteads also
        // fill gaps in the three provinces already served by the royal road.
        const gap=!used.has(p.province) && (t===4 || !royalRoad.has(p.province));
        const fit=p.score+(gap?1:0)+.4*Math.max(0,1-Math.abs(p.gap-target)/target);
        if(fit>best){best=fit;pick=p;}
      }
      if(!pick)throw Error('Insufficient sites for '+types[t]+' at '+n);
      const {x,z,y,province,water,timber,k}=pick;
      const s={x,z,y,type:types[t],radius:radii[t],zone:water<96?'river':y>56?'mountain':timber>.28?'forest':'plain'};
      used.add(province);chosen.push(s);anchors.push(s);
      const m=radii[t]/step;
      for(let u=-m;u<=m;u++)for(let v=-m;v<=m;v++)closed[k+u+v*side]=1;
    }
  }
  return chosen;
}

// Incremental multi-source Dijkstra. Every finished road becomes a new
// set of sources, so short village lanes can join the nearest trunk.
function routeTree({bed,closed}){
  const costs=new Float64Array(size).fill(Infinity),parent=new Int32Array(size).fill(-1);
  const roots=new Map(),heap=[];
  function offer(k,cost,from){
    if(cost>=costs[k])return;
    costs[k]=cost;parent[k]=from;
    let i=heap.length;
    while(i && heap[(i-1)>>1].cost>cost){
      heap[i]=heap[(i-1)>>1];i=(i-1)>>1;
    }
    heap[i]={k,cost};
  }
  function take(){
    const first=heap[0],end=heap.pop();
    if(heap.length){
      let i=0;
      while(2*i+1<heap.length){
        let j=i*2+1;
        if(heap[j+1]?.cost<heap[j].cost)j++;
        if(heap[j].cost>=end.cost)break;
        heap[i]=heap[j];i=j;
      }
      heap[i]=end;
    }
    return first;
  }
  // Only these surveyed junctions may pierce the existing right of way.
  for(const [key,i,dx,dz] of [['amber',18,-1,0],['meridian',18,0,1],['pilgrim',30,-1,0],
    ['ridgeRoad',24,0,-1],['frontierRoad',54,0,1]]){
    const p=existing.find(r=>r.key===key).points[i],k=at(p[0]+dx*36,p[1]+dz*36);
    if(closed[k] || !(bed[k]>0))continue;
    roots.set(k,p);offer(k,0,-1);
  }
  function spread(k,cost){
    for(const d of directions){
      let q=k+d;
      if(closed[q] || !Number.isFinite(bed[q]) || costs[q]<=cost)continue;
      const diagonal=Math.abs(d)>1 && Math.abs(d)!==side;
      if(bed[q]<.5){
        if(diagonal || bed[k]>9)continue;
        // Jump a single watercourse, never an intervening hill or reserve.
        let m=1;
        while(m<15 && bed[q]<.5 && !closed[q]){m++;q+=d;}
        if(closed[q] || !(bed[q]>=.5 && bed[q]<=9))continue;
        offer(q,cost+step*(m*2.4+7),k);
      }else{
        const span=diagonal?Math.SQRT2*step:step;
        const grade=(bed[q]-bed[k])/span;
        if(diagonal){
          // A diagonal across a wet corner can cut through a bridge railing
          // when this bank later becomes a shared abutment.
          const a=k+Math.sign(d)*side,b=q-Math.sign(d)*side;
          if(closed[a] || closed[b] || !(bed[a]>=.5 && bed[b]>=.5))continue;
        }
        const turn=parent[k]!==-1 && k-parent[k]!==d?4:0;
        offer(q,cost+span*(1+8*grade*grade)+turn,k);
      }
    }
  }
  function connect(s){
    const center=at(s.x,s.z),m=s.radius/step;
    const choices=axes.map((d,q)=>{
      const k=center-d*(m+1);
      return {q,k,penalty:Math.abs(s.y-bed[k])*5};
    }).filter(p=>Number.isFinite(p.penalty));
    const score=p=>costs[p.k]+p.penalty;
    let limit=Math.min(...choices.map(score));
    while(heap.length&&heap[0].cost<=limit){
      const {k,cost}=take();
      if(cost!==costs[k])continue;
      spread(k,cost);
      for(const p of choices)limit=Math.min(limit,score(p));
    }
    if(!Number.isFinite(limit))throw Error('Isolated site '+JSON.stringify(s));
    const {q,k}=choices.find(p=>score(p)===limit);
    s.turn=q;
    const path=[center-axes[q]*m,k];
    let b=k;
    while(costs[b]!==0){
      const a=parent[b];
      offer(b,0,-1);
      path.push(a);
      b=a;
    }
    return path;
  }
  return {connect,roots};
}

export function planCountry(seed=SEED){
  const randomAt=countryRandom(seed);
  const grid=scan(createLandscape(seed)),sites=settlementSites(grid,randomAt);
  const {connect,roots}=routeTree(grid),{bed}=grid;
  const paths=[],links=new Map(),heights=new Map(),fixed=new Set();
  const crossing=(a,b)=>!directions.includes(a-b);
  function anchor(k,y){heights.set(k,y);fixed.add(k);}
  for(const s of sites){
    const path=connect(s),end=path.at(-1);
    anchor(path[0],s.y);
    if(roots.has(end))anchor(end,roots.get(end)[2]);
    paths.push(path);
    for(const [i,p] of path.entries()){
      if(i&&crossing(p,path[i-1])){anchor(p,4.2);anchor(path[i-1],4.2);}
      if(!links.has(p))links.set(p,new Set());
      if(!heights.has(p))heights.set(p,bed[p]);
      if(i){links.get(p).add(path[i-1]);links.get(path[i-1]).add(p);}
    }
  }
  // Relax hills and cuts on the whole graph so a shared junction has one
  // elevation, even where the third branch was routed much later.
  for(let pass=0;pass<24;pass++)for(const [p,near] of links){
    if(fixed.has(p))continue;
    let sum=0,lo=-Infinity,hi=Infinity;
    for(const q of near){
      const reach=.28*Math.hypot(X(p)-X(q),Z(p)-Z(q)),y=heights.get(q);
      sum+=y;lo=Math.max(lo,y-reach);hi=Math.min(hi,y+reach);
    }
    const y=.33*bed[p]+.67*sum/near.size;
    heights.set(p,lo>hi?(lo+hi)*.5:clamp(y,lo,hi));
  }
  const point=k=>[X(k),Z(k),round(heights.get(k))];
  const roads=[],bridges=[];
  for(const [i,path] of paths.entries()){
    const width={city:3.1,town:2.65,village:2.2,farm:1.8,house:1.45}[sites[i].type];
    let line=[point(path[0])];
    for(let j=1;j<path.length;j++){
      const p=path[j],q=path[j-1];
      if(crossing(p,q)){
        if(line.length>1)roads.push({width,line});
        bridges.push([point(q),point(p)]);
        line=[point(p)];
      }else line.push(point(p));
    }
    if(line.length>1)roads.push({width,line});
  }
  for(const [k,p] of roots)if(links.has(k))roads.push({width:3.1,line:[point(k),p]});
  return {world:WORLD_ID,seed,sites,roads,bridges};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length && (args.length!==2 || args[0]!=='--seed' || !/^(?:\d+|0x[\da-f]+|random)$/i.test(args[1])))
    throw Error('用法：node scripts/plan-skybound-country.mjs [--seed 2026|random]');
  const seed=!args.length?SEED:args[1].toLowerCase()==='random'?randomInt(2**32):Number(args[1]);
  console.log('地貌与外郡种子',seed);
  const data=planCountry(seed);
  writeFileSync(new URL('../apps/web/train/country/survey.json',import.meta.url),JSON.stringify(data)+'\n');
  console.log({world:data.world,seed:data.seed,sites:data.sites.length,roads:data.roads.length,bridges:data.bridges.length});
}
