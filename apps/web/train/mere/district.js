import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {ground,hash} from '../land.js';
import {parts,district,bridge,jetty} from './plan.js';
import {cascade} from './cascade.js';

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

// Share the existing CC0 maps, PMREM and solar clock without taking ownership
// of the city's textures. The same material is used by many glTF primitives.
function finish(m,palette,light) {
  const source={Ashlar:'limestone',Limestone:'facade',Slate:'clay',Clay:'clay'}[m.name];
  if(source) {
    const {map,normalMap,roughnessMap}=palette[source];
    Object.assign(m,{map,normalMap,roughnessMap,aoMap:roughnessMap,aoMapIntensity:.45});
    m.normalScale.setScalar(.79);
    m.color.setRGB(...({Ashlar:[1.3,1.22,1.06],Limestone:[1.82,1.76,1.57],
      Slate:[.17,1.16,1.86],Clay:[1.14,.84,.61]})[m.name]);
  }
  if(source) light.bind(m,.14);
}

// One draw per kit component for plaster, timbers, brass, glazing and iron.
// Pack roughness/metalness and the lamp mask beside the baked linear colour.
function joinery() {
  const m=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffa749});
  m.onBeforeCompile=sh=>{
    const v='varying vec3 grain,finish;\n';
    sh.vertexShader='attribute vec3 pbr;\n'+v+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n grain=position; finish=pbr;');
    sh.fragmentShader=v+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float p=grain.x*28.+grain.z*21.+sin(grain.y*3.+grain.z)*.8;
      diffuseColor.rgb*=.91+.05*sin(p*4.)+.09*cos(p*.45)+.06*sin(p*1.31);
      diffuseColor.rgb*=.7+.3*smoothstep(-.32,1.18,grain.y);
      float lit=fract(sin(dot(floor(grain*vec3(.31,.28,.31)),vec3(7.,32.,13.)))*974.2);
      totalEmissiveRadiance*=finish.z*(.44+.56*smoothstep(.09,.28,lit));
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=finish.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=finish.y;');
  };
  return m;
}
function primitives(node,trim,geometry) {
  const faces=[],plain=[];
  node.traverse(o=>{
    if(!o.isMesh) return;
    const m=o.material,g=o.geometry;
    if(m.map) {faces.push(o);return;}
    const n=g.attributes.position.count;
    const color=new T.BufferAttribute(new Uint8Array(3*n),3,true);
    const pbr=new T.BufferAttribute(new Uint8Array(3*n),3,true);
    for(let i=0;i<n;i++){
      color.setXYZ(i,m.color.r,m.color.g,m.color.b);
      pbr.setXYZ(i,m.roughness,m.metalness,m.name==='Glass'?1:m.name==='Brass'?.041:0);
    }
    g.setAttribute('color',color);
    g.setAttribute('pbr',pbr);
    plain.push(g);
  });
  if(plain.length) {
    const g=mergeGeometries(plain);
    geometry.add(g);
    faces.push({geometry:g,material:trim});
    for(const part of plain) { geometry.delete(part);part.dispose(); }
  }
  return faces;
}

export function createMere(scene,palette,light) {
  const root=new T.Group();
  root.name=district;
  const stats=scene.userData.terrain;
  const geometry=new Set(),materials=new Set(),batches=[];
  let river,wheel,trim,dead=false,requested=false,serverOffset;
  const stamp=new T.Object3D(),tint=new T.Color();
  function install({scene:model}) {
    model.traverse(o=>{
      if(o.isMesh){geometry.add(o.geometry);materials.add(o.material);}
    });
    if(dead) {release();return;}
    for(const m of materials) finish(m,palette,light);
    trim=joinery();
    materials.add(trim);
    light.bind(trim,.33);
    const lots=[...parts,...furnishings()];
    for(const node of model.children) {
      const key=node.name.slice(4).split('_')[0],fine=node.name.endsWith('_fine');
      const rows=lots.filter(p=>p.model===key);
      if(!rows.length) continue;
      if(key==='wheel'){
        wheel=node;
        const [p]=rows;
        wheel.position.set(p.x,p.y,p.z);
        wheel.traverse(o=>{if(o.isMesh) o.castShadow=o.receiveShadow=true;});
        continue;
      }
      const group=new T.Group();
      group.name=node.name;
      const meshes=[];
      for(const o of primitives(node,trim,geometry)){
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
          if(o.material===trim && ['croft','guilder','baker'].includes(key))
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
      batches.push({group,meshes,rows,fine,small,baseRadius,detailRadius,shadowRadius});
      root.add(group);
    }
    if(wheel) root.add(wheel);
    river=cascade();
    root.add(river.group);
    stats.mere='ready';
  }
  function release(){
    for(const m of materials) {light.unbind(m);m.dispose();}
    for(const g of geometry) g.dispose();
    for(const b of batches) for(const mesh of b.meshes) mesh.dispose();
    river?.dispose();
    root.removeFromParent();
    root.clear();
    materials.clear();
    geometry.clear();
    batches.length=0;
    trim=river=wheel=null;
    requested=false;
    stats.mere='unloaded';
  }
  return {
    sync(epoch) {
      if(Number.isFinite(epoch)) serverOffset=epoch-performance.now();
    },
    update(p,ox,oz,t,night,low){
      const distance=Math.hypot(p.x-140,p.z-bridge.z);
      if(distance>1150){
        root.removeFromParent();
        if(distance>1480 && river) release();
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
      for(const {rows,group,meshes,fine,small,baseRadius,detailRadius,shadowRadius} of batches){
        let d=Infinity;
        for(const r of rows) d=Math.min(d,Math.hypot(p.x-r.x,p.z-r.z,p.y-r.y));
        const limit=fine?detailRadius:baseRadius;
        group.visible=d<(low?limit*.72:limit);
        for(const mesh of meshes){
          mesh.castShadow=!low && !fine && d<shadowRadius;
          mesh.receiveShadow=!low && d<(fine?detailRadius*.9:shadowRadius*1.18);
        }
      }
      trim.emissiveIntensity=.028+night*2.65;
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
