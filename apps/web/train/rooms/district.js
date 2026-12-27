import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {finish,joinery,primitives} from '../district-materials.js';
import {venues,inn,createEntrance} from './plan.js';

// Work in glTF metres. Only the room materials pay for the hearth and chandeliers.
// In particular, walking through a door doesn't change the world's light count.
function roomLighting(material,lamps) {
  const compile=material.onBeforeCompile;
  material.customProgramCacheKey=()=>'hearth:'+Number(material.vertexColors);
  material.onBeforeCompile=shader=>{
    compile.call(material,shader);
    shader.uniforms.hearth=lamps;
    const varying='varying vec3 housePos,houseNormal;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n housePos=position; houseNormal=normal;');
    shader.fragmentShader=varying+`
      uniform vec4 hearth;
      float bounce(vec3 lightPos) {
        vec3 ray=lightPos-housePos;
        return (.18+.82*max(0.,dot(normalize(ray),normalize(houseNormal))))/(1.+dot(ray,ray)*.58);
      }
      float contact(vec2 center,vec2 size) {
        vec2 gap=max(abs(housePos.xz-center)-size,vec2(0.));
        return 1.-.79*exp(-4.1*length(gap));
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(abs(housePos.x)<hearth.x-.04 && abs(housePos.z)<hearth.y-.04 && housePos.y<hearth.z) {
        vec2 wall=hearth.xy-abs(housePos.xz);
        float edge=min(wall.x,wall.y);
        float ao=.55+.45*smoothstep(0.,.82,min(housePos.y,hearth.z-housePos.y));
        if(housePos.y<.2) {
          ao=.26+.74*smoothstep(.25,1.26,edge);
          if(hearth.x>7.) {
            ao*=contact(vec2(4.8,-1.34),vec2(2.54,.44))*contact(vec2(0.,-4.12),vec2(1.65,.78));
            ao*=contact(vec2(-7.18,-3.21),vec2(1.,1.44))*contact(vec2(-4.26,.35),vec2(.65));
            ao*=contact(vec2(-7.39,2.76),vec2(.65))*contact(vec2(3.53,3.34),vec2(1.16,.09));
          } else {
            ao*=contact(vec2(.05,-1.51),vec2(2.03,.44))*contact(vec2(-3.61,-1.61),vec2(1.15,.09));
          }
        }
        vec3 glow=vec3(.215,.154,.12);
        if(hearth.x>7.) {
          glow+=vec3(6.9,2.29,.48)*hearth.w*bounce(vec3(0.,.94,-3.57));
          glow+=vec3(3.45,2.16,1.2)*(bounce(vec3(-4.26,2.25,.04))+bounce(vec3(4.75,2.24,.04)));
          glow+=vec3(2.2,1.38,.64)*bounce(vec3(-5.39,1.26,-3.72));
          glow+=vec3(1.32,.74,.28)*bounce(vec3(2.47,1.65,-1.34));
        } else {
          glow+=vec3(4.6,3.37,2.15)*bounce(vec3(0.,2.78,.48))+vec3(.01,.16,.27);
          glow+=vec3(1.47,.81,.31)*(bounce(vec3(-1.74,1.63,-1.51))+bounce(vec3(1.84,1.63,-1.51)));
        }
        #ifdef USE_COLOR
          // Fine cross-grain and narrow brass highlights in candlelight.
          float u=dot(housePos,vec3(3.7,24.1,16.8));
          float knot=sin(u+sin(u*.42)+cos(housePos.x*2.3+housePos.z*3.15));
          glow*=1.+.115*finish.w*knot;
          glow*=1.-.42*finish.y;
        #endif
        outgoingLight=ao*(.27*(outgoingLight-totalEmissiveRadiance)+diffuseColor.rgb*glow)+totalEmissiveRadiance;
      }
      #include <opaque_fragment>
    `);
  };
}

