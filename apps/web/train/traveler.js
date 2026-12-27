import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One mesh per moving joint, including the decorative trim on the uniform.
// Local -Z is forward, matching the player's camera.
const teal=0x24716b, trim=0x163f49, gold=0xf5bc64, wool=0xe98c46, leather=0x60382e;
const ink=0x291f28, hair=0x43292a, skin=0xffbc89, cream=0xffedd0, pants=0x2b3c50;

function joint(parent,x,y,z) {
  const group=new T.Group();
  parent.add(group);
  group.position.set(x,y,z);
  return group;
}

export function createTraveler() {
  const root=new T.Group(), model=joint(root,0,0,0);
  root.name='旅伴';
  root.rotation.order='YXZ';
  const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.71});
  const pieces=new Map();
  function shape(parent,geometry,color,x,y,z,rx=0,ry=0,rz=0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const rgb=new T.Color(color), tint=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<tint.length;i+=3) rgb.toArray(tint,i);
    geometry.setAttribute('color',new T.BufferAttribute(tint,3));
    if(!pieces.has(parent)) pieces.set(parent,[]);
    pieces.get(parent).push(geometry);
  }
  function oval(parent,color,x,y,z,w,h,d,tilt=0) {
    shape(parent,new T.SphereGeometry(1,w>.13?24:12,w>.13?14:8).scale(w,h,d),color,x,y,z,0,0,tilt);
  }
  function band(parent,color,y,r,h,depth=1,z=0) {
    shape(parent,new T.CylinderGeometry(r,r,h,24).scale(1,1,depth),color,0,y,z);
  }
  function link(parent,color,length,r) {
    shape(parent,new T.CapsuleGeometry(r,length-r,4,12),color,0,-length/2,0);
  }
  function stitch(parent,color,r,points) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    shape(parent,new T.TubeGeometry(path,12,r,6),color,0,0,0);
  }
  // The shoulder girdle turns about the belt, leaving the planted feet alone.
  const chest=joint(model,0,.91,0),torso=joint(chest,0,-.91,0);
  const head=joint(torso,0,1.625,-.015);
  const eyes=joint(head,0,-.009,0);
  oval(head,skin,0,0,0,.196,.202,.188);
  oval(head,hair,0,.038,.063,.209,.211,.168);
  for(const s of [-1,1]) {
    oval(head,skin,s*.19,-.018,.005,.035,.051,.034);
    oval(head,hair,s*.173,.058,-.056,.032,.088,.057,-s*.17);
    oval(eyes,ink,s*.075,0,-.174,.014,.024,.009);
    oval(eyes,cream,s*.075-.004,.007,-.181,.004,.005,.003);
    oval(head,hair,s*.078,.047,-.167,.031,.007,.009,s*.1);
    oval(head,0xf19170,s*.116,-.051,-.143,.027,.012,.01,-s*.4);
  }
  oval(head,0xf2a475,0,-.04,-.183,.018,.013,.013);
  stitch(head,0x943d31,.005,[[-.032,-.072,-.175],[0,-.082,-.173],[.032,-.072,-.175]]);
  oval(head,hair,-.066,.114,-.148,.119,.051,.05,.36);
  oval(head,hair,.114,.103,-.125,.075,.043,.044,-.61);
  // Soft peaked cap, band, visor and enamel badge.
  oval(head,teal,0,.226,.022,.24,.103,.224,-.08);
  band(head,trim,.161,.209,.067,1.02);
  band(head,gold,.153,.211,.012,1.02);
  oval(head,leather,0,.13,-.142,.199,.015,.139);
  oval(head,gold,0,.197,-.214,.036,.036,.011);
  oval(head,teal,0,.197,-.224,.021,.021,.007);

  oval(model,pants,0,.831,0,.199,.111,.144);
  shape(torso,new T.CylinderGeometry(.214,.198,.505,24).scale(1,1,.71),teal,0,1.108,0);
  oval(torso,teal,0,1.344,0,.234,.096,.151);
  band(model,trim,.866,.212,.102,.74);
  band(torso,leather,.965,.207,.065,.735);
  band(torso,skin,1.45,.098,.135);
  band(torso,wool,1.415,.172,.094,.91);
  band(torso,gold,1.449,.174,.009,.91);
  oval(torso,wool,-.081,1.318,-.16,.057,.126,.033,-.38);
  oval(torso,gold,-.055,1.396,-.177,.031,.031,.02);
  for(const y of [1.03,1.125,1.22,1.315]) oval(torso,gold,.012,y,-.152,.015,.015,.009);
  stitch(torso,leather,.023,[[.159,1.39,-.091],[.094,1.28,-.141],[-.035,1.124,-.148],[-.176,.93,-.089]]);
  oval(torso,leather,-.173,.945,-.11,.083,.091,.061);
  oval(torso,gold,-.176,.96,-.169,.015,.015,.009);

  const limbs=[-1,1].map(side=>{
    const hip=joint(model,side*.103,.825,0);
    const knee=joint(hip,0,-.375,0);
    link(hip,pants,.375,.096);
    link(knee,pants,.34,.075);
    band(knee,leather,-.278,.083,.171);
    band(knee,gold,-.209,.086,.01);
    oval(knee,leather,0,-.378,-.045,.09,.067,.151);
    oval(knee,ink,0,-.421,-.049,.093,.028,.153);

    const arm=joint(torso,side*.244,1.326,0);
    const elbow=joint(arm,0,-.268,0);
    link(arm,teal,.268,.083);
    link(elbow,trim,.224,.068);
    band(elbow,gold,-.192,.071,.017);
    band(elbow,cream,-.23,.067,.025);
    const wrist=joint(elbow,0,-.282,0);
    oval(wrist,skin,0,0,0,.064,.079,.056);
    oval(wrist,skin,-side*.052,.01,-.028,.023,.046,.023);
    return {hip,knee,arm,elbow,wrist,side};
  });
  const cup=joint(limbs[1].elbow,0,-.282,0);
  shape(cup,new T.CylinderGeometry(.071,.052,.102,20),cream,-.09,.04,0);
  shape(cup,new T.TorusGeometry(.036,.008,6,18),cream,-.025,.042,0);
  shape(cup,new T.TorusGeometry(.071,.005,6,24),gold,-.09,.092,0,Math.PI/2);
  oval(cup,leather,-.09,.093,0,.064,.003,.064);
  cup.visible=false;
  for (const [part,geometries] of pieces) {
    const mesh=new T.Mesh(mergeGeometries(geometries),fabric);
    mesh.castShadow=mesh.receiveShadow=true;
    part.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  pieces.clear();
  // Recolour only the uniform when the shared remote rig represents an
  // arena fighter. Weapons and skin keep their original vertex colours.
  let uniform;
  const cloth=new T.Color(teal),edging=new T.Color(trim);
  function dress(role) {
    if(role===uniform)return;
    uniform=role;
    const colours=role==='mage'?[0x6b42bc,0x2c2054]:role==='warrior'?[0xbd3e29,0x4b2027]:[teal,trim];
    const base=new T.Color(colours[0]),edge=new T.Color(colours[1]);
    model.traverse(mesh=>{
      if(mesh.material!==fabric)return;
      const attr=mesh.geometry.attributes.color;
      const same=(i,c)=>Math.abs(c.r-attr.getX(i))+Math.abs(c.g-attr.getY(i))+Math.abs(c.b-attr.getZ(i))<.0001;
      for(let i=0;i<attr.count;i++){
        if(same(i,cloth))attr.setXYZ(i,base.r,base.g,base.b);
        else if(same(i,edging))attr.setXYZ(i,edge.r,edge.g,edge.b);
      }
      attr.needsUpdate=true;
    });
    cloth.copy(base);edging.copy(edge);
  }

  let phase=0, emote=null;
  function trigger(action) {
    emote=action?{action,start:performance.now()}:null;
    cup.visible=false;
  }
  function update(dt,state={},headYaw=0) {
    dress(state.vocation);
    const seated=['seat','look','cab','lounge'].includes(state.mode),lying=state.mode==='bed'||state.place==='innBed';
    const speed=state.speed||0, moving=speed>.08, jumping=state.grounded===false||state.hop>0;
    phase+=dt*(moving?(state.running?10.5:7.4):2);
    const stride=moving?Math.sin(phase)*Math.min(.62,speed/(state.running?9:5.5)):0;
    const bounce=moving&&!jumping?Math.abs(Math.sin(phase))*(state.running?.035:.018):0;
    const ease=1-Math.exp(-dt*(seated||lying?8:16));
    eyes.scale.y+=((state.rest?.14:1)-eyes.scale.y)*ease;
    model.scale.z=1+(lying?.018*Math.sin(phase*.76):0);
    model.position.y+=(bounce-(state.crouched?.42:0)-model.position.y)*ease;
    model.rotation.x+=((moving?(state.running?-.09:-.04):0)-model.rotation.x)*ease;
    head.rotation.x+=(T.MathUtils.clamp(state.pitch||0,-.4,.35)*.55-head.rotation.x)*ease;
    head.rotation.y+=(T.MathUtils.clamp(headYaw,-.6,.6)-head.rotation.y)*ease;
    const t=emote?(performance.now()-emote.start)/1000:0;
    if (t>2.1) emote=null;
    cup.visible=emote?.action==='cheer';
    for(const {hip,knee,arm,elbow,side} of limbs) {
      const step=stride*side;
      const thigh=seated?1.54:lying?.12:jumping?.62:state.crouched?1.05+step:step;
      const shin=seated?-1.6:lying?-.17:jumping?-.85:state.crouched?-2.1:Math.min(0,step*.65);
      hip.rotation.x+=(thigh-hip.rotation.x)*ease;
      knee.rotation.x+=(shin-knee.rotation.x)*ease;
      let lift=seated?.2:jumping?.5:-step*.75, spread=side*.073;
      let bend=seated?1.22:state.running?.87:.21;
      if(lying){lift=.08;spread=.14*side;bend=.5;}
      if (!lying && side>0 && emote) {
        if (emote.action==='wave') {
          spread=1.85+.32*Math.sin(t*11);
          lift=.23;
          bend=.45;
        } else if (emote.action==='highfive') {
          lift=1.85+.22*Math.sin(Math.min(1,t*2)*Math.PI);
          bend=.45;
        } else if (cup.visible) {
          lift=1.07+.2*Math.sin(t*2.6);
          bend=1.35;
        }
      }
      arm.rotation.x+=(lift-arm.rotation.x)*ease;
      arm.rotation.z+=(spread-arm.rotation.z)*ease;
      elbow.rotation.x+=(bend-elbow.rotation.x)*ease;
      if (cup.visible && side>0) cup.rotation.x=-arm.rotation.x-elbow.rotation.x;
    }
  }
  function dispose() {
    root.traverse(item=>item.geometry?.dispose());
    fabric.dispose();
  }
  return {root,model,chest,limbs,update,trigger,dispose};
}
