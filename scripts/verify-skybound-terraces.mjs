import assert from 'node:assert/strict';
import {SEED} from '../apps/web/train/atlas.js';
import {seed,settlements,structures,roads,fields,mills,bridges,point} from '../apps/web/train/country/plan.js';
import {blocked,deck,terraceTile,treesForTile,verge} from '../apps/web/train/country/terrain.js';
import {drains,pier,plankHalf} from '../apps/web/train/country/terraces.js';
import {yards} from '../apps/web/train/country/yards.js';
import {dressTerraces} from '../apps/web/train/country/terrace-details.js';
import {dressFrontages,houseFinish} from '../apps/web/train/country/frontages.js';
import {countryLife} from '../apps/web/train/country/daily.js';
import {ground,SIZE,WATER} from '../apps/web/train/land.js';
import {surface} from '../apps/web/train/airspace.js';
import {surveySite} from '../apps/web/train/landing.js';
import {generate} from '../apps/web/train/terrain-worker.js';
import {createNetwork} from '../apps/web/train/valley/network.js';
import {fingerprint} from '../apps/web/train/vertical-slice.js';

// This survey is specific to the two hand-authored sites in the default world.
// verify-skybound-country.mjs covers generated settlements under all seeds.
if(seed!==SEED){
  console.log('Skipping default terrace survey for seed',seed);
  process.exit(0);
}

const expected=[
  {id:'sb-e21754d54922e7df',name:'星枫城',entrance:[-2304,3852,4.64],
    stop:{x:-2304,z:3793,y:4.64,yaw:Math.PI},lots:'0d0e64fe'},
  {id:'sb-e8557f7183dc1af7',name:'明丘村',entrance:[684,-3960,7.45],
    stop:{x:684,z:-3925,y:7.45,yaw:0},lots:'1e9292e6'},
];
const sites=expected.map(record=>{
  const s=settlements.find(p=>p.id===record.id);
  assert.ok(s,record.name+' missing');
  assert.deepEqual({id:s.id,name:s.name,entrance:s.entrance,stop:s.stop,
    lots:fingerprint(s.lots.map(p=>p.id).sort())},record);
  return s;
});
const inside=(s,p)=>Math.max(Math.abs(p.x-s.x),Math.abs(p.z-s.z))<=s.radius;
const outside=p=>!sites.some(s=>inside(s,p));
const street=(s,r)=>r.key.startsWith(s.key+'/');
function* tiles(s){
  const cell=x=>Math.floor(x/SIZE);
  for(let i=cell(s.x-s.radius);i<=cell(s.x+s.radius);i++)
    for(let j=cell(s.z-s.radius);j<=cell(s.z+s.radius);j++)yield [i,j];
}

// Default layout at 1a6fe27. Include trunk roads and all bridges, even nearby.
const others=settlements.filter(s=>!sites.includes(s));
assert.equal(others.length,129);
assert.ok(others.every(s=>s.lots.every(p=>!houseFinish(p))),'finish leaked to another settlement');
assert.deepEqual({
  settlements:fingerprint(others),
  roads:fingerprint(roads.filter(r=>!sites.some(s=>street(s,r)))),
  structures:fingerprint(structures.filter(outside)),
  fields:fingerprint(fields.filter(outside)),
  mills:fingerprint(mills.filter(outside)),
  bridges:fingerprint(bridges),
  trees:fingerprint(others.flatMap(s=>[...tiles(s)].flatMap(([i,j])=>treesForTile(i,j).filter(t=>inside(s,t))))),
},{settlements:'56d33788',roads:'3bf0e74d',structures:'11266003',fields:'fec3e053',
  mills:'da7b4139',bridges:'cdfbd159',trees:'93ffb6e4'});
for(const s of others)for(const u of [-s.radius,0,s.radius])for(const v of [-s.radius,0,s.radius])
  assert.ok(Math.abs(ground(s.x+u,s.z+v)-s.y)<.01,s.name+' pad changed');

const network=createNetwork();
assert.ok(network.report.valid,network.report.errors.join(', '));