function fireplace() {
  const geo=new T.LatheGeometry([[.02,0],[.164,.14],[.12,.29],[.102,.4],[.075,.51],[.068,.59],[.036,.69],[.003,.83]]
    .map(([x,y])=>new T.Vector2(x,y)),8);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{tick:{value:0}},
    vertexShader:`
      uniform float tick;
      varying float height;
      void main(){
        height=position.y;
        vec4 p=instanceMatrix*vec4(position,1.);
        p.x+=.099*height*sin(12.*height-tick*6.+p.x*5.);
        p.z+=.087*height*cos(15.*height-tick*8.+p.z*7.);
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader:`
      varying float height;
      void main(){
        vec3 heat=mix(vec3(4.,1.63,.21),vec3(1.6,.071,.002),smoothstep(.06,.72,height));
        gl_FragColor=vec4(heat,1.-smoothstep(.15,.84,height));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const flames=new T.InstancedMesh(geo,material,18);
  const stamp=new T.Object3D();
  flames.frustumCulled=false;
  flames.userData.dance=t=>{
    material.uniforms.tick.value=t;
    for(let i=0;i<18;i++) {
      const j=i%9,a=t*8.5+j*5;
      stamp.position.set((j-4)*.172,.47+.048*Math.cos(j),-3.93+.09*Math.sin(j*7)+(i<9?0:.14));
      stamp.rotation.z=.24*Math.sin(a)+.059*(j-4);
      stamp.scale.setScalar(i<9?1:.64);
      stamp.scale.y*=.69+.23*Math.cos(a)+.17*Math.sin(a*1.71)+.38*Math.sin(j*.39);
      stamp.updateMatrix();
      flames.setMatrixAt(i,stamp.matrix);
    }
    flames.instanceMatrix.needsUpdate=true;
  };
  return flames;
}

export function createRooms(scene,palette,light,atWork=()=>true) {
  const stats=scene.userData.terrain,materials=new Set(),geometry=new Set();
  const lamps={value:new T.Vector4()},models=new Map();
  const hinge=new T.Group(),entrances=venues.map(createEntrance);
  let active,dead=false,flames,trim;
  stats.rooms='unloaded';
  function release() {
    for(const root of models.values())root.removeFromParent();
    for(const m of materials){light.unbind(m);m.dispose();}
    for(const g of geometry)g.dispose();
    flames?.dispose();
    materials.clear();geometry.clear();models.clear();
  }
  async function load() {
    stats.rooms='loading';
    const {scene:model}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(new URL('./hearths.glb',import.meta.url).href);
    model.traverse(o=>{
      if(o.isMesh){materials.add(o.material);geometry.add(o.geometry);}
    });
    if(dead){release();return;}
    for(const m of materials)finish(m,palette,light);
    trim=joinery();
    light.bind(trim,.36);
    materials.add(trim);
    for(const m of materials)if(m===trim || m.map)roomLighting(m,lamps);
    for(const room of venues) {
      const root=new T.Group();
      root.name=room.name;
      root.rotation.y=room.lot.angle;
      root.scale.setScalar(room.lot.scale);
      models.set(room.key,root);
    }
    for(const node of model.children) {
      const [key,layer]=node.name.slice(4).split('_');
      const group=key==='door'?hinge:models.get(key);
      for(const part of primitives(node,trim,geometry)) {
        const mesh=new T.Mesh(part.geometry,part.material);
        mesh.castShadow=layer!=='fine';
        mesh.receiveShadow=true;
        if(layer==='fine')mesh.layers.set(1);
        group.add(mesh);
      }
      await new Promise(requestAnimationFrame);
      if(dead)return;
    }
    if(!hinge.children.length || [...models.values()].some(m=>!m.children.length))throw Error('Incomplete room kit');
    flames=fireplace();
    models.get('inn').add(flames);
    geometry.add(flames.geometry);
    materials.add(flames.material);
    stats.rooms='ready';
  }
  return {
    get room(){return active?.room;},
    floor:(x,z)=>active?.floor(x,z),
    blocked:(x,z,rayY)=>active?.blocked(x,z,rayY,atWork(active.room.host.id)),
    action(p){
      const action=active?.action(p);
      if(action!=='talk'||atWork(active.room.host.id))return action;
    },
    toggle:p=>active?.toggle(p),
    setDoor(key,open){entrances.find(e=>e.room.key===key).open=open;},
    hitDoor(ray,p) {
      const action=active?.action(p);
      if((action==='openRoom' || action==='shutRoom') &&
        ray.intersectObject(hinge,true).some(hit=>hit.distance<3.5))return action;
    },
    inside:p=>active?.inside(p.x,p.z)?active.room:undefined,
    update(p,ox,oz,dt,time,night,reduced) {
      let next;
      for(const gate of entrances) {
        const {lot}=gate.room;
        const d=Math.hypot(p.x-lot.x,p.z-lot.z,p.y-lot.y);
        if(d<156 && stats.rooms==='unloaded')load().catch(e=>{
          if(dead)return;
          release();stats.rooms='failed';
          console.error('室内模型加载失败',e);
        });
        if(d<(gate===active?52:44) && stats.rooms==='ready')next=gate;
        gate.step(dt,reduced);
      }
      if(active!==next) {
        if(active)models.get(active.room.key).removeFromParent();
        active=next;
        scene.userData.openRoom=active?.room.lot.id;
        if(active) {
          const root=models.get(active.room.key);
          scene.add(root);
          root.add(hinge);
          hinge.position.set(-1,0,active.room.depth);
        }
      }
      if(!active)return;
      const {room}=active,{lot}=room,t=reduced?0:time;
      models.get(room.key).position.set(lot.x-ox,lot.y,lot.z-oz);
      lamps.value.set(room.width,room.depth,room===inn?3.1:4.19,1+.067*Math.sin(8*t)+.045*Math.sin(13*t));
      trim.emissiveIntensity=.83+night*.86;
      hinge.rotation.y=active.angle;
      if(room===inn)flames.userData.dance(t);
    },
    dispose(){dead=true;release();}
  };
}
