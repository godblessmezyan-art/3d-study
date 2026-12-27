import * as T from 'three';
import {surface} from '../airspace.js';
import {identify} from '../valley/plan.js';
import {frame,wheel,bales} from '../valley/freight.js';
import {onDuty} from '../valley/daily.js';
import {gates,traveler} from './encounters.js';

const pi=Math.PI,sides=[-1,1],gold=0xeab354,navy=0x1b3959,oak=0x633428,red=0xaf3230,cream=0xffdc9c;
const beam=(a,c,x,y,z,w,h,d,rx=0,rz=0)=>a.piece(new T.BoxGeometry(w,h,d),c,x,y,z,rx,0,rz);
const post=(a,c,x,y,z,r,h,top=r)=>a.piece(new T.CylinderGeometry(top,r,h,10),c,x,y,z);
function light(mesh,r,g,b) {
  mesh.material.emissive.setRGB(r,g,b);
  return mesh;
}

function luggage(artist,parcel) {
  const a=artist(true);
  beam(a,parcel?cream:oak,0,.25,0,.72,.45,.46);
  for(const s of sides) {
    beam(a,parcel?navy:gold,s*.205,.25,0,.048,.47,.48);
    if(parcel)a.oval(s*.085,.51,0,.093,.048,.065,navy,s*.28);
    else {
      beam(a,gold,0,.385,s*.23,.744,.041,.021);
      beam(a,gold,0,.351,s*.253,.112,.127,.022);
    }
  }
  if(parcel)beam(a,navy,0,.25,0,.741,.472,.043);
  else {
    a.piece(new T.CylinderGeometry(.135,.135,.78,12),0x276867,0,.61,0,0,0,pi/2);
    for(const s of sides)a.piece(new T.CylinderGeometry(.143,.143,.053,12),gold,s*.238,.61,0,0,0,pi/2);
    post(a,oak,-.49,.86,0,.024,1.8);
    post(a,gold,-.49,1.76,0,.05,.095);
  }
  const mesh=a.finish();
  if(!parcel)mesh.rotation.y=pi/2;
  return {mesh};
}

function cart(artist) {
  const mesh=new T.Group(),box=frame(artist(true)),left=wheel(artist(true)),right=left.clone();
  box.add(bales(artist(true)),left,right);
  box.position.y=.444;
  right.position.x=.656;
  mesh.add(box);
  mesh.rotation.y=-pi/2;
  const a=artist(true);
  for(const s of sides)beam(a,oak,-.51,.198,0,.095,.58,.125,0,s*.38);
  beam(a,gold,-.51,.41,0,.36,.053,.16);
  const jack=a.finish();mesh.add(jack);
  return {mesh,animate(e){
    jack.visible=!e.done;
    left.position.set(e.done?-.656:-1.12,e.done?0:-.075,e.done?0:.56);
    left.rotation.z=e.done?0:.64;
  }};
}

