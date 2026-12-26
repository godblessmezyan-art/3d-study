import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import url from './academy.glb?url';
import {academy,stations} from './campus.js';
import {bridgeFloor,lift} from './entities.js';
import {spellFor,elements} from './spells.js';

const pi=Math.PI;
const blend={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide};
const vertexShader=`varying vec2 v;
void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const sigil=`varying vec2 v;
uniform float age,alpha,kind;
uniform vec3 tint;
float line(float d){return 1.-smoothstep(.006,.018,abs(d));}
void main(){
  float r=length(v),a=atan(v.y,v.x)+age*1.4;
  float star=cos(mod(a,2.0944)-1.0472)*r;
  float cross=cos(mod(a+1.0472,2.0944)-1.0472)*r;
  float ink=line(r-.93)+line(r-.77)+line(star-.38)+line(cross-.38);
  ink+=step(.72,cos(24.*a))*line(r-.85)*2.;
  ink+=line(r-.19)*.9+.12*(1.-smoothstep(.2,.9,r));
  if(kind<.5)ink+=max(0.,sin(8.*a+17.*r-age*14.))*(1.-smoothstep(.25,.91,r));
  if(kind>4.5)ink+=line(r-.49-.12*cos(3.*a+r*8.-age*4.));
  gl_FragColor=vec4(tint*1.8,min(1.,ink)*alpha);
}`;
const particleVertex=`uniform float age,kind;
varying float light;
void main(){
  float phase=fract(age+position.y),angle=position.x*6.283+phase*(kind==3.?7.:2.);
  float radius=position.z*(.3+phase);
  float height=phase*1.4;
  if(kind==0.){radius*=1.-phase;height*=1.5;angle+=sin(phase*10.);}
  if(kind==1.)height=1.4-height;
  if(kind==5.){radius=1.-phase;height=.42+sin(angle)*.33;}
  vec3 p=vec3(sin(angle)*radius,height,cos(angle)*radius);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp((kind==0.?55.:25.)*(1.25-phase)/max(.1,-eye.z),1.,22.);
  light=sin(phase*3.1416);
}`;
const particleFragment=`uniform vec3 tint;
uniform float alpha;
varying float light;
void main(){
  float g=max(0.,1.-length(gl_PointCoord-.5)*2.);
  gl_FragColor=vec4(tint*2.+g*g,g*light*alpha);
}`;
function free(root){
  root.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();});
  root.removeFromParent();
}
function campus(scene){
  const signs=[];
  let model,loading=false,disposed=false,retry=0;
  function load(){
    if(loading||performance.now()<retry)return;
    loading=true;
    new GLTFLoader().load(url,g=>{
      loading=false;
      if(disposed)return free(g.scene);
      model=g.scene;
      for(const [x,z,name] of Object.values(stations)){
        const c=document.createElement('canvas');c.width=512;c.height=96;
        const ctx=c.getContext('2d');
        ctx.fillStyle='#122239dd';ctx.roundRect(3,4,506,88,44);ctx.fill();
        ctx.strokeStyle='#ffda88';ctx.lineWidth=3;ctx.stroke();
        ctx.fillStyle='#fff0c2';ctx.textAlign='center';ctx.font='bold 38px serif';
        ctx.fillText('✧  '+name,256,61);
        const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
        const sign=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,toneMapped:false}));
        sign.position.set(x,2.95,z);sign.scale.set(3.6,.675,1);
        signs.push(sign);
        model.add(sign);
      }
      scene.add(model);
    },undefined,()=>{loading=false;retry=performance.now()+5000;});
  }
  return {
    draw(p,ox,oz){
      const d=Math.hypot(p.x-academy.x,p.z-academy.z);
      if(d<480&&!model)load();
      if(!model)return;
      if(d>650){free(model);model=null;signs.length=0;return;}
      model.visible=d<410;
      if(d<55)for(const sign of signs){
        const range=Math.hypot(p.x-academy.x-sign.position.x,p.z-academy.z-sign.position.z);
        const k=Math.min(1,Math.max(.3,range/6));
        sign.visible=range<24;
        sign.scale.set(3.6*k,.675*k,1);
      }
      model.position.set(academy.x-ox,academy.y,academy.z-oz);
    },
    loaded:()=>!!model,dispose(){disposed=true;if(model)free(model);}
  };
}

// Each slot owns one ring, one GPU particle draw and one instanced solid
// draw. Recycle the oldest burst without retaining any per-cast materials.
function effect(pool){
  const group=new T.Group();
  const uniforms={age:{value:0},alpha:{value:1},tint:{value:new T.Color()},kind:{value:0}};
  const ring=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({...blend,vertexShader,fragmentShader:sigil,uniforms}));
  ring.rotation.x=-pi/2;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:96*3},()=>Math.random()),3));
  const points=new T.Points(geo,new T.ShaderMaterial({...blend,uniforms,vertexShader:particleVertex,fragmentShader:particleFragment}));
  const shard=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({...blend}),32);
  const dummy=new T.Object3D();
  points.frustumCulled=shard.frustumCulled=false;
  group.add(ring,points,shard);pool.add(group);
  function paint(s,p,t,stage,yaw=0){
    const charge=stage==='charge',shot=stage==='shot';
    const scale=shot?.31:charge?.55+.53*t:Math.min(4.5,s.radius||s.splash||1.8)*(.38+.62*t);
    const kind=Object.keys(elements).indexOf(s.element);
    uniforms.tint.value.set(s.color);
    uniforms.kind.value=kind;
    uniforms.age.value=t;
    uniforms.alpha.value=shot||charge?.94:1-t;
    group.position.set(p.x,p.y-(shot?.55:1.54),p.z);
    ring.scale.setScalar(scale);
    points.scale.set(scale*.67,shot?.46:1.25,scale*.67);
    shard.material.blending=stage==='wind'?T.NormalBlending:T.AdditiveBlending;
    shard.material.color.set(s.color).multiplyScalar(stage==='wind'?1.1:1.45);
    shard.material.opacity=uniforms.alpha.value*.85;
    shard.count=0;
    const piece=(x,y,z,a,b,c,rz=0,ry=0)=>{
      dummy.position.set(x,y,z);
      dummy.rotation.set(0,ry,rz,'YXZ');dummy.scale.set(a,b,c);dummy.updateMatrix();
      shard.setMatrixAt(shard.count++,dummy.matrix);
    };
    if(stage==='wind'){
      ring.scale.setScalar(.74);
      points.scale.set(1.5,.68,1.5);
      shard.material.opacity=.36;
      const flap=options.reduced?0:.16*Math.sin(t*2*pi);
      for(const side of [-1,1])for(let i=0;i<12;i++){
        const r=.88-.038*i,u=side*(.17+r*.57),h=1.22+.4*r-i*.055;
        piece(u*Math.cos(yaw)+.24*Math.sin(yaw),h+flap,.24*Math.cos(yaw)-u*Math.sin(yaw),
          r*.67,.045,.028,side*(.68-.035*i+flap),yaw);
      }
    }else if(shot){
      piece(0,0,0,.22,.24,.46,0,yaw);
      for(let i=1;i<=9;i++)piece(.28*i*Math.sin(yaw),0,.28*i*Math.cos(yaw),.15-i*.013,.12-i*.011,.37,0,yaw);
    } else if(kind===1) {
      for(let i=0;i<10;i++){
        const a=i*pi/5,h=(.8+.25*Math.cos(i*4))*Math.min(1,t*5);
        piece(Math.sin(a)*scale*.73,h*.71,Math.cos(a)*scale*.73,.14,h,.13,-.22,-a);
      }
    } else if(kind===2) {
      for(let j=0;j<3;j++) {
        let x=0;
        for(let i=0;i<9;i++){
          const split=j?Math.max(0,i-3)*.27*(j===2?-1:1):0;
          const dx=split+.43*Math.sin(19*i+Math.floor(21*t)+j)-x;
          piece(x+dx*.5,.25+i*.48,j*.22,.061,Math.hypot(dx,.48)*.72,.06,-Math.atan2(dx,.48));
          x+=dx;
        }
      }
    } else for(let i=0;i<14;i++){
      const a=i*pi/7+t*(kind===3?6:2),r=scale*.77;
      const h=kind===0?.52+.27*Math.sin(i*17+t*23):kind===4?.65:.035;
      piece(r*Math.cos(a),h+.28*Math.sin(i*7+t*4),r*Math.sin(a),kind===3?.6:.071,h,.056,0,-a+pi/2);
    }
    shard.instanceMatrix.needsUpdate=true;
  }
  return {group,paint};
}
// Faceted ice with thin vein lines and an engraved lane on both edges.
const iceShader=`
  varying vec2 v;
  vec2 site(vec2 id){
    return .2+.6*fract(sin(vec2(dot(id,vec2(13.2,57.3)),dot(id,vec2(81.1,17.5))))*17143.);
  }
  void main(){
    vec2 uv=v*vec2(2.,10.);
    vec2 base=floor(uv);
    float first=5.,second=5.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 cell=base+vec2(float(i),float(j));
      float d=length(cell+site(cell)-uv);
      second=min(second,max(first,d));
      first=min(first,d);
    }
    float vein=1.-smoothstep(.005,.035,second-first);
    float rim=smoothstep(.81,.99,abs(v.x));
    vec3 c=mix(vec3(.025,.35,.68),vec3(.32,.86,1.),.2+.62*first);
    c+=vec3(.6,.9,1.)*(rim+.27*vein+.5*step(.978,cos(v.x*15.5)));
    gl_FragColor=vec4(c,.77+rim*.22);
  }`;
function construct(e){
  const group=new T.Group();
  const ice=e.kind==='bridge',ward=e.kind==='ward',gate=e.kind==='anchor';
  const material=new T.MeshBasicMaterial({color:ice?0x85eaff:gate?0xd585ff:0xffdd81,
    transparent:true,opacity:ward?.17:.76,depthWrite:ice,side:T.DoubleSide});
  const shape=ice?new T.BoxGeometry(3,.22,15):ward?new T.SphereGeometry(6,32,12,0,2*pi,0,pi/2):
    gate?new T.TorusGeometry(.86,.082,8,36):new T.OctahedronGeometry(.29,1);
  const body=new T.Mesh(shape,material);
  body.position.y=ice?-.11:ward?.03:gate?1:2.23;
  group.add(body);
  if(ice){
    material.dispose();
    body.material=new T.ShaderMaterial({vertexShader,fragmentShader:iceShader,transparent:true});
    const teeth=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
      color:0x91eaff,transparent:true,opacity:.83}),44);
    const stone=new T.Object3D();
    for(let i=0;i<44;i++){
      const side=i%2?1:-1;
      stone.position.set(1.4*side,.015,Math.floor(i/2)*.68-7.14);
      stone.scale.set(.17,.28+.12*Math.sin(i*47),.42);
      stone.rotation.z=-side*.45;
      stone.updateMatrix();
      teeth.setMatrixAt(i,stone.matrix);
    }
    group.add(teeth);
  }else{
    const edges=new T.LineSegments(new T.WireframeGeometry(shape),new T.LineBasicMaterial({...blend,color:material.color,opacity:ward?.22:.8}));
    body.add(edges);
  }
  group.position.set(e.x,e.y,e.z);group.rotation.y=e.yaw;
  return group;
}
export function createMagicView(scene,options,audio){
  const school=campus(scene),pool=new T.Group(),bursts=[],slots=[],meshes=new Map();
  const light=new T.PointLight(0xffedb0,0,12,2),v=new T.Vector3(),inverse=new T.Quaternion();
  scene.add(pool,light);
  let snapshot,me,now=0,prediction,used=0;
  const items=()=>snapshot?.magic||[];
  function sync(e,id){
    snapshot=e;me=id;now=e.at;
    if(e.fighters.some(f=>f.id===id&&f.action?.spell))prediction=null;
    const hit=e.event,s=spellFor(hit?.spell);
    if(s&&hit.at){
      bursts.push({s,p:hit.at,start:e.at,sound:true});
      if(bursts.length>6)bursts.shift();
    }
  }
  function draw(p,camera,ox,oz,motion,peer){
    school.draw(p,ox,oz);
    pool.position.set(-ox,0,-oz);
    scene.userData.ripple.z=0;
    light.intensity=used=0;
    const near=q=>Math.hypot(p.x-q.x,p.z-q.z)<70;
    function paint(s,q,t,stage,yaw){
      if(used>=8||!near(q))return;
      const slot=slots[used]??=effect(pool);
      used++;
      slot.group.visible=true;slot.paint(s,q,t,stage,yaw);
      if(!light.intensity&&!options.reduced&&stage!=='wind'){
        light.position.set(q.x-ox,q.y,q.z-oz);light.color.set(s.color);
        light.intensity=stage==='shot'?6:4*(1-t);
      }
    }
    const visible=new Set();
    for(const e of items()){
      if(e.kind==='soar'){
        const q=e.owner===me?motion.location():peer?.outside?peer:null;
        if(q&&lift(items(),e.owner,now)>0)paint(spellFor('soar'),q,now*.001%1,'wind',q.yaw);
        continue;
      }
      if(!near(e))continue;
      const key=e.owner+e.kind+e.start;
      visible.add(key);
      if(!meshes.has(key)){
        const mesh=construct(e);
        meshes.set(key,mesh);pool.add(mesh);
      }
      const mesh=meshes.get(key);
      if(e.kind==='lamp'){
        light.position.set(e.x-ox,e.y+2.25,e.z-oz);
        light.color.set(0xffe4ae);light.intensity=13;
        mesh.rotation.y=now*.001;
      }
      if(e.kind==='bridge')mesh.scale.y=Math.min(1,.02+(now-e.start)/400);
    }
    for(const [key,mesh] of meshes)if(!visible.has(key)){meshes.delete(key);free(mesh);}
    if(prediction&&performance.now()-prediction.at<240)paint(prediction.s,prediction.p,.13,'charge');
    for(const f of snapshot?.fighters||[]){
      const a=f.action;
      if(!a?.spell||!f.pose||now>=a.start+a.windup)continue;
      paint(spellFor(a.spell),f.id===me?motion.location():f.pose,(now-a.start)/a.windup,'charge');
    }
    for(const shot of snapshot?.shots||[])if(shot.attack?.spell){
      const d=Math.min(shot.remaining,Math.min(90,now-snapshot.at)*shot.attack.velocity/1000);
      paint(spellFor(shot.attack.spell),{x:shot.x+d*shot.dx,z:shot.z+d*shot.dz,y:shot.y+d*shot.slope+(shot.attack.manual?.55:0)},
        now*.002%1,'shot',Math.atan2(-shot.dx,-shot.dz));
    }
    while(bursts.length&&now-bursts[0].start>=850)bursts.shift();
    for(const b of bursts){
      const {s,p:q}=b,t=(now-b.start)/850;
      if(!near(q))continue;
      paint(s,q,t,'burst');
      if(b.sound){
        b.sound=false;
        v.set(q.x-p.x,q.y-p.y,q.z-p.z).applyQuaternion(inverse.copy(camera.quaternion).invert());
        audio.effect('spell',{element:s.element,x:v.x,y:v.y,z:v.z});
      }
      if(!options.reduced&&scene.userData.filmActive&&(s.element==='dark'||s.radius)){
        v.set(q.x-ox,q.y-.8,q.z-oz).project(camera);
        if(v.z<1)scene.userData.ripple.set(v.x*.5+.5,v.y*.5+.5,1-t);
      }
    }
    for(let i=used;i<slots.length;i++)slots[i].group.visible=false;
  }
  function reset(){snapshot=prediction=null;bursts.length=0;}
  return {draw,sync,reset,time:t=>now=t,predict(s,p){prediction={s,p,at:performance.now()};},
    floor:(x,z)=>bridgeFloor(items(),x,z),lift:()=>lift(items(),me,now),
    stats:()=>({campus:school.loaded(),active:used,slots:slots.length,particles:used*96,entities:meshes.size,light:light.intensity}),
    dispose(){school.dispose();free(pool);light.removeFromParent();}};
}