function checkYards(s){
  const floor=(u,v)=>surface(...point(s,u,v).slice(0,2));
  for(const item of yards[s.terrace]){
    const {u,v,w,d,angle,kind}=item;
    const [x,z]=point(s,u,v);
    assert.ok(blocked(x,z),kind+' has no collision');
    if(kind==='footrail')continue;
    for(const a of [-w/2,w/2])for(const b of [-d/2,d/2]){
      const top=floor(u+a*Math.cos(angle)+b*Math.sin(angle),v-a*Math.sin(angle)+b*Math.cos(angle));
      assert.ok(Math.abs(top-floor(u,v))<.07,kind+' off ground at '+[u,v]);
    }
  }
  let boards=0;
  // Project the top face of every rendered plank, including the tilt on
  // the northern footbridge, back onto the actual player support surface.
  dressTerraces(s,()=>{},(key,color,u,y,v,w,h,d,yaw=0,tilt=0)=>{
    if(key!=='board'||(s.terrace==='maple'?u>pier.land:w!==2*plankHalf))return;
    for(const edge of [-.44,.44]){
      const z=v+edge*d*Math.cos(tilt)+h*.5*Math.sin(tilt);
      const top=s.y+y-edge*d*Math.sin(tilt)+h*.5*Math.cos(tilt);
      assert.ok(Math.abs(top-floor(u,z))<.004,'deck surface at '+[u,z]);
    }
    boards++;
  });
  assert.equal(boards,s.terrace==='maple'?36:24);
  if(s.terrace==='maple'){
    const [x,z]=point(s,pier.tip+2,pier.v);
    assert.ok(ground(x,z)<WATER&&deck(x,z)>WATER);
    assert.ok(surveySite(x,z,0,blocked).issue,'landing on jetty');
    assert.equal(deck(x,z+pier.half+.1),null);
    assert.equal(deck(x+2.1,z),null);
  }else for(const {a,b,v,cross} of drains){
    let previous=-Infinity;
    for(let u=a;u<=b;u+=2){
      const base=ground(s.x+u,s.z+v);
      assert.ok(base>=previous,'reversed drainage slope at '+u);
      previous=base;
      if(u===cross)assert.ok(floor(u,v)-base>.3,'buried crossing');
    }
    for(const t of [-2,2]){
      assert.ok(Math.abs(floor(cross,v+t)-ground(s.x+cross,s.z+v+t))<.07);
    }
  }
  for(let time=0;time<270;time+=.5){
    const people=[];
    countryLife(people,s.x,s.z,10,time);
    for(const p of people)assert.ok(!blocked(p.x,p.z,.29),p.id+' obstructed at '+time);
  }
  return boards;
}

function checkFrontages(s){
  const homes=s.lots.filter(p=>p.model!=='chapel');
  assert.ok(homes.every(p=>houseFinish(p)),s.name+' unfinished house');
  assert.ok(new Set(homes.map(p=>houseFinish(p).index)).size>=3,s.name+' facade variety');
  const keys=new Set();
  let clearance=Infinity;
  dressFrontages(s,(key,color,x,y,z,w,h,d,yaw,tilt)=>{
    keys.add(key);
    assert.ok([color,x,y,z,w,h,d,yaw,tilt].every(Number.isFinite) && Math.min(w,h,d)>0,key);
    const bottom=y-.5*(h*Math.cos(tilt)+d*Math.abs(Math.sin(tilt)));
    clearance=Math.min(clearance,bottom-surface(x,z));
  });
  for(const k of ['pane','lantern','flowerBox'])assert.ok(keys.has(k),s.name+' missing '+k);
  assert.ok(clearance>=2,s.name+' low frontage '+clearance);
  return clearance;
}

