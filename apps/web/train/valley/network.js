import {roads,settlements as valley,terminals,structures,fields,stalls,currentSurvey} from './plan.js';
import {fingerprint} from '../vertical-slice.js';
import {paths,landmarks as shrines,currentSites,wheat} from '../saints/plan.js';
import * as marches from '../marches/plan.js';
import * as country from '../country/plan.js';

const settlements=[...valley,...marches.settlements,...country.settlements],landmarks=[...shrines,...marches.landmarks];

const key=([x,z])=>x+','+z;
const distance=([x,z],[u,v])=>Math.hypot(u-x,v-z);

// A frontage or side street may meet a longer road between its control points.
// Split there, never join two corridors merely because their bounds overlap.
export function createNetwork(lines=[...roads,...paths,...marches.roads,...country.roads]) {
  const ends=new Map(),links=new Map(),walkways=[];
  // Test only endpoints in cells touched by this segment. A kingdom-wide
  // scan per segment becomes quadratic when every doorstep is a junction.
  const cell=x=>Math.floor(x/64);
  for(const r of lines) for(const p of [r.points[0],r.points.at(-1)]) {
    const bin=cell(p[0])+','+cell(p[1]);
    if(!ends.has(bin))ends.set(bin,new Map());
    ends.get(bin).set(key(p),p);
  }
  const errors=[];
  let length=0, streetLength=0;
  function link(a,b,road) {
    if(!links.has(key(a))) links.set(key(a),[]);
    links.get(key(a)).push({to:key(b),road,distance:distance(a,b)});
  }
  for(const road of lines) {
    const {points,kind}=road;
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const d=distance(a,b);
      if(!d || !Number.isFinite(d)) {errors.push(road.key+' 道路长度异常');continue;}
      if(kind!=='ferry') length+=d;
      if(kind==='street') streetLength+=d;
      const pointsOnEdge=[a,b];
      for(let u=cell(Math.min(a[0],b[0]));u<=cell(Math.max(a[0],b[0]));u++)
        for(let v=cell(Math.min(a[1],b[1]));v<=cell(Math.max(a[1],b[1]));v++){
          for(const p of ends.get(u+','+v)?.values()??[]){
            const x=p[0]-a[0],z=p[1]-a[1],t=(x*dx+z*dz)/(d*d);
            if(t>0 && t<1 && Math.abs(x*dz-z*dx)<1e-6)pointsOnEdge.push(p);
          }
        }
      pointsOnEdge.sort((p,q)=>distance(a,p)-distance(a,q));
      for(let j=1;j<pointsOnEdge.length;j++) {
        const p=pointsOnEdge[j-1],q=pointsOnEdge[j];
        if(key(p)===key(q)) continue;
        link(p,q,road);
        link(q,p,road);
        if(kind!=='ferry') walkways.push({a:p,b:q,span:distance(p,q)});
      }
    }
  }

  // Test connectivity without relying on a boat. Both landings must be
  // reachable from the capital even when the ferry is unavailable.
  const gate=lines.find(r=>r.key==='highway')?.points[0];
  const reached=new Set(gate?[key(gate)]:[]);
  for(const id of reached) for(const edge of links.get(id)??[])
    if(edge.road.kind!=='ferry') reached.add(edge.to);
  for(const r of lines) if(!reached.has(key(r.points[0])) || !reached.has(key(r.points.at(-1))))
    errors.push(r.key+' 未接入王都道路');
  for(const s of settlements) if(!reached.has(key([s.x,s.z]))) errors.push(s.name+' 中心未连通');
  if(!currentSurvey || !currentSites || !marches.currentMarches || !country.current) errors.push('勘测与世界版本不一致');
  for(const p of landmarks) if(!reached.has(key(p.entrance))) errors.push(p.name+' 缺少陆路连接');

  function search(start,end,allowFerry) {
    const costs=new Map([[start,0]]), previous=new Map(),pending=new Set([start]);
    while(pending.size) {
      let id;
      for(const k of pending) if(id===undefined || costs.get(k)<costs.get(id)) id=k;
      if(id===end) break;
      pending.delete(id);
      for(const edge of links.get(id)??[]) {
        if(!allowFerry && edge.road.kind==='ferry') continue;
        const cost=costs.get(id)+edge.distance;
        if(cost>=(costs.get(edge.to)??Infinity)) continue;
        costs.set(edge.to,cost);
        previous.set(edge.to,{id,road:edge.road.key});
        pending.add(edge.to);
      }
    }
    return {costs,previous};
  }
  function route(from,to,allowFerry=true) {
    const start=key(from),end=key(to);
    const {costs,previous}=search(start,end,allowFerry);
    if(!costs.has(end)) return null;
    const keys=[],waypoints=[];
    for(let k=end;k!==start;) {
      waypoints.push(k.split(',').map(Number));
      const {road,id}=previous.get(k);
      if(keys.at(-1)!==road) keys.push(road);
      k=id;
    }
    return {keys:keys.reverse(),distance:costs.get(end),waypoints:waypoints.reverse()};
  }

  // Walk the graph backwards once per destination. Project onto segments so
  // the guide never points back to a previous node halfway up a long street.
  function walkGuide(to) {
    const {costs,previous}=search(key(to),null,false);
    return ({x,z})=>{
      let gap=Infinity,nearest;
      for(const edge of walkways) {
        const {a,b,span}=edge,dx=b[0]-a[0],dz=b[1]-a[1];
        const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(span*span)));
        const u=a[0]+t*dx,v=a[1]+t*dz,d=(u-x)**2+(v-z)**2;
        if(d<gap) {gap=d;nearest={a,b,span,t,u,v};}
      }
      if(!nearest) return null;
      const {a,b,span,t,u,v}=nearest;
      const left=t*span+(costs.get(key(a))??Infinity);
      const right=(1-t)*span+(costs.get(key(b))??Infinity);
      const remaining=Math.min(left,right)+Math.sqrt(gap);
      if(!Number.isFinite(remaining)) return null;
      let next=left<right?a:b;
      while(distance([x,z],next)<4 && previous.has(key(next)))
        next=previous.get(key(next)).id.split(',').map(Number);
      return {next:gap>36?[u,v]:next,remaining};
    };
  }
  const report={valid:!errors.length,errors,length,streetLength,vertices:links.size,
    bridgeCount:lines.filter(r=>r.kind==='bridge').length,ferry:route(...terminals),detour:route(...terminals,false)};
  return {roads:lines,settlements,landmarks,report,route,walkGuide,
    fingerprint:fingerprint([lines,settlements,structures,fields,stalls,landmarks,wheat,marches.structures])};
}