function stall(artist) {
  const a=artist(true);
  for(const s of sides) {
    for(const z of [-.68,.65]) {
      const x=s*1.36;
      post(a,oak,x,1.11,z,.058,2.62);
      for(const y of [.31,1.8,2.28])post(a,gold,x,y,z,.078,.074);
      post(a,gold,x,2.48,z,.101,.29,.006);
    }
    beam(a,oak,0,2.24,s*.68,2.94,.092,.074);
    beam(a,navy,s*1.36,1.42,0,.043,1.66,1.3);
    beam(a,gold,s*1.36,.75,0,.054,.06,1.33);
    a.curve([[1.34*s,2.23,.69],[.91*s,1.96,.69],[.69*s,2.27,.69]],.016,gold);
  }
  // Folded, striped cloth runs over a high central ridge to weighted scallops.
  const folds=[[-.9,2.21],[-.31,2.46],[0,2.77],[.31,2.46],[.9,2.21]];
  for(let i=-5;i<=5;i++) {
    const c=i%2?0x20666a:cream,x=i*.278;
    for(let j=1;j<folds.length;j++) {
      const [z,y]=folds[j-1],[v,u]=folds[j];
      beam(a,c,x,(y+u)/2,(z+v)/2,.28,.048,Math.hypot(u-y,v-z)+.02,Math.atan2(y-u,v-z));
    }
    a.oval(x,2.19,.898,.14,.173,.032,c);
    beam(a,gold,x,2.197,.932,.085,.085,.016,0,pi/4);
    a.oval(x,2.021,.899,.028,.036,.028,gold);
  }
  beam(a,gold,0,2.78,0,3.13,.066,.05);
  beam(a,red,0,.42,.36,2.58,.87,.67);
  for(const y of [.12,.22,.85])beam(a,gold,0,y,.7,2.6,.033,.032);
  beam(a,oak,0,.88,.36,2.7,.081,.76);
  for(const s of sides) {
    beam(a,gold,s*1.186,.486,.707,.027,.461,.02);
    for(let j=0;j<3;j++) {
      const x=s*(.5+j*.213);
      beam(a,gold,x,.49,.707,.116,.116,.016,0,pi/4);
      beam(a,navy,x,.49,.722,.074,.074,.016,0,pi/4);
    }
  }
  for(const s of sides)for(let i=0;i<3;i++) {
    const x=(i-1)*.248;
    if(s>0)beam(a,gold,x,.49,.702,.127,.127,.02,0,pi/4);
    const px=s*(.48+i*.291);
    post(a,oak,px,.96,.28,.14,.072);
    if(s>0) {
      a.oval(px,1.147,.28,.126,.197,.126,i%2?red:navy);
      post(a,gold,px,1.33,.28,.062,.084);
      post(a,cream,px,1.39,.28,.069,.037);
    } else for(let k=0;k<4;k++) {
      a.oval(px+.061*Math.cos(k*2),1.056+(k===3?.112:0),.29+.071*Math.sin(k*2),.078,.081,.076,
        i%2?0xbec746:0xf69a34);
    }
  }
  for(let i=0;i<3;i++)beam(a,[navy,0x62917e,gold][i],0,.96+i*.075,.39,.65,.073,.445);
  const mesh=a.finish();
  mesh.material.color.multiplyScalar(1.45);
  return {mesh};
}

function armillary(artist) {
  const a=artist(true),b=artist(true),c=artist(true);
  for(const [y,r,h,color] of [[.06,.82,.24,0x767478],[.204,.72,.072,gold],[.36,.57,.27,navy],
    [.502,.63,.078,gold],[.62,.74,.17,0xb2a37f],[.725,.71,.06,navy]])post(a,color,0,y,0,r,h);
  for(let i=0;i<16;i++) {
    const t=i*pi/8;
    post(a,gold,.57*Math.sin(t),.36,.57*Math.cos(t),.033,.245);
    a.oval(.634*Math.sin(t),.767,.634*Math.cos(t),.039,.032,.039,gold);
  }
  for(let i=0;i<3;i++) {
    b.piece(new T.TorusGeometry(.58+i*.092,.022,6,48),gold,0,0,0,.48+i*.61,i*.92);
  }
  b.piece(new T.OctahedronGeometry(.256),0xa5e8ff,0,0,0);
  for(let i=0;i<4;i++)beam(b,cream,0,0,0,.018,.91,.018,0,i*pi/4);
  for(let i=0;i<56;i++) {
    const t=i*2.38,r=.96+Math.sin(i*2)*.28;
    c.piece(new T.OctahedronGeometry(.012+.016*(i%4)/3),cream,Math.sin(t)*r,i*.064,Math.cos(t)*r);
  }
  const mesh=a.finish(),rings=light(b.finish(),.24,.63,1),stars=light(c.finish(),1.3,2,3.7);
  mesh.add(rings,stars);
  return {mesh,animate(e,time){
    rings.position.y=1.58+.065*Math.sin(time*1.3);
    rings.rotation.set(.3,time*.35+e.step*1.6,time*.14);
    rings.material.emissive.setRGB(.16+.19*e.step,.48+.22*e.step,e.done?3:1.2);
    stars.visible=e.done;
    stars.rotation.y=time*.26;
  }};
}

