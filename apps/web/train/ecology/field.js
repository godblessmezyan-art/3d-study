import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {surface} from '../airspace.js';
import {WATER} from '../land.js';
import {sunfalcon} from '../wildlife/falcon.js';
import {range} from './frontier.js';
import {swimmer} from './dawn.js';
import relics from './models/relics.glb?url';
import fauna from './models/fauna.glb?url';

const small=new Set(['chicken','rabbit','squirrel','boar','hedgehog','bear','turtle','otter','goat']);
const fishColor={carp:0xffda92,trout:0x98d2be,bass:0xb4bd74,silver:0xc8edff,moonfish:0x96faff};
const pi=Math.PI,tau=2*pi,stone=0x948a77,edge=0xcaba94,gold=0xdca24b,oak=0x674435;
const scale={chicken:1.28,rabbit:1.3,squirrel:1.25,turtle:.51,hedgehog:1.5,goat:1.26};


function details(artist,make){
  function add(key,build){
    const a=artist(true);
    const block=(x,y,z,w,h,d,c,turn=0)=>a.piece(new T.BoxGeometry(w,h,d),c,x,y,z,0,0,turn);
    const post=(x,y,z,r,h,c)=>a.piece(new T.CylinderGeometry(r*.8,r,h,8),c,x,y,z);
    build(a,block,post);
    const m=a.finish();make(key,m.geometry,m.material);
  }
  for(const key of ['Headstone','Stele','Shrine','Idol'])add(key,(a,b,p)=>{
    const altar=key==='Shrine'||key==='Idol',w=altar?1.5:.83;
    for(let i=0;i<3;i++)b(0,.09+i*.15,0,w-i*.093,.17,w*.66-i*.09,i===1?stone:edge);
    if(key==='Headstone'){
      b(0,.78,0,.58,.79,.17,stone);a.oval(0,1.14,0,.29,.21,.087,stone);
      b(0,.93,.091,.072,.42,.02,edge);b(0,1,.091,.33,.06,.022,edge);return;
    }
    if(key==='Idol'){
      a.piece(new T.CylinderGeometry(.26,.52,1.26,9),stone,0,1,0);
      a.oval(0,1.69,0,.44,.37,.29,edge);
      a.oval(-.52,.46,.63,.28,.32,.26,stone);
      b(.52,1.65,0,.72,.19,.23,stone,.28);
    }else{
      b(0,1.16,0,w*.55,1.5,.32,stone);
      a.piece(new T.ConeGeometry(w*.55,.47,4),edge,0,2.11,0,0,pi/4);
      for(let i=0;i<4;i++)b(0,.77+.12*i,.17,w*(.22+i%2*.13),.03,.02,oak);
      a.piece(new T.TorusGeometry(.18,.026,5,16),gold,0,1.56,.18);
      if(altar)for(const s of [-1,1])p(s*.52,1.26,0,.125,1.79,edge);
    }
  });
  add('Sign',(a,b,p)=>{p(0,1,0,.098,2.22,oak);for(const s of [-1,1]){
    b(s*.29,1.61+s*.21,.1,1.3,.29,.09,oak,.07*s);
    b(s*.87,1.64+s*.21,.155,.16,.16,.03,gold,.79);
    b(s*.24,1.61+s*.21,.16,.45,.034,.02,edge);
  }});
  add('Bench',(a,b)=>{for(const s of [-1,1]){
    b(s*.61,.22,0,.13,.43,.48,oak);b(s*.61,.61,-.22,.085,.69,.1,oak);
    b(0,.46,.12*s,1.72,.084,.22,0x95633c);
  }b(0,.83,-.22,1.66,.2,.091,0x95633c);});
  add('Tree',(a,b,p)=>{
    p(0,1.58,0,.24,3.34,oak);
    for(let i=0;i<13;i++){
      const u=i*2.4,x=1.3*Math.sin(u),z=1.32*Math.cos(u),y=3.32+.52*Math.sin(i);
      a.curve([[0,1.6,0],[x*.64,2.35,z*.64],[x,y,z]],.079,oak);
      a.oval(x,y,z,1,.77,.96,[0xba622d,0xc28228,0x806329][i%3]);
      b(x,y-.86,z,.083,.84,.035,i%2?0x9b2026:0xf9db8b,.1*Math.cos(i));
      a.oval(x,y-1.24,z,.076,.093,.076,gold);
    }
  });
  add('Ribs',a=>{
    for(let i=0;i<6;i++){
      const w=.14+.09*Math.sin(i*.56);
      a.piece(new T.TorusGeometry(w,.017,5,9,pi),edge,0,.034,i*.103);
    }
    a.oval(0,.22,.26,.024,.045,.38,edge);
  });
  add('Nest',a=>{
    for(let i=0;i<7;i++)a.piece(new T.TorusGeometry(.23,.032,4,11),i%2?oak:0xaf8352,0,.046+i*.018,0,1.51+i*.023,i,0);
    for(const s of [-1,0,1])a.oval(.081*s,.12,.03*s*s,.044,.062,.045,0xacc1b8);
  });
  add('Den',a=>{
    for(let i=0;i<9;i++){
      const q=i*pi/8;
      a.oval(1.13*Math.cos(q),.92*Math.sin(q),0,.54,.5,.96,i%2?0x635444:stone);
    }
    a.oval(0,.32,-.18,1,.72,.33,0x201818);
  });
  add('Tracks',a=>{
    a.oval(0,.016,0,.083,.015,.067,0x443128);
    for(let i=-1;i<=1;i++)a.oval(i*.058,.018,.078,.027,.012,.043,0x483721);
  });
  add('Cargo',a=>{for(let i=0;i<16;i++)a.oval(.45*Math.sin(i),.08+.11*(i%2),.39*Math.cos(i*2),.092,.111,.094,i%3?gold:0x9d2e1b);});
  add('Bird',a=>{
    a.oval(0,0,.02,.09,.081,.24,0xffffff);
    a.oval(0,.072,.19,.069,.079,.095,0xffffff);
    a.oval(0,.063,.276,.034,.022,.064,0xd99232);
    for(const s of [-1,1]){
      a.oval(.047*s,.093,.237,.017,.017,.017,0x180e11);
      for(let i=0;i<6;i++)a.oval(s*(.22+i*.049),.024,.078-.038*i,.19-i*.013,.02,.058,0xfbfafa,0,s*(.24-i*.14));
      a.oval(s*.045,-.01,-.22,.066,.018,.18,0xe1d8cf,0,s*.22);
    }
  });
  add('Butterfly',a=>{
    for(const s of [-1,1]){
      a.oval(s*.066,0,.024,.063,.008,.051,0xffce5e,0,-.51*s);
      a.oval(s*.054,0,-.031,.042,.008,.033,0xf58332);
      a.oval(s*.087,.006,.026,.012,.003,.012,0x47251e);
    }
  });
}

