// Survey the Dawn corridor once, before terrain streaming. All triples are X,Z,Y.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {WORLD_ID, randomAt, capitals} from '../apps/web/train/atlas.js';
import {naturalGround as height, WATER, woodland} from '../apps/web/train/land.js';
import {sampleTerrain} from '../apps/web/train/world-baseline.js';
import {suitability} from '../apps/web/train/valley/regions.js';
import {routes as lakeRoutes} from '../apps/web/train/mere/plan.js';

const round=v=>Math.round(v*100)/100;
const distance=([x,z],[u,v])=>Math.hypot(u-x,v-z);
const point=(x,z)=>[x,z,round(height(x,z))];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));

// Each search box is an authored catchment, not a random scatter over the map.
// Select against the raw terrain, measuring relief over the planned footprint.
function site(type,x0,z0,rx,rz,approach) {
  const choices=[];
  for(let x=x0-12;x<=x0+12;x+=4) for(let z=z0-8;z<=z0+8;z+=4) {
    const s=sampleTerrain(x,z,height);
    const access=1-Math.min(1,distance([x,z],approach)/220);
    const potential=suitability(s,type,access);
    if(!potential) continue;
    const heights=[];
    for(const u of [-rx,0,rx]) for(const v of [-rz,0,rz]) heights.push(height(x+u,z+v));
    const relief=Math.max(...heights)-Math.min(...heights);
    if(Math.min(...heights)<WATER+1 || relief>15) continue;
    const score=.72*potential+.28*s.density-.008*relief+.018*randomAt(x,z,412);
    choices.push({x,z,y:round(s.height),zone:s.zone,score:round(score),relief:round(relief)});
  }
  if(!choices.length) throw Error('No viable site for '+type);
  choices.sort((a,b)=>b.score-a.score || a.relief-b.relief);
  return {...choices[0],type,candidates:choices.length};
}

// Follow one channel to the banks, in two-metre steps. Reject islands, deep
// cuts and unsuitable abutments. A span is a whole 12 m masonry module.
function crossing(lo,hi) {
  const choices=[];
  for(let z=lo;z<=hi;z+=2) {
    const mid=z<300?480:450;
    if(height(mid,z)>WATER) continue;
    let a=mid,b=mid;
    while(a>360 && height(a,z)<=WATER) a-=2;
    while(b<540 && height(b,z)<=WATER) b+=2;
    const width=b-a;
    const type=width<=56?'bridge':'ferry';
    const length=type==='bridge'?12*Math.ceil((width+12)/12):width+12;
    const left=Math.round((a+b-length)/4)*2,right=left+length;
    const y=type==='bridge'?5.4:.15;
    const cuts=[left,right].map(x=>Math.abs(height(x,z)-y));
    if(Math.max(...cuts)>4) continue;
    const cost=width*.16+cuts[0]+cuts[1]+.07*Math.abs(z-(lo+hi)/2);
    choices.push({type,left,right,z,y,width,cost});
  }
  if(!choices.length) throw Error('No safe crossing in survey');
  const {cost,...best}=choices.sort((a,b)=>a.cost-b.cost)[0];
  return best;
}

// A* with a bounded search window. Crossing an unplanned water cell is
// forbidden. High grades, dense trees and sharp turns all cost more.
export function path(start,end,allowed) {
  const step=8, pending=[], records=new Map(), samples=new Map();
  function sample(x,z) {
    const key=x+','+z;
    if(!samples.has(key)) samples.set(key,point(x,z));
    return samples.get(key);
  }
  function offer(p,cost,prev) {
    const key=p[0]+','+p[1],old=records.get(key);
    if(old && old.cost<=cost) return;
    const item={p,cost,prev,key,f:cost+distance(p,end)};
    records.set(key,item);
    pending.push(item);
  }
  offer(start,0,null);
  while(pending.length) {
    let i=0;
    for(let k=1;k<pending.length;k++) if(pending[k].f<pending[i].f) i=k;
    const [item]=pending.splice(i,1);
    if(records.get(item.key)!==item) continue;
    const {p,prev,cost}=item,[x,z,y]=p;
    if(distance(p,end)<=step*1.25) {
      const result=[end];
      for(let q=item;q;q=q.prev) {
        if(q!==item || !q.prev || distance(p,end)>=4) result.push(q.p);
      }
      return result.reverse();
    }
    for(const dx of [-step,0,step]) for(const dz of [-step,0,step]) {
      if(!dx && !dz || !allowed(x+dx,z+dz)) continue;
      const next=sample(x+dx,z+dz),half=sample(x+dx/2,z+dz/2);
      if(Math.min(next[2],half[2])<WATER+1.2) continue;
      const len=Math.hypot(dx,dz);
      const grade=Math.abs(y-next[2])/len;
      const rough=Math.abs(half[2]-(y+next[2])/2);
      const turn=prev ? 1-(dx*(x-prev.p[0])+dz*(z-prev.p[1]))/(len*distance(prev.p,p)):0;
      offer(next,cost+len*(1+grade**2*9+rough*.14+.22*Math.max(0,woodland(x,z)))+turn*4,item);
    }
  }
  throw Error('Unreachable road '+start+' to '+end);
}