for(const s of sites){
  const clearance=checkFrontages(s);
  const boards=checkYards(s);
  const {x,z,yaw}=s.stop;
  const landing=surveySite(x,z,yaw,blocked);
  assert.ok(!landing.issue,s.name+' '+landing.issue);
  assert.ok(Math.abs(landing.y-s.stop.y)<.01,s.name+' apron moved');
  for(const u of [-5.7,5.7])for(const v of [-13,10]){
    const [a,b]=point(s,u,s.radius-13+v);
    assert.ok(Math.abs(ground(a,b)-s.stop.y)<.01&&!blocked(a,b,.2),s.name+' apron corner');
  }
  assert.ok(network.route(point(s,3.75,s.radius-10),s.entrance,false),s.name+' stop disconnected');
  let min=Infinity,max=-Infinity,maxGap=0,maxGrade=0,roots=0;
  for(let u=-s.radius;u<=s.radius;u+=4)for(let v=-s.radius;v<=s.radius;v+=4){
    const h=ground(s.x+u,s.z+v);
    min=Math.min(min,h);max=Math.max(max,h);
  }
  assert.ok(max-min>=2,s.name+' relief '+(max-min));
  // Check the blend all the way out to the former grading boundary.
  const rim=s.radius+24;
  for(let u=-rim;u<=rim;u+=2)for(let v=-rim;v<=rim;v+=2){
    const a=s.x+u,b=s.z+v,h=ground(a,b);
    for(const [dx,dz] of [[2,0],[0,2]])
      assert.ok(Math.abs(ground(a+dx,b+dz)-h)<1.5,s.name+' steep bank at '+a+','+b);
  }
  const plots=fields.filter(p=>p.owner===s.id);
  if(s.type==='village'){
    assert.equal(plots.length,6);
    assert.equal(new Set(plots.filter(p=>p.z<s.z).map(p=>p.y)).size,3);
    for(const f of plots)for(const edge of [-1,1])for(let u=-f.rx;u<=f.rx;u++){
      const z=f.z+edge*f.rz;
      assert.ok(Math.abs(ground(f.x+u,z)-f.y)<.07,f.id+' crop edge');
      assert.ok(Math.abs(ground(f.x+u,z+edge)-f.y)<.5,f.id+' bank');
    }
  }
  for(const p of [...structures.filter(t=>inside(s,t)),...plots]){
    const c=Math.cos(p.angle),a=Math.sin(p.angle);
    for(const u of [-1,-.5,0,.5,1])for(const v of [-1,-.5,0,.5,1]){
      const x=p.x+(u*p.rx*c+v*p.rz*a)*(p.scale??1),z=p.z+(v*p.rz*c-u*p.rx*a)*(p.scale??1);
      const gap=Math.abs(ground(x,z)-p.y);
      assert.ok(gap<.07,s.name+' '+p.id+' ground gap '+gap+' at '+x+','+z);
      maxGap=Math.max(maxGap,gap);
    }
  }
  const streets=roads.filter(r=>street(s,r));
  for(const r of streets){
    assert.ok(network.route(r.points.at(-1),s.entrance,false),r.key+' unreachable');
  }
  for(const r of streets)for(let i=1;i<r.points.length;i++){
    const [x,z]=r.points[i-1],[u,v]=r.points[i],length=Math.hypot(u-x,v-z),steps=Math.ceil(2*length);
    let last=surface(x,z);
    for(let j=0;j<=steps;j++){
      const a=x+(u-x)*j/steps,b=z+(v-z)*j/steps,h=surface(a,b);
      assert.ok(!blocked(a,b,.24),r.key+' blocked at '+a+','+b);
      maxGrade=Math.max(maxGrade,Math.abs(h-last)*steps/length);
      last=h;
    }
  }
  assert.ok(maxGrade<.75,s.name+' street grade '+maxGrade);
  for(const [i,j] of tiles(s)){
    assert.ok(terraceTile(i,j),s.name+' missing high-detail cell');
    const {broad,willow,shrubs,grass}=generate(i,j,0);
    for(let k=0;k<grass.length;k+=6){
      const a=i*SIZE+grass[k],b=j*SIZE+grass[k+2];
      if(inside(s,{x:a,z:b}))assert.ok(!blocked(a,b)&&verge(a,b)>.3,s.name+' grass on path');
    }
    for(const tree of treesForTile(i,j)){
      if(!inside(s,tree)&&!tree.willow)continue;
      const {x,z}=tree;
      const trunks=tree.willow?willow:broad;
      const k=trunks.findIndex((u,k)=>k%6===0&&Math.abs(i*SIZE+u-x)<.001&&Math.abs(j*SIZE+trunks[k+2]-z)<.001);
      assert.ok(k>=0&&Math.abs(trunks[k+1]-ground(x,z))<.002,s.name+' tree root at '+x+','+z);
      assert.ok(Math.abs(tree.y-ground(x,z))<.002,s.name+' canopy clearance');
      for(const [u,v] of [[.65,.52],[-.54,-.62]]){
        const t=shrubs.findIndex((a,t)=>t%6===0&&Math.abs(i*SIZE+a-x-u)<.001&&Math.abs(j*SIZE+shrubs[t+2]-z-v)<.001);
        assert.ok(t>=0&&Math.abs(shrubs[t+1]-ground(x+u,z+v))<.002,s.name+' shrub base');
      }
      roots++;
    }
  }
  assert.ok(roots>0,s.name+' no street trees');
  console.log(s.name,{relief:max-min,buildings:s.lots.length,fields:plots.length,maxGap,maxGrade,roots,boards,clearance});
}