function animated(mesh,kind,clock){
  const g=mesh.geometry,m=mesh.material;
  const pose=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*3),3);
  g.setAttribute('gesture',pose);
  g.computeBoundingBox();
  const h=g.boundingBox.max.y;
  m.customProgramCacheKey=()=>kind+'-'+h;
  m.onBeforeCompile=s=>{
    s.uniforms.dawnClock=clock;
    s.vertexShader='uniform float dawnClock; attribute vec3 gesture;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wave=sin(dawnClock*gesture.y+gesture.x);
      ${kind==='fish'?`
        transformed.x+=.086*sin(dawnClock*6.+gesture.x+position.z*8.)*smoothstep(.01,.35,-position.z);
      `:kind==='wing'?`
        float wing=wave*gesture.z;
        transformed.y+=abs(position.x)*wing;
        transformed.x*=1.-.29*wing*wing;
      `:`
        float h=${h.toFixed(5)}, leg=1.-smoothstep(.02,.46,position.y/h);
        float gait=wave*gesture.z*sign(position.x*position.z);
        transformed.z+=leg*gait*h*.14;
        transformed.y+=leg*max(0.,gait)*h*.095;
        transformed.y+=smoothstep(.45,.8,position.y/h)*h*.014*wave;
        transformed.y-=max(0.,position.z)*max(0.,-gesture.z)*(.32+.15*wave);
      `}
    `);
    // The lake writes opaque depth. Keep the actual projected silhouette and
    // test against the eye ray's water intersection so banks and piers occlude it.
    if(kind==='fish')s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 worldFish=modelMatrix*instanceMatrix*vec4(transformed,1.);
      if(worldFish.y<${WATER} && cameraPosition.y>${WATER}){
        float k=(cameraPosition.y-(${WATER+.015}))/(cameraPosition.y-worldFish.y);
        vec4 plane=projectionMatrix*viewMatrix*vec4(mix(cameraPosition,worldFish.xyz,k),1.);
        gl_Position.z=plane.z/plane.w*gl_Position.w;
      }
    `);
  };
}