// Ease corners and limit the longitudinal grade in both directions, preserving
// the exact height at both endpoints. createSurvey interpolates the final spline.
export function grade(points,slope=.23) {
  const line=points.map((p,i)=>i===0 || i===points.length-1 ? [...p] :
    p.map((v,k)=>round((2*v+points[i-1][k]+points[i+1][k])/4)));
  const run=[0];
  for(let i=1;i<line.length;i++) run.push(run[i-1]+distance(line[i-1],line[i]));
  const last=line.at(-1);
  if(Math.abs(last[2]-line[0][2])>slope*run.at(-1)) throw Error('Grade exceeds budget');
  for(let i=1;i<line.length-1;i++) {
    const reach=(run[i]-run[i-1])*slope, remain=(run.at(-1)-run[i])*slope;
    const y=line[i-1][2];
    line[i][2]=round(clamp(line[i][2],Math.max(y-reach,last[2]-remain),Math.min(y+reach,last[2]+remain)));
  }
  return line;
}

export function planValley() {
  const bridge=crossing(226,264),ferry=crossing(358,378);
  if(bridge.type!=='bridge' || ferry.type!=='ferry') throw Error('Re-survey the river crossings');
  const town=site('town',332,360,34,22,[ferry.left,ferry.z]);
  const village=site('village',628,260,40,18,[bridge.right,bridge.z]);
  const post=site('post',204,312,12,10,[town.x,town.z]);
  const gate=[capitals[0].x,capitals[0].z+382,capitals[0].y];
  const junction=[post.x,post.z,post.y], west=[town.x-74,town.z,town.y+1.5];
  const east=[town.x+34,town.z,round(town.y-1.4)];
  const farm=[village.x-48,village.z,village.y-1];
  const westBridge=[bridge.left,bridge.z,bridge.y], eastBridge=[bridge.right,bridge.z,bridge.y];
  const westDock=[ferry.left,ferry.z,ferry.y],eastDock=[ferry.right,ferry.z,ferry.y];
  const fork=[bridge.right+12,bridge.z,bridge.y+1.5];
  const roads={};
  roads.highway=grade([gate,[-395,350,14],...path(point(-395,366),junction,
    (x,z)=>x>=-410 && x<=post.x && z>=222 && z<=414 && Math.hypot(x+395,z+48)>408)]);
  roads.lake=grade([lakeRoutes[5][1],[108,-72,7],[108,-56,6]]);
  roads.meadow=grade([[108,-32,6],...path(point(108,-16),junction,
    (x,z)=>x>=88 && x<=post.x+8 && z>=-16 && z<=post.z)]);
  roads.west=grade(path(junction,west,(x,z)=>x>=post.x && x<=west[0] && z>=post.z-8 && z<=town.z+24));
  roads.upstream=grade(path(east,westBridge,(x,z)=>x>=east[0] && x<bridge.left && z>=bridge.z && z<=town.z));
  roads.quay=[east,westDock];
  roads.bank=grade(path(eastDock,fork,(x,z)=>x>=478 && x<=550 && z<=ferry.z && z>=bridge.z+4));
  const pass=point(fork[0]+32,bridge.z-40);
  const slope=(x,z)=>x>=fork[0] && x<=farm[0] && z>=160 && z<=318;
  roads.ascent=grade([...path(fork,pass,(x,z)=>slope(x,z) && x<=pass[0]).slice(0,-1),
    ...path(pass,farm,(x,z)=>slope(x,z) && x>pass[0])]);
  roads.ramp=[eastBridge,fork];
  return {world:WORLD_ID,town,village,post,bridge,ferry,roads};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const data=planValley();
  writeFileSync(new URL('../apps/web/train/valley/survey.json',import.meta.url),JSON.stringify(data)+'\n');
  console.log(data);
}
