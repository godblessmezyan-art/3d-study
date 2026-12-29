import {bell} from './bell/grade.js';
import * as T from 'three';
import { SIZE, hash, region, caves } from './land.js';
import {grotto} from './geology/grotto.js';
import {cx as frostX,cz as frostZ} from './frost/plan.js';
import { createFlora } from './flora.js';
import { createWater } from './water.js';
import { seamMask } from './geology/seams.js';
import { createSurface } from './geology/surface.js';
import {detailedTile} from './saints/plan.js';
import {detailedTile as marchTile} from './marches/plan.js';
import {detailedTile as countryTile,terraceTile} from './country/terrain.js';

function detailNoise() {
  const n=256, bytes=new Uint8Array(n*n*4);
  for (let i=0;i<n*n;i++) {
    bytes[i*4]=hash(i,37)*256;
    bytes[i*4+1]=hash(i,11)*256;
    bytes[i*4+2]=hash(i,66)*256;
    bytes[i*4+3]=255;
  }
  const detail=new T.DataTexture(bytes,n,n);
  detail.wrapS=detail.wrapT=T.RepeatWrapping;
  detail.minFilter=T.LinearMipmapLinearFilter;
  detail.magFilter=T.LinearFilter;
  detail.generateMipmaps=true;
  detail.needsUpdate=true;
  return detail;
}

function terrainMesh(tile,material) {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(tile.positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(tile.normals,3));
  geometry.setAttribute('color',new T.BufferAttribute(tile.colors,3,true));
  geometry.setAttribute('deposits',new T.BufferAttribute(tile.deposits,2,true));
  geometry.setAttribute('tracks',new T.BufferAttribute(tile.tracks,1,true));
  geometry.setIndex(new T.BufferAttribute(tile.indices,1));
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=tile.lod<3;
  mesh.castShadow=!tile.low && tile.lod<3;
  return mesh;
}

