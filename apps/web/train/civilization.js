import * as T from 'three';
import { compactKit, kit, paints, skyline } from './heritage/atelier.js';
import {layoutCity,cityBlocked} from './city-plan.js';
import {riseAt} from './heritage/hill.js';
import { landmarkGeometry, rod, harbour } from './landmarks.js';
import {nearby} from './atlas.js';
import {createBell} from './bell/view.js';
import {createHighCity,replaceFront} from './heritage/highcity/view.js';

const TAU=Math.PI*2;
// At 640 x 360 across the lake these details are narrower than a pixel.
// Preserve silhouettes, the stained glass and major gold ornaments.
const dryDetails=new Set(['cordon','produce','grain','promenade','shade','post','reveal','board','cask']);
const frontage=new Set(['casement','balcony','flowerBox']);
export function createCivilization(scene,daylight){
  let imported=false;
  const stone=new T.MeshStandardMaterial({roughness:.73});
  // Metric masonry coordinates keep the joint spacing uniform on scaled
  // instances, including tapered towers. Derivatives suppress distant moiré.
  stone.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 masonry; varying float patina;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      masonry=(instanceMatrix*vec4(position,1.)).xyz;
      patina=.75+.25*smoothstep(-.5,.24,position.y);`);
    shader.fragmentShader='varying vec3 masonry; varying float patina;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 lattice=vec2(masonry.x*.73+masonry.z*.67,masonry.y*1.61);
      float axis=length(fwidth(lattice));
      lattice.x+=.49*floor(lattice.y);
      vec2 joint=abs(fract(lattice)-.5);
      float mortar=1.-.27*smoothstep(.445,.49,max(joint.x,joint.y));
      vec2 blockID=fract(floor(lattice)*vec2(.1103,.1576));
      float fleck=fract(dot(blockID,blockID.yx+.311)*551.5);
      float facing=.77+.23*abs(sin(masonry.x*.073+masonry.z*.131));
      diffuseColor.rgb*=patina*facing*mix(mortar*(.76+.36*fleck),1.,smoothstep(.65,2.,axis));`);
  };
  const fabric=new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide});
  const relic=new T.MeshStandardMaterial({roughness:.65,metalness:.09});
  const jewel=new T.MeshStandardMaterial({roughness:.27,metalness:.4,emissive:0x2f1d4a});
  const lanterns=new T.MeshStandardMaterial({roughness:.32,color:0xffedc2,emissive:0xffb95f});
  const lights=new T.MeshBasicMaterial({color:0xffffff});
  const trim=new T.MeshStandardMaterial({metalness:.26,roughness:.35});
  daylight?.bind(trim,.28);
  // Radial grounding under the buildings, independent of sun and time of day.
  const occlusion=new T.ShaderMaterial({
    uniforms:{sunward:{value:scene.userData.sunDirection || new T.Vector3(0,1,0)}},
    vertexShader:`uniform vec3 sunward;varying vec2 v;varying float fade;void main(){
      v=uv*2.-1.;
      vec4 p=instanceMatrix*vec4(position,1.);
      float reach=min(11.,length(instanceMatrix[0].xyz))*(.26+.74*max(0.,1.-sunward.y));
      p.xz-=sunward.xz*reach*(.55-.4*dot(position.xz,sunward.xz));
      vec4 eye=modelViewMatrix*p;
      fade=1.-smoothstep(115.,510.,-eye.z);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying vec2 v;varying float fade;void main(){
      gl_FragColor=vec4(.09,.058,.044,.49*fade*(1.-smoothstep(.31,1.,length(v))));
    }`,
    transparent:true,depthWrite:false,
  });
  const crown=new T.IcosahedronGeometry(1,4);
  const coords=crown.attributes.position;
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i), y=coords.getY(i), z=coords.getZ(i);
    const f=1+.16*Math.sin(5*x+4*z)*Math.cos(7*y)+.13*Math.sin(11*z+7*y)
      +.075*Math.cos(22*x+21*z-4*y)+.053*Math.sin(54*x-23*y+11*z);
    coords.setXYZ(i,x*f,y*f*.76,z*f);
  }
  crown.computeVertexNormals();
  const leaves=new T.MeshLambertMaterial();
  leaves.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 canopy;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncanopy=position;');
    shader.fragmentShader='varying vec3 canopy;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float lit=.62+.38*smoothstep(-.65,.53,canopy.y);
      vec3 f=fract(floor(canopy*32.)*vec3(.177,.367,.853));
      diffuseColor.rgb*=lit*(.85+.48*fract(1204.1*dot(f,f.zxy+.73)));`);
  };
  const heritage=paints(scene.userData.atmosphere?.storm), distant=skyline(), compact=compactKit();
  const mountain=createHighCity(scene,daylight,heritage.materials.limestone.map);
  daylight?.bind(heritage.materials.lancet,.53);
  daylight?.bind(heritage.materials.choir,.53);
  daylight?.bind(heritage.materials.render,.13);
  daylight?.bind(heritage.materials.promenade,.12);
  daylight?.bind(heritage.materials.clay,.09);
  const shapes={
    ...kit(),
    ...landmarkGeometry(),
    crown,
    lantern:new T.LatheGeometry([[.18,-.49],[.39,-.34],[.46,.24],[.32,.46],[.12,.5]].map(p=>new T.Vector2(...p)),10),
    post:new T.LatheGeometry([[.64,0],[.65,.08],[.46,.12],[.44,.19],[.22,.24],[.14,.86],[.24,.9],[.22,.96],[.52,.999]].map(p=>new T.Vector2(...p)),12),
    shade:new T.PlaneGeometry(2,2).rotateX(-Math.PI*.5),
    wall:new T.BoxGeometry(), tower:new T.CylinderGeometry(.98,1,1,16),
    roof:new T.LatheGeometry([[1,0],[1.05,.04],[.96,.08],[.72,.19],[.35,.53],[.02,1]].map(p=>new T.Vector2(...p)),16),
    dome:new T.LatheGeometry([[1,0],[1.1,.14],[1.14,.28],[1.08,.44],[.9,.62],[.54,.78],[.24,.9],[.02,1]].map(p=>new T.Vector2(...p)),18),
    gold:new T.CylinderGeometry(1,1,1,16), lamp:new T.BoxGeometry(), ball:new T.SphereGeometry(1,10,8),
    ring:new T.TorusGeometry(1,.033,6,48), spike:new T.ConeGeometry(1,1,8),
    gable:new T.CylinderGeometry(.009,.83,1,4,1,false,Math.PI*.25)
  };
  const flowers=createBell(scene,shapes,heritage.materials);
  function city(s,far){
    const group=new T.Group(), batches={}, details=[], adaptive=[],hands=[];
    const o=new T.Object3D(),c=new T.Color();
    function part(name,color,x,y,z,w,h,d,angle=0,tilt=0,lean=0){
      const detail=frontage.has(name);
      const trim=!far && s.id==='0,0' && Math.hypot(x,z)>150 &&
        (name==='rib' || name==='board' || name==='cask' || name==='produce' ||
          name==='pennant' || name==='linen' || name==='awning' && h<1 || name==='limestone' && Math.max(w,h,d)<3.5);
      const cell=detail?55:name==='cordon'?96:trim?96:0;
      // Isolate thin mullions, brackets and battens. Keep the wide ledges
      // casting shadows, but avoid sub-texel slivers in the sun and lake.
      const slender=s.id==='0,0' && !far && name==='rib' &&
        ((w<.36 && d<.36) || (h<.36 && (w<.36 || d<.36)));
      const bin=cell?name+':'+Math.floor(x/cell)+':'+Math.floor(z/cell):slender?'rib:trim':name;
      const poses=batches[bin]??=[];
      o.position.set(x,y,z);o.rotation.set(tilt,angle,lean,'YXZ');
      o.scale.set(w,h,d);o.updateMatrix();
      poses.push([o.matrix.clone(),c.setHex(color).clone()]);
    }
    const shade=(x,z,w,d,a)=>{
      if(far) return;
      const plaza=s.id==='0,0' && Math.hypot(x,z)<134;
      // A horizontal blob would cut through the slope and hover over the
      // downhill street. Use the shadow map and contact pass there.
      if(plaza && Math.hypot(x,z)+Math.max(w,d)*2>61) return;
      const lift=plaza?riseAt(x,z)+.095:0;
      part('shade',0xffffff,x,lift+.062,z,w*1.98,1,d*1.98,a);
    };
    const substitute=imported && s.id==='0,0'?replaceFront:null;
    const grid=layoutCity(s,far,part,{shade,rod,harbour,substitute});
    const materials={...heritage.materials,hourHand:trim,minuteHand:trim,needle:trim,post:trim,lantern:lanterns,crown:leaves,shade:occlusion,lamp:lights,gold:trim,ring:trim,arch:trim,
        sleeve:relic,hood:relic,robe:relic,gem:jewel,sail:fabric,deck:fabric,keel:fabric,rope:fabric};
    for(const [bin,poses] of Object.entries(batches)){
      const [key,i,j]=bin.split(':');
      let geometry=shapes[key];
      if(s.kind===0) {
        if(far) geometry=distant[key]||geometry;
        else if(key==='arch') geometry=shapes.localArch;
      }
      const mesh=new T.InstancedMesh(geometry,materials[key]||stone,poses.length);
      if(s.id==='0,0' && dryDetails.has(key)) mesh.layers.set(1);
      mesh.name=bin;
      poses.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.castShadow=mesh.receiveShadow=!far && key!=='lamp'&&key!=='shade';
      if(['rotor','street','court','square','fruit','grain','promenade','produce'].includes(key)) mesh.castShadow=false;
      if(key==='hourHand' || key==='minuteHand'){
        hands.push({mesh,poses,period:key==='hourHand'?12:1});
      } else if(bin==='rib:trim' || bin==='pennant'){
        mesh.castShadow=false;
        mesh.layers.set(1);
        if(key==='pennant') details.push({mesh,key,x:91,z:0});
      } else if(j!==undefined && key!=='cordon' && !frontage.has(key)) {
        mesh.castShadow=false;
        mesh.layers.set(1);
        details.push({mesh,key,x:(Number(i)+.5)*96,z:(Number(j)+.5)*96,outer:true});
      } else if(frontage.has(key)) {
        mesh.castShadow=false;
        mesh.layers.set(1);
        details.push({mesh,key,x:(Number(i)+.5)*55,z:(Number(j)+.5)*55});
      } else if(s.id==='0,0' && compact[key]){
        // Preserve the full extent even if the first frame uses the
        // cheaper geometry. Vine clusters are culled per plot in flight.
        mesh.computeBoundingSphere();
        adaptive.push({mesh,key});
      }
      group.add(mesh);
    }
    return {s,far,group,obstacles:grid,details,adaptive,hands};
  }
  const active=new Map();
  const rotation=new T.Matrix4(),hand=new T.Matrix4();
  // Retain only the alternate LOD of the home port, and only until its
  // region unloads. Detached groups never participate in collision tests.
  let standby;
  function release(record){
    for(const child of record.group.children) child.dispose();
  }
  function remove(record){
    scene.remove(record.group);
    release(record);
    if(record.s.id==='0,0' && standby){release(standby);standby=null;}
    active.delete(record.s.id);
  }
  return {
    shapes,masonry:heritage.materials,
    capitalModel(){
      const current=active.get('0,0');
      if(!current) return;
      if(!current.far) return current.group;
      standby??=city(current.s,false);
      standby.group.position.copy(current.group.position);
      return standby.group;
    },
    update(x,z,ox,oz,time,night,low,height=0,hour=9,camera){
      flowers.update(x,z,ox,oz,time,night,low,height);
      const ready=mountain.update(x,z,ox,oz,time,night,low,height,camera);
      if(ready!==imported){
        imported=ready;
        const prior=active.get('0,0');
        if(prior)remove(prior);
      }
      heritage.update(night,time);
      lights.color.setScalar(.081+night*3.3);
      lanterns.emissiveIntensity=.24+night*2.8;
      for(const record of active.values()){
        const s=record.s;
        if(Math.hypot(s.x-x,s.z-z)>1780) remove(record);
        else record.group.position.set(s.x-ox,s.y,s.z-oz);
      }
      for(const s of nearby(x,z,1720)){
        const dist=Math.hypot(s.x-x,s.z-z);
        let item=active.get(s.id);
        const range=s.id==='0,0'?(low?382:570):(low?545:745);
        const far=dist>range+(item?.far===false?50:0);
        if(!item || item.far!==far){
          if(item && s.id==='0,0'){
            scene.remove(item.group);
            const prior=item;
            item=standby??city(s,far);
            standby=prior;
          } else {
            if(item) remove(item);
            item=city(s,far);
          }
          scene.add(item.group);
          active.set(s.id,item);
        }
        for(const {mesh,poses,period} of item.hands){
          rotation.makeRotationX(TAU*hour/period);
          poses.forEach(([pose],i)=>mesh.setMatrixAt(i,hand.multiplyMatrices(pose,rotation)));
          mesh.instanceMatrix.needsUpdate=true;
        }
        for(const detail of item.details){
          const flowers=detail.key==='flowerBox', flags=detail.key==='pennant';
          const reach=detail.outer?(low?103:154):flags?160:flowers?(low?0:71):low?58:104;
          detail.mesh.visible=Math.hypot(x-s.x-detail.x,z-s.z-detail.z,height-s.y-12)<reach;
          detail.mesh.geometry=low && compact[detail.key] ? compact[detail.key] : shapes[detail.key];
        }
        for(const {mesh,key} of item.adaptive){
          const {center,radius}=mesh.boundingSphere;
          const near=Math.hypot(x-s.x-center.x,z-s.z-center.z,height-s.y-center.y)-radius;
          const simple=key==='cordon'?near>(low?24:76):low||near>90;
          mesh.geometry=simple?compact[key]:shapes[key];
        }
        item.group.position.set(s.x-ox,s.y,s.z-oz);
      }
    },
    blocked(x,z,margin=0,overCounter=false){
      for(const {s,obstacles} of active.values()){
        if(cityBlocked(obstacles,x-s.x,z-s.z,margin,overCounter))return true;
      }
      return false;
    },
    dispose(){
      flowers.dispose();
      mountain.dispose();
      for(const record of active.values()) remove(record);
      heritage.dispose();
      for(const resource of [stone,trim,lights,lanterns,leaves,fabric,relic,jewel,occlusion,...Object.values(distant),...Object.values(compact),...Object.values(shapes)]) resource.dispose();
    }
  };
}
