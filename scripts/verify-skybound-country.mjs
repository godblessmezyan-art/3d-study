import assert from 'node:assert/strict';
import {planCountry} from './plan-skybound-country.mjs';
import data from '../apps/web/train/country/survey.json' with {type:'json'};
import {buildings,structures,fields,roads,bridges,mills,settlements,point,current} from '../apps/web/train/country/plan.js';
import {blocked,reserved,verge,deck,treesForTile} from '../apps/web/train/country/terrain.js';
import {countryLife} from '../apps/web/train/country/daily.js';
import {closest,provinceAt,ACROSS} from '../apps/web/train/atlas.js';
import {surface,rooftop} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {ground,SIZE,WATER} from '../apps/web/train/land.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {createNetwork} from '../apps/web/train/valley/network.js';

assert.ok(current);
assert.deepEqual(planCountry(data.seed),data,'Regenerate with node scripts/plan-skybound-country.mjs --seed '+data.seed);
const ids=[...structures,...fields,...settlements,...roads,...mills].map(p=>p.id);
assert.equal(new Set(ids).size,ids.length);
assert.equal(new Set(settlements.map(p=>p.name)).size,settlements.length);
assert.equal(new Set(settlements.map(p=>provinceAt(p.x,p.z).id)).size,ACROSS**2);
const network=createNetwork();
assert.ok(network.report.valid,network.report.errors.join(', '));
assert.equal(network.report.bridgeCount,bridges.length+3);
assert.equal(network.settlements.length,settlements.length+5);
const counts={},seen=new Set();
let residents=0;
for(const s of settlements){
  counts[s.type]=(counts[s.type]??0)+1;
  assert.equal(closest(s.x,s.z).id,'0,0');
  const {x,z,yaw}=s.stop;
  const land=surveySite(x,z,yaw,blocked);
  assert.ok(!land.issue,s.name+' '+land.issue);
  const exit=point(s,3.75,s.radius-10);
  assert.ok(network.route(exit,s.entrance,false),s.name+' missing footpath');
  assert.equal(blocked(...exit.slice(0,2),.2),false);
  const min={city:40,town:15,village:4,farm:2,house:1};
  assert.ok(s.lots.length>=min[s.type]);
  for(const p of s.lots){
    assert.ok(blocked(p.x,p.z)&&reserved(p.x,p.z));
    assert.ok(rooftop(p.x,p.z)>=p.y+p.height*p.scale);
    assert.ok(surveySite(p.x,p.z,0,blocked).issue);
    const c=Math.cos(p.angle),a=Math.sin(p.angle);
    for(const u of [-p.rx,0,p.rx])for(const v of [-p.rz,0,p.rz]){
      const x=p.x+(u*c+v*a)*p.scale,z=p.z+(v*c-u*a)*p.scale;
      assert.ok(Math.abs(ground(x,z)-p.y)<.07,p.id+' foundation');
    }
    for(const b of s.lots){
      if(p===b)continue;
      const u=p.x-b.x,v=p.z-b.z;
      assert.ok(Math.abs(u*c-v*a)>p.rx*p.scale+b.rx*b.scale+.3||
        Math.abs(v*c+u*a)>p.rz*p.scale+b.rz*b.scale+.3,p.id+' overlap '+b.id);
    }
  }
  for(const hour of [9,22])for(const t of [0,4,13,29,71]){
    const people=[];
    countryLife(people,s.x,s.z,hour,t);
    if(hour===9&&t===0){assert.ok(people.length);residents+=people.length;}
    if(hour===22)assert.ok(people.every(p=>p.lantern));
    for(const p of people){
      assert.ok(p.line&&p.id&&!blocked(p.x,p.z,.18),s.name+' resident '+p.id);
      assert.equal(p.y,surface(p.x,p.z));
    }
  }
  if(!seen.has(s.type)){
    seen.add(s.type);
    const from=network.roads.find(r=>r.key==='highway').points[0];
    assert.ok(network.route(from,s.entrance,false));
    assert.ok(network.walkGuide(s.entrance)({x:exit[0],z:exit[1]}).remaining>0);
    const i=Math.floor(s.x/SIZE),j=Math.floor(s.z/SIZE);
    const tile=generate(i,j,0);
    assert.deepEqual(generate(i,j,0),tile);
    for(const a of treesForTile(i,j)){
      assert.ok(blocked(a.x,a.z)&&verge(a.x,a.z)>2.8);
    }
    for(const rows of [tile.trees,tile.broad,tile.rocks,tile.stonepine]){
      for(let k=0;k<rows.length;k+=6){
        const u=rows[k]+i*SIZE,v=rows[k+2]+j*SIZE;
        assert.ok(verge(u,v)>2.8);
        assert.ok(Math.abs(ground(u,v)-rows[k+1])<.002);
      }
    }
  }
}
assert.equal(seen.size,5);
let samples=0,length=0,maxGrade=0;
for(const r of roads){
  for(let i=1;i<r.points.length;i++){
    const [x,z]=r.points[i-1],[u,v]=r.points[i];
    const span=Math.hypot(u-x,v-z),steps=Math.ceil(span*2);
    length+=span;
    let last=surface(x,z);
    for(let j=0;j<=steps;j++){
      const a=x+(u-x)*j/steps,b=z+(v-z)*j/steps,y=surface(a,b);
      assert.equal(closest(a,b).id,'0,0');
      assert.ok(y>WATER&&!blocked(a,b,.24)&&reserved(a,b,.1),r.key+' '+a+','+b);
      if(r.kind==='bridge')assert.equal(y,deck(a,b));
      maxGrade=Math.max(maxGrade,Math.abs(y-last)*steps/span);
      last=y;samples++;
    }
  }
}
assert.ok(maxGrade<.75,'path grade '+maxGrade);
for(const b of bridges){
  const x=b.x+b.length*b.ux/2,z=b.z+b.length*b.uz/2;
  assert.equal(surface(x,z),b.y);
  assert.ok(ground(x,z)<b.y-3&&surveySite(x,z,0,blocked).issue);
}
console.log({counts,buildings:buildings.length,fields:fields.length,mills:mills.length,residents,
  length:Math.round(length),bridges:bridges.length,samples,maxGrade});
