import * as T from 'three';
import { SIZE, hash, region } from './land.js';
import {cx as frostX,cz as frostZ} from './frost/plan.js';
import { createFlora } from './flora.js';
import { createWater } from './water.js';
import { seamMask } from './geology/seams.js';
import { createSurface } from './geology/surface.js';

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
export function createTerrain(scene) {
  const detail=detailNoise(), offsetXZ=new T.Vector2();
  const valley=scene.userData.atmosphere.basin;
  const material=createSurface(offsetXZ,detail,valley);
  const water=createWater(scene,detail), flora=createFlora(material.userData.crag,valley);
  const active=new Map(), wanted=new Map(), inflight=new Set();
  const stats=scene.userData.terrain={tiles:0,pending:0,ready:false,failed:false};
  const root=new T.Group();
  root.name='landscape';
  scene.add(root);
  let queue=[], lastX, lastZ, lastLow, disposed=false;
  let originX=0, originZ=0;

  function release(record) {
    water.remove?.(record.group);
    root.remove(record.group);
    record.ground.geometry.dispose();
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
    water.add(group,tile);
    flora.add(group,tile,low);
    const obstacles=[];
    if (coverLod<=1) {
      for (const plants of [tile.trees,tile.broad,tile.palms,tile.firs,tile.canopy,tile.stonepine,tile.willow,tile.rocks]) {
        for (let i=0;i<plants.length;i+=6) {
          const size=plants[i+3], rock=plants===tile.rocks;
          if(rock && size<1.2) continue;
          obstacles.push(cx*SIZE+plants[i],cz*SIZE+plants[i+2],.19+size*(rock ? .42 : .015),plants[i+1]+size);
        }
      }
    }
    const record={cx,cz,lod,coverLod:tile.coverLod,low,seams:tile.seams,group,ground,obstacles};
    offset(record);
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
      if (target && !matches(target,data)) queue.unshift(target);
      else install(data);
      pump(worker);
    };
    return worker;
  }
  try {
    workers.push(startWorker());
    if (navigator.hardwareConcurrency>=4) workers.push(startWorker());
  } catch (error) {
    fail(error);
  }

  let lastBand=-1;
  function plan(x,z,low,band) {
    const radius=(low?1230:1510)+band*97, cells=Math.ceil(radius/SIZE);
    const ix=Math.floor(x/SIZE), iz=Math.floor(z/SIZE);
    wanted.clear();
    queue=[];
    for (let cx=ix-cells;cx<=ix+cells;cx++) for (let cz=iz-cells;cz<=iz+cells;cz++) {
      const distance=Math.hypot((cx+.5)*SIZE-x,(cz+.5)*SIZE-z);
      if (distance>radius) continue;
      const key=cx+','+cz;
      const old=active.get(key)?.coverLod;
      const delta=old===undefined ? 0 : 16;
      const limit=(l,r)=>r+(old<=l?delta:0);
      const coverLod=distance<limit(0,low?135:164)?0:distance<limit(1,low?250:315)?1:distance<limit(2,low?540:690)?2:3;
      let lod=coverLod;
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
      wanted.set(key,t);
    }
    // Resolve the whole neighbourhood before queuing work. Only a finer
    // tile needs rebuilding when one of its coarse neighbours changes.
    for (const t of wanted.values()) {
      t.seams=seamMask(t,wanted);
      if (!matches(active.get(t.key),t)) queue.push(t);
    }
    for (const [key,record] of active) if (!wanted.has(key)) {
      release(record);
      active.delete(key);
    }
    queue.sort((a,b)=>a.distance-b.distance);
    workers.forEach(pump);
    stats.tiles=active.size;
  }
  return {
    // Compile with the same HDR target and lights as the city. Only the
    // instancing flags are needed here, no extra terrain tile or draw call.
    prepare(renderer,camera){
      const samples=new T.Group(),g=new T.BufferGeometry();
      samples.add(new T.Mesh(g,water.material));
      for(const mat of [flora.palms,flora.shore]){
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
    blocked(x,z,margin=0,y=-Infinity) {
      const reach=2.1+margin;
      for (let i=Math.floor((x-reach)/SIZE);i<=Math.floor((x+reach)/SIZE);i++) {
        for (let j=Math.floor((z-reach)/SIZE);j<=Math.floor((z+reach)/SIZE);j++) {
          const a=active.get(i+','+j)?.obstacles;
          if (!a) continue;
          for(let k=0;k<a.length;k+=4) {
            if (a[k+3]>=y-.5 && (x-a[k])**2+(z-a[k+1])**2<(a[k+2]+margin)**2) return true;
          }
        }
      }
      return false;
    },
    update(x,z,ox,oz,time,low,altitude=0) {
      if (disposed) return;
      if (originX!==ox || originZ!==oz) {
        originX=ox; originZ=oz;
        offsetXZ.set(ox%4096,oz%4096);
        active.forEach(offset);
      }
      const moved=Math.hypot(x-lastX,z-lastZ);
      const band=Math.max(0,Math.min(3,Math.floor(altitude/140)));
      if (!stats.failed && (lastX===undefined || lastLow!==low || lastBand!==band || moved>26)) {
        if(moved>640) stats.ready=false;
        lastX=x; lastZ=z; lastLow=low; lastBand=band;
        plan(x,z,low,band);
      }
      water.update(ox,oz,time,low);
      flora.update(time,ox,oz);
    },
    dispose() {
      disposed=true;
      workers.forEach(w=>w.terminate());
      active.forEach(release);
      active.clear();
      scene.remove(root);
      material.dispose();
      flora.dispose();
      water.dispose();
      detail.dispose();

    }
  };
}
