import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {finish,joinery,primitives} from '../district-materials.js';
import {ground,hash,noise} from '../land.js';
import {fade} from '../survey.js';
import {cx,cz,district,parts,lake,iceDepth} from './plan.js';

const winter={Ashlar:[.75,.89,1.13],Limestone:[1.72,1.88,2.05],Slate:[.093,.63,1.26]};
function fixtures(){
  const items=[];
  function add(model,u,v,scale=1){
    const x=cx+u,z=cz+v;
    items.push({id:district+'/'+model+'/'+u+','+v,model,x,z,y:ground(x,z),angle:hash(x,z)*6.28,scale});
  }
  for(const [u,v] of [[-31,3],[-41,-1],[-56,10],[-75,6],[-68,-14],[-64,-21],
    [-111,-7],[-126,-26],[-103,-49],[-96,-68],[-114,-77],[32,-3],[45,3],[56,15],
    [57,42],[45,65],[69,84],[53,113],[42,148],[28,179]])add('lamp',u,v);
  for(const [u,v] of [[-37,-47],[-38,-43],[-39,-37],[33,-54],[34,-59],[33,-64],
    [-48,54],[-47,42],[44,42],[45,37],[30,78],[-19,-83],[12,-87]]){
    if(ground(cx+u,cz+v)>lake.y+1)add('ice',u,v,.56+hash(u,v)*.94);
  }
  return items;
}

function tarn(light){
  // Use exactly the same ordered triangles as the snow mesh. Pad the
  // partially submerged cells, letting the actual banks occlude the sheet.
  const g=new T.PlaneGeometry(152,208,76,104).rotateX(-Math.PI/2);
  const a=g.attributes.position, levels=[],colors=[],idx=[];
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),z=a.getZ(i)+8;
    const depth=iceDepth(x,z,ground(cx+x,cz+z));
    levels.push(depth);
    const cloud=noise(x,z,14,853)*.45+noise(x,z,4,653)*.22;
    const edge=fade(7,-1,depth)+.34*fade(.08,.53,cloud);
    colors.push(.034+edge*.47,.217+.46*edge+.095*cloud,.287+.48*edge+.1*cloud);
  }
  for(let i=0;i<g.index.count;i+=3){
    const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
    if(Math.max(levels[a],levels[b],levels[c])>-2)idx.push(a,b,c);
  }
  g.setIndex(idx);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.11});
  light.bind(mat,.64);
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 frostXZ;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n frostXZ = position.xz;');
    sh.fragmentShader='varying vec2 frostXZ;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=frostXZ*.105+.008*sin(frostXZ.yx*2.2)+.024*cos(frostXZ*.75);
      vec2 st=fract(p);
      float first=6., second=6.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec2 cell=vec2(float(i),float(j)), seed=floor(p)+cell;
        vec2 center=.1+.8*fract(sin(mat2(27.2,71.5,11.3,5.1)*seed)*1395.17);
        vec2 delta=cell+center-st;
        float d=dot(delta,delta);
        second=min(second,max(first,d));
        first=min(first,d);
      }
      float crack=1.-smoothstep(.001,.009+.48*fwidth(second-first),second-first);
      float frost=smoothstep(-.3,.85,sin(.73*p.x+1.24*p.y)+.41*cos(st.y*3.14));
      diffuseColor.rgb+=.23*crack*frost+.06*smoothstep(.16,.82,first);
    `);
  };
  const mesh=new T.Mesh(g,mat);
  mesh.name=district+'/icefield';
  mesh.position.set(cx,lake.y,cz+8);
  mesh.receiveShadow=true;
  return mesh;
}

// A thin column of stove smoke drifts east from the actual chimney sockets.
function hearths(){
  const sockets=[];
  for(const p of parts.filter(p=>p.model==='refuge')){
    const c=Math.cos(p.angle),s=Math.sin(p.angle),r=p.scale;
    sockets.push(new T.Vector3(p.x-r*(3.72*c+.85*s),p.y+14.8*r,p.z+r*(3.72*s-.85*c)));
  }
  const geometry=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(new Float32Array(3*12*sockets.length),3);
  geometry.setAttribute('position',pos);
  const mat=new T.PointsMaterial({color:0xc2c8ce,size:3,transparent:true,opacity:.23,depthWrite:false});
  mat.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a*=1.-smoothstep(.02,.49,length(gl_PointCoord-.5));
      #include <opaque_fragment>
    `);
  };
  const mesh=new T.Points(geometry,mat);
  mesh.layers.set(1);
  mesh.frustumCulled=false;
  function update(t){
    sockets.forEach((p,i)=>{
      for(let k=0;k<12;k++){
        const u=(t*.24+k/12)%1;
        pos.setXYZ(i*12+k,p.x+u*u*5,p.y+u*7,p.z+.45*u*Math.sin(6*u+t));
      }
    });
    pos.needsUpdate=true;
  }
  return {mesh,update};
}