export function createField(scene,artist){
  const root=new T.Group(),batches=new Map(),loader=new GLTFLoader(),clock={value:0};
  const temp=new T.Object3D(),col=new T.Color();
  scene.add(root);
  const tracks=new Map();
  let loaded=false,disposed=false,griffin,records=[],last=0;
  function make(name,g,m){
    if(disposed){g.dispose();m.dispose();return;}
    if(m.vertexColors&&m.color.r<1)m.color.setRGB(1.16,1.16,1.16);
    const fish=['Fish1','Koi'].includes(name);
    const mesh=new T.InstancedMesh(g,m,fish||name==='Spark'?96:32);
    mesh.frustumCulled=false;mesh.count=0;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,col.setHex(0xffffff));
    if(fish){
      m.transparent=true;m.opacity=.75;m.depthWrite=false;m.emissive.setHex(0x275864);
      mesh.renderOrder=3;
      animated(mesh,'fish',clock);
    }
    if(small.has(name))animated(mesh,'land',clock);
    if(name==='lion'){
      // Fold the mane into the falcon breast and draw the hind quarters only.
      const pos=g.attributes.position;
      for(let i=0;i<pos.count;i++){
        const k=T.MathUtils.smoothstep(pos.getZ(i),.28,1);
        pos.setXYZ(i,pos.getX(i)*(1-k),pos.getY(i)*(1-k)+1.13*k,pos.getZ(i)*(1-k)+.46*k);
      }
      g.computeVertexNormals();
    }
    if(['Tent','Barrel','Cart','Crate','Banner'].includes(name)){
      m.roughness=.85;
      m.color.multiplyScalar(1.6);
      m.emissive.setHex(0x150e08);
    }
    if(['Bird','Butterfly'].includes(name))animated(mesh,'wing',clock);
    root.add(mesh);batches.set(name,mesh);
  }
  function setup(){
    loaded=true;
    details(artist,make);
    for(const url of [relics,fauna])loader.load(url,asset=>{
      asset.scene.traverse(o=>{if(o.isMesh)make(o.name.slice(4),o.geometry,o.material.clone());});
      asset.scene.traverse(o=>o.material?.dispose());
    });
    make('Spark',new T.IcosahedronGeometry(.043,0),new T.MeshBasicMaterial({toneMapped:false}));
    make('Ripple',new T.RingGeometry(.944,1,28).rotateX(-pi/2),new T.MeshBasicMaterial({
      transparent:true,opacity:.46,depthWrite:false,side:T.DoubleSide}));
  }
  function put(name,x,y,z,yaw=0,size=1,color=0xffffff,pitch=0,roll=0,phase=0,freq=0,bend=0){
    const mesh=batches.get(name);
    if(!mesh||mesh.count>=mesh.instanceMatrix.count)return;
    temp.position.set(x,y,z);temp.scale.setScalar(size);temp.rotation.set(pitch,yaw,roll,'YXZ');
    temp.updateMatrix();
    mesh.setMatrixAt(mesh.count,temp.matrix);
    mesh.geometry.attributes.gesture?.setXYZ(mesh.count,phase,freq,bend);
    mesh.setColorAt(mesh.count++,col.setHex(color));
  }
  function draw(t,p,ox,oz,frame,low){
    if(!loaded)setup();
    clock.value=t;root.visible=true;root.position.set(-ox,0,-oz);
    records=[];
    if(griffin)griffin.root.visible=false;
    for(const m of batches.values())m.count=0;
    const {cells,night}=frame;
    const remember=(species,x,y,z,state)=>records.push({species,x,y,z,state});
    const nearest=(key,d,n)=>cells.flatMap(c=>c[key]).filter(s=>range(p,s)<d)
      .sort((a,b)=>range(a,p)-range(b,p)).slice(0,n);
    for(const story of nearest('stories',low?72:115,5)){
      for(const a of story.parts){
        const {model,x,y,z,yaw}=a;
        const flat=model==='Shield_Heater'||model==='Sword';
        put(model,x,y+(flat?.13:model==='Cart'?.08:0),z,yaw,1,0xffffff,flat?1.52:0,model==='Cart'?-.31:0);
        if(model==='Bonfire'&&night)for(let i=0;i<8;i++){
          const u=(t*.88+i*.237)%1;
          put('Spark',x+.17*Math.sin(i),y+.33+.81*u,z+.14*Math.cos(i),0,3*(1-u),i%2?0xffb239:0xff6624);
        }
      }
      if(batches.get('Skull'))remember(story.kind,story.x,0,story.z,'story');
    }
    const alpha=1-Math.exp(-Math.abs(t-last)*11);
    last=t;
    const seen=new Set();
    for(const a of frame.draws){
      const {id,species,pose:target,state}=a;
      if(!small.has(species))continue;
      seen.add(id);
      const q=tracks.get(id)||{...target};
      q.x+=(target.x-q.x)*alpha;q.z+=(target.z-q.z)*alpha;
      q.yaw+=Math.atan2(Math.sin(target.yaw-q.yaw),Math.cos(target.yaw-q.yaw))*alpha;
      tracks.set(id,q);
      const moving=['patrol','return','flee','chase','migrate'].includes(state);
      const fast=state==='flee'||state==='chase',k=scale[species]||1;
      const y=surface(q.x,q.z),h=species==='rabbit'&&moving?.1*Math.max(0,Math.sin(t*12)):0;
      put(species,q.x,y+h,q.z,q.yaw+pi,k,0xffffff,0,0,q.x*.15,fast?14:moving?8:2,moving?1:state==='forage'?-.74:0);
      if(batches.has(species))remember(species,q.x,y,q.z,state);
    }
    for(const key of tracks.keys())if(!seen.has(key))tracks.delete(key);
    for(const home of nearest('water',low?32:52,low?4:8)){
      for(let i=0;i<(low?6:9);i++){
        const q=swimmer(home,i,t,night),{species,x,y,z,yaw,pitch}=q;
        const model=species==='carp'?'Koi':'Fish1';
        put(model,x,y,z,yaw,species==='moonfish'?1.41:.82+.08*(i%4),fishColor[species],pitch,0,i*1.4);
        if(q.ripple)put('Ripple',x,WATER+.037,z,0,.27+.68*q.ripple,0xd5fff9);
        if(batches.has(model))remember(species,x,y,z,q.jumping?'leap':'swim');
      }
      if(home.seed<.58)for(let i=0;i<3;i++){
        const a=t*.25+home.seed*19+i*.55,x=home.x+3*Math.sin(a),z=home.z+2.46*Math.cos(a);
        put('duck',x,WATER-.15+.017*Math.sin(t*3+i),z,a+pi/2,1.26,0xffffff,.039*Math.cos(t*3+i));
        put('Ripple',x,WATER+.021,z,0,.4+.14*Math.sin(t*2+i),0x96c7b3);
        if(batches.has('duck'))remember('duck',x,WATER,z,'swim');
      }
    }
    for(const s of nearest('insects',low?24:42,5)){
      for(let i=0;i<(night?13:5);i++){
        const a=t*.71+s.seed*7+i*2.4,x=s.x+Math.cos(a)*2.4,z=s.z+Math.sin(a*.72+i)*2;
        const y=s.y+1.1+.5*Math.sin(a*2);
        if(night)put('Spark',x,y,z,0,.7+.55*Math.sin(3*a),s.seed<.1?0x6affef:0xe6ff67);
        else put('Butterfly',x,y,z,a,1.22,0xffffff,0,0,i,19,1.2);
      }
      remember(night?s.seed<.1?'wisp':'firefly':'butterfly',s.x,s.y,s.z,'swarm');
    }
    for(const s of nearest('air',176,12)){
      if(s.period&&s.period!==(night?'night':'day'))continue;
      for(let i=0;i<s.n;i++){
        const {species}=s,big=species==='griffin',hawk=species==='eagle',owl=species==='owl';
        const a=t*(big?.24:hawk?.33:.48)+s.seed*tau-i*.099;
        const r=(big?38:hawk?30:19)+i*1.93;
        const x=s.x+r*Math.cos(a),z=s.z+r*.74*Math.sin(a),yaw=Math.atan2(-Math.sin(a),.74*Math.cos(a));
        const y=s.y+(big?26:hawk?22:owl?10:14)+3*Math.sin(a*1.81)+i*.47;
        if(big){
          if(griffin?.root.visible)continue;
          if(!griffin){griffin=sunfalcon();root.add(griffin.root);griffin.root.scale.setScalar(.76);}
          griffin.root.visible=true;griffin.root.position.set(x,y,z);
          griffin.root.rotation.set(.13,yaw-pi/2,.07*Math.sin(a),'YXZ');griffin.animate(t*1.46);
          put('lion',x-.55*Math.sin(yaw),y-1.22,z-.55*Math.cos(yaw),yaw,1.05,0xffda89,-.12);
        }else{
          const color=hawk?0x8a6339:species==='crow'?0x292532:species==='swallow'?0x40516d:0xfff1dd;
          put('Bird',x,y,z,yaw,hawk?2.35:owl?1.35:species==='swallow'?.65:.91,color,0,-.22,i,hawk?3:owl?5:10,hawk?.18:.81);
          if(owl)put('owl',x,y-.31,z,yaw,.77);
        }
        remember(species,x,y,z,'flight');
      }
    }
    for(const m of batches.values()){
      m.visible=!!m.count;
      if(!m.count)continue;
      m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
      if(m.geometry.attributes.gesture)m.geometry.attributes.gesture.needsUpdate=true;
    }
  }
  return {draw,isSmall:id=>small.has(id),stats:()=>records,hide(){root.visible=false;tracks.clear();records=[];},
    dispose(){disposed=true;root.removeFromParent();root.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose();});}};
}
