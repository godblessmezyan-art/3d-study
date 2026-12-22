import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {finish,joinery,primitives,homeWindows} from '../district-materials.js';
import {destinations,structures} from './plan.js';
import {hall} from '../rooms/plan.js';
import {randomAt} from '../atlas.js';
import {canopyMaterial} from '../wildlife/canopy.js';
import {crownSprays} from './grove.js';
import {countryInstances} from '../country/instances.js';

const tints={Limestone:[2.35,2.24,2.04],Slate:[.13,1.29,2.15],Ashlar:[1.52,1.4,1.21]};
const distances={lamp:210,stall:285,ledge:340,guild:555,chalet:565,lotus:408,wall:630,
  square:325,parterre:340,fir:398,
  gateway:640,tower:650,chapel:705};

// One instance buffer per component and detail layer. Split ownership by town
// so nearby market stalls do not pull the mountain lodges into the shadow pass.
export function createMarches(scene,palette,light,compile) {
  // A Silvermere visitor needs only the rotunda and belfries. Keep the
  // heavier east-road pack off the initial capital loading path.
  const isCrossing=p=>p.key==='lotus'||p.key==='skybridge';
  const west=district(scene,palette,light,destinations.filter(isCrossing),'crossings',
    new URL('./crossings.glb',import.meta.url).href,compile);
  const east=district(scene,palette,light,destinations.filter(p=>!isCrossing(p)),'marches',
    new URL('./eastroad.glb',import.meta.url).href,compile);
  return {
    update(...args) {return Math.max(west.update(...args),east.update(...args));},
    dispose() {west.dispose();east.dispose();},
  };
}

function district(scene,palette,light,places,status,url,compile) {
  const stats=scene.userData.terrain;
  const root=new T.Group(),stamp=new T.Object3D(),color=new T.Color();
  const country=status==='marches'?countryInstances(root,1):null;
  const materials=new Set(),geometry=new Set(),batches=[];
  let trim,homes,leaves,dead=false;
  stats[status]='unloaded';
  async function install({scene:model}) {
    model.traverse(o=>{
      if(o.isMesh) {materials.add(o.material);geometry.add(o.geometry);}
    });
    if(dead) {release();return;}
    for(const material of materials) finish(material,palette,light,tints);
    trim=joinery();
    homes=homeWindows(light,.36);
    materials.add(homes);
    materials.add(trim);
    light.bind(trim,.36);
    // The east-road kit has 32 components. Keep it detached while baking
    // the joinery buffers, and yield between batches after the GLB decode.
    let deadline=0;
    for(const node of model.children) {
      if(status==='marches' && performance.now()>=deadline) {
        await new Promise(requestAnimationFrame);
        if(dead) return;
        deadline=performance.now()+3;
      }
      const [key,layer]=node.name.slice(4).split('_');
      const fine=layer==='fine',rows=structures.filter(p=>p.model===key);
      // Keep the enterable lot last in both layers so changing the draw
      // count hides only its solid proxy and never rewrites instance matrices.
      if(key==='guild')rows.sort((a,b)=>Number(a.id===hall.lot.id)-Number(b.id===hall.lot.id));
      if(!rows.length) throw Error('Missing site for '+key);
      // Its fine branches supply the outer needle anchors below.
      if(fine && key==='fir') continue;
      const group=new T.Group();
      group.name=node.name;
      let sprays;
      if(!fine && (key==='parterre'||key==='fir')) {
        leaves??=canopyMaterial();
        const branches=key==='fir'?model.getObjectByName('GEO-fir_fine'):null;
        sprays=crownSprays(node,rows,branches,leaves.material);
        geometry.add(sprays.geometry);
        group.add(sprays);
      }
      const shared=primitives(node,key==='chalet'?homes:trim,geometry);
      country?.install(key,shared,fine);
      for(const part of shared) {
        const mesh=new T.InstancedMesh(part.geometry,part.material,rows.length);
        if(fine) mesh.layers.set(1);
        mesh.userData.ids=rows.map(p=>p.id);
        rows.forEach((p,i)=>{
          stamp.position.set(p.x,p.y,p.z);
          stamp.rotation.set(0,p.angle,0);
          stamp.scale.setScalar(p.scale);
          stamp.updateMatrix();
          mesh.setMatrixAt(i,stamp.matrix);
          if((key==='fir'||key==='parterre') && part.material===trim) {
            const n=randomAt(p.x,p.z,338);
            mesh.setColorAt(i,color.setRGB(.88+n*.27,.61+n*.19,.43+n*.13));
          } else if(key==='guild'||key==='chalet') {
            const n=randomAt(p.x,p.z,161);
            if(part.material===trim || part.material===homes) color.setRGB(1,.78+n*.25,.66+n*.31);
            else if(part.material.name==='Slate') color.setRGB(1,1+n*.47,.58+n*.63);
            else color.setScalar(.86+n*.22);
            mesh.setColorAt(i,color);
          }
        });
        group.add(mesh);
      }
      root.add(group);
      const limit=fine?(distances[key]?89:165):distances[key]??895;
      batches.push({key,group,rows,limit,fine,sprays});
    }
    compile?.(root);
    stats[status]='ready';
  }
  function release() {
    country?.release();
    for(const m of materials) {light.unbind(m);m.dispose();}
    for(const g of geometry) g.dispose();
    root.traverse(o=>{if(o.isInstancedMesh) o.dispose();});
    root.removeFromParent();
    root.clear();
    geometry.clear();
    materials.clear();
    leaves?.dispose();
    leaves=null;
    batches.length=0;
    trim=homes=null;
    stats[status]='unloaded';
  }
  return {
    update(p,ox,oz,night,low,time,hour=20) {
      let nearest=country?country.distance(p):Infinity;
      for(const place of places)
        nearest=Math.min(nearest,Math.hypot(p.x-place.x,p.z-place.z));
      if(nearest>1080) {
        root.removeFromParent();
        if(nearest>1420 && stats[status]==='ready') release();
        return 0;
      }
      if(stats[status]==='unloaded') {
        stats[status]='loading';
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
          .loadAsync(url)
          .then(install).catch(error=>{
            if(dead) return;
            release();
            stats[status]='failed';
            console.error('东行驿道模型加载失败',error);
          });
      }
      if(stats[status]!=='ready') return 0;
      if(!root.parent) scene.add(root);
      root.position.set(-ox,0,-oz);
      country?.update(p,low);
      leaves?.update(time,ox,oz);
      homes.userData.hour.value=hour;
      homes.emissiveIntensity=trim.emissiveIntensity=.17+night*3.33;
      for(const {key,group,rows,limit,fine,sprays} of batches) {
        let d=Infinity;
        for(const r of rows) d=Math.min(d,Math.hypot(p.x-r.x,p.y-r.y,p.z-r.z));
        const ready=key==='skybridge'?stats.saints==='ready':key==='lotus'?stats.mere==='ready':true;
        group.visible=ready && d<limit*(low?.72:1);
        if(!group.visible) continue;
        for(const mesh of group.children) {
          if(key==='guild')mesh.count=rows.length-Number(rows.at(-1).id===scene.userData.openRoom);
          if(mesh===sprays) {
            const amount=1-T.MathUtils.smoothstep(d,low?24:54,low?60:145);
            mesh.count=Math.round(mesh.instanceMatrix.count*amount);
            mesh.visible=mesh.count>0;
            continue;
          }
          mesh.castShadow=!low && !fine && d<175;
          mesh.receiveShadow=!low && d<226;
        }
      }
      return 1-T.MathUtils.smoothstep(nearest,220,430);
    },
    dispose() {dead=true;release();},
  };
}
