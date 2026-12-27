import assert from 'node:assert/strict';
import {planValley} from './plan-skybound-valley.mjs';
import data from '../apps/web/train/valley/survey.json' with {type:'json'};
import {ground,naturalGround,WATER,SIZE} from '../apps/web/train/land.js';
import {surface,rooftop} from '../apps/web/train/airspace.js';
import {sampleTerrain} from '../apps/web/train/world-baseline.js';
import {suitability,zones} from '../apps/web/train/valley/regions.js';
import {blocked as lakeBlocked,stream} from '../apps/web/train/mere/plan.js';
import {roads,structures,fields,buildings,settlements,stalls,bridges,piers,terminals,ferry,
  deck,blocked,clearing,overlook,reserved,survey} from '../apps/web/train/valley/plan.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {surveySite} from '../apps/web/train/landing.js';
import {createMovement} from '../apps/web/train/movement.js';
import {vegetation,vegetationBlocks} from '../apps/web/train/combat/collision.js';
import {battlefield} from '../apps/web/train/combat/world-server.js';

assert.deepEqual(planValley(),data,'Run node scripts/plan-skybound-valley.mjs to refresh the survey');
const observed=new Set();
for(let x=-400;x<4100;x+=120) for(let z=-520;z<620;z+=120) {
  const sample=sampleTerrain(x,z);
  if(!sample.zone) continue;
  observed.add(sample.zone);
  if(sample.water || sample.slope>26) assert.equal(sample.siteScore,0);
  assert.ok(sample.density>=0 && sample.density<=zones[sample.zone].density);
}
assert.deepEqual(observed,new Set(Object.keys(zones)));
const ids=[...roads,...structures,...fields,...settlements,...stalls].map(p=>p.id);
assert.equal(new Set(ids).size,ids.length);
assert.ok(ids.every(id=>/^sb-[0-9a-f]{16}$/.test(id)));
const ranges={town:[15,35],village:[6,18],post:[1,5]};
for(const s of settlements) {
  const sample=sampleTerrain(s.x,s.z,naturalGround);
  const [min,max]=ranges[s.type];
  assert.equal(sample.zone,s.zone);
  assert.ok(s.candidates>1 && suitability(sample,s.type)>0 && s.score>0);
  assert.ok(s.lots.length>=min && s.lots.length<=max);
  assert.ok(s.lots.every(p=>p.owner===s.type));
}
assert.equal(settlements.flatMap(s=>s.lots).length,buildings.length);
assert.equal(fields.length,8);
for(const p of [...buildings,...fields]) {
  const c=Math.cos(p.angle),s=Math.sin(p.angle);
  for(let i=-1;i<=1;i+=.25) for(let j=-1;j<=1;j+=.25) {
    const x=p.x+p.scale*(i*p.rx*c+j*p.rz*s),z=p.z+p.scale*(j*p.rz*c-i*p.rx*s);
    const h=ground(x,z);
    assert.ok(h>WATER && Math.abs(h-p.y)<.34 && reserved(x,z,.01),p.id+' foundation');
  }
  if(p.owner) {
    assert.ok(blocked(p.x,p.z));
    assert.ok(rooftop(p.x,p.z)>=p.y+p.height);
    assert.ok(surveySite(p.x,p.z,0,blocked).issue);
    for(const other of buildings) if(p!==other)
      assert.ok(Math.abs(p.x-other.x)>p.rx*p.scale+other.rx*other.scale+.5 ||
        Math.abs(p.z-other.z)>p.rz*p.scale+other.rz*other.scale+.5,'overlap '+p.id);
  }
}
const net=createNetwork(),{report}=net;
assert.ok(report.valid,report.errors.join(', '));
assert.equal(net.fingerprint,createNetwork().fingerprint);
assert.ok(report.length>2400 && report.streetLength>600 && bridges.length===2 && report.bridgeCount>=2);
assert.deepEqual(report.ferry.keys,['ferry']);
assert.ok(report.detour.keys.includes('jadeBridge') && report.detour.distance>report.ferry.distance);
assert.equal(createNetwork(net.roads.filter(r=>r.key!=='jadeBridge')).report.valid,false);
for(const s of settlements) assert.ok(net.route(data.roads.highway[0],[s.x,s.z],false));
assert.ok(net.route(terminals[0],[6,-104],false).keys.includes('millBridge'));
assert.ok(net.route(roads.find(r=>r.key==='stationPath').points[0],terminals[0],false));
assert.equal(structures.filter(p=>p.model==='span').length,bridges.reduce((n,b)=>n+b.length/12,0));
const world=battlefield({});
for(const b of bridges) {
  const x=b.x+b.dx/2,z=b.z+b.dz/2;
  assert.equal(surface(x,z),b.y);
  assert.ok(ground(x,z)<(b.dx?WATER:stream(x).y));
  assert.ok(surveySite(x,z,0,blocked).issue);
  // Exercise the full relay collision path, including generated rocks near
  // both abutments. The walkable lanes and the parapets must stay distinct.
  for(const offset of [-2.3,-1.5,0,1.5,2.3]){
    const a={x:b.x-b.dz/b.length*offset,z:b.z+b.dx/b.length*offset,y:b.y+1.65};
    const end={...a,x:a.x+b.dx,z:a.z+b.dz};
    assert.equal(world.clear(a,end,true,'field'),Math.abs(offset)<2,'bridge at '+x+','+z+' offset '+offset);
  }
}
// The millrace rocks remain visible below the deck. Only probes at their
// own elevation should hit them. A boulder on the bank still blocks travel.
const rocks=vegetation(generate(0,-1,0),0,-SIZE);
assert.ok(vegetationBlocks(rocks,108,-37.84,0,1));
assert.ok(!vegetationBlocks(rocks,108,-37.84,.54));
assert.ok(vegetationBlocks(rocks,104,-36.08));
assert.ok(vegetationBlocks([108,-38,1,7],108,-38),'obstacle above the deck');
for(const p of piers) {
  assert.equal(deck(p.x,p.z),p.y);
  assert.ok(surveySite(p.x,p.z,0,blocked).issue);
}
let samples=0;
for(const r of roads) {
  if(r.kind==='ferry') continue;
  for(let i=1;i<r.points.length;i++) {
    const [a,b]=r.points[i-1],[u,v]=r.points[i];
    const d=Math.hypot(a-u,b-v),n=Math.ceil(d*4);
    let previous=surface(a,b);
    for(let j=0;j<=n;j++) {
      const x=a+(u-a)*j/n,z=b+(v-b)*j/n,y=surface(x,z);
      const label=r.key+' '+x+','+z;
      assert.ok(y>WATER && !blocked(x,z,.2) && (deck(x,z)!==null || !lakeBlocked(x,z)),label);
      assert.ok(Math.abs(y-previous)*n/d<.65,'steep grade '+label);
      if(['road','street'].includes(r.kind)) assert.ok(survey(x,z).verge<0,label);
      previous=y;
      samples++;
    }
  }
}
const west=generate(2,2,0),east=generate(3,2,0);
assert.deepEqual(generate(3,2,0),east);
assert.deepEqual(generate(2,2,0),west);
const n=SIZE/2;
for(let j=0;j<=n;j++) {
  const right=(j+1)*(n+1)-1,left=j*(n+1);
  assert.equal(west.positions[3*right+1],east.positions[3*left+1]);
  assert.equal(west.tracks[right],east.tracks[left]);
}
assert.ok(west.tracks[54*(n+1)+40]>220,'market street missing on the terrain');
assert.ok(!surveySite(clearing.x,clearing.z,overlook.yaw,blocked).issue);

