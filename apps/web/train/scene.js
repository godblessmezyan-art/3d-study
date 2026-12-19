import * as T from 'three';
import { createCoach } from './coach.js';
import { createTerrain } from './terrain.js';
import { createCivilization } from './civilization.js';
import { createLife } from './life.js';
import { createWeather } from './weather.js';
import { closest } from './atlas.js';
import { createFilm } from './film.js';
import { createSky } from './sky.js';
import { createTable } from './table.js';
import { createFlowers } from './flowers.js';
import { createObjects } from './objects.js';
import { createMovement } from './movement.js';
import { createTraveler } from './traveler.js';
import { dawnLight } from './heritage/daylight.js';

function readingDesk(parent) {
  const table = createTable(), objects = createObjects(), flowers = createFlowers();
  const pivot = new T.Group();
  pivot.position.set(-1.145,1.93,.032);
  pivot.rotation.y = Math.PI/2;
  pivot.scale.setScalar(.334);
  parent.add(pivot);
  const { book, tea } = objects;
  table.resize(6.44,3.03);
  table.group.position.set(.10,0,-.055);
  book.position.set(-.08,0,.10);
  flowers.position.set(-1.96,0,-.58);
  flowers.scale.setScalar(1.47);
  tea.position.set(1.34,0,-.17);
  pivot.add(table.group,book,tea,flowers);
  const lamp = new T.PointLight(0xffda97,1,3);
  lamp.position.set(-.72,3.34,.45);
  parent.add(lamp);
  return {book, setTitle:objects.setTitle, update(time,pose,night,visible) {
    pivot.visible = visible;
    lamp.intensity = .54 + .97*night;
    if(!visible) return;
    flowers.userData.update(time);
    table.update(time,1-.81*night);
    objects.update(time,pose.page,pose.desk);
    book.rotation.y = -.17*(1-pose.page);
  }};
}

