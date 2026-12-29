import * as T from 'three';
import {createAirView} from './vehicle/view.js';
import {createGroundView} from './vehicle/ground-view.js';
import {createMagicView} from './magic/view.js';
import {createWarView} from './war/view.js';
import {createBattleView} from './combat/view.js';
import {createArena} from './combat/arena.js';
import {aboveCounter,settlementsBlock} from './combat/collision.js';
import {trainPaint} from './adventure/fleet.js';
import { createCoach } from './coach.js';
import { createTerrain } from './terrain.js';
import {createMere} from './mere/district.js';
import {createValley} from './valley/scenery.js';
import {createSaints} from './saints/district.js';
import {createMarches} from './marches/district.js';
import {createRooms} from './rooms/district.js';
import {createNetwork} from './valley/network.js';
import {createFrost} from './frost/district.js';
import {bell} from './bell/grade.js';
import { createCivilization } from './civilization.js';
import { createLife,artist } from './life.js';
import {storyBlocked} from './ecology/frontier.js';
import {createWildView} from './ecology/view.js';
import {createAdventure,occupied} from './adventure/ledger.js';
import {createRelics} from './adventure/relics.js';
import {createEncounterScenery} from './adventure/scenery.js';
import { createWeather } from './weather.js';
import { territory,blended,cultures } from './atlas.js';
import { createFilm } from './film.js';
import { createSky } from './sky.js';
import {mobileProfile} from './mobile/performance.js';
import { createTable } from './table.js';
import { createFlowers } from './flowers.js';
import { createObjects } from './objects.js';
import {createHeldBook} from './adventure/held-book.js';
import { createMovement } from './movement.js';
import { travelerPose, withinReach } from './companions.js';
import { snapshotBuffer } from './snapshots.js';
import { doors,inRange,innPillow } from './cabin.js';
import { createTraveler } from './traveler.js';
import { dawnLight } from './heritage/daylight.js';
import { createWorldBaseline } from './world-baseline.js';
import { createVerticalSlice } from './vertical-slice.js';

const levels=cultures.map(c=>c[3]);

// Filter sunlight and sky bounce only on the coach and its occupants. Point
// lights and emissive bulbs keep their full warmth behind the drawn fabric.
function curtainLighting(...roots) {
  const shade = {value:0};
  const lights = T.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    '$&\n directLight.color *= 1.0 - .96 * curtainShade;'
  );
  function filter(shader) {
    shader.uniforms.curtainShade = shade;
    shader.fragmentShader = 'uniform float curtainShade;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_begin>',lights)
      .replace('#include <lights_fragment_end>',`
        // Soft fill from the ceiling lamps, including the unlit stretches of aisle.
        irradiance += vec3(.62,.39,.22) * curtainShade;
        #include <lights_fragment_end>
        vec3 bounce = mix(vec3(1.), vec3(.40,.34,.29), curtainShade);
        reflectedLight.indirectDiffuse *= bounce;
        reflectedLight.indirectSpecular *= bounce;
      `);
  }
  for (const root of roots) root.traverse(({material:m})=>{
    if (m?.isMeshStandardMaterial || m?.isMeshLambertMaterial || m?.isMeshPhongMaterial) m.onBeforeCompile = filter;
  });
  return shade;
}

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
  return {group:pivot,table:table.group,book,cover:objects.cover, setTitle:objects.setTitle, update(time,pose,night,visible,shade) {
    pivot.visible = visible;
    lamp.intensity = .54 + .97*night + .68*shade*(1-night);
    if(!visible) return;
    flowers.userData.update(time);
    table.update(time,(1-.81*night)*(1-shade));
    objects.update(time,pose.page,pose.desk);
    book.rotation.y = -.17*(1-pose.page);
  }};
}

