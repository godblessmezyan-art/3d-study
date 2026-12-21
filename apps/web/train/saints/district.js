import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {finish,joinery,primitives} from '../district-materials.js';
import {landmarks,meadow,piers,wheat,windmills,markers} from './plan.js';
import {canopyMaterial} from '../wildlife/canopy.js';
import {hash} from '../land.js';
import {identify} from '../valley/plan.js';

// Blender uses Z up. Both rotating components were exported at their journals.
const models=landmarks.map(p=>({...p,scale:1,angle:0}));
const mills=windmills.map(([u,v,scale,angle],i)=>({
  x:meadow.x+u,y:meadow.y,z:meadow.z+v,scale,angle,
  id:identify('mill','meadow'+i,meadow.x+u,meadow.z+v),
}));
function placements(key) {
  if(key==='waystone') return markers;
  if(key==='viaduct') return piers;
  if(key==='mill' || key==='vanes') return mills;
  return models.filter(p=>p.key===(key==='sphere'?'orrery':key));
}
const tint={Ashlar:[1.44,1.32,1.12],Limestone:[2.13,2.08,1.94],Slate:[.1,1.36,2.08]};
const palette=[0xf6b040,0xedcc58,0xb9ae49,0xe79530];

// Sample the sculpted crown itself. A shared cutout atlas breaks the silhouette
// into leaf sprays without duplicating the Blender branch hierarchy.
function leafSprays(node,material) {
  const anchors=[];
  node.traverse(o=>{
    if(o.isMesh && ['Dawn','Honey','Amber'].includes(o.material.name))
      anchors.push(o.geometry.attributes.position);
  });
  const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;
  for(let i=0;i<4;i++) uv.setXY(i,(.018+uv.getX(i)*.964)/3,(1.018+uv.getY(i)*.964)/2);
  g.setAttribute('color',new T.Float32BufferAttribute([1.22,1.22,1.22,1.22,1.22,1.22,.8,.8,.8,.8,.8,.8],3));
  const mesh=new T.InstancedMesh(g,material,7600);
  const stamp=new T.Object3D(),color=new T.Color(),tree=models.find(p=>p.key==='tree');
  for(let i=0;i<mesh.count;i++) {
    const attr=anchors[i%anchors.length];
    stamp.position.fromBufferAttribute(attr,Math.floor(hash(i,17,41)*attr.count));
    stamp.position.x+=tree.x;
    stamp.position.y+=tree.y;
    stamp.position.z+=tree.z;
    stamp.rotation.set(-.24-1.13*hash(i,3,24),i*2.4,.6*hash(i,5,42),'YXZ');
    stamp.scale.setScalar(2.84+2.56*hash(i,6,45));
    stamp.updateMatrix();
    mesh.setMatrixAt(i,stamp.matrix);
    mesh.setColorAt(i,color.setRGB(2.18,.62+.44*hash(i,7,10),.052));
  }
  return mesh;
}