export function createScene(canvas, train, audio, options) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(66,1,.035,3900);
  // The reflection camera keeps layer zero. Sub-pixel shutter hardware
  // and iron railings belong to the player's main camera only.
  camera.layers.enable(1);
  const daylight=dawnLight();
  const sky = createSky(scene), terrain = createTerrain(scene), cities = createCivilization(scene,daylight);
  const film = createFilm(renderer,scene,camera);
  const creatures = createLife(scene), weather = createWeather(scene);
  const coach = createCoach(daylight), desk = readingDesk(coach.group);
  const blocked=(x,z)=>terrain.blocked(x,z)||cities.blocked(x,z);
  const motion = createMovement(train,coach,{blocked});
  const car=coach.group;
  const remoteTraveler = createTraveler();
  remoteTraveler.root.visible = false;
  scene.add(remoteTraveler.root);
  let remote = null;
  const remoteVisual = { x: 0, y: 1.65, z: 0, yaw: 0 };
  const cabinModes = new Set(['seat', 'look', 'walk', 'cab', 'bed', 'door', 'lounge']);
  scene.add(car);
  const ray = new T.Raycaster();
  const cabin = new T.PointLight(0xffbc69,.58,6);
  cabin.position.set(.06,3.13,-7.7);
  const bedside = new T.PointLight(0xffb969,.6,5);
  bedside.position.set(-.35,2.91,7.2);
  coach.group.add(cabin,bedside);
  let low, limited=false, elapsed=0, prepared=false;
  function resize() {
    const q = options.quality;
    low = q==='low' || (q==='auto' && (limited || navigator.deviceMemory<=4));
    const width = innerWidth, height = innerHeight;
    const pixels = low ? 660000 : q==='high' ? 3200000 : 1800000;
    const scale = Math.min(devicePixelRatio,Math.sqrt(pixels/(width*height)),low ? 1.15 : 2);
    const w=Math.max(1,Math.floor(width*scale)), h=Math.max(1,Math.floor(height*scale));
    renderer.setSize(w,h,false);
    film.resize(w,h,low);
    renderer.shadowMap.enabled = !low;
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
  }
  resize();
  function draw(dt, time, pose, hour, render) {
    elapsed += dt;
    const p = motion.update(dt,pose,options.reduced);
    const {body} = motion;
    // Keep GPU coordinates local even after many hours in flight.
    const ox = Math.round(p.x/256)*256, oz = Math.round(p.z/256)*256;
    camera.position.set(p.x-ox,p.y,p.z-oz);
    camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
    const near=body.mode==='field'?.19:body.mode==='view'?.37:.065;
    if (camera.fov!==p.fov || camera.near!==near) {
      camera.near=near;
      camera.fov=p.fov;
      camera.updateProjectionMatrix();
    }
    car.position.set(train.x-ox,train.y,train.z-oz);
    car.rotation.set(0,train.yaw,train.roll,'YXZ');
    if (!['field','view'].includes(body.mode)) {
      camera.position.sub(car.position).applyAxisAngle(new T.Vector3(-Math.sin(train.yaw),0,-Math.cos(train.yaw)),-train.roll).add(car.position);
      camera.rotation.z=train.roll*Math.cos(p.yaw-train.yaw);
      camera.rotation.x-=train.roll*Math.sin(p.yaw-train.yaw);
    }
    const dist = Math.hypot(p.x-train.x,p.z-train.z);
    car.visible = dist < (low?790:1120);
    const region=closest(p.x,p.z);
    // Keep this light rig local to the original capital, including at the
    // world origin seam. Distant provinces can share its culture and seed.
    const outside=body.mode==='field'||body.mode==='view';
    const remoteOutside = remote?.mode === 'field';
    const remoteInside = Boolean(remote && cabinModes.has(remote.mode));
    const localInside = cabinModes.has(body.mode);
    remoteTraveler.root.visible = Boolean(
      (remoteOutside && body.mode === 'field') || (remoteInside && localInside)
    );
    if (remoteTraveler.root.visible) {
      // Cabin states are sent in world coordinates. Reconstruct the peer's
      // coach-local position from the train transform before placing the
      // avatar, so both players remain together while the train turns.
      let targetX = Number(remote.x) || 0;
      let targetZ = Number(remote.z) || 0;
      if (remoteInside && localInside && Number.isFinite(remote.trainX) && Number.isFinite(remote.trainZ)) {
        const yaw = Number.isFinite(remote.trainYaw) ? remote.trainYaw : train.yaw;
        const dx = targetX - remote.trainX, dz = targetZ - remote.trainZ;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const localX = dx * c - dz * s;
        const localZ = dx * s + dz * c;
        targetX = train.x + localX * Math.cos(train.yaw) + localZ * Math.sin(train.yaw);
        targetZ = train.z + localZ * Math.cos(train.yaw) - localX * Math.sin(train.yaw);
      }
      const remoteDistance = Math.hypot(targetX - p.x, targetZ - p.z);
      remoteTraveler.root.visible = remoteDistance < (remoteInside ? 26 : 150);
      if (remoteTraveler.root.visible) {
        const smoothing = 1 - Math.exp(-dt * 12);
        remoteVisual.x += (targetX - remoteVisual.x) * smoothing;
        remoteVisual.y += ((remote.y || 1.65) - remoteVisual.y) * smoothing;
        remoteVisual.z += (targetZ - remoteVisual.z) * smoothing;
        const targetYaw = Number.isFinite(remote.yaw) ? remote.yaw : train.yaw;
        remoteVisual.yaw += ((targetYaw - remoteVisual.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * smoothing;
        remoteTraveler.root.position.set(remoteVisual.x - ox, remoteVisual.y - 1.65, remoteVisual.z - oz);
        remoteTraveler.root.rotation.y = remoteVisual.yaw;
        remoteTraveler.update(dt, remote);
      }
    }
    const basin=region.id==='0,0'?1-T.MathUtils.smoothstep(Math.hypot(p.x-region.x,p.z-region.z),480,770):0;
    scene.userData.atmosphere.basin.value=basin*(outside?1:body.mode==='cab'?.35:0);
    scene.userData.inCoach=['bed','lounge','walk','door'].includes(body.mode)||pose.page>.2;
    scene.userData.onStreet=body.mode==='field' && basin>0;
    scene.userData.groundLevel=region.y;
    const night = sky.update(camera,time,hour,low,ox,oz);
    weather.update(camera,time,night,low,region,options.weather,ox,oz,train);
    daylight.update(basin,scene.userData.atmosphere,scene.userData.filmActive);
    terrain.update(p.x,p.z,ox,oz,time,low,p.y);
    cities.update(p.x,p.z,ox,oz,time,night,low,p.y);
    creatures.update(p.x,p.z,ox,oz,time,night,low,region,camera);
    cabin.intensity = .5+1.28*night;
    bedside.intensity = .7+1.68*night;
    coach.update(elapsed,train.speed,body.door,night,dist,!train.landed);
    desk.update(time,pose,night,dist<13);
    if(!prepared){
      coach.prepare(renderer);
      const model=cities.capitalModel();
      if(model) film.prepare(model);
      prepared=true;
    }
    audio.update(camera,car,train.speed,['view','field'].includes(body.mode),night,body.walking,weather.precipitation,weather.thunder);
    if (render && scene.userData.terrain.ready) {
      film.render();
      return true;
    }
    return false;
  }
  function hit(x,y) {
    ray.setFromCamera({x:x*2/innerWidth-1,y:1-y*2/innerHeight},camera);
    return ray.intersectObject(desk.book,true).some(i=>i.distance<2.4);
  }
  let disposed=false;
  function dispose() {
    if(disposed) return;
    disposed=true;
    daylight.dispose();
    terrain.dispose(); cities.dispose(); creatures.dispose(); weather.dispose(); sky.dispose();
    const used = new Set();
    function free(x) {
      if(!x?.dispose || used.has(x)) return;
      used.add(x); x.dispose();
    }
    car.traverse(obj=>{
      if(obj.isInstancedMesh) free(obj);
      free(obj.geometry);
      const m = obj.material;
      if (!m) return;
      for (const v of Object.values(m)) if (v?.isTexture) free(v);
      for (const u of Object.values(m.uniforms||{})) if (u.value?.isTexture) free(u.value);
      free(m);
    });
    remoteTraveler.dispose();
    film.dispose();
    renderer.dispose();
  }
  return {draw,hit,blocked,creatures,weather,motion,resize,dispose,setTitle:desk.setTitle,
    toggleCurtains(value) { return coach.toggleCurtains(value); },
    get curtainsClosed() { return coach.curtainsClosed; },
    setRemote(value) {
      remote = value?.state ? {...value.state, name:value.peerName} : null;
      if (remote && typeof remote.curtainsClosed === 'boolean') coach.toggleCurtains(remote.curtainsClosed);
    },
    get low(){return low;},
    get failed(){return scene.userData.terrain.failed;},
    limit(value=true){limited=value;resize();},
    stats:()=>({...scene.userData.terrain,...renderer.info.render,...renderer.info.memory}),
  };
}
