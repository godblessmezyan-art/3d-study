import assert from 'node:assert/strict';
import {orbiting,swimmer} from '../apps/web/train/ecology/orbits.js';
import {creature} from '../apps/web/train/ecology/registry.js';
import {WATER} from '../apps/web/train/land.js';

const water={x:-8,z:8,seed:.32,variant:0};
const cells=[
  {water:[water],insects:[{x:5,z:6,y:1,seed:.03}],air:[
    {x:64,z:64,y:98,seed:.68,species:'eagle',n:2,period:'day'},
    {x:64,z:64,y:98,seed:.12,species:'owl',n:1,period:'night'},
    {x:64,z:64,y:98,seed:.83,species:'griffin',n:1}
  ]},
  {water:[{x:8,z:-8,seed:.85,variant:2}],insects:[{x:-5,z:-6,y:3,seed:.63}],air:[
    {x:-64,z:-64,y:50,seed:.15,species:'dove',n:5,period:'day'},
    {x:-64,z:-64,y:50,seed:.57,species:'griffin',n:1}
  ]}
];
const p={x:0,z:0},t=14.72;
const sample=(night,low=false)=>[...orbiting(cells,p,t,night,low)];
for(const night of [false,true]){
  const records=sample(night),byId=new Map(records.map(a=>[a.id,a]));
  assert.equal(byId.size,records.length);
  assert.equal(records.filter(a=>a.species==='griffin').length,1);
  assert.deepEqual(records,[...orbiting([...cells].reverse(),p,t,night)]);
  for(const a of sample(night,true))assert.deepEqual(a,byId.get(a.id));
  for(const a of orbiting(cells,p,t+1,night)){
    assert.ok(a.id.startsWith('orbit/'));
    const old=byId.get(a.id);
    assert.equal(a.species,old.species);
    const def=creature(a.species);
    assert.ok(def?.hp>0&&def.render==='batch');
    assert.ok(a.state==='swim'||a.state==='leap'?def.aquatic:def.flying);
    assert.notEqual(a.pose.x,old.pose.x);
    assert.ok(Object.values(a.pose).every(Number.isFinite));
  }
  const fish=swimmer(water,0,t,night);
  const expected=night?'moonfish':'carp';
  assert.equal(fish.species,expected);
  const found=records.find(a=>a.species===expected&&a.index===0&&a.pose.x<0);
  assert.equal(found.pose.y,fish.y);
  assert.equal(found.state,fish.jumping?'leap':'swim');
  assert.ok(records.some(a=>a.species==='duck'&&Math.abs(a.pose.y-WATER)<.2));
  assert.equal(records.filter(a=>a.state==='swarm').length,night?26:10);
  assert.equal(records.some(a=>a.species==='owl'),night);
  assert.equal(records.some(a=>a.species==='eagle'),!night);
}
assert.equal([...orbiting(cells,{x:300,z:0},t,false)].length,0);
console.log('Fish, ducks, insects and birds share stable room and render orbits across time, cell order and detail levels.');
