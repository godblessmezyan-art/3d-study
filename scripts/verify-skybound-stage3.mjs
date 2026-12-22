import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planSaints} from './plan-skybound-saints.mjs';
import data from '../apps/web/train/saints/survey.json' with {type:'json'};
import {landmarks,paths,markers,windmills,wheat,piers,bridgeDeck,viaduct,
  reserved,pathEdge,obstructed,currentSites} from '../apps/web/train/saints/plan.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {blocked,structures,settlements,fields,stalls} from '../apps/web/train/valley/plan.js';
import {ground,SIZE,WATER} from '../apps/web/train/land.js';
import {surface,rooftop} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {generate} from '../apps/web/train/terrain-worker.js';

assert.ok(currentSites);
assert.deepEqual(planSaints(),data,'Refresh the survey with node scripts/plan-skybound-saints.mjs');
const net=createNetwork(),gate=net.roads.find(r=>r.key==='highway').points[0];
assert.ok(net.report.valid,net.report.errors.join(', '));
assert.equal(net.roads.filter(r=>!r.country && r.kind==='bridge').length,3);
assert.equal(landmarks.length,6);
assert.equal(new Set(landmarks.map(p=>p.key)).size,6);
assert.equal(windmills.length,3);
assert.equal(wheat.length,10);
const ids=[...net.roads,...structures,...settlements,...fields,...stalls,...landmarks,...markers,...piers,...wheat].map(p=>p.id);
assert.equal(new Set(ids).size,ids.length);
assert.ok(ids.every(id=>/^sb-[0-9a-f]{16}$/.test(id)));

const file=name=>readFileSync(new URL('../apps/web/train/saints/'+name,import.meta.url));
const raw=file('saintlight.glb');
assert.equal(raw.toString('ascii',0,4),'glTF');
const asset=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
assert.equal(asset.asset.version,'2.0');
assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
const kit=[...landmarks.map(p=>p.key),'waystone','sphere','vanes','viaduct'];
const names=kit.flatMap(k=>['GEO-'+k,'GEO-'+k+'_fine']);
assert.deepEqual(asset.nodes.map(n=>n.name).sort(),names.sort());
const bounds={};
for(const node of asset.nodes) {
  assert.ok(!node.matrix && !node.translation && !node.rotation && !node.scale,node.name);
  const primitives=asset.meshes[node.mesh].primitives;
  for(const part of primitives) for(const attr of ['POSITION','NORMAL','TEXCOORD_0'])
    assert.ok(Number.isInteger(part.attributes[attr]),node.name+' '+attr);
  const pos=primitives.map(p=>asset.accessors[p.attributes.POSITION]);
  bounds[node.name.slice(4)]={top:Math.max(...pos.map(b=>b.max[1])),base:Math.min(...pos.map(b=>b.min[1]))};
}
const height=k=>Math.max(bounds[k].top,bounds[k+'_fine'].top);
for(const p of landmarks) {
  assert.equal(file(p.key+'.jpg').readUInt16BE(0),0xffd8);
  for(const q of landmarks) if(q!==p) assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>=Math.max(q.spacing,p.spacing));
  assert.ok(bounds[p.key].base<=0 && height(p.key)<=p.height,p.name);
  if(p.key==='orrery') assert.ok(height('sphere')+22.4<=p.height);
  if(p.key==='mill') assert.ok(height('vanes')+15.8<=p.height);
  assert.ok(rooftop(p.x,p.z)>=p.y+p.height);
  assert.ok(surveySite(p.x,p.z,0,obstructed).issue);
  const {x,z,y,yaw}=p.stop;
  assert.deepEqual(surveySite(x,z,yaw,obstructed),{x,z,y,yaw,pitch:0,roll:0});
  const route=net.route(gate,p.entrance,false);
  assert.equal(route.keys.at(-1),p.key+'Walk');
  assert.deepEqual(route.waypoints.at(-1),p.entrance.slice(0,2));
  const start=data.roads[p.key+'Path'][0];
  assert.deepEqual(net.route(start,p.entrance,false).keys,[p.key+'Path',p.key+'Walk']);
  const guide=net.walkGuide(p.entrance);
  assert.equal(Math.round(guide({x:gate[0],z:gate[1]}).remaining),Math.round(route.distance));
  // Test the actual arrow between nodes, especially on the 36 m mill avenue.
  const [a,b]=data.roads[p.key+'Walk'];
  for(let dz=5;dz<a[1]-b[1];dz++) {
    const step=guide({x:b[0],z:b[1]+dz});
    assert.ok(step.next[1]<b[1]+dz && Math.abs(step.remaining-dz)<.01);
  }
}
for(const p of [...landmarks,...wheat,...markers]) {
  const rx=p.rx??(p.w??0)/2,rz=p.rz??(p.d??0)/2;
  for(let i=-1;i<=1;i+=.125) for(let j=-1;j<=1;j+=.125) {
    const x=p.x+i*rx,z=p.z+j*rz;
    assert.ok(p.y>WATER && Math.abs(ground(x,z)-p.y)<.03 && reserved(x,z,.1),p.id+' foundation');
  }
}
for(const p of markers) assert.ok(obstructed(p.x,p.z));
const {x,north,south,y}=viaduct;
assert.equal(south-north,96);
assert.equal(piers.length,8);
assert.ok(net.route(gate,landmarks.find(p=>p.key==='abbey').entrance,false).keys.includes('skySpan'));
const cut=createNetwork(net.roads.filter(r=>r.key!=='skySpan'));
assert.ok(!cut.report.valid && !cut.route(gate,[x,north],false));
for(let z=north;z<=south;z+=12) {
  assert.ok(ground(x,z)>=y+bounds.viaduct.base);
  if(z!==north && z!==south) assert.ok(ground(x,z)<y-3);
  assert.equal(bridgeDeck(x,z),y);
  assert.ok(obstructed(x+2.29,z) && surveySite(x,z,0,obstructed).issue);
}
let samples=0,length=0;
for(const r of paths) for(let i=1;i<r.points.length;i++) {
  const [a,b]=r.points[i-1],[u,v]=r.points[i];
  const d=Math.hypot(u-a,v-b),n=Math.ceil(d*4);
  let last=surface(a,b);
  length+=d;
  for(let j=0;j<=n;j++) {
    const x=a+(u-a)*j/n,z=b+(v-b)*j/n,h=surface(x,z),spot=r.key+' '+x+','+z;
    assert.ok(h>WATER && !obstructed(x,z,.2) && !blocked(x,z,.2),spot);
    assert.ok(Math.abs(h-last)*n/d<.65,'grade '+spot);
    assert.ok(r.kind==='bridge'?h===y:pathEdge(x,z)<0,spot);
    assert.ok(reserved(x,z,.2),spot);
    last=h;
    samples++;
  }
}
// A seam through the first bend north of the viaduct, with reversed load order.
const west=generate(8,1,0),east=generate(9,1,0);
assert.deepEqual(generate(9,1,0),east);
assert.deepEqual(generate(8,1,0),west);
const n=SIZE/2;
for(let i=0;i<=n;i++) {
  const l=(i+1)*(n+1)-1,r=i*(n+1);
  assert.equal(west.positions[3*l+1],east.positions[3*r+1]);
  assert.equal(west.tracks[l],east.tracks[r]);
}
assert.ok(east.tracks[n+1]>200);
console.log({stage:3,world:data.world,sites:landmarks.length,modules:kit.length,assetBytes:raw.length,
  newLength:Math.round(length),network:Math.round(net.report.length),samples});
