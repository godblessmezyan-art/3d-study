import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {bazaar,cityPlan,compatible,processionalWalk} from '../apps/web/train/heritage/plan.js';
import {capitals} from '../apps/web/train/atlas.js';
import {createCivilization} from '../apps/web/train/civilization.js';
import {surface,createFlightControl} from '../apps/web/train/navigation.js';
import {riseAt} from '../apps/web/train/heritage/hill.js';
import {localPoint} from '../apps/web/train/heritage/wards.js';
import {routines} from '../apps/web/train/heritage/routines.js';

const T=createRequire(new URL('../apps/web/package.json',import.meta.url))('three');
const scene=new T.Scene(), cities=createCivilization(scene);
const control=createFlightControl(()=>{});
const seen=new Set(), disposed=new Set();
let paths=0;
const first=cityPlan(capitals[0]);
assert.deepEqual(first,cityPlan(capitals[0]),'rebuilding a district preserves every lot and tree');
const dawnTriangles=[];

// Footprints are oriented along each lot, rather than along world axes.
// Test separation against both pairs of local axes.
function footprint({x,z,w,d,a,type}) {
  const c=Math.cos(a),s=Math.sin(a);
  return {x,z,axes:[[c,-s,d/2],[s,c,(type==='field'?w:Math.min(w,13.8))/2]]};
}
function separate(a,b) {
  return [...a.axes,...b.axes].some(([u,v])=>{
    const span=q=>q.axes.reduce((n,[i,j,r])=>n+r*Math.abs(i*u+j*v),0);
    return Math.abs((a.x-b.x)*u+(a.z-b.z)*v)>=span(a)+span(b);
  });
}
function checkPlan(plan) {
  const {lots,fields,mills,roads}=plan;
  assert.ok(lots.length>200 && roads.length>=8 && mills.length>=2 && fields.length>20);
  assert.ok(plan.removed>0,'WFC propagation never pruned a neighbour');
  assert.equal(new Set(lots.map(l=>l.type)).size,6);
  for(const [i,lot] of lots.entries()) for(const j of lot.links) {
    assert.ok(lots[j].links.includes(i),'missing reverse adjacency');
    assert.ok(compatible(lot.type,lots[j].type),'conflicting lots '+i+' and '+j);
  }
  const plots=[...lots,...fields.map(f=>({...f,type:'field'})),...mills.map(m=>({...m,w:7,d:7}))].map(footprint);
  for(const [i,a] of plots.entries()) for(let j=0;j<i;j++) {
    if(Math.hypot(a.x-plots[j].x,a.z-plots[j].z)>62) continue;
    assert.ok(separate(a,plots[j]),'overlapping lots '+i+' and '+j);
  }
}
checkPlan(first);
assert.ok(first.lots.length>=300);
assert.equal(first.fields.filter(f=>f.crop===2).length,7);
for(const [x,y,z] of first.trees) assert.equal(y,riseAt(x,z));
const home=capitals[0];
function checkOuterCity(model) {
  assert.ok(first.lots.filter(l=>l.type!=='garden').length>=750);
  assert.equal(first.wards.length,6);
  assert.equal(first.booths.length,20);
  assert.ok(first.lines.length>20);
  const blocked=(x,z)=>cities.blocked(home.x+x,home.z+z);
  for(const {x,z} of first.walls) assert.ok(blocked(x,z),'missing tower');
  for(const {x,z,a,d,w} of [...first.lots,...first.fields]) if(Math.hypot(x,z)>151){
    for(const u of [-d/2,d/2]) for(const v of [-w/2,w/2]){
      const p=localPoint({x,z,a},u,v);
      assert.ok(Math.abs(surface(home.x+p.x,home.z+p.z)-home.y)<.001,'unsupported outer lot');
    }
  }
  // Walk a 1 m lattice, starting on the train steps. Search within the
  // walls' radius, and check both sides of every booth, not just its centre.
  const side=641, mid=320, cell=(x,z)=>Math.round(x)+mid+(Math.round(z)+mid)*side;
  const seen=new Uint8Array(side*side),queue=[cell(175,-4)];
  seen[queue[0]]=1;
  for(let i=0;i<queue.length;i++){
    for(const d of [1,-1,side,-side]){
      const j=queue[i]+d;
      if(seen[j]) continue;
      const x=j%side-mid,z=Math.floor(j/side)-mid;
      seen[j]=2;
      if(x*x+z*z>310**2 || blocked(x,z)) continue;
      seen[j]=1;
      queue.push(j);
    }
  }
  for(const ward of first.wards) {
    const p=localPoint(ward,ward.sector===3?20:-7,0);
    assert.equal(seen[cell(p.x,p.z)],1,'no path to '+ward.name);
  }
  for(const booth of first.booths){
    for(const v of [-1,1]){
      const p=localPoint(booth,2.88,v);
      assert.equal(seen[cell(p.x,p.z)],1,'no path to '+booth.ware);
    }
  }
  const extra=routines(first);
  assert.ok(extra.length>=180 && extra.filter(p=>p.late).length>=30);
  for(const r of extra) for(let t=0;t<=460;t+=1.25){
    const [x,z,,yaw,step,stride]=r.pose(t);
    assert.ok(Number.isFinite(yaw+step) && stride>=0 && stride<=1);
    if(r.role==='vendor') continue; // Staff are inside their counter's footprint.
    assert.ok(!blocked(x,z),'blocked pedestrian '+r.index+' at '+t);
    if(stride>.06) {
      const [u,v]=r.pose(t+.001);
      assert.ok((u-x)*Math.sin(yaw)+(v-z)*Math.cos(yaw)>0,'wrong orientation '+r.index);
    }
  }
  const angle=name=>Array.from(model.getObjectByName(name).instanceMatrix.array);
  const minute=angle('minuteHand'),hour=angle('hourHand');
  cities.update(home.x,home.z,0,0,0,0,false,home.y,9.25);
  assert.notDeepEqual(minute,angle('minuteHand'));
  assert.notDeepEqual(hour,angle('hourHand'));
  console.log('Dawn access',first.wards.length,'wards',first.booths.length,'stalls',extra.length,'extra residents');
}
// Starting outside the detail band must not put the standby model in
// the scene. Reuse it on the way in, release both on region unload.
cities.update(home.x+705,home.z,0,0,0,0,false);
const prepared=cities.capitalModel();
assert.ok(prepared && !prepared.parent);
assert.equal(cities.capitalModel(),prepared);
assert.equal(surface(home.port.x,home.port.z),home.y);
assert.ok(Math.abs(surface(home.x,home.z)-home.y-10.6)<1e-5);
for(let u=44;u<145;u+=.5) {
  const y=surface(home.x+u,home.z);
  const next=surface(home.x+u+.5,home.z);
  assert.ok(Math.abs(y-home.y-riseAt(u,0))<.02,'terrain and pavement disagree');
  assert.ok(y-next>=-1e-6 && y-next<.12,'uneven processional slope');
}
for(let i=1;i<=8;i++) checkPlan(cityPlan({...capitals[0],i,j:-i}));
for(const s of capitals){
  control.approach(s);
  const p=control.train;
  // The valley must not interrupt the line of sight to the approach lights.
  for(let i=0;i<=100;i++) {
    const u=i/100, x=p.x+(s.port.x-p.x)*u, z=p.z+(s.port.z-p.z)*u;
    assert.ok(surface(x,z)<p.y+(s.y+8-p.y)*u,s.name+' approach');
    paths++;
  }
  for(const offset of [0,870,0]){
    const ox=Math.round((s.x+offset)/256)*256,oz=Math.round(s.z/256)*256;
    cities.update(s.x+offset,s.z,ox,oz,2,.2,false);
    const group=scene.children.find(g=>g.position.x+ox===s.x && g.position.z+oz===s.z);
    assert.ok(group,s.capital);
    for(const mesh of group.children){
      assert.ok(mesh.isInstancedMesh && mesh.count>0);
      mesh.computeBoundingSphere();
      assert.ok(Number.isFinite(mesh.boundingSphere.radius));
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      assert.ok(mesh.instanceColor.array.every(Number.isFinite));
      for(const obj of [mesh,mesh.geometry,mesh.material]){
        if(seen.has(obj)) continue;
        seen.add(obj);obj.addEventListener('dispose',()=>disposed.add(obj));
      }
    }
    if(s.kind===0) {
      assert.equal(cities.capitalModel(),prepared);
      // Keep the stone half-arches, but no complete hoops at either LOD.
      assert.ok(!group.children.some(m=>m.geometry.type==='TorusGeometry' &&
        m.geometry.parameters.arc>=2*Math.PI),'Dawn decorative ring');
      assert.equal(group.getObjectByName('choir')?.count,5,'Dawn stained glass');
      const dial=group.getObjectByName('dial');
      assert.ok(dial?.count>0 && dial.geometry.type==='BoxGeometry','Dawn clock face');
      for(const key of ['hourHand','minuteHand']){
        assert.equal(group.getObjectByName(key)?.count??0,offset?0:dial.count,key);
      }
      assert.equal(prepared.parent,offset?null:scene);
      const loggia=group.children.find(m=>m.name==='loggia');
      assert.equal(loggia?.count??0,offset?0:2);
      const flags=group.getObjectByName('pennant');
      assert.equal(flags?.count??0,offset?0:80);
      const boxes=group.children.filter(m=>m.name.startsWith('flowerBox:'));
      assert.equal(boxes.length>0,!offset);
      if(!offset) {
        for(const m of [flags,...boxes]){
          assert.equal(m.layers.mask,2);
          assert.equal(m.castShadow,false);
          assert.ok(m.geometry.index.count/3<410);
          assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
        }
        for(const {x,side} of bazaar) {
          assert.ok(!cities.blocked(s.x+x-1.17,s.z+side*6.14),'market counter is inaccessible');
        }
      }
      for(let n=-3;n<=3;n++){
        const a=Math.PI+n*Math.PI/8;
        assert.ok(cities.blocked(s.x-39+11.83*Math.cos(a),s.z-11.83*Math.sin(a)),'choir buttress');
      }
      if(!offset) for(const {x,z,a,type} of first.lots) if(type==='garden'){
        for(const side of [-1,1]) {
          assert.ok(cities.blocked(s.x+x+Math.sin(a)*1.6*side,s.z+z+Math.cos(a)*1.6*side),'garden seat');
        }
      }
      for(const {x,z,a,w,d,crop} of first.fields) if(crop===2) {
        const rows=Math.floor((w-2)/3.2);
        for(let n=0;n<rows;n++){
          const v=(n-(rows-1)/2)*3.2;
          assert.ok(cities.blocked(s.x+x+v*Math.sin(a),s.z+z+v*Math.cos(a)),'vine row');
          if(n===rows-1) break;
          for(let u=2-d/2;u<d/2-2;u+=.5){
            assert.ok(!cities.blocked(s.x+x+u*Math.cos(a)+(v+1.6)*Math.sin(a),
              s.z+z-u*Math.sin(a)+(v+1.6)*Math.cos(a)),'vineyard aisle');
          }
        }
      }
      for(const side of [-1,1]){
        const z=side*16.45;
        for(const aisle of [-4.2,0,4.2]) for(let dz=-5;dz<5;dz+=.25){
          assert.ok(!cities.blocked(s.x+51.2+aisle,s.z+z+dz),'arcade blocked');
        }
        assert.ok(cities.blocked(s.x+51.2+2.1,s.z+z+3.05),'missing column collision');
      }
      const triangles=group.children.reduce((sum,m)=>sum+m.count*
        (m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
      dawnTriangles.push(triangles);
      for(const {a,start,finish} of first.roads) for(let i=start;i<=finish;i++) {
        assert.ok(!cities.blocked(s.x+Math.cos(a)*i,s.z+Math.sin(a)*i),'blocked radial street');
      }
      if(offset===0) for(let i=6;i<32;i++) for(let t=0;t<450;t+=4) {
        const [x,z,,yaw,step,stride]=processionalWalk(i,t,true);
        assert.ok(!cities.blocked(s.x+x,s.z+z),'resident enters building');
        const [x2,z2]=processionalWalk(i,t+.001,true);
        assert.ok((x2-x)*Math.sin(yaw)+(z2-z)*Math.cos(yaw)>0,'pedestrian facing backwards');
        assert.ok(Number.isFinite(step) && stride>=0 && stride<=1);
      }
    }
    if(!offset){
      for(let dx=0;dx<=16;dx+=.5) assert.ok(!cities.blocked(s.port.x+3,s.port.z-dx),'door to market '+s.capital);
      for(let dx=59;dx<=171;dx++) assert.ok(!cities.blocked(s.x+dx,s.z),'processional road '+s.capital);
    }
  }
}
assert.equal(dawnTriangles[0],dawnTriangles[2],'detail lost after LOD transition');
assert.ok(dawnTriangles[1]<dawnTriangles[0]*.25,'distant skyline simplification');
// A quality switch must preserve all instances and restore full detail.
function market(low) {
  cities.update(home.x+100,home.z,0,0,0,0,low,home.y+8);
  const group=scene.children.find(g=>g.position.x===home.x && g.position.z===home.z);
  assert.equal(group.children.some(m=>m.name.startsWith('flowerBox:') && m.visible),!low);
  return group.children.filter(m=>/^(awning|produce|casement|balcony)\b/.test(m.name))
    .map(m=>[m.count,(m.geometry.index?.count??m.geometry.attributes.position.count)/3]);
}
const full=market(false), compact=market(true);
assert.notEqual(cities.capitalModel(),prepared,'unloaded models must leave the cache');
assert.ok(full.length>4);
assert.ok(full.every(([n,t],i)=>n===compact[i][0] && t>compact[i][1]));
assert.deepEqual(market(false),full);
checkOuterCity(cities.capitalModel());
const vine=first.fields.find(f=>f.crop===2);
function grapeDetail(height) {
  cities.update(home.x+vine.x,home.z+vine.z,0,0,0,0,false,height);
  const group=scene.children.find(g=>g.position.x===home.x && g.position.z===home.z);
  return Math.max(...group.children.filter(m=>m.name.startsWith('cordon:')).map(m=>m.geometry.index.count));
}
assert.ok(grapeDetail(home.y+2)>grapeDetail(home.y+240),'distant grape clusters still drawn');
console.log('Dawn',first.lots.length,'lots',first.fields.length,'fields',first.mills.length,'mills',
  first.trees.length,'trees',first.removed,'propagations',dawnTriangles,'triangles');
// Keep far buildings in world space in the distance band where removal is deferred.
const coast=capitals[6];
cities.update(coast.x+1703,coast.z,1280,1792,0,0,false);
const old=scene.children.find(g=>g.position.x+1280===coast.x && g.position.z+1792===coast.z);
assert.ok(old);
cities.update(coast.x+1743,coast.z,1536,1792,0,0,false);
assert.equal(old.position.x+1536,coast.x);
cities.dispose();
assert.equal(scene.children.length,0);assert.equal(seen.size,disposed.size);
console.log('cities',capitals.length,'sightline samples',paths,'released',seen.size);
