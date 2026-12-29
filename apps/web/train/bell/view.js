import * as T from 'three';
import {streamModels} from '../heritage/highcity/stream.js';
import {bell,start,lane,grade,bridgeAt} from './grade.js';
import {plots} from './plan.js';
import {footprints} from './footprints.js';
import {dressMarket} from './market.js';
import {ground} from '../land.js';

function paving(root,own){
  const loader=new T.TextureLoader();
  function map(url){
    const t=own(loader.load(url.href));
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=8;
    return t;
  }
  const diffuse=map(new URL('./cobble-diff.jpg',import.meta.url));
  diffuse.colorSpace=T.SRGBColorSpace;
  const material=own(new T.MeshStandardMaterial({map:diffuse,
    normalMap:map(new URL('./cobble-nor_gl.jpg',import.meta.url)),
    roughnessMap:map(new URL('./cobble-rough.jpg',import.meta.url)),
    roughness:.92,side:T.DoubleSide}));
  material.normalScale.setScalar(.95);
  material.color.setRGB(.95,1.005,.946);
  const pos=[],uv=[],index=[];
  function strip(first,last,step,width,center){
    let prev;
    for(let s=first;s<=last;s+=step){
      const n=pos.length/3,w=width(s);
      for(let i=-8;i<=8;i++){
        const z=center(s)+w*i/8,x=start-s;
        const y=bridgeAt(s,z)?28.08:ground(bell.x+x,bell.z+z)-bell.y+.078;
        // Slightly wandering courses keep the long joints from converging
        // into ruler-straight stripes down the entire length of the street.
        pos.push(x,y,z);uv.push((-s+.09*Math.sin(z*1.15+s*.63))/3.78,
          (z+.066*Math.sin(s*1.08+z*.7)+.082*Math.cos(s*.36))/3.78);
        if(prev!==undefined && i>-8){
          const j=n+i+8,k=prev+i+8;
          index.push(k-1,j-1,k,k,j-1,j);
        }
      }
      prev=n;
    }
  }
  strip(-55,316,1,s=>s<240?6.3:s<270?5:3.45,lane);
  strip(480,493,1,s=>s<488?3.4:3.4+(s-488)*.58,()=>69);
  strip(493,506,1,()=>28,()=>64);
  strip(488,493,.5,()=>34,()=>21);
  const g=own(new T.BufferGeometry());
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  const path=new T.Mesh(g,material);
  path.receiveShadow=true;
  root.add(path);
}

// Preserve pigments and baked detail on the houses. Tint the upper slopes
// to fired clay and desaturate only the summit masonry, including its slate.
function finish(material,model,maps){
  material.metalness=.025;
  material.roughness=.8;
  if(material.map)material.map.anisotropy=6;
  else material.side=T.DoubleSide;
  const home=['gables','tudor','croft','tavern','guild','cottage'].includes(model);
  const blocks=!material.map;
  const tower=model==='tower';
  material.customProgramCacheKey=()=>'bell-'+Number(home)+Number(blocks)+Number(tower);
  material.onBeforeCompile=shader=>{
    shader.uniforms.tiles={value:home?maps.clay.map:maps.limestone.map};
    const vary='varying vec3 site; varying vec3 course;\n';
    shader.vertexShader=vary+'\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      course=vec3(position.y,normal.y,instanceColor.b);
      site=(instanceMatrix*vec4(position,1.)).xyz;`);
    shader.fragmentShader=vary+'uniform sampler2D tiles;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 facing=abs(course.y)>.69?site.xz:vec2(site.z+site.x,site.y);
      ${blocks?`diffuseColor.rgb*=clamp(texture2D(tiles,facing/5.).rgb*2.46,.22,1.16);`:''}
      vec3 pigment=diffuseColor.rgb;
      float luma=dot(pigment,vec3(.299,.587,.114));
      if(course.z>1.01){
        float stone=pow(luma,.79);
        vec3 mortar=clamp(texture2D(tiles,facing/4.8).rgb*3.55,.32,1.36);
        diffuseColor.rgb=mix(pigment,vec3(.98,.99,.947)*stone,.94)*1.12;
        diffuseColor.rgb*=mix(vec3(1.),mortar,.36);
        diffuseColor.rgb*=.76+.24*smoothstep(.0,.38,course.x);
      }else{
        diffuseColor.rgb*=1.065;
        ${home?`float roof=smoothstep(.46,.64,course.x)*smoothstep(.21,.47,course.y);
        vec2 uvTile=vec2(site.x+site.z,site.y*1.29);
        vec3 tile=texture2D(tiles,uvTile/4.6).rgb;
        float tone=clamp(dot(tile,vec3(1.66,2.9,1.31)),.26,1.34);
        vec3 clay=vec3(1.19,.391,.173)*(.161+1.32*luma)*tone;
        diffuseColor.rgb=mix(diffuseColor.rgb,clay,roof*.91);
        diffuseColor.rgb*=.69+.31*smoothstep(0.,.24,course.x);`:''}
      }
      ${tower?`// The original conical roof begins at the cornice in every LOD.
      vec3 slate=course.z>1.01?vec3(.65,.73,.76):vec3(.68,.191,.066);
      float value=clamp(.43+1.68*luma,.38,1.04);
      diffuseColor.rgb=mix(diffuseColor.rgb,slate*value,.93*smoothstep(.6,.644,course.x));`:''}`);
  };
}

