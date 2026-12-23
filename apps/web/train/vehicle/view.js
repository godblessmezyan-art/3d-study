import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createTraveler} from '../traveler.js';
import {elements} from '../magic/spells.js';
import {snapshotBuffer} from '../snapshots.js';
import {angle,clamp,distance,steer,stride,vehicleModels as models} from './flight.js';

const shieldVertex=`
  varying vec3 n,eye,pos;
  void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    n=normalize(normalMatrix*normal);eye=-v.xyz;pos=position;
    gl_Position=projectionMatrix*v;
  }`;
const shieldFragment=`
  varying vec3 n,eye,pos;
  uniform float time,age;
  uniform vec3 tint;
  void main(){
    float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),2.6);
    float wave=exp(-24.*abs(length(pos-vec3(0.,0.,-1.))-age*2.7))*max(0.,1.-age);
    float line=pow(.5+.5*sin(pos.y*56.+time*2.),8.);
    gl_FragColor=vec4(tint, (.11+line*.09)*rim+wave*.68+max(0.,.29-age)*.63);
  }`;
const point=(p,ox=0,oz=0)=>new T.Vector3(p.x-ox,p.y,p.z-oz);
const rot=s=>new T.Quaternion().setFromEuler(new T.Euler(s.pitch,s.yaw,s.roll,'YXZ'));
const add=(group,g,m,x=0,y=0,z=0)=>{
  const obj=new T.Mesh(g,m);
  obj.position.set(x,y,z);group.add(obj);return obj;
};