export function createFrost(scene,palette,light){
  const root=new T.Group(),stats=scene.userData.terrain;
  root.name=district;
  const geometry=new Set(),materials=new Set(),batches=[];
  let dead=false,requested=false,trim,ice,smoke,epoch;
  stats.frost='unloaded';
  function install({scene:model}){
    model.traverse(o=>{
      if(o.isMesh){geometry.add(o.geometry);materials.add(o.material);}
    });
    if(dead){release();return;}
    for(const m of materials){
      finish(m,palette,light,winter);
      if(m.name==='Ice'){
        m.metalness=.18;
        m.roughness=.19;
      }
    }
    trim=joinery();
    materials.add(trim);
    light.bind(trim,.29);
    const lots=[...parts,...fixtures()],stamp=new T.Object3D(),tint=new T.Color();
    for(const node of model.children){
      const fine=node.name.endsWith('_fine'),key=node.name.slice(4).replace(/_fine$/,'');
      const rows=lots.filter(p=>p.model===key);
      if(!rows.length)continue;
      const group=new T.Group();
      group.name=node.name;
      for(const o of primitives(node,trim,geometry)){
        const mesh=new T.InstancedMesh(o.geometry,o.material,rows.length);
        mesh.userData.ids=rows.map(p=>p.id);
        if(fine)mesh.layers.set(1);
        rows.forEach((p,i)=>{
          stamp.position.set(p.x,p.y,p.z);
          stamp.rotation.set(0,p.angle,0);
          stamp.scale.setScalar(p.scale);
          stamp.updateMatrix();
          mesh.setMatrixAt(i,stamp.matrix);
          tint.setRGB(1,1,1);
          if(p.finish && o.material.name==='Slate')tint.setRGB(.72,1.25,1.12);
          if(key==='refuge' && o.material===trim && p.finish)tint.setRGB(.92,.71,.59);
          mesh.setColorAt(i,tint);
        });
        group.add(mesh);
      }
      const limit=fine?(key==='span'?140:105):key==='lamp'||key==='ice'?220:key==='refuge'||key==='shed'?395:650;
      batches.push({group,rows,fine,limit});
      root.add(group);
    }
    ice=tarn(light);
    smoke=hearths();
    for(const mesh of [ice,smoke.mesh]){
      geometry.add(mesh.geometry);
      materials.add(mesh.material);
      root.add(mesh);
    }
    stats.frost='ready';
  }
  function release(){
    for(const {group} of batches)for(const m of group.children)m.dispose();
    for(const g of geometry)g.dispose();
    for(const m of materials){light.unbind(m);m.dispose();}
    root.removeFromParent();
    root.clear();
    geometry.clear();
    materials.clear();
    batches.length=0;
    ice=trim=smoke=null;
    requested=false;
    stats.frost='unloaded';
  }
  return {
    lightAt:p=>fade(450,215,Math.hypot(p.x-cx,p.z-cz)),
    sync(t){if(Number.isFinite(t))epoch=t-performance.now();},
    update(p,ox,oz,time,night,low){
      const d=Math.hypot(p.x-cx,p.z-cz);
      if(d>830){
        root.removeFromParent();
        if(d>1250 && (ice || stats.frost==='failed'))release();
        return;
      }
      if(!requested){
        requested=true;
        stats.frost='loading';
        // The production train receiver accepts JS chunks. Keep the source
        // as a real GLB and fetch its inline URL only upon entering the pass.
        import('./frostcrown.glb?url&inline')
          .then(({default:url})=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url))
          .then(install).catch(e=>{
            if(!dead){release();requested=true;stats.frost='failed';console.error('霜冠峡谷资产加载失败',e);}
          });
      }
      if(!ice)return;
      if(!root.parent)scene.add(root);
      root.position.set(-ox,0,-oz);
      for(const {group,rows,fine,limit} of batches){
        let nearest=Infinity;
        for(const r of rows)nearest=Math.min(nearest,Math.hypot(p.x-r.x,p.y-r.y,p.z-r.z));
        group.visible=nearest<limit*(low?.76:1);
        for(const m of group.children){
          m.castShadow=!low && !fine && nearest<190;
          m.receiveShadow=!low && nearest<215;
        }
      }
      trim.emissiveIntensity=.046+night*1.7;
      smoke.mesh.visible=!low && d<270;
      if(smoke.mesh.visible)smoke.update(epoch===undefined?time:(performance.now()+epoch)*.001);
    },
    dispose(){dead=true;release();}
  };
}