// A small pool only receives another tile after its last result was consumed.
// Superseded requests never enter the scene. LOD swaps retain the old tile
// until a complete replacement (including its vegetation) is available.
import {vegetation,vegetationBlocks} from './combat/collision.js';
export function createTerrain(scene) {
  const detail=detailNoise(), offsetXZ=new T.Vector2();
  const valley=scene.userData.atmosphere.basin;
  const material=createSurface(offsetXZ,detail,valley,scene.userData.atmosphere.highland);
  const limestone=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.93});
  limestone.onBeforeCompile=material.onBeforeCompile;
  const water=createWater(scene,detail,material.userData.riverbed);
  const flora=createFlora(material.userData.crag,valley);
  const active=new Map(), wanted=new Map(), inflight=new Set();
  const preview=new Map();
  const stats=scene.userData.terrain={tiles:0,pending:0,ready:false,failed:false,preloaded:0};
  const root=new T.Group();
  root.name='landscape';
  scene.add(root);
  let queue=[], lastX, lastZ, lastLow, disposed=false;
  let originX=0, originZ=0;
  const eye=new T.Vector3(Infinity,0,0);
  function focus(record) {
    if(record.coverLod<=2) flora.focus(record.group,eye.x-record.cx*SIZE,eye.y,eye.z-record.cz*SIZE);
  }

  function release(record) {
    water.remove?.(record.group);
    root.remove(record.group);
    record.ground.geometry.dispose();
    record.cave?.geometry.dispose();
    for (const mesh of record.group.children) if (mesh.isInstancedMesh) mesh.dispose();
  }
  function offset(record) {
    record.group.position.set(record.cx*SIZE-originX,0,record.cz*SIZE-originZ);
  }
  function matches(a,b) {
    return a && b && a.lod===b.lod && a.coverLod===b.coverLod && a.low===b.low && a.seams===b.seams;
  }

  function install(tile) {
    const {cx,cz,lod,coverLod,low,key}=tile;
    if (!matches(wanted.get(key),tile)) return;
    const old=active.get(key);
    if (old) release(old);
    const group=new T.Group(), ground=terrainMesh(tile,material);
    group.add(ground);
    const center=caves.at((cx+.5)*SIZE,(cz+.5)*SIZE);
    let cave;
    if(center){
      cave=new T.Mesh(grotto(center),limestone);
      cave.position.set(SIZE/2,center.y,SIZE/2);
      cave.receiveShadow=true;
      cave.castShadow=!low && lod<3;
      group.add(cave);
    }
    water.add(group,tile);
    flora.add(group,tile,low);
    const obstacles=coverLod<=1?vegetation(tile,cx*SIZE,cz*SIZE):[];
    const record={cx,cz,lod,coverLod:tile.coverLod,low,seams:tile.seams,group,ground,cave,obstacles};
    offset(record);
    focus(record);
    root.add(group);
    active.set(key,record);
    stats.tiles=active.size;
    stats.ready=stats.ready || [...wanted.values()].every(t=>t.distance>620 || active.has(t.key));
  }

  function pump(worker) {
    if (disposed || stats.failed || worker.busy) return;
    while (queue.length) {
      const tile=queue.shift();
      if (inflight.has(tile.key) || matches(tile,active.get(tile.key))) continue;
      worker.busy=true;
      inflight.add(tile.key);
      worker.postMessage(tile);
      break;
    }
    stats.pending=inflight.size+queue.length;
  }
  const workers=[];
  function fail(event) {
    if (disposed || stats.failed) return;
    stats.failed=true;
    stats.pending=0;
    workers.forEach(w=>w.terminate());
    console.error('地形生成异常',event.message ?? event.type);
  }
  function startWorker() {
    const worker=new Worker(new URL('./terrain-worker.js',import.meta.url),{type:'module'});
    worker.onerror=worker.onmessageerror=fail;
    worker.onmessage=({data})=>{
      if (disposed || stats.failed) return;
      worker.busy=false;
      inflight.delete(data.key);
      const target=wanted.get(data.key);
      if (target && !matches(target,active.get(data.key))) {
        if(matches(target,data)) install(data);
        else queue.unshift(target);
      } else if(data.preview && matches(preview.get(data.key),data)) {
        // Retain raw buffers only. No speculative water, meshes or obstacles.
        preview.set(data.key,data);
      }
      pump(worker);
    };
    return worker;
  }
  try {
    workers.push(startWorker());
    if (navigator.hardwareConcurrency>=4) workers.push(startWorker());
    if (navigator.hardwareConcurrency>=8 && (navigator.deviceMemory??8)>4) workers.push(startWorker());
  } catch (error) {
    fail(error);
  }

  let lastBand=-1;
  function survey(out,x,z,low,radius) {
    // Keep the western massif under the skyline beyond the normal tile
    // radius. Extend only the distant, coarse ground, never the foliage.
    const ridge=radius>1100 && Math.hypot(x+1235,z+48)<3560;
    const cells=Math.ceil((ridge?3220:radius)/SIZE);
    const ix=Math.floor(x/SIZE), iz=Math.floor(z/SIZE);
    for (let cx=ix-cells;cx<=ix+cells;cx++) for (let cz=iz-cells;cz<=iz+cells;cz++) {
      const distance=Math.hypot((cx+.5)*SIZE-x,(cz+.5)*SIZE-z);
      const west=ridge && cx>=-22 && cx<=-2 && cz>=-16 && cz<=15;
      if (distance>radius && (!west || distance>3220)) continue;
      const key=cx+','+cz;
      const old=active.get(key)?.coverLod;
      const delta=old===undefined ? 0 : 16;
      const limit=(l,r)=>r+(old<=l?delta:0);
      const coverLod=distance<limit(0,low?135:164)?0:distance<limit(1,low?250:315)?1:distance<limit(2,low?540:690)?2:3;
      let lod=coverLod;
      if(west && distance<1470)lod=Math.min(lod,distance<340?0:distance<895?1:2);
      if(distance<680 && (detailedTile(cx,cz)||marchTile(cx,cz)||countryTile(cx,cz))) lod=Math.min(lod,distance<280?0:1);
      // A 4 m grid cuts through the stepped plots. Keep their 2 m lattice
      // until even the chapel disappears, without increasing foliage density.
      if(distance<780 && Math.abs((cx+.5)*SIZE-bell.x+138)<388 && Math.abs((cz+.5)*SIZE-bell.z)<170)lod=0;
      if(distance<910 && terraceTile(cx,cz))lod=0;
      // Keep the two junctions, abutments and terraces on the surveyed mesh.
      if(cx>=0 && cx<=5 && cz>=-1 && cz<=3 && distance<820 &&
        (cz>=1 || cx===0)) lod=Math.min(lod,distance<340?0:1);
      if(cx>=-4 && cx<=-1 && cz===2 && distance<650) lod=Math.min(lod,1);
      // Keep the island abutments, race and stepped road on their survey grid.
      if(cx>=-1 && cx<=2 && cz>=-2 && cz<=-1 && (cx>=0 || cz===-1) && distance<1020)
        lod=distance<446 || (cz===-1 && cx>=0 && cx<2)?0:1;
      // Keep the two bridge abutments and cutbacks on their surveyed grid.
      if(distance<800 && Math.abs((cx+.5)*SIZE-frostX)<205 && Math.abs((cz+.5)*SIZE-frostZ)<188)
        lod=Math.min(lod,distance<365?0:1);
      // Preserve the paving clearance on the abbey hill even from a
      // distance, without adding a second set of close-up trees.
      if(lod>1 && Math.hypot((cx+.5)*SIZE+395,(cz+.5)*SIZE+48)<224) lod=1;
      // Across the lake the summit line still needs a 4 m lattice. Refine
      // only the relief, without spawning a second belt of distant forest.
      if (!low && lod>=2 && distance<1120+(active.get(key)?.lod<3?16:0)) {
        const {kind,u,d}=region((cx+.5)*SIZE,(cz+.5)*SIZE);
        if (kind===0 && u<200 && d>310 && d<730) lod=u<120 && d>405 && d<635 ? 1:2;
      }
      const t={key,cx,cz,lod,coverLod,distance,low};
      out.set(key,t);
    }
    // Resolve the whole neighbourhood before queuing work. Only a finer
    // tile needs rebuilding when one of its coarse neighbours changes.
    for(const t of out.values()) t.seams=seamMask(t,out);
  }
  function plan(x,z,low,band,moved) {
    wanted.clear();
    queue=[];
    survey(wanted,x,z,low,(low?1230:1510)+band*97);
    for(const t of wanted.values()) {
      if(matches(active.get(t.key),t)) continue;
      const cached=preview.get(t.key);
      if(cached?.positions && matches(t,cached)) {install(cached);stats.preloaded++;}
      else queue.push(t);
    }
    preview.clear();
    // Predict one planning step along the actual camera track. Include
    // an extra ring so the seam masks are as strict as the real plan.
    if(moved>26 && moved<64 && lastLow===low && stats.ready) {
      const ahead=new Map();
      survey(ahead,x+27*(x-lastX)/moved,z+27*(z-lastZ)/moved,low,320+SIZE);
      const upgrades=[];
      for(const t of ahead.values()) {
        const current=wanted.get(t.key);
        if(t.distance<=320 && current && t.lod<current.lod && matches(active.get(t.key),current))
          upgrades.push(t);
      }
      upgrades.sort((a,b)=>a.distance-b.distance);
      for(const t of upgrades.slice(0,4)) {
        t.preview=true;
        preview.set(t.key,t);
        queue.push(t);
      }
    }
    for (const [key,record] of active) if (!wanted.has(key)) {
      release(record);
      active.delete(key);
    }
    // Finish all work inside 480 m before speculative upgrades.
    const priority=t=>t.preview?480+t.distance:t.distance;
    queue.sort((a,b)=>priority(a)-priority(b));
    workers.forEach(pump);
    stats.pending=inflight.size+queue.length;
    stats.tiles=active.size;
  }
  return {
    patrol:material.userData.patrol,
    // Check coverage on demand, outside the frame loop. Readiness alone is
    // latched after startup and cannot reveal gaps during a moving survey.
    coverage() {
      let missing=0,coarse=0;
      for(const t of wanted.values()) if(t.distance<=320) {
        const record=active.get(t.key);
        if(!record) missing++;
        else if(record.lod>t.lod) coarse++;
      }
      return {missing,coarse};
    },
    // Compile with the same HDR target and lights as the city. Only the
    // instancing flags are needed here, no extra terrain tile or draw call.
    prepare(renderer,camera){
      const samples=new T.Group(),g=new T.BufferGeometry();
      samples.add(new T.Mesh(g,water.material));
      for(const mat of [flora.palms,flora.shore,flora.rock]){
        const plant=new T.InstancedMesh(g,mat,1);
        plant.setColorAt(0,new T.Color());
        samples.add(plant);
      }
      try {renderer.compile(samples,camera,scene);}
      finally {
        for(const mesh of samples.children)if(mesh.isInstancedMesh)mesh.dispose();
        g.dispose();
      }
    },
    blocked(x,z,margin=0,y) {
      if(caves.blocked(x,z,margin))return true;
      const reach=2.1+margin;
      // Explicit landing and camera probes retain their clearance allowance.
      const minY=y==null?undefined:y-.5;
      for (let i=Math.floor((x-reach)/SIZE);i<=Math.floor((x+reach)/SIZE);i++) {
        for (let j=Math.floor((z-reach)/SIZE);j<=Math.floor((z+reach)/SIZE);j++) {
          const a=active.get(i+','+j)?.obstacles;
          if(a && vegetationBlocks(a,x,z,margin,minY))return true;
        }
      }
      return false;
    },
    update(x,z,ox,oz,time,low,altitude=0) {
      if (disposed) return;
      material.userData.terrainLow.value=low?1:0;
      if (originX!==ox || originZ!==oz) {
        originX=ox; originZ=oz;
        offsetXZ.set(ox%4096,oz%4096);
        active.forEach(offset);
      }
      const moved=Math.hypot(x-lastX,z-lastZ);
      if(Math.hypot(x-eye.x,altitude-eye.y,z-eye.z)>6) {
        eye.set(x,altitude,z);
        active.forEach(focus);
      }
      const band=Math.max(0,Math.min(3,Math.floor(altitude/140)));
      if (!stats.failed && (lastX===undefined || lastLow!==low || lastBand!==band || moved>26)) {
        if(moved>640) stats.ready=false;
        plan(x,z,low,band,moved);
        lastX=x; lastZ=z; lastLow=low; lastBand=band;
      }
      water.update(ox,oz,time,low);
      flora.update(time,ox,oz);
    },
    dispose() {
      disposed=true;
      workers.forEach(w=>w.terminate());
      active.forEach(release);
      active.clear();
      preview.clear();
      scene.remove(root);
      material.dispose();
      limestone.dispose();
      flora.dispose();
      water.dispose();
      detail.dispose();

    }
  };
}
