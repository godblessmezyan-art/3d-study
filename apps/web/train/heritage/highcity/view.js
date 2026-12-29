import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {planFor} from '../plan.js';
import {home} from './terraces.js';
import {highCity} from './plan.js';
import {estates} from './marches.js';
import {cascades} from './cascades.js';

// Keep the interactive shopfronts, flower boxes and hanging washing. The
// new façades occupy the same setbacks and collision rectangles as the old.
export const replaceFront=p=>p.ward && (p.type==='manor' || p.type==='house' && p.seed<.58);
function lowerWard(){
  const plots=[];
  const {lots,walls}=planFor(home);
  for(const p of lots){
    if(!replaceFront(p))continue;
    const model=p.type==='manor'?(p.seed<.52?'manor':'villa'):p.seed<.24?'croft':'guild';
    plots.push({model,x:p.x+home.x,z:p.z+home.z,y:home.y-.18,angle:p.a+Math.PI/2,
      w:p.w+.27,d:p.d+.15,h:12+p.seed*7+(p.type==='manor'?4:0)});
  }
  for(const {x,z,gate,last} of walls){
    const w=gate?11.8:8.45;
    plots.push({model:gate?'mage':'tower',x:x+home.x,z:z+home.z,y:home.y-.16,
      angle:Math.atan2(x,z),w,d:w,h:gate?39:21});
    if(last)plots.push({model:'wall',x:(x+last.x)/2+home.x,z:(z+last.z)/2+home.z,y:home.y-.4,
      angle:-Math.atan2(z-last.z,x-last.x),w:Math.hypot(x-last.x,z-last.z),d:4.7,h:11.5});
  }
  return plots;
}

const hero=new Set(['citadel','duomo','palace','choir','abbey','basilica','chateau','rotunda',
  'sanctum','minster','senate','court','dome','bailey','transept']);
function distanceLevel(row,dist,low){
  const {model,h}=row;
  if(dist>3010 || row.estate && dist>(low?940:1270))return -1;
  if(row.landmark)return dist<(low?295:875)?0:dist<(low?1120:1720)?1:2;
  if(hero.has(model))return dist<(low?280:910)?0:dist<(low?1020:1630)?1:2;
  const range=low?.66:1;
  if(dist>(row.lower?1460:row.precinct?(h>44?2580:low?1350:1860):low?1670:2140))return -1;
  if(dist<range*Math.min(178,Math.max(32,h*1.8)))return 0;
  return dist<range*Math.min(525,Math.max(132,h*8))?1:2;
}
function releaseAsset(root){
  const resources=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    for(const item of [o.geometry,o.material,o.material.map,o.material.normalMap])if(item)resources.add(item);
  });
  for(const item of resources)item.dispose();
}

