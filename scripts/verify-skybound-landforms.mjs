import assert from 'node:assert/strict';
import {capitals,closest,SEED} from '../apps/web/train/atlas.js';
import {createLandscape,landformsAt,ground,region,caves,WATER,SIZE} from '../apps/web/train/land.js';
import {createLandforms,dominant,shares,types} from '../apps/web/train/geology/landforms.js';
import {destinations,lookout} from '../apps/web/train/geology/exploration.js';
import {grotto} from '../apps/web/train/geology/grotto.js';
import {clearance} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {seed} from '../apps/web/train/country/plan.js';

const total=a=>a.reduce((s,n)=>s+n,0);
const other=seed===2026?0:2026;
const alternate=createLandscape(other),replay=createLandscape(seed);
let worst=0,changed=0,checked=0;
for(const capital of capitals){
  const target=shares[capital.kind];
  assert.equal(total(target),100);
  assert.equal(target.length,types.length);
  // Count actual dominant landforms on both layouts, including frontier
  // blends and excluding preserved city and pilgrimage profiles.
  for(const sample of [landformsAt,alternate.landformsAt]){
    const counts=types.map(()=>0);
    for(let x=capital.x-5400;x<=capital.x+5400;x+=96){
      for(let z=capital.z-5400;z<=capital.z+5400;z+=96){
        if(closest(x,z).id!==capital.id)continue;
        const r=region(x,z),f=sample(x,z,r),k=dominant(f);
        if(!k)continue;
        assert.ok(Math.abs(total(types.map(key=>f[key]))-1)<1e-9);
        counts[types.indexOf(k)]++;
        if(sample===landformsAt){
          if(k!==dominant(alternate.landformsAt(x,z,r)))changed++;
          checked++;
        }
      }
    }
    for(const [i,n] of counts.entries()){
      const error=Math.abs(100*n/total(counts)-target[i]);
      worst=Math.max(error,worst);
      assert.ok(error<4,capital.name+' '+types[i]+' differs by '+error);
    }
  }
  const places=destinations(capital);
  for(const place of places){
    const {x,z,key}=place;
    assert.equal(closest(x,z).id,capital.id);
    assert.ok(Number.isFinite(lookout(place).y));
    if(key!=='cave')assert.equal(dominant(landformsAt(x,z,region(x,z))),key);
  }
}
assert.ok(changed>checked*.6);
assert.throws(()=>createLandforms(2**32),RangeError);
assert.throws(()=>createLandforms(-1),RangeError);
for(const [x,z] of [[-395,-48],[206,-98],[616,268],[1144,158],[3520,30]]){
  assert.equal(replay.surveyGround(x,z),alternate.surveyGround(x,z));
}
for(const p of destinations(capitals[0])){
  const {x,z}=p;
  assert.deepEqual(landformsAt(x,z,region(x,z)),replay.landformsAt(x,z,region(x,z)));
  assert.equal(caves.at(x,z)?.y,replay.caves.at(x,z)?.y);
}
const before=replay.surveyGround(-1760,3090);
alternate.surveyGround(-1760,3090);
assert.equal(before,replay.surveyGround(-1760,3090));

// Compare the actual eroded profiles, independently of the currently baked
// settlement seed. Check both wet and dry banks and the fjord's steep sides.
const base=createLandscape(SEED);
function profile(x,z,key){
  const heights=[];
  for(let i=x-144;i<=x+144;i+=12)for(let j=z-144;j<=z+144;j+=12){
    if(base.landformsAt(i,j,region(i,j))?.[key]>.8)heights.push(base.naturalGround(i,j));
  }
  assert.ok(heights.length>200,key);
  heights.sort((a,b)=>a-b);
  return {low:heights[0],high:heights.at(-1),median:heights[heights.length>>1]};
}
const plain=profile(-192,-960,'plain'),table=profile(384,-768,'plateau');
const peaks=profile(-576,1344,'range'),karst=profile(1152,-1152,'karst');
assert.ok(table.median>plain.median+60 && peaks.high>table.high+100);
assert.ok(karst.high-karst.low>65);
for(const p of [profile(-192,1728,'marsh'),profile(-1344,-1152,'wetland'),profile(0,10176,'fjord')])
  assert.ok(p.low<WATER && p.high>WATER);
assert.ok(profile(0,10176,'fjord').high>40);
assert.ok(profile(8448,-768,'desert').low>WATER);

const point=destinations(capitals[0]).find(p=>p.key==='cave');
assert.ok(point);
const cave=caves.at(point.x,point.z),stop=lookout(point);
assert.ok(!surveySite(stop.x,stop.z,stop.yaw,caves.blocked).issue);
assert.ok(surveySite(cave.x,cave.z,0,caves.blocked).issue);
const rock=grotto(cave);
rock.computeBoundingBox();
assert.ok(rock.boundingBox.max.y+cave.y<clearance(cave.x,cave.z));
assert.ok(rock.index.array.every(i=>i<rock.attributes.position.count));
rock.dispose();
const tile=generate(Math.floor(cave.x/SIZE),Math.floor(cave.z/SIZE),0);
for(let dz=-42;dz<=46;dz+=2){
  const x=cave.x,z=cave.z+dz;
  assert.ok(!caves.blocked(x,z,.5));
  if(Math.abs(dz)<22)assert.ok(caves.blocked(x+12,z));
  const index=(SIZE/4+dz/2)*(SIZE/2+1)+SIZE/4;
  assert.equal(tile.positions[index*3+1],Math.fround(ground(x,z)));
  assert.ok(Math.abs(ground(x,z)-cave.y)<.2);
}
console.log({landformSamples:checked*2,maxPercentagePointError:+worst.toFixed(2),
  changedPercent:Math.round(changed/checked*100),seed,cave:[cave.x,cave.z]});