export function createAirView(scene,audio,options) {
  const root=new T.Group(),library=new Map(),fleet=new Map(),loader=new GLTFLoader();
  const frameCache=new Map(),assets=new Set(),crew=new Map();
  let dead=false,latest=null,arrived=0,frameNo=0;
  const cache=x=>{assets.add(x);return x;};
  const ball=cache(new T.SphereGeometry(1,28,16)),gem=cache(new T.IcosahedronGeometry(1,0));
  const disc=cache(new T.CylinderGeometry(1,.84,1,16)),ring=cache(new T.TorusGeometry(1,.025,6,48));
  const metal=cache(new T.MeshStandardMaterial({color:0x274053,roughness:.36,metalness:.54}));
  const gold=cache(new T.MeshStandardMaterial({color:0xd99d51,roughness:.29,metalness:.56}));
  const hot=cache(new T.MeshBasicMaterial({color:0xffd87c}));
  const proxy=cache(new T.MeshStandardMaterial({color:0xe0cba7,metalness:.33}));
  const lowWing=cache(new T.ConeGeometry(1,1,5).rotateX(-Math.PI/2));
  const bolts=cache(new T.InstancedMesh(gem,new T.MeshBasicMaterial(),160));
  const dust=cache(new T.InstancedMesh(gem,new T.MeshBasicMaterial({transparent:true,opacity:.68,depthWrite:false}),320));
  for(const pool of [bolts,dust]) {
    cache(pool.material);pool.frustumCulled=false;pool.count=0;root.add(pool);
  }
  const gates=Array.from({length:3},()=>add(root,ring,hot));
  const cloud=add(root,ball,cache(new T.MeshBasicMaterial({color:0x9962ed,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide})));
  const focus=new T.Object3D(),color=new T.Color(),inverse=new T.Quaternion();
  function instance(pool,p,c,w,h=w,l=w,q) {
    if(pool.count>=pool.instanceMatrix.count)return;
    focus.position.copy(p);focus.scale.set(w,h,l);
    if(q)focus.quaternion.copy(q);else focus.quaternion.identity();
    focus.updateMatrix();
    pool.setMatrixAt(pool.count,focus.matrix);pool.setColorAt(pool.count++,color.set(c));
  }
  function structure(key) {
    const group=new T.Group(),r=key==='tower'?4:13;
    add(group,disc,metal,0,-1.52).scale.set(r,3,r);
    add(group,disc,gold,0,-.15).scale.set(r+.1,.27,r+.1);
    add(group,ring,hot,0,.04).rotateX(Math.PI/2).scale.setScalar(r*.82);
    if(key!=='tower') {
      add(group,disc,metal,0,-3.7).scale.set(r*.65,2.4,r*.65);
      add(group,disc,hot,0,-3.1).scale.set(r*.81,.21,r*.81);
      add(group,gem,gold,0,-4).scale.set(5,4,5);
      for(const side of [-1,1]){
        add(group,disc,gold,side*8,2.4,0).scale.set(.25,4.8,.25);
        add(group,gem,hot,side*8,5,0).scale.set(.6,1.1,.6);
      }
    }
    const n=key==='fort'?8:4;
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,x=Math.sin(a)*r*.86,z=Math.cos(a)*r*.86;
      const h=key==='fort'?8:1.8,w=key==='fort'?2.35:.58;
      add(group,disc,metal,x,h/2,z).scale.set(w,h,w);
      add(group,disc,hot,x,h,z).scale.set(w*1.06,.17,w*1.06);
      if(key==='fort')add(group,gem,gold,x,h+2,z).scale.set(w,3,w);
    }
    if(key==='tower')add(group,disc,metal,0,1.7).rotateX(-.64).scale.set(.7,5,.7);
    return group;
  }
  // Keep class silhouettes visible on the horizon. Share the three low
  // detail geometries for distant ports, wings and hulls.
  function distant(s) {
    const group=new T.Group(),r=models[s.model].radius;
    if(!models[s.model].speed||s.model==='ring'){
      add(group,disc,metal,0,-1).scale.set(r,2,r);
      add(group,disc,gold).scale.set(r,.44,r);
      if(s.model==='fort')for(let i=0;i<5;i++)
        add(group,disc,proxy,Math.sin(i*1.257)*10,4,Math.cos(i*1.257)*10).scale.set(2,8,2);
    } else {
      add(group,lowWing,s.hostile?gold:metal).scale.set(.36*r,.3*r,2.25*r);
      add(group,lowWing,s.hostile?metal:proxy,0,.5,1).scale.set(r,.15*r,r);
      if(s.model==='shade')add(group,gem,metal,0,7).scale.set(5,4,14);
      if(s.model==='sail')add(group,lowWing,proxy,0,6).scale.set(5,6,2);
    }
    return group;
  }
  function load(key) {
    if(!library.has(key)) {
      const asset=['tower','fort','harbor'].includes(key)?Promise.resolve(structure(key)):
        loader.loadAsync(new URL(`./models/${key}.glb`,import.meta.url).href).then(g=>{
          g.scene.traverse(o=>{
            if(!o.isMesh)return;
            if(dead){o.geometry.dispose();o.material.dispose();return;}
            cache(o.geometry);cache(o.material);
          });
          return g.scene;
        });
      library.set(key,asset);
    }
    return library.get(key);
  }
  function build(s) {
    const group=new T.Group(),def=models[s.model],r=def.radius;
    const simple=distant(s);group.add(simple);
    const shield=add(group,ball,new T.ShaderMaterial({
      uniforms:{age:{value:10},time:{value:0},tint:{value:new T.Color(s.hostile?'#ff813d':'#58dfff')}},
      vertexShader:shieldVertex,fragmentShader:shieldFragment,transparent:true,blending:T.AdditiveBlending,depthWrite:false
    }));
    shield.scale.set(r*1.32,r*.95,r*1.47);
    const entry={group,simple,shield,interior:[],wings:[],stream:snapshotBuffer(['x','y','z','yaw','pitch','roll','speed'],106)};
    root.add(group);fleet.set(s.id,entry);
    load(s.model).then(template=>{
      if(dead||!group.parent)return;
      const full=entry.full=template.clone();
      full.traverse(o=>{
        if(o.name.includes('Interior'))entry.interior.push(o);
        if(o.name.includes('Wing'))entry.wings.push(o);
      });
      group.add(full);
    }).catch(e=>console.error('载具加载失败',s.model,e));
    return entry;
  }
  function ingest(data) {
    latest=data;arrived=performance.now();
    for(const s of data.ships) {
      const e=fleet.get(s.id)||build(s);
      e.stream.push({...s.position,yaw:s.yaw,pitch:s.pitch,roll:s.roll,speed:s.speed},data.at,arrived);
    }
    for(const [id,e] of fleet)if(!data.ships.some(s=>s.id===id)) {
      e.group.removeFromParent();e.shield.material.dispose();fleet.delete(id);frameCache.delete(id);
    }
    if(data.ships.length){if(!root.parent)scene.add(root);}
    else {
      root.removeFromParent();audio.turbines([]);
      for(const a of crew.values())a.dispose();
      crew.clear();dust.count=bolts.count=0;
    }
  }
  function prepare(dt,state) {
    if(!latest?.ships.length)return;
    const {ship,member,input,look,inside}=state;
    const lead=latest.paused?0:clamp((performance.now()-arrived+42)/1000,0,.18);
    for(const s of latest.ships) {
      const e=fleet.get(s.id),local=ship===s;
      const pose={...s,position:{...s.position}};
      if(local&&member.role==='captain'&&!s.docked&&s.hull&&!latest.paused)steer(pose,input,lead);
      else {
        const sample=e.stream.sample();
        if(sample)Object.assign(pose,sample,{position:{x:sample.x,y:sample.y,z:sample.z}});
      }
      const prev=frameCache.get(s.id);
      if(prev&&local&&distance(prev.position,pose.position)<12) {
        const k=1-Math.exp(-dt*24);
        for(const key of ['x','y','z'])pose.position[key]=T.MathUtils.lerp(prev.position[key],pose.position[key],k);
        pose.yaw=prev.yaw+angle(pose.yaw-prev.yaw)*k;
      }
      frameCache.set(s.id,pose);
    }
    if(!ship)return;
    const s=frameCache.get(ship.id),def=models[s.model],big=def.capacity>1;
    const p=point(s.position),q=rot(s),view=new T.Quaternion(),pilot=member.role==='captain';
    let fov=68;
    if(inside) {
      const c={...member};
      if(c.role==='walk'&&lead)stride(c,input,lead,s.crew);
      const eye=big?new T.Vector3(c.x,1.62,c.z):new T.Vector3(0,s.model==='ring'?2.13:1.62,-.82);
      if(!options.reduced&&c.speed)eye.y+=Math.sin(latest.at*.012)*.023;
      p.add(eye.applyQuaternion(q));
      view.setFromEuler(new T.Euler(look.pitch,look.yaw,0,'YXZ')).premultiply(q);
      fov=76;
    } else {
      const pitch=clamp(look.pitch-.24,-1.25,.68);
      view.setFromEuler(new T.Euler(pitch,s.yaw+look.yaw,0,'YXZ'));
      const radius=def.radius*(big?2.72:3.65)*look.zoom*(innerWidth<innerHeight?1.5:1);
      p.add(new T.Vector3(0,big?4.7:1.6,radius).applyQuaternion(view));
      if(!options.reduced){
        view.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),s.roll*.42));
        fov+=Math.min(13,Math.abs(s.speed)*.32);
      }
      if(!pilot&&state.track&&state.target) {
        const m=new T.Matrix4().lookAt(p,point(state.target.position),new T.Vector3(0,1,0));
        view.setFromRotationMatrix(m);
      }
    }
    const a=new T.Euler().setFromQuaternion(view,'YXZ');
    return {x:p.x,y:p.y,z:p.z,pitch:a.x,yaw:a.y,roll:a.z,fov};
  }
  function draw(dt,time,state,camera,ox,oz) {
    if(!latest?.ships.length)return;
    frameNo++;
    const {ship,inside,member}=state;
    const {at,shots,storm,job}=latest;
    inverse.copy(camera.quaternion).invert();
    bolts.count=dust.count=0;
    const seen=new Set(),engines=[];
    for(const s of latest.ships) {
      const e=fleet.get(s.id),g=e.group,p=frameCache.get(s.id);
      if(!p)continue;
      const def=models[s.model],own=ship===s,r=def.radius;
      g.position.copy(point(p.position,ox,oz));g.quaternion.copy(rot(p));
      const range=g.position.distanceTo(camera.position);
      g.visible=range<850;
      if(!g.visible)continue;
      // Spread distant LOD transitions across four frames.
      if(own||range<85||e.detail==null||frameNo%4===e.group.id%4)
        e.detail=own||range<300||s.mission&&range<390;
      const detailed=!!e.full&&e.detail;
      e.simple.visible=!detailed;
      if(e.full)e.full.visible=detailed;
      for(const o of e.interior)o.visible=range<65;
      for(const o of e.wings)o.rotation.z=(o.name.includes('WingL')?-1:1)*Math.sin(time*4.2)*.37;
      const age=s.hit?(at-s.hit.at)*.001:99;
      e.shield.visible=s.shieldOn&&s.shield>0&&age<1&&!(own&&inside);
      e.shield.material.uniforms.age.value=age;e.shield.material.uniforms.time.value=time;
      const listener=g.position.clone().sub(camera.position).applyQuaternion(inverse);
      if(age<.45&&e.hit!==s.hit.at) {
        e.hit=s.hit.at;
        audio.effect('spell',{...listener,element:s.hit.element});
      }
      if(age<.52&&!(own&&inside))for(let i=0;i<18;i++){
        const a=i*2.4,b=i*.51;
        const v=new T.Vector3(Math.cos(a)*Math.sin(b),Math.sin(a)*Math.sin(b),Math.cos(b))
          .multiplyScalar(r*(.96+age)).add(g.position);
        instance(dust,v,s.hit.absorbed?'#79deff':'#ff8726',(.56-age)*.59);
      }
      for(const c of s.crew) {
        if(c===member||range>50||def.capacity<2)continue;
        let actor=crew.get(c.player);
        if(!actor){actor=createTraveler();crew.set(c.player,actor);}
        const obj=actor.root,changed=obj.parent!==g||actor.role!==c.role;
        if(obj.parent!==g)g.add(obj);
        actor.role=c.role;seen.add(c.player);
        obj.position.lerp(new T.Vector3(c.x,0,c.z),changed?1:1-Math.exp(-dt*21));
        obj.rotation.y+=angle(c.yaw-obj.rotation.y)*(changed?1:1-Math.exp(-dt*15));
        actor.update(dt,c);
      }
      if(def.hz&&s.model!=='dragon'&&range<210) {
        if(s.hull)engines.push({listener,hz:def.hz,speed:Math.abs(s.speed),range});
        const big=r>6,disc=s.model==='ring',broken=s.damage.engine>.45;
        for(const sign of [-1,1]) {
          const start=new T.Vector3(sign*(big?4.8:1.35),disc?-.3:.37,big?10:disc?3.6:3.52);
          const length=(1+Math.abs(s.speed)*.11)*(broken?.45:1);
          if(s.hull)for(let i=0;i<12;i++){
            const t=(time*1.77+i/12)%1;
            const v=start.clone().add(new T.Vector3(.22*Math.sin(i*12),.19*Math.cos(i*7),length*t))
              .applyQuaternion(g.quaternion).add(g.position);
            instance(dust,v,broken?'#ff6c38':def.color,(1-t)*(big?.47:.23),.21,.53,g.quaternion);
          }
          if(broken||!s.hull)for(let i=0;i<10;i++) {
            const t=(time*.55+i/10)%1;
            const v=start.clone().applyQuaternion(g.quaternion).add(g.position);
            v.y+=t*6;v.z+=t*3;v.x+=Math.sin(i)*t;
            instance(dust,v,i%3?'#403847':'#906b5a',.35+t);
          }
        }
      }
    }
    for(const [id,a] of crew)if(!seen.has(id)){a.root.removeFromParent();a.dispose();crew.delete(id);}
    audio.turbines(engines.sort((a,b)=>a.range-b.range).slice(0,4));
    for(const shot of shots) {
      const origin=fleet.get(shot.source)?.group,target=fleet.get(shot.target)?.group;
      if(!origin||!target)continue;
      const big=shot.kind!=='secondary',size=big?.49:.23;
      const p=point(shot.position,ox,oz),dir=target.position.clone().sub(p).normalize();
      if(shot.release>at) {
        const source=frameCache.get(shot.source);
        if(source.model==='warship'||source.model==='shade'||source.model==='sail') {
          p.copy(origin.position).add(new T.Vector3(shot.id%2?.53:-.53,4.09,-8.86).applyQuaternion(origin.quaternion));
        } else if(source.model==='skiff'){
          p.copy(origin.position).add(new T.Vector3(shot.id%2?2.55:-2.55,.42,-1.35).applyQuaternion(origin.quaternion));
        } else p.addScaledVector(dir,models[source.model].radius*1.22);
        instance(bolts,p,elements[shot.element][1],size*(1.9-(shot.release-at)*.003));
      } else {
        const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),dir);
        instance(bolts,p,elements[shot.element][1],size,size,size*6,q);
        for(let j=1;j<=4;j++)instance(dust,p.addScaledVector(dir,-1.4),elements[shot.element][1],size*(1-j/5));
      }
    }
    for(const [i,g] of gates.entries()) {
      g.visible=job?.key==='race'&&job.state==='active'&&i>=job.progress;
      if(g.visible){g.position.copy(point(job.gates[i],ox,oz));g.rotation.y=job.gates[i].yaw;g.scale.setScalar(17);}
    }
    cloud.visible=!!storm;
    if(storm) {
      cloud.position.copy(point(storm.position,ox,oz));cloud.scale.setScalar(storm.radius);
      for(let i=0;i<48;i++) {
        const theta=i*2.4+time*.54,v=cloud.position.clone(),radius=storm.radius*(.7+.21*Math.sin(i));
        v.x+=Math.sin(theta)*radius;v.z+=Math.cos(theta)*radius;v.y+=(i-24)*storm.radius*.041;
        instance(dust,v,i%4?'#ac94ef':'#f1ccff',1.2,1.6,2.3);
      }
    }
    if(ship&&Math.abs(ship.speed)>19&&!options.reduced&&!inside) {
      for(let i=0;i<33;i++) {
        const a=i*2.4,z=-2-((i/33-time*.79)%1+1)%1*25;
        const v=new T.Vector3(9*Math.sin(a),6*Math.cos(a),z).applyQuaternion(camera.quaternion).add(camera.position);
        instance(dust,v,'#dbf8ff',.018,.018,Math.abs(ship.speed)*.049,camera.quaternion);
      }
    }
    for(const pool of [bolts,dust]){pool.instanceMatrix.needsUpdate=true;if(pool.instanceColor)pool.instanceColor.needsUpdate=true;}
    camera.updateMatrixWorld();
    state.project(frameCache,camera,ox,oz);
  }
  function dispose() {
    dead=true;root.removeFromParent();
    for(const e of fleet.values())e.shield.material.dispose();
    for(const a of crew.values())a.dispose();
    for(const o of assets)o.dispose();
    audio.turbines([]);
  }
  return {ingest,prepare,draw,dispose,stats:()=>({frames:frameNo,loaded:[...fleet.values()].filter(e=>e.full).length,
    ships:fleet.size,bolts:bolts.count,particles:dust.count,crew:crew.size})};
}
