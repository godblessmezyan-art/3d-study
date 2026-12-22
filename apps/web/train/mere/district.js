import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {finish,joinery,primitives,homeWindows} from '../district-materials.js';
import {ground,hash} from '../land.js';
import {parts,district,bridge,jetty} from './plan.js';
import {cascade} from './cascade.js';
import {structures,town,village} from '../valley/plan.js';
import {city,mount,buildings} from '../marches/plan.js';
import {countryInstances} from '../country/instances.js';

function furnishings() {
  const objects=[];
  function set(model,x,z,y=ground(x,z),angle=0,scale=1) {
    objects.push({model,x,y,z,angle,scale,id:district+'/'+model+'/'+x+','+z});
  }
  for(const [x,z] of [[19,-101],[19,-107],[-3,-109],[-3,-99],[99,-101],[99,-107],
    [106,-135],[96,-168],[101,-181],[118,-74],[131,-64],[147,-107],[188,-104],
    [199,-139],[220,-142],[246,-135],[273,-232]]) set('post',x,z);
  for(const [x,z,count,angle] of [[195,-137,5,.24],[214,-135,5,0],[115,-134,4,.3],
      [123,-81,5,-.15],[166,-137,5,-.34],[96,-169,4,Math.PI/2]]) {
    for(let i=0;i<count;i++) {
      const u=x+3*i*Math.cos(angle),v=z-3*i*Math.sin(angle);
      const a=ground(u-1.5*Math.cos(angle),v+1.5*Math.sin(angle));
      const b=ground(u+1.5*Math.cos(angle),v-1.5*Math.sin(angle));
      if(Math.abs(a-b)<.75 && Math.abs(ground(u,v)-(a+b)/2)<.33)
        set('rail',u,v,(a+b)/2,angle);
    }
  }
  set('jetty',jetty.x,jetty.z,jetty.y);
  return objects;
}

