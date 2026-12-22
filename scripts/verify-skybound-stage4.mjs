import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planMarches} from './plan-skybound-marches.mjs';
import data from '../apps/web/train/marches/survey.json' with {type:'json'};
import {currentMarches,destinations,structures,buildings,roads,city,mount,landmarks,
  settlements,blocked,reserved,verge,detailedTile} from '../apps/web/train/marches/plan.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {structures as valley,blocked as valleyBlocked} from '../apps/web/train/valley/plan.js';
import {obstructed,markers,wheat,piers} from '../apps/web/train/saints/plan.js';
import {blocked as lakeBlocked} from '../apps/web/train/mere/plan.js';
import {ground,SIZE,WATER,region,naturalGround} from '../apps/web/train/land.js';
import {surface,rooftop} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {generate} from '../apps/web/train/terrain-worker.js';

assert.ok(currentMarches);
assert.deepEqual(planMarches(),data,'Refresh the east road survey with node scripts/plan-skybound-marches.mjs');
const net=createNetwork(),gate=net.roads.find(r=>r.key==='highway').points[0];
assert.ok(net.report.valid,net.report.errors.join(', '));
assert.equal(net.landmarks.length,12);
assert.equal(new Set(net.landmarks.map(p=>p.name)).size,12);
assert.equal(net.settlements.filter(s=>!s.country).length,5);
const ids=[...net.roads,...net.settlements,...net.landmarks,...structures,...valley,...markers,...wheat,...piers].map(p=>p.id);
assert.equal(new Set(ids).size,ids.length);
assert.ok(ids.every(id=>/^sb-[0-9a-f]{16}$/.test(id)));
const [urban,upland]=settlements;
assert.ok(urban.lots.length>=35 && urban.lots.length<=80);
assert.ok(upland.lots.length>=5 && upland.lots.length<=15);
assert.equal(new Set(upland.lots.map(p=>p.y)).size,3);
assert.equal(mount.zone,'mountain');
assert.equal(data.sites.fort.zone,'frontier');
for(const [key,count] of Object.entries({gateway:4,tower:4,chapel:1,square:1,stall:8,ledge:16}))
  assert.equal(structures.filter(p=>p.model===key).length,count,key);