export function createBell(scene,shapes,materials){
  const info=scene.userData.terrain??{};
  const resources=new Set(),batches=[],state={};
  const own=r=>{resources.add(r);return r;};
  const root=new T.Group();
  let stream,animate,lastLow,lastX,lastY,lastZ,lastCount;
  info.bell='unloaded';
  function install(name,asset,rows){
    const models=[0,1,2].map(l=>asset.getObjectByName('GEO-'+name+'-'+l));
    if(models.some(m=>!m?.isMesh))throw Error('Missing level for '+name);
    const material=models[0].material;
    finish(material,name,materials);
    const instances=models.map(({geometry},level)=>{
      const mesh=own(new T.InstancedMesh(geometry,material,rows.length));
      mesh.name='bell-'+name+'-'+level;
      mesh.castShadow=mesh.receiveShadow=level===0;
      root.add(mesh);
      return mesh;
    });
    const items=rows.map(p=>{
      const matrix=new T.Matrix4().makeRotationY(p.angle).scale(new T.Vector3(p.w,p.h,p.d));
      matrix.setPosition(p.x,p.y,p.z);
      const color=p.ivory?new T.Color(1,1,1.025):new T.Color(1,1,1);
      return {...p,matrix,color};
    });
    batches.push({instances,items});
  }
  function build(){
    scene.add(root);
    const groups=new Map(['duomo','spire','gables','tudor','tavern','cart','choir'].map(key=>[key,[]]));
    for(const plot of plots){
      if(!groups.has(plot.model))groups.set(plot.model,[]);
      groups.get(plot.model).push(plot);
    }
    stream=streamModels(groups,state,install,name=>footprints[name]?new URL(`./${name}.glb`,import.meta.url):null);
    paving(root,own);
    animate=dressMarket(root,own,shapes,materials);
  }
  function dispose(){
    stream?.dispose();stream=animate=null;lastCount=-1;
    root.removeFromParent();root.clear();
    for(const r of resources)r.dispose();
    resources.clear();batches.length=0;
    info.bell='unloaded';
  }
  function update(x,z,ox,oz,time,night,low,height){
    const u=x-bell.x,v=z-bell.z,y=height-bell.y;
    if(Math.hypot(u+170,v)>(stream?2280:2030)){
      if(stream)dispose();
      return;
    }
    if(typeof window==='undefined')return;
    if(!stream)build();
    stream.pump();
    info.bell=state.highCity;
    root.position.set(bell.x-ox,bell.y,bell.z-oz);
    animate(u,y,v,time,night,low);
    if(lastLow===low&&Math.hypot(u-lastX,v-lastZ,y-lastY)<2&&lastCount===batches.length)return;
    lastLow=low;lastX=u;lastY=y;lastZ=v;lastCount=batches.length;
    for(const {items,instances} of batches){
      for(const mesh of instances)mesh.count=0;
      for(const p of items){
        const dist=Math.hypot(u-p.x,v-p.z,Math.max(0,Math.abs(y-p.y-p.h/2)-p.h/2));
        const reach=p.ivory?680:p.h>27?170:p.h<6?43:39;
        if(dist>(p.h<6?289:p.h<24?1060:2530))continue;
        const level=dist<reach*(low?.54:1)?0:dist<reach*2.5?1:2;
        const mesh=instances[level];
        mesh.setMatrixAt(mesh.count,p.matrix);
        mesh.setColorAt(mesh.count++,p.color);
      }
      for(const m of instances){
        m.visible=m.count>0;
        if(!m.visible)continue;
        m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
        m.computeBoundingSphere();
      }
    }
  }
  return {update,dispose};
}