function festival(artist) {
  const a=artist(true),b=artist(true),c=artist(true);
  const lamps=[];
  for(const s of sides) {
    const x=s*4,f=artist(true);
    post(a,navy,x,.22,0,.47,.5,.37);
    post(a,red,x,2.82,0,.165,4.85,.109);
    for(const y of [.49,.63,1.89,4.22,4.98])post(a,gold,x,y,0,y<1?.38:.205,.105);
    post(a,navy,x,5.31,0,.466,.48,.045);
    a.oval(x,5.6,0,.083,.158,.083,gold);
    beam(a,red,x,4.89,0,1.63,.14,.194);
    for(const t of sides) {
      beam(a,gold,x+.34*t,4.59,0,.069,.85,.072,0,-t*.84);
      post(a,gold,x+t*.729,4.44,0,.014,.836);
      post(a,red,x+t*.729,3.47,0,.025,.425);
      f.oval(x+t*.729,3.94,0,.212,.321,.212,0xff6529);
      for(const y of [3.656,4.226])post(a,gold,x+t*.729,y,0,.128,.072);
    }
    post(a,gold,x,1.72,.185,.188,.111);
    f.oval(x,1.55,.217,.176,.212,.176,0xffc252);
    lamps.push(f.finish());
  }
  a.curve([[-4,5,0],[-2,4.32,0],[0,4.1,0],[2,4.32,0],[4,5,0]],.031,gold);
  for(let i=-4;i<=4;i++) {
    const x=i*.632,y=4.1+.056*x*x;
    post(a,gold,x,y-.17,0,.016,.35);
    b.oval(x,y-.44,0,.192,.264,.192,i%2?0xffad48:0xff5024);
    for(const d of [-.677,-.21])post(a,gold,x,y+d,0,.116,.067);
    post(b,red,x,y-.813,0,.024,.192);
  }
  post(c,0xff893e,0,0,0,.123,.376,.178);
  post(c,gold,0,-.201,0,.127,.045);
  const mesh=a.finish(),strand=b.finish(),lamp=light(c.finish(),2.4,.66,.072);
  const flight=new T.InstancedMesh(lamp.geometry,lamp.material,34),pose=new T.Matrix4();
  flight.frustumCulled=false;
  mesh.add(...lamps,strand,flight);
  return {mesh,animate(e,time){
    lamps.forEach((m,i)=>{
      const lit=e.done || e.step===1 && e.goal!==gates[i];
      m.material.emissive.setRGB(lit?2.7:.37,lit?.84:.061,.012);
    });
    strand.material.emissive.setRGB(e.count?2.2:.58,e.count?.52:.129,.016);
    flight.visible=e.done;
    if(e.done) {
      for(let i=0;i<flight.count;i++) {
        const u=(time*.038+i*.618)%1,k=Math.min(1,u*10,(1-u)*7);
        pose.makeScale(k,k,k).setPosition(8*Math.sin(i*1.96)+.63*Math.sin(time*.46+i),4.9+u*16,-2-i%7*2.4);
        flight.setMatrixAt(i,pose);
      }
      flight.instanceMatrix.needsUpdate=true;
    }
  }};
}