const file=name=>readFileSync(new URL('../apps/web/train/marches/'+name,import.meta.url));
const components=new Map();
let bytes=0;
for(const pack of ['crossings','eastroad']) {
  const raw=file(pack+'.glb');
  bytes+=raw.length;
  assert.equal(raw.toString('ascii',0,4),'glTF');
  const asset=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
  assert.equal(asset.asset.version,'2.0');
  assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
  for(const n of asset.nodes) {
    assert.ok(!n.translation&&!n.rotation&&!n.scale&&!n.matrix,n.name);
    const key=n.name.slice(4);
    assert.ok(!components.has(key));
    assert.equal(pack==='crossings',['skybridge','lotus'].includes(key.split('_')[0]));
    const parts=asset.meshes[n.mesh].primitives;
    for(const p of parts) for(const attr of ['POSITION','NORMAL','TEXCOORD_0'])
      assert.ok(Number.isInteger(p.attributes[attr]),key+' '+attr);
    const points=parts.map(p=>asset.accessors[p.attributes.POSITION]);
    components.set(key,Math.max(...points.map(p=>p.max[1])));
  }
}
const kit=new Set(structures.filter(p=>!p.borrowed).map(p=>p.model));
assert.deepEqual([...components.keys()].sort(),[...kit].flatMap(k=>[k,k+'_fine']).sort());
for(const p of structures) {
  const height=p.borrowed?p.height:Math.max(components.get(p.model),components.get(p.model+'_fine'));
  assert.ok(rooftop(p.x,p.z)>=p.y+height*p.scale,p.model+' clearance');
  if(p.model!=='skybridge' && p.model!=='ledge') assert.ok(Math.abs(p.y-ground(p.x,p.z))<.05,p.id);
}
for(const p of buildings) {
  assert.ok(blocked(p.x,p.z));
  for(const q of buildings) if(q!==p)
    assert.ok(Math.abs(p.x-q.x)>p.rx*p.scale+q.rx*q.scale+.4 ||
              Math.abs(p.z-q.z)>p.rz*p.scale+q.rz*q.scale+.4,'overlap '+p.id+' '+q.id);
  const c=Math.cos(p.angle),s=Math.sin(p.angle);
  for(let i=-1;i<=1;i+=.25) for(let j=-1;j<=1;j+=.25) {
    const x=p.x+p.scale*(i*p.rx*c+j*p.rz*s),z=p.z+p.scale*(j*p.rz*c-i*p.rx*s);
    assert.ok(ground(x,z)>WATER && Math.abs(ground(x,z)-p.y)<.08 && reserved(x,z,.1),p.id+' foundation');
    assert.ok(naturalGround(x,z)>WATER,p.id+' wet site');
  }
}
const collision=(x,z,r)=>blocked(x,z,r)||obstructed(x,z,r)||valleyBlocked(x,z,r)||lakeBlocked(x,z);
for(const site of destinations) {
  assert.ok(region(site.x,site.z).dawn);
  assert.equal(file(site.key+'.jpg').readUInt16BE(0),0xffd8);
  const {x,z,y,yaw}=site.stop,start=data.roads[site.key+'Path'][0];
  const landing=surveySite(x,z,yaw,collision);
  assert.ok(!landing.issue && Math.abs(landing.y-y)<.05,site.key+' '+landing.issue);
  assert.ok(surveySite(site.x,site.z,0,collision).issue);
  const route=net.route(gate,site.entrance,false);
  assert.ok(route && !route.keys.includes('ferry'));
  const walk=net.route(start,site.entrance,false);
  assert.equal(walk.keys[0],site.key+'Path');
  assert.deepEqual(walk.waypoints.at(-1),site.entrance.slice(0,2));
  const guide=net.walkGuide(site.entrance);
  assert.ok(Math.abs(guide({x:start[0],z:start[1]}).remaining-walk.distance)<.01);
}
for(const p of landmarks) assert.equal(structures.filter(q=>q.model===p.key).length,1);
const fort=landmarks.find(p=>p.key==='fort');
const east=net.route(gate,fort.entrance,false);
for(const key of ['skySpan','royalWay','grandWay','ridgeWay','frontierRoad']) {
  assert.ok(east.keys.includes(key),key);
  assert.equal(createNetwork(net.roads.filter(r=>r.key!==key)).route(gate,fort.entrance,false),null);
}
let samples=0,length=0,maxSlope=0;
for(const r of roads) for(let i=1;i<r.points.length;i++) {
  const [a,b]=r.points[i-1],[u,v]=r.points[i],d=Math.hypot(u-a,v-b),n=Math.ceil(d*4);
  length+=d;
  let last=surface(a,b);
  for(let j=0;j<=n;j++) {
    const x=a+(u-a)*j/n,z=b+(v-b)*j/n,h=surface(x,z),spot=r.key+' '+x+','+z;
    const grade=Math.abs(h-last)*n/d;
    maxSlope=Math.max(maxSlope,grade);
    assert.ok(h>WATER && !collision(x,z,.2),spot);
    assert.ok(grade<.65,'grade '+spot);
    if(r.kind!=='existing') assert.ok(verge(x,z)<0 && reserved(x,z,.05),spot);
    last=h;
    samples++;
  }
}
// East and west tiles share the same high-resolution border, even if the
// worker builds the hill village before returning to the city.
const i=Math.floor(city.x/SIZE),j=Math.floor(city.z/SIZE),n=SIZE/2;
assert.ok(detailedTile(i-1,j)&&detailedTile(i,j));
const west=generate(i-1,j,0),eastTile=generate(i,j,0);
generate(Math.floor(mount.x/SIZE),Math.floor(mount.z/SIZE),0);
assert.deepEqual(generate(i,j,0),eastTile);
assert.deepEqual(generate(i-1,j,0),west);
for(let k=0;k<=n;k++) {
  const a=(k+1)*(n+1)-1,b=k*(n+1);
  assert.equal(west.positions[3*a+1],eastTile.positions[3*b+1]);
  assert.equal(west.tracks[a],eastTile.tracks[b]);
}
console.log({stage:4,world:data.world,buildings:settlements.map(p=>p.lots.length),places:net.landmarks.length,
  modules:kit.size,bytes,addedMetres:Math.round(length),totalMetres:Math.round(net.report.length),
  toFrontier:Math.round(east.distance),samples,maxSlope:+maxSlope.toFixed(3)});