export function createSaints(scene,cities,light,compile) {
  const stats=scene.userData.terrain;
  const root=new T.Group(),stamp=new T.Object3D(),spin=new T.Matrix4();
  const geometry=new Set(),materials=new Set(),batches=[];
  let trim,leaves,dead=false;
  stats.saints='unloaded';
  function pose(batch,time) {
    const {key,rows,group}=batch;
    rows.forEach(({x,y,z,angle,scale},i)=>{
      const sails=key==='vanes',axle=sails?scale*5.65:0;
      stamp.position.set(x+axle*Math.sin(angle),
        y+scale*(sails?15.8:key==='sphere'?22.4:0),z+axle*Math.cos(angle));
      stamp.rotation.set(0,angle,0);
      stamp.scale.setScalar(scale);
      stamp.updateMatrix();
      if(sails) stamp.matrix.multiply(spin.makeRotationZ(-time*(.32+i*.038)+i*.9));
      if(key==='sphere') stamp.matrix.multiply(spin.makeRotationY(time*.087));
      for(const mesh of group.children) mesh.setMatrixAt(i,stamp.matrix);
    });
    for(const mesh of group.children) {
      mesh.instanceMatrix.needsUpdate=true;
      if(batch.moving) mesh.computeBoundingSphere();
    }
  }
  function install({scene:kit}) {
    kit.traverse(o=>{
      if(o.isMesh){geometry.add(o.geometry);materials.add(o.material);}
    });
    if(dead) {release();return;}
    for(const m of materials) {
      finish(m,cities.masonry,light,tint);
      if(m.name==='Limestone') {
        m.onBeforeCompile=sh=>{
          sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec3 base=diffuseColor.rgb;
            float lime=dot(base,vec3(.25,.55,.2));
            diffuseColor.rgb=vec3(1.,.95,.81)*(.28+lime*1.34)+base*.38;
          `);
        };
      }
    }
    trim=joinery();
    light.bind(trim,.56);
    materials.add(trim);
    leaves=canopyMaterial();
    const foliage=leafSprays(kit.getObjectByName('GEO-tree'),leaves.material);
    // Mottle the underlying crown with the same leaf texture used by the sprays.
    const woodwork=trim.onBeforeCompile;
    trim.onBeforeCompile=sh=>{
      woodwork(sh);
      sh.uniforms.sprigs={value:leaves.material.map};
      sh.fragmentShader='uniform sampler2D sprigs;\n'+sh.fragmentShader.replace(
        '#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if (finish.y < .1 && finish.z < .01 && finish.w < .1 &&
            grain.y > 12. && vColor.r > .52 && vColor.b < .17) {
          vec2 coord=fract((grain.xz + grain.y * vec2(.64,.46)) * .29);
          vec4 spray=texture2D(sprigs,(vec2(.02,1.02)+coord*.96)/vec2(3.,2.));
          diffuseColor.rgb*=.47+.66*spray.r+.49*spray.a;
        }`);
    };
    trim.customProgramCacheKey=()=>'saints:woodwork';
    geometry.add(foliage.geometry);
    const crown=new T.Group();
    crown.add(foliage);
    root.add(crown);
    batches.push({key:'foliage',group:crown,rows:placements('tree')});
    for(const node of kit.children) {
      const [key,layer]=node.name.slice(4).split('_');
      const fine=layer==='fine',moving=key==='sphere'||key==='vanes';
      const rows=placements(key),group=new T.Group();
      group.name=node.name;
      if(!rows.length) throw Error('Unplaced landmark '+node.name);
      for(const part of primitives(node,trim,geometry)) {
        const mesh=new T.InstancedMesh(part.geometry,part.material,rows.length);
        if(fine) mesh.layers.set(1);
        if(moving) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.userData.ids=rows.map(p=>p.id);
        group.add(mesh);
      }
      const batch={key,rows,group,moving,fine};
      pose(batch,0);
      batches.push(batch);
      root.add(group);
    }
    const fields=new T.InstancedMesh(cities.shapes.grain,cities.masonry.grain,wheat.length);
    wheat.forEach(({x,y,z,w,d},i)=>{
      stamp.position.set(x,y+.07,z);
      stamp.rotation.set(0,0,0);
      stamp.scale.set(w,1.08,d);
      stamp.updateMatrix();
      fields.setMatrixAt(i,stamp.matrix);
      fields.setColorAt(i,new T.Color(palette[i%palette.length]));
    });
    fields.userData.ids=wheat.map(p=>p.id);
    const group=new T.Group();
    group.add(fields);
    batches.push({key:'wheat',rows:[meadow],group});
    root.add(group);
    compile?.(root);
    stats.saints='ready';
  }
  function release() {
    for(const m of materials){light.unbind(m);m.dispose();}
    for(const g of geometry) g.dispose();
    root.traverse(mesh=>{if(mesh.isInstancedMesh) mesh.dispose();});
    root.removeFromParent();
    root.clear();
    geometry.clear();
    materials.clear();
    batches.length=0;
    leaves?.dispose();
    leaves=null;
    trim=null;
    stats.saints='unloaded';
  }
  return {
    update(p,ox,oz,time,night,low) {
      let nearest=Infinity;
      for(const s of landmarks) nearest=Math.min(nearest,Math.hypot(p.x-s.x,p.z-s.z));
      if(nearest>1120) {
        root.removeFromParent();
        if(nearest>1480 && trim) release();
        return 0;
      }
      if(stats.saints==='unloaded' && nearest<1020) {
        stats.saints='loading';
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
          .loadAsync(new URL('./saintlight.glb',import.meta.url).href)
          .then(install).catch(e=>{
            if(dead) return;
            release();
            stats.saints='failed';
            console.error('圣辉地标资产加载失败',e);
          });
      }
      if(!trim) return 0;
      if(!root.parent) scene.add(root);
      root.position.set(-ox,0,-oz);
      leaves.update(time,ox,oz);
      trim.emissiveIntensity=.22+night*3.65;
      for(const b of batches) {
        let d=Infinity;
        for(const row of b.rows) d=Math.min(d,Math.hypot(p.x-row.x,p.z-row.z,p.y-row.y));
        const limit=b.fine?(b.key==='tree'?126:162):
          ({tree:798,foliage:342,waystone:240}[b.key]??945);
        b.group.visible=d<limit*(low?.75:1);
        if(!b.group.visible) continue;
        if(b.moving) pose(b,time);
        for(const mesh of b.group.children) {
          mesh.castShadow=!low && !b.fine && b.key!=='foliage' && d<186;
          mesh.receiveShadow=!low && d<240;
        }
      }
      return 1-T.MathUtils.smoothstep(nearest,300,580);
    },
    dispose(){dead=true; release();},
  };
}
