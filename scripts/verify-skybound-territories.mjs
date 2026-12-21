import assert from 'node:assert/strict';
import {capitals,site,closest,provinceAt,influence,SCALE,PROVINCE,ACROSS} from '../apps/web/train/atlas.js';
import {region,ground,SIZE} from '../apps/web/train/land.js';
import {climateAt} from '../apps/web/train/weather.js';
import {generate} from '../apps/web/train/terrain-worker.js';

const zones=new Set();
for(const s of [...capitals,site(-31,205),site(171,-107)]){
  const extent=(ACROSS-1)/2;
  for(let i=-extent;i<=extent;i++)for(let j=-extent;j<=extent;j++){
    const x=s.i*SCALE-395+i*PROVINCE,z=s.j*SCALE-48+j*PROVINCE;
    const p=provinceAt(x,z);
    assert.equal(p.capital.id,s.id);
    assert.equal(p.kingdom,s.kingdom);
    assert.equal(p.kind,s.kind);
    assert.equal(p.a,i);
    assert.equal(p.b,j);
    assert.ok(!zones.has(p.id));
    zones.add(p.id);
    if(Math.abs(i)<extent && Math.abs(j)<extent)assert.equal(influence(region(x,z),s.kind),1);
  }
}

// Sample both directions through all four neighbours and the corner
// where the kingdom, mountains, floating islands and forest meet.
let crossings=0, maxStep=0, blends=0, samples=0, fourWay=false;
for(const [start,end] of [[0,4],[6,0],[2,0],[0,1],[3,1],[2,3],[4,5],[7,6],[0,3]]){
  const a=capitals[start], b=capitals[end];
  const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/4);
  let last, prev, changes=0,inside=0;
  for(let k=0;k<=steps;k++){
    const t=k/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
    const s=closest(x,z),r=region(x,z);
    assert.equal(s.kind,r.kind);
    const weights=Array.from({length:8},(_,i)=>influence(r,i));
    assert.ok(Math.abs(weights.reduce((p,c)=>p+c,0)-1)<1e-8);
    const meteo=climateAt(r,x,z,26);
    const fields=weights.concat(Object.values(meteo));
    if(weights.filter(w=>w>0).length===4)fourWay=true;
    if(prev)for(let i=0;i<fields.length;i++)maxStep=Math.max(maxStep,Math.abs(fields[i]-prev[i]));
    if(last && last.id!==s.id) {
      assert.ok(r.weights);
      assert.ok(weights[last.kind]>.1 && weights[s.kind]>.1);
      changes++;
    }
    if(r.weights)inside++;
    prev=fields;last=s;
  }
  if(start===0 && end===3)assert.ok(changes<=2);
  else assert.equal(changes,1);
  assert.ok(inside*4>1500);
  crossings+=changes;blends+=inside;samples+=steps+1;
}
assert.ok(fourWay && maxStep<.024);
for(const [i,j] of [[0,0],[-1,-1],[1,0],[0,1]]){
  const a=site(i,j);
  // Bracket an actual border, then check a cross-worker tile seam there.
  let l=a.x,h=a.x+SCALE;
  const z=a.z+120;
  for(let n=0;n<36;n++){
    const x=(l+h)/2;
    if(closest(x,z).id===a.id)l=x;else h=x;
  }
  assert.ok(Math.abs(ground(l,z)-ground(h,z))<.0001);
  const cx=Math.floor(l/SIZE),cz=Math.floor(z/SIZE);
  const left=generate(cx,cz,1),right=generate(cx+1,cz,1),n=SIZE/4;
  for(let k=0;k<=n;k++){
    const p=(k*(n+1)+n)*3,q=k*(n+1)*3;
    assert.equal(left.positions[p+1],right.positions[q+1]);
    assert.deepEqual(left.colors.slice(p,p+3),right.colors.slice(q,q+3));
  }
  generate(-100,99,2);
  assert.deepEqual(left,generate(cx,cz,1));
}
console.log({provinces:zones.size,samples,crossings,blends,maxStep,fourWay});