export function createScene(canvas, train, audio, options, music) {
  const renderer = new T.WebGLRenderer({canvas,antialias:!options.mobile&&options.desktop?.aa!==false,powerPreference:'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.type = T.PCFShadowMap;
  const aa=renderer.getContext().getContextAttributes()?.antialias;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(66,1,.035,3900);
  const baseline = createWorldBaseline();
  const stageOne = createVerticalSlice();
  // The reflection camera keeps layer zero. Sub-pixel shutter hardware
  // and iron railings belong to the player's main camera only.
  camera.layers.enable(1);
  const daylight=dawnLight();
  const sky = createSky(scene), terrain = createTerrain(scene), cities = createCivilization(scene,daylight);
  const film = createFilm(renderer,scene,camera,options.desktop?.aa!==false);
  const mere=createMere(scene,cities.masonry,daylight,film.prepareDistrict);
  const valley=createValley(scene,cities.shapes,cities.masonry);
  const saints=createSaints(scene,cities,daylight,film.prepareDistrict);
  const marches=createMarches(scene,cities.masonry,daylight,film.prepareDistrict);
  const frost=createFrost(scene,cities.masonry,daylight);
  const stageTwo=createNetwork();
  let storage;
  try {storage=window.localStorage;} catch { /* Session only. */ }
  const adventure=createAdventure(stageTwo,storage);
  const relics=createRelics(scene,artist,adventure);
  const encounters=createEncounterScenery(scene,artist,adventure.events);
  const rooms=createRooms(scene,cities.masonry,daylight,id=>!wild.animal('npc/'+id));
  const creatures = createLife(scene,stageTwo,adventure,rooms), weather = createWeather(scene);
  const coach = createCoach(daylight), desk = readingDesk(coach.group);
  let heldBook;
  const blocked=(x,z,margin,y,overCounter=false)=>(!margin && y==null?rooms.blocked(x,z):undefined) ?? (
    (!margin && y==null && encounters.blocked(x,z,overCounter)) || occupied(x,z,margin,adventure.state.steps.ruin>0) ||
    storyBlocked(x,z,margin)||settlementsBlock(x,z,margin,overCounter)||terrain.blocked(x,z,margin,y)||cities.blocked(x,z,margin,overCounter));
  const magic=createMagicView(scene,options,audio);
  const war=createWarView(scene,audio,options);
  const air=createAirView(scene,audio,options);
  const rides=createGroundView(scene,train,blocked,options);
  const motion = createMovement(train,coach,{blocked,roomHeight:rooms.floor,magic,keyboard:!!options.desktop,
    rideBlocked:(x,z,margin)=>rooms.blocked(x,z)||encounters.blocked(x,z)||blocked(x,z,margin),
    migration:()=>wild.migration(),combatBlocked:(from,to)=>battle.restricted(from,to)});
  const car=coach.group;
  const tilt=new T.Quaternion(),baseYaw=new T.Quaternion(),up=new T.Vector3(0,1,0);
  const remoteTraveler = createTraveler();
  const wild=createWildView(scene,audio,blocked,artist,(x,z,y)=>
    rooms.blocked(x,z,y)??blocked(x,z,0,undefined,aboveCounter(x,z,y)));
  const battle=createBattleView(scene,remoteTraveler,blocked,options,car),arena=createArena(scene);
  remoteTraveler.root.visible = false;
  scene.add(remoteTraveler.root);
  const stream=snapshotBuffer(['x','y','z','yaw','pitch','speed','mountYaw']);
  let target=null, lastArrival=0;
  let originX=0,originZ=0;
  const avatar=remoteTraveler.root;
  const shade=curtainLighting(car,avatar);
  function peerClose() {
    const local=motion.body.mode==='field' ? {...motion.location(),outside:true}
      : motion.body.mode==='view'?null:{...motion.body,outside:false};
    return withinReach(local,target);
  }
  function drawPeer(dt,body,p,ox,oz) {
    const remote=battle.opponent||stream.sample();
    const visible=remote && body.mode!=='view' && remote.outside===(body.mode==='field');
    const wasVisible=avatar.visible;
    avatar.visible=false;
    if(!visible) return;
    if(!battle.opponent&&performance.now()-lastArrival>400)remote.speed=0;
    remoteTraveler.aiming=remote.aiming;
    const {x,y,z,yaw,outside}=remote;
    if(outside && wasVisible) {
      avatar.position.x+=originX-ox;
      avatar.position.z+=originZ-oz;
    }
    originX=ox;originZ=oz;
    const distance=outside ? Math.hypot(x-p.x,z-p.z) : Math.hypot(x-motion.eye.x,z-motion.eye.z);
    if(distance<.38 || distance>(outside?150:26)) return;
    if(outside && remote.mount)return remote;
    // Smooth in car space to avoid dragging the other rider behind a moving train.
    const parent=outside?scene:car;
    const lodging=outside && remote.place==='innBed';
    const reclining=lodging || remote.mode==='bed';
    const rate=reclining || avatar.rotation.x>.03?5:remote.speed>.1?28:13;
    const k=!wasVisible || avatar.parent!==parent ? 1 : 1-Math.exp(-dt*rate);
    if (avatar.parent!==parent) parent.add(avatar);
    avatar.visible=true;
    const seated=['seat','look','cab','lounge'].includes(remote.mode);
    const px=lodging?innPillow.x-ox-1.625*Math.sin(innPillow.yaw):outside?x-ox:x;
    const pz=lodging?innPillow.z-oz-1.625*Math.cos(innPillow.yaw):outside?z-oz:reclining?z-1.625:z;
    const py=lodging?innPillow.y:reclining?2.18:remote.mode==='cab'?1.03:seated?.92:outside?y-1.65:y-1.61;
    const pos=avatar.position;
    pos.x+=(px-pos.x)*k;
    pos.y+=(py+(remote.hop||0)-pos.y)*k;
    pos.z+=(pz-pos.z)*k;
    const facing=lodging?innPillow.yaw:reclining || remote.mode==='cab'?0:remote.mode==='lounge'?Math.sign(x)*Math.PI/2:
      seated?Math.PI/2:yaw;
    const turn=facing-avatar.rotation.y;
    avatar.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*k;
    avatar.rotation.x+=((reclining?Math.PI/2:0)-avatar.rotation.x)*k;
    remoteTraveler.update(dt,remote,Math.atan2(Math.sin(yaw-facing),Math.cos(yaw-facing)));
  }
  scene.add(car);
  const ray = new T.Raycaster();
  ray.far=4.5;
  const targets=new Map([
    [coach.cabDoor.group,'cabDoor'],[coach.bedDoor.group,'bedDoor'],[coach.door,'door'],
    [coach.curtains,'curtains'],[coach.radio.group,'music'],[desk.book,'read'],
    [desk.table,'desk'],[avatar,'coop'],
  ]);
  const cabin = new T.PointLight(0xffbc69,.58,6);
  cabin.position.set(.06,3.13,-7.7);
  const bedside = new T.PointLight(0xffb969,.6,5);
  bedside.position.set(-.35,2.91,7.2);
  coach.group.add(cabin,bedside);
  const lantern=new T.PointLight(0xffc278,0,7,1.7);
  scene.add(lantern);
  let magnification=1,lastPaint;
  let low, limited=false, elapsed=0, prepared=false, dynamicScale=1, profile;
  function resize() {
    const q = options.quality;
    profile=options.mobile?mobileProfile(q,limited,dynamicScale,navigator.deviceMemory,navigator.hardwareConcurrency):null;
    low = profile?.low??(q==='low' || (q==='auto' && (limited || navigator.deviceMemory<=4)));
    const width = innerWidth, height = innerHeight;
    if(!width||!height)return;
    const pixels = profile?.pixels??(low?660000:q==='ultra'?4800000:q==='high'?3200000:1800000);
    const scale = Math.min(devicePixelRatio,Math.sqrt(pixels/(width*height)),profile?.dpr??(low?1.15:2))*dynamicScale*
      ((options.desktop?.resolution??100)/100);
    const w=Math.max(1,Math.floor(width*scale)), h=Math.max(1,Math.floor(height*scale));
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
    film.resize(w,h,low||profile?.tier==='high');
    if(profile){
      options.particleLimit=low?8:profile.tier==='high'?12:17;
      sky.shadowBudget(profile.tier==='ultra'?2048:1024);
    }
    const shadows=options.desktop?.shadows;
    if(shadows)sky.shadowBudget(shadows==='1024'?1024:2048);
    renderer.shadowMap.enabled = !shadows||shadows==='auto'?!low:shadows!=='off';
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
  }
  resize();
  function draw(dt, time, pose, hour, render, freightTime=time) {
    elapsed += dt;
    const {inventory}=adventure;
    const cockpit=air.state&&air.prepare(dt,air.state);
    const p=cockpit||motion.update(dt,pose,options.reduced,target,inventory.data);
    if(!cockpit) {
      battle.camera(p,motion);
      rides.camera(p,motion);
    }
    const lens=!cockpit && !battle.opponent && inventory.zoom && !pose.close && !pose.quiet ? 2.8 : 1;
    magnification=options.reduced?lens:T.MathUtils.damp(magnification,lens,12,dt);
    if(Math.abs(magnification-lens)<.001)magnification=lens;
    p.fov/=magnification;
    if(lastPaint!==train.paint) {
      lastPaint=train.paint;
      coach.paint=trainPaint(lastPaint)?.color??0x0a3935;
    }
    const {body} = motion;
    if(body.mode==='field' && pose.rest>0) {
      for(const key of ['x','y','z'])p[key]=T.MathUtils.lerp(p[key],innPillow[key],pose.rest);
      const turn=innPillow.yaw-p.yaw;
      p.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*pose.rest;
    }
    // Keep GPU coordinates local even after many hours in flight.
    const ox = Math.round(p.x/256)*256, oz = Math.round(p.z/256)*256;
    renderer.toneMappingExposure=1.04+(pose.adapt||0);
    camera.position.set(p.x-ox,p.y,p.z-oz);
    camera.rotation.set(p.pitch,p.yaw,p.roll||0,'YXZ');
    const near=body.mode==='field'?.19:body.mode==='view'?.37:.065;
    if (camera.fov!==p.fov || camera.near!==near) {
      camera.near=near;
      camera.fov=p.fov;
      camera.updateProjectionMatrix();
    }
    car.position.set(train.x-ox,train.y,train.z-oz);
    const level=options.reduced && !['field','view'].includes(body.mode) && !train.landed;
    car.rotation.set(level?0:train.pitch,train.yaw,level?0:train.roll,'YXZ');
    if (!cockpit&&!['field','view'].includes(body.mode)) {
      baseYaw.setFromAxisAngle(up,train.yaw);
      tilt.copy(car.quaternion).multiply(baseYaw.invert());
      camera.position.sub(car.position).applyQuaternion(tilt).add(car.position);
      camera.quaternion.premultiply(tilt);
    }
    lantern.position.copy(camera.position);
    lantern.position.y-=.36;
    lantern.intensity=T.MathUtils.damp(lantern.intensity,inventory.data.lantern && !pose.quiet && body.mode!=='view'?4:0,10,dt);
    const dist = Math.hypot(p.x-train.x,p.z-train.z);
    car.visible = !train.stowed && dist < (low?790:1120);
    const {capital:region,weights}=territory(p.x,p.z);
    const climate={kind:region.kind,weights};
    // Apply the limestone bounce only to the two surveyed cities.
    const outside=!!cockpit||body.mode==='field'||body.mode==='view';
    if(air.state)air.draw(dt,time,air.state,camera,ox,oz);
    const mountedPeer=drawPeer(dt,body,p,ox,oz);
    rides.draw(dt,motion,mountedPeer,ox,oz);
    battle.draw(dt,motion,ox,oz,camera);
    magic.draw(p,camera,ox,oz,motion,target);
    wild.draw(dt,p,ox,oz,hour,body.mode==='field'?{...motion.location(),mode:'field'}:train,low);
    war.draw(dt,time,p,camera,ox,oz,low,wild);
    arena.update(p,ox,oz);
    const basin=region.id===bell.id?1-T.MathUtils.smoothstep(Math.hypot(p.x-bell.x+165,p.z-bell.z),620,940):region.id==='0,0'?1-T.MathUtils.smoothstep(Math.hypot(p.x-region.x,p.z-region.z),610,840):0;
    scene.userData.bell=region.id===bell.id?basin:0;
    scene.userData.atmosphere.basin.value=basin*(outside?1:body.mode==='cab'?.35:0);
    scene.userData.inCoach=!cockpit&&(['bed','lounge','walk','door'].includes(body.mode)||pose.page>.2);
    scene.userData.onStreet=body.mode==='field' && basin>0;
    scene.userData.groundLevel=blended(climate,levels);
    const night = sky.update(camera,time,hour,low,ox,oz,battle.inArena);
    rooms.update(p,ox,oz,dt,time,night,options.reduced);
    const vessel=air.state?.ship;
    const shelter=vessel&&air.state.inside?{lot:{...vessel.position,angle:vessel.yaw,scale:1},width:3.45,depth:8.7}:rooms.room;
    weather.update(camera,time,night,low||profile?.tier==='high',climate,options.weather,ox,oz,train,shelter);
    const sacredLight=saints.update(p,ox,oz,options.reduced?0:time,night,low);
    const eastLight=marches.update(p,ox,oz,night,low,options.reduced?0:time,hour);
    daylight.update(Math.max(basin,frost.lightAt(p),sacredLight,eastLight),scene.userData.atmosphere,scene.userData.filmActive);
    terrain.update(p.x,p.z,ox,oz,time,low,p.y);
    cities.update(p.x,p.z,ox,oz,options.reduced?0:time,night,low,p.y,hour,camera);
    mere.update(p,ox,oz,time,night,low,hour);
    valley.update(p,ox,oz,low,motion.boatX,options.reduced?0:time);
    frost.update(p,ox,oz,time,night,low);
    const visitors=encounters.update(p,ox,oz,hour,options.reduced?0:time,low);
    creatures.update(p.x,p.z,ox,oz,time,night,low,region,camera,hour,freightTime,visitors.concat(wild.visitors),wild);
    creatures.lightRoad(terrain.patrol,ox,oz);
    relics.update(p,ox,oz,dt,time,options.reduced);
    cabin.intensity = .5+1.28*night;
    coach.update(elapsed,train,body.door || !!target?.door,night,dist,!train.landed,options.reduced);
    // The cab has its own uncovered windows. Fade back to daylight at the partition.
    shade.value = outside ? 0 : coach.curtainShade*T.MathUtils.smoothstep(motion.eye.z,-6.6,-5.5);
    bedside.intensity = coach.glow*(.7+1.68*night+1.05*coach.curtainShade*(1-night));
    coach.radio.update(music?.update(motion.eye,outside,options.reduced,pose.quiet) || 0);
    desk.update(time,pose,night,dist<13,coach.curtainShade);
    if(body.holdingBook){
      heldBook??=createHeldBook(scene,desk.cover);
      desk.book.visible=false;
    }
    heldBook?.draw(camera,body,dt,time,options.reduced);
    if(!prepared){
      coach.prepare(renderer);
      const model=cities.capitalModel();
      film.prepare(model,terrain,car);
      prepared=true;
    }
    audio.update(camera,car,train,outside && !rooms.room,night,body,weather.precipitation,weather.thunder,p,pose.quiet,avatar.visible?stream.sample():null);
    if (render && scene.userData.terrain.ready) {
      film.render();
      return true;
    }
    return false;
  }
  function hit(x,y) {
    const {body}=motion;
    if(body.mode==='view')return null;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(x-rect.left)*2/rect.width-1,y:1-(y-rect.top)*2/rect.height},camera);
    if(body.mode==='field') {
      if(!motion.onFoot)return null;
      const door=rooms.hitDoor(ray,motion.location());
      if(door)return door;
    }
    // Only the frontmost visible surface can receive the tap. Walls, glass
    // and furniture outside interaction range still block objects behind them.
    const meshes=[];
    const collect=node=>{if(node.isMesh)meshes.push(node);};
    if(body.mode!=='field') {
      coach.interior.traverseVisible(collect);
      desk.group.traverseVisible(collect);
    }
    avatar.traverseVisible(collect);
    const first=ray.intersectObjects(meshes,false)[0];
    if(!first)return null;
    const {object,faceIndex,distance}=first;
    let id=object.userData.targets?.find(t=>faceIndex>=t.start && faceIndex<t.end)?.id;
    for(let node=object;node && !id;node=node.parent) {
      if(body.mode==='cab' && node===coach.levers[0])return 'master';
      if(body.mode==='cab' && node===coach.levers[1])return 'helm';
      id=targets.get(node);
    }
    if(id==='music')return motion.eye.z>-6 && distance<3.6 ? id : null;
    if(id==='coop')return distance<4 ? id : null;
    if(id==='read')return distance<2.4 ? id : null;
    // A visible door can fill the phone screen just beyond arm's reach.
    // Report the leaf so the input handler can tell the player to come closer.
    if(id in doors)return id;
    if(!id || !inRange(body,id))return null;
    if(id==='door')return ['walk','door'].includes(body.mode)&&distance<2.5?id:null;
    if(id==='curtains')return id;
    return body.mode==='walk' && distance<3 ? id : null;
  }
  function remoteAction(action) {
    if (typeof action === 'string') remoteTraveler.trigger(action);
  }
  let disposed=false;
  function dispose() {
    if(disposed) return;
    disposed=true;
    adventure.flush();relics.dispose();encounters.dispose();
    rooms.dispose(); marches.dispose(); saints.dispose(); valley.dispose(); mere.dispose(); frost.dispose();
    daylight.dispose();
    terrain.dispose(); cities.dispose(); creatures.dispose(); weather.dispose(); sky.dispose();
    const used = new Set();
    function free(x) {
      if(!x?.dispose || used.has(x)) return;
      used.add(x); x.dispose();
    }
    avatar.removeFromParent();
    car.traverse(obj=>{
      if(obj.isInstancedMesh) free(obj);
      free(obj.geometry);
      const m = obj.material;
      if (!m) return;
      for (const v of Object.values(m)) if (v?.isTexture) free(v);
      for (const u of Object.values(m.uniforms||{})) if (u.value?.isTexture) free(u.value);
      free(m);
    });
    war.dispose();air.dispose();rides.dispose();magic.dispose();wild.dispose();battle.dispose();arena.dispose();
    heldBook?.dispose();
    remoteTraveler.dispose();
    film.dispose();
    renderer.dispose();
  }
  return {war,air,wild,battle,magic,draw,hit,blocked,rooms,creatures,adventure,weather,motion,resize,dispose,setTitle:desk.setTitle,remoteAction,
    debug: baseline,
    stageOne,stageTwo,
    syncMere:mere.sync,
    syncFrost:frost.sync,
    setFixture(id,value) {
      if(id==='curtains')coach.toggleCurtains(value);
      else if(id==='lamp')coach.lamp=value;
      else coach[id].open=value;
    },
    get bedDoorOpen(){return coach.bedDoor.open;},
    get lampOn(){return coach.lamp;},
    toggleCabDoor(value=!coach.cabDoor.open) { return coach.cabDoor.open=!!value; },
    get cabDoorOpen() { return coach.cabDoor.open; },
    toggleCurtains(value) { return coach.toggleCurtains(value); },
    get curtainsClosed() { return coach.curtainsClosed; },
    peerClose,
    setRemote(value) {
      const remote=value?.state;
      target=travelerPose(remote);
      if(target) {
        target.passing=remote.passing;
        target.door=remote.mode==='door' || (remote.outside && train.landed);
        lastArrival=performance.now();
        stream.push({...remote,...target},value.at,lastArrival);
      } else {
        stream.reset();
        avatar.visible=false;
        remoteTraveler.trigger(null);
      }
    },
    get low(){return low;},
    get companion(){return target;},
    get failed(){return scene.userData.terrain.failed;},
    get profile(){return profile;},
    limit(value=true,scale=1){limited=value;dynamicScale=scale;resize();},
    stats:()=>({...scene.userData.terrain,...renderer.info.render,...renderer.info.memory,
      fov:camera.fov,shadows:renderer.shadowMap.enabled,aa}),
    ...(import.meta.env.DEV ? {coverage:terrain.coverage,rides:rides.stats,gear:()=>({zoom:magnification,light:lantern.intensity}),peer:()=>({target,visible:avatar.visible,position:avatar.position.toArray(),tilt:avatar.rotation.x,pose:stream.sample()}),coach} : {}),
  };
}