export function createMere(scene,palette,light,prepare) {
  const root=new T.Group();
  root.name=district;
  const country=countryInstances(root,0);
  const stats=scene.userData.terrain;
  const geometry=new Set(),materials=new Set(),batches=[];
  let river,wheel,trim,homes,dead=false,requested=false,serverOffset;
  const stamp=new T.Object3D(),tint=new T.Color();
  function install({scene:model}) {
    model.traverse(o=>{
      if(o.isMesh){geometry.add(o.geometry);materials.add(o.material);}
    });
    if(dead) {release();return;}
    for(const m of materials) finish(m,palette,light);
    trim=joinery();
    homes=homeWindows(light,.33);
    materials.add(homes);
    materials.add(trim);
    light.bind(trim,.33);
    const lots=[...parts,...furnishings(),...buildings.filter(p=>p.borrowed).map(p=>({...p,batch:p.owner})),...structures.map(p=>
      ({...p,y:p.y??ground(p.x,p.z),batch:p.owner??(p.z<0?'mill':'river')}))];
    for(const node of model.children) {
      const key=node.name.slice(4).split('_')[0],fine=node.name.endsWith('_fine');
      const matches=lots.filter(p=>p.model===key);
      if(!matches.length) continue;
      if(key==='wheel'){
        wheel=node;
        const [p]=matches;
        wheel.position.set(p.x,p.y,p.z);
        wheel.traverse(o=>{if(o.isMesh) o.castShadow=o.receiveShadow=true;});
        continue;
      }
      // Decode each material and geometry once. Cull separate neighbourhoods
      // independently so a close cottage does not light every house in the valley.
      const shared=primitives(node,['croft','baker','guilder','manor','stable'].includes(key)?homes:trim,geometry);
      country.install(key,shared,fine);
      for(const batch of new Set(matches.map(p=>p.batch))) {
        const rows=matches.filter(p=>p.batch===batch);
        installBatch(key,node.name,shared,rows,fine,batch);
      }
    }
    if(wheel) root.add(wheel);
    river=cascade();
    root.add(river.group);
    prepare?.(root);
    stats.mere='ready';
  }
  function installBatch(key,name,shared,rows,fine,batch) {
      const group=new T.Group();
      group.name=batch?batch+'/'+name:name;
      const meshes=[];
      for(const o of shared){
        const mesh=new T.InstancedMesh(o.geometry,o.material,rows.length);
        mesh.userData.ids=rows.map(p=>p.id);
        mesh.receiveShadow=true;
        if(fine) mesh.layers.set(1);
        rows.forEach((p,i)=>{
          stamp.position.set(p.x,p.y,p.z);
          stamp.rotation.set(0,p.angle,0);
          stamp.scale.setScalar(p.scale);
          stamp.updateMatrix();
          mesh.setMatrixAt(i,stamp.matrix);
          const n=hash(p.x,p.z,744);
          tint.setRGB(1,1,1);
          if(o.material.name==='Clay') tint.setRGB(.78+n*.54,.62+n*.55,.61+n*.59);
          if(o.material===homes && ['croft','guilder','baker'].includes(key))
            tint.setHex(n<.33?0xe7af8a:n<.6?0xebddbd:0xfffdf5);
          if(p.finish && o.material.name==='Slate') tint.setRGB(.73,1.22,1.22);
          mesh.setColorAt(i,tint);
        });
        meshes.push(mesh);
        group.add(mesh);
      }
      const small=['post','rail'].includes(key);
      // Three distance budgets keep the landmark silhouette while avoiding
      // submitting distant roof interiors and carved joinery. The eyrie is
      // the one deliberate skyline exception, so it remains readable from
      // the lake approach.
      const baseRadius=small?221:key==='pavilion'||key==='span'?420:
        key==='eyrie'?500:320;
      const detailRadius={pavilion:94,span:86,manor:76,mill:70,inn:72,
        stable:58,croft:56,guilder:56,baker:56,eyrie:92,jetty:64}[key]||58;
      const shadowRadius=small?72:key==='pavilion'||key==='span'?128:
        key==='manor'||key==='mill'?150:116;
      batches.push({group,meshes,rows,fine,small,baseRadius:batch && !small?590:baseRadius,detailRadius,shadowRadius});
      root.add(group);
  }
  function release(){
    country.release();
    for(const m of materials) {light.unbind(m);m.dispose();}
    for(const g of geometry) g.dispose();
    for(const b of batches) for(const mesh of b.meshes) mesh.dispose();
    river?.dispose();
    root.removeFromParent();
    root.clear();
    materials.clear();
    geometry.clear();
    batches.length=0;
    trim=homes=river=wheel=null;
    requested=false;
    stats.mere='unloaded';
  }
  return {
    sync(epoch) {
      if(Number.isFinite(epoch)) serverOffset=epoch-performance.now();
    },
    update(p,ox,oz,t,night,low,hour=20){
      const distance=Math.hypot(p.x-140,p.z-bridge.z);
      const nearest=Math.min(distance,country.distance(p)+245,...[village,town,city,mount].map(s=>Math.hypot(p.x-s.x,p.z-s.z)));
      if(nearest>1150){
        root.removeFromParent();
        if(nearest>1480 && river) release();
        return;
      }
      if(!requested){
        requested=true;
        stats.mere='loading';
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
          .loadAsync(new URL('./silvermere.jpg',import.meta.url).href).then(install).catch(e=>{
            if(!dead){stats.mere='failed';console.error('银镜湖资产加载失败',e);}
          });
      }
      if(!river) return;
      if(!root.parent) scene.add(root);
      root.position.set(-ox,0,-oz);
      country.update(p,low);
      for(const {rows,group,meshes,fine,small,baseRadius,detailRadius,shadowRadius} of batches){
        let d=Infinity;
        for(const r of rows) d=Math.min(d,Math.hypot(p.x-r.x,p.z-r.z,p.y-r.y));
        const limit=fine?detailRadius:baseRadius;
        group.visible=d<(low?limit*.72:limit);
        for(const mesh of meshes){
          if(rows.at(-1).model==='inn')
            mesh.count=rows.length-Number(rows.at(-1).id===scene.userData.openRoom);
          mesh.castShadow=!low && !fine && d<shadowRadius;
          mesh.receiveShadow=!low && d<(fine?detailRadius*.9:shadowRadius*1.18);
        }
      }
      homes.userData.hour.value=hour;
      homes.emissiveIntensity=trim.emissiveIntensity=.028+night*2.65;
      const seconds=serverOffset===undefined?t:(performance.now()+serverOffset)*.001;
      if(wheel) {
        wheel.visible=distance<(low?520:815);
        wheel.rotation.z=-seconds*.43;
      }
      river.update(seconds,night,!low && distance<415);
    },
    dispose(){dead=true;release();}
  };
}