const models={help:a=>luggage(a,false),parcel:a=>luggage(a,true),wagon:cart,fair:stall,stars:armillary,festival};
const bounds={help:[.7,.54],parcel:[.57,.49],wagon:[1.28,1.38],fair:[1.63,1.01],stars:[1,1],festival:[.68,.68]};
function touches(g,kind,x,z) {
  const [w,d]=bounds[kind];
  return Math.abs(x-g.x)<w && Math.abs(z-g.z)<d;
}
export function createEncounterScenery(scene,artist,events) {
  const built=new Map(),cast=new Map(),people=[],solids=[];
  function guest(g,index,dx,dz,yaw,dye,role,line) {
    if(!cast.has(g.id)) {
      const x=g.x+dx,z=g.z+dz;
      cast.set(g.id,{id:identify('guest',g.id,x,z),index:810+index,x,z,y:surface(x,z),yaw,dye,role,step:0,stride:0});
    }
    const person=cast.get(g.id);
    person.line=line;
    people.push(person);
  }
  function show(kind,g,e,time,ox,oz,low) {
    if(!built.has(kind)) {
      const model=models[kind](artist);
      model.mesh.name='encounter-'+kind;
      model.mesh.traverse(m=>{m.receiveShadow=true;});
      scene.add(model.mesh);
      built.set(kind,model);
    }
    const model=built.get(kind),m=model.mesh;
    m.visible=true;
    m.castShadow=!low;
    m.position.set(g.x-ox,g.y,g.z-oz);
    if(kind==='festival')m.position.x+=4;
    if(kind==='fair')m.rotation.y=g.z>g.anchor[1]?pi:0;
    model.animate?.(e,time);
    solids.push({kind,g});
  }
  function update(p,ox,oz,hour,time,low) {
    people.length=solids.length=0;
    for(const {mesh} of built.values())mesh.visible=false;
    for(const e of events.list()) {
      const kind=e.kind,g=kind==='festival'?gates[0]:kind==='help'?traveler:e.goal;
      if(g.hours && !onDuty(hour,g.hours) || (g.x-p.x)**2+(g.z-p.z)**2>(low?95:162)**2)continue;
      if(kind==='help' && e.done)continue;
      if(kind==='help' && e.step===1 && !touches(e.goal,'parcel',p.x,p.z))show('parcel',e.goal,e,time,ox,oz,low);
      // Avoid enclosing a walker when a stall opens or a new round starts.
      if(touches(g,kind,p.x,p.z) || kind==='festival' && touches(gates[1],kind,p.x,p.z))continue;
      show(kind,g,e,time,ox,oz,low);
      if(kind==='festival') {
        solids.push({kind,g:gates[1]});
        guest(g,3,1.23,.38,1,4,'guard',e.done?'你看，那盏灯已经越过城墙了。':
          e.step?'再点亮对面的引灯，大家就能放灯了。':'城门两侧各有一盏引灯，等你来点。');
      } else if(kind==='help') {
        guest(g,0,.15,.94,1.75,2,'shopper',e.step===2?'是它！我认得这个绳结。':
          e.step?'在酒馆西边找找看，我就在这里等你。':'能帮我找一件蓝绳包裹吗？');
      } else if(kind==='wagon') {
        guest(g,1,1.52,-.44,-2.28,3,'shopper',e.done?'谢啦！这批青梨已经进了河市。':'能帮我把车轮装回去吗？');
      } else if(kind==='fair') {
        const dir=g.z>g.anchor[1]?-1:1;
        guest(g,2,0,-.245*dir,dir<0?pi:0,1,'vendor',e.done?'下一站再会！':'今天带来的是'+e.item.name+'。');
      }
    }
    return people;
  }
  return {update,blocked:(x,z,overCounter=false)=>solids.some(({kind,g})=>!(overCounter&&kind==='fair')&&touches(g,kind,x,z)),
    dispose() {
      const assets=new Set();
      for(const {mesh} of built.values()) {
        scene.remove(mesh);
        mesh.traverse(m=>{
          if(m.isInstancedMesh)m.dispose();
          if(m.isMesh){assets.add(m.geometry);assets.add(m.material);}
        });
      }
      for(const asset of assets)asset.dispose();
      built.clear();cast.clear();people.length=solids.length=0;
    }};
}