// One instanced draw per source and *occupied* LOD. The 3 levels of each
// building use a shared material and UV set, so no texture swaps on approach.
export function createHighCity(scene,daylight,stone){
  const stats=scene.userData.terrain??{};
  const root=new T.Group(),batches=[],assets=[];
  const sun={value:0};
  const view=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere(),rotation=new T.Quaternion();
  let projection;
  let falls,epoch=0,lastX=Infinity,lastY=0,lastZ=0,lastLow;
  stats.highCity='unloaded';
  function install(model,asset,rows){
    const far=hero.has(model),moving=model==='aerostat';
    const parts=[0,1,2].map(i=>asset.getObjectByName('GEO-'+model+'-'+i));
    const material=parts[0].material;
    if(material.map)material.map.anisotropy=4;
    else material.side=T.DoubleSide;
    if(model==='basilica')material.color.setRGB(2.65,2.45,2.3);
    material.roughness=.78;
    material.metalness=.035;
    daylight?.bind(material,.3);
    material.onBeforeCompile=shader=>{
      shader.uniforms.afterDark=sun;
      shader.uniforms.ashlar={value:stone};
      shader.uniforms.monument={value:far?1:0};
      shader.uniforms.crystal={value:model==='spire'?1:0};
      const varying='varying vec3 facade; varying vec2 facing; varying float vertical;\n';
      shader.vertexShader=varying+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        facade=position;
        // Stretch the arch below the deck, keeping the long viaduct's
        // parapet at the same height as the smaller river crossings.
        #ifdef STONE_BRIDGE
          if(position.y>.86034)
            transformed.y=.86034+(position.y-.86034)*min(1.,21./length(instanceMatrix[1].xyz));
        #endif
        vec3 m=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vertical=1.-smoothstep(.36,.86,abs(normal.y));
        facing=abs(normal.y)>.72?m.xz/4.:vec2(abs(normal.x)>abs(normal.z)?m.z:m.x,m.y)/5.5;`);
      shader.fragmentShader=varying+'uniform sampler2D ashlar; uniform float afterDark,monument,crystal;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float sill=smoothstep(.02,.32,facade.y);
        vec3 blocks=clamp(texture2D(ashlar,facing).rgb*3.45,.28,1.44);
        diffuseColor.rgb*=mix(.55,1.02,sill);
        // Cool slate and warm stone retain their detail through dusk.
        #ifdef USE_MAP
          float dark=1.-smoothstep(.023,.081,dot(diffuseColor.rgb,vec3(.25,.55,.2)));
          float glazing=dark*sill*(1.-smoothstep(.5,.64,facade.y))*vertical;
          float pane=sin(facade.x*84.+facade.z*71.)*sin(facade.y*42.);
          totalEmissiveRadiance+=vec3(1.,.49,.14)*afterDark*glazing*smoothstep(.14,.66,pane);
          diffuseColor.rgb*=mix(vec3(1.),blocks,.21);
          // Bronze uplights wash the recessed gallery of each monument.
          float pools=pow(.5+.5*cos((facade.x+facade.z)*48.),4.);
          float warm=monument*exp(-5.*abs(facade.y-.22))*(.17+.83*pools);
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.35,.56,.13)*vertical*afterDark*warm;
          float crown=crystal*smoothstep(.68,.87,facade.y);
          totalEmissiveRadiance+=vec3(.16,.83,1.26)*crown*(.13+afterDark);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.86,1.),crown);
        #else
          float light=step(.82,diffuseColor.r)*(1.-step(.17,diffuseColor.b));
          diffuseColor.rgb*=mix(vec3(1.),blocks,.58);
          totalEmissiveRadiance+=light*afterDark*vec3(1.2,.51,.13);
          totalEmissiveRadiance+=diffuseColor.rgb*afterDark*vec3(.34,.14,.032)*vertical*(1.-sill*.85);
        #endif`);
    };
    if(model==='bridge')material.defines={...material.defines,STONE_BRIDGE:1};
    const meshes=parts.map(({geometry},i)=>{
      const m=new T.InstancedMesh(geometry,material,rows.length);
      m.name='highcity-'+model+'-'+i;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.layers.set(i===0 && !far?1:0);
      m.receiveShadow=i===0;
      root.add(m);
      return m;
    });
    for(const p of rows){
      const matrix=new T.Matrix4().makeRotationY(p.angle).scale(new T.Vector3(p.w,p.h,p.d));
      p.matrix=matrix.setPosition(p.x,p.y,p.z);
      p.color=new T.Color(p.tint??0xffffff);
      p.radius=Math.hypot(p.w,p.d,p.h)*.52;
    }
    batches.push({rows,meshes,moving});
  }
  function release(){
    epoch++;
    for(const {meshes} of batches){
      daylight?.unbind(meshes[0].material);
      for(const m of meshes)m.dispose();
    }
    if(falls){falls.geometry.dispose();falls.material.dispose();falls=null;}
    for(const asset of assets)releaseAsset(asset);
    batches.length=assets.length=0;
    root.removeFromParent();
    root.clear();
    lastX=Infinity;
    stats.highCity='unloaded';
  }
  async function load(){
    const start=epoch;
    stats.highCity='loading';
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const groups=new Map();
    for(const p of [...highCity,...lowerWard().map(p=>({...p,lower:true}))]){
      if(!groups.has(p.model))groups.set(p.model,[]);
      groups.get(p.model).push({...p});
    }
    try {
      await Promise.all([...groups].map(async ([name,rows])=>{
        const {scene:asset}=await loader.loadAsync(new URL(`./${name}.glb`,import.meta.url).href);
        if(epoch!==start){releaseAsset(asset);return;}
        assets.push(asset);
        install(name,asset,rows);
      }));
      if(epoch!==start)return;
      falls=cascades();
      root.add(falls);
      stats.highCity='ready';
    } catch(err){
      if(epoch!==start)return;
      release();
      stats.highCity='failed';
      console.error('王都山城加载失败',err);
    }
  }
  return {
    update(x,z,ox,oz,time,night,low,height,camera){
      const range=Math.hypot(x-home.x+840,z-home.z);
      const annex=range>3040 && estates.some(p=>Math.hypot(x-p.x,z-p.z)<1650);
      if(range>3880 && !annex){
        if(stats.highCity!=='unloaded')release();
        return false;
      }
      if(stats.highCity==='unloaded' && (range<3560 || annex) && typeof window!=='undefined')load();
      if(stats.highCity!=='ready')return false;
      if(!root.parent)scene.add(root);
      root.position.set(-ox,0,-oz);
      sun.value=night;
      falls.visible=range<2560;
      falls.material.uniforms.clock.value=time;
      falls.material.uniforms.night.value=night;
      const moved=lastLow!==low || Math.hypot(x-lastX,z-lastZ,height-lastY)>5 ||
        camera && (projection!==camera.projectionMatrix.elements[0] || Math.abs(rotation.dot(camera.quaternion))<.9998);
      if(moved){
        lastX=x;lastZ=z;lastY=height;lastLow=low;
        if(camera){
          camera.updateMatrixWorld();
          projection=camera.projectionMatrix.elements[0];
          rotation.copy(camera.quaternion);
          view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        }
      }
      for(const {meshes,rows,moving} of batches){
        if(!moved && !moving)continue;
        for(const m of meshes)m.count=0;
        for(const p of rows){
          const dist=Math.hypot(x-p.x,z-p.z,Math.max(0,Math.abs(height-p.y-p.h/2)-p.h/2));
          const i=distanceLevel(p,dist,low);
          if(i<0)continue;
          // Include nearby shadow casters. Pad the frustum between rebuilds
          // so a moving train cannot see a row disappear at a screen edge.
          if(camera && !moving && dist>175){
            sphere.center.set(p.x-ox,p.y+p.h/2,p.z-oz);
            sphere.radius=p.radius+7+dist*.06;
            if(!view.intersectsSphere(sphere))continue;
          }
          const m=meshes[i];
          if(moving)p.matrix.setPosition(p.x,p.y+Math.sin(time*.5+p.z)*1.4,p.z);
          m.setMatrixAt(m.count,p.matrix);
          m.setColorAt(m.count++,p.color);
        }
        for(const [i,m] of meshes.entries()){
          m.visible=m.count>0;
          if(!m.visible)continue;
          m.castShadow=!low && !i;
          m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
          m.computeBoundingSphere();
        }
      }
      return true;
    },
    dispose:release
  };
}