// Exercise the actual walker with a rotated, stationary coach. Check both
// normal and reduced-motion trips, including the intermediate camera pose.
globalThis.innerWidth=1280;
globalThis.innerHeight=720;
const train={...clearing,yaw:2.71,speed:0,landed:true},before={...train};
const m=createMovement(train,{obstacles:[]},{blocked});
m.go('field',true);
assert.equal(m.embark(),false);
const dx=terminals[0][0]-train.x,dz=ferry.z-train.z,c=Math.cos(train.yaw),s=Math.sin(train.yaw);
Object.assign(m.body,{x:dx*c-dz*s,z:dx*s+dz*c});
for(const target of [1,0]) {
  assert.ok(m.atPier && m.embark());
  assert.ok(!m.embark() && !m.jump());
  let ticks=0;
  while(m.crossing && ++ticks<250) {
    const eye=m.update(.04,{close:0},!target);
    assert.ok(Number.isFinite(eye.x+eye.y+eye.z+m.boatX));
    const p=m.location();
    assert.ok(Math.abs(p.z-ferry.z)<1e-6 && Math.abs(p.y-ferry.y-1.65)<1e-6);
  }
  assert.ok(m.atPier && Math.abs(m.location().x-terminals[target][0])<1e-6);
  assert.ok(target?ticks>=225:ticks===1);
}
assert.deepEqual(train,before);
console.log({stage:2,world:data.world,fingerprint:net.fingerprint,settlements:settlements.map(s=>[s.type,s.lots.length]),
  length:Math.round(report.length),streetLength:Math.round(report.streetLength),samples,
  crossings:[report.ferry.distance,Math.round(report.detour.distance)]});
