import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {heroes} from './appearance.js';

const urls=import.meta.env?import.meta.glob('./released/*.glb',{query:'?url',import:'default',eager:true}):{};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache=new Map();

// The open world has a changing hemisphere light but no reflection probe.
// Approximate its sky and ground lobes on the metal surfaces without a second
// scene pass, a static daytime cubemap, or extra light on the terrain.
function skyReflection(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    #if NUM_HEMI_LIGHTS > 0
      vec3 reflected = reflect(-normalize(vViewPosition), normal);
      float h = dot(reflected,hemisphereLights[0].direction);
      float sky = smoothstep(-.26,.46,h);
      vec3 bounce = mix(hemisphereLights[0].groundColor*.18, hemisphereLights[0].skyColor*.68, sky);
      float edge = pow(1.0-saturate(dot(normal,normalize(vViewPosition))),3.);
      reflectedLight.indirectSpecular += bounce * (material.specularColor + vec3(.12*edge)) *
        (1.0-.55*material.roughness);
      reflectedLight.indirectDiffuse += hemisphereLights[0].skyColor * material.diffuseColor * .16;
    #endif
  `);
}

function release(asset){
  const resources=new Set();
  asset.scene.traverse(n=>{
    if(!n.isMesh)return;
    resources.add(n.geometry);resources.add(n.material);
    if(n.skeleton)resources.add(n.skeleton);
    for(const map of Object.values(n.material))if(map?.isTexture)resources.add(map);
  });
  for(const item of resources){item.dispose();item.image?.close?.();}
}

// Share immutable geometry, textures and clips. Each consumer owns its skeleton.
// Request only visible outfits. Pending requests are safe across scene teardown.
export function wardrobe(){
  const used=new Set();
  function get(id){
    if(!heroes.includes(id)&&id!=='gear')return;
    const url=id==='gear'?new URL('../combat/regalia.glb',import.meta.url).href:urls['./released/'+id+'.glb'];
    if(!url)return;
    if(!cache.has(id))cache.set(id,{users:0,next:0});
    const record=cache.get(id);
    if(!used.has(id)){used.add(id);record.users++;}
    if(!record.asset&&performance.now()>=record.next){
      record.next=Infinity;
      loader.loadAsync(url).then(asset=>{
        if(!record.users)release(asset);
        else{
          if(id!=='gear')asset.scene.traverse(n=>{
            if(n.isSkinnedMesh)n.material.onBeforeCompile=skyReflection;
          });
          record.asset=asset;
        }
      }).catch(error=>{
        record.next=performance.now()+2500;
        console.warn('Retrying character when visible',id,error);
      });
    }
    return record.asset;
  }
  function dispose(){
    for(const id of used){
      const record=cache.get(id);
      if(--record.users)continue;
      cache.delete(id);
      if(record.asset)release(record.asset);
    }
    used.clear();
  }
  return {get,dispose};
}

// Keep eye level close to the existing camera. Plumes and antlers are cosmetic.
const stature={'armored-knight':.97,'female-knight':1.09,druid:1.09,barbarian:1.04,
  'hooded-rogue':1.06,'leather-armor-warrior':1.03};

export function instantiate(asset,id){
  const body=clone(asset.scene),mixer=new T.AnimationMixer(body);
  body.name=id;
  body.scale.setScalar(stature[id]);
  const bones={};
  body.traverse(n=>{
    if(n.isBone)bones[n.name]=n;
    if(n.isMesh){
      n.castShadow=n.receiveShadow=true;
      // Quantized positions have a very small node scale. The bind-pose
      // sphere is unreliable during lunges and while reclining.
      n.frustumCulled=false;
    }
  });
  const clips=Object.fromEntries(asset.animations.map(a=>[a.name,mixer.clipAction(a)]));
  let action;
  function play(name,dt,rate=1,progress){
    const next=clips[name]||clips.Idle;
    if(action!==next){
      const fade=action&&progress==null&&name!=='Fall';
      if(fade)action.fadeOut(.12);
      else mixer.stopAllAction();
      action=next.reset();
      action.clampWhenFinished=['Fall','Strike','Hit'].includes(name);
      action.setLoop(action.clampWhenFinished?T.LoopOnce:T.LoopRepeat,Infinity);
      if(fade)action.fadeIn(.12);
      action.play();
    }
    if(progress!=null){
      action.paused=true;
      action.time=progress*action.getClip().duration;
    }
    action.timeScale=rate;
    mixer.update(dt);
  }
  function dispose(){
    mixer.stopAllAction();
    mixer.uncacheRoot(body);
    body.removeFromParent();
    body.traverse(n=>n.skeleton?.dispose());
  }
  return {body,bones,id,play,dispose,get clip(){return action?.getClip().name;}};
}
