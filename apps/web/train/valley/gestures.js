import * as T from 'three';

const gold=0xd7a054,oak=0x784123,steel=0x6c757f,skin=0xe7ab83;
const sides=[-1,1];
function crate(a) {
  const board=(x,y,z,w,h,d,c)=>a.piece(new T.BoxGeometry(w,h,d),c,x,y,z);
  board(0,-.105,0,.44,.022,.331,oak);
  for(const s of sides) {
    for(const h of [-.071,.009,.089]) {
      board(0,h,s*.163,.44,.066,.019,0xae6c37);
      board(s*.219,h,0,.018,.066,.306,0x985631);
    }
    for(const r of sides) {
      board(s*.181,0,r*.169,.042,.25,.022,oak);
      for(const h of [-.077,.08])a.oval(s*.18,h,r*.187,.009,.009,.007,gold);
    }
  }
  a.piece(new T.BoxGeometry(.076,.076,.009),gold,0,.008,.177,0,0,.785);
}
function tankard(a) {
  a.piece(new T.CylinderGeometry(.071,.083,.18,12),oak,0,0,0);
  for(const h of [-.075,.055,.09])a.piece(new T.CylinderGeometry(.083,.084,.014,12),gold,0,h,0);
  a.piece(new T.TorusGeometry(.05,.011,6,12),gold,.097,0,0);
  a.oval(0,.091,0,.073,.012,.073,0xffe3a4);
}
function hoe(a) {
  // +Y runs up the shaft from the iron socket. The cutting edge is
  // perpendicular to the handle and moves along with both hands.
  a.piece(new T.CylinderGeometry(.022,.024,1.44,10),0x9b6335,0,.72,0);
  a.piece(new T.CylinderGeometry(.038,.045,.14,10),steel,0,.058,0);
  a.piece(new T.CylinderGeometry(.028,.028,.28,10),oak,0,1.26,0);
  for(const h of [.138,1.13,1.39])a.piece(new T.CylinderGeometry(.036,.036,.019,10),gold,0,h,0);
  a.piece(new T.BoxGeometry(.265,.041,.16),steel,0,.014,.063);
  a.piece(new T.BoxGeometry(.287,.026,.04),0xbecad3,0,.004,.144);
}

// Pose the load and hands first. Solve two equal arm segments to the grip
// in the same local frame, so changes in stature never separate the fingers
// from the tool, handle or crate. All instances share one mesh per part.
export function gestures(root,artist,instances,upload) {
  const parts=[];
  function make(key,build,n=12) {
    const a=artist(true);
    build(a);
    const m=instances(a.finish(),n,'work-'+key,true);
    root.add(m);
    parts.push(m);
    return m;
  }
  const sleeve=make('sleeve',a=>{
    a.piece(new T.CylinderGeometry(.077,.064,1,10),0xffedcb,0,0,0);
    a.oval(0,.4,0,.084,.26,.084,0xffedcb);
    a.piece(new T.CylinderGeometry(.079,.077,.179,12),0xcfa675,0,-.42,0);
  },32);
  const forearm=make('forearm',a=>{
    a.piece(new T.CylinderGeometry(.06,.042,1,10),skin,0,0,0);
    a.piece(new T.CylinderGeometry(.051,.049,.12,10),oak,0,-.33,0);
    a.oval(0,-.48,0,.054,.22,.061,skin);
  },32);
  const trousers=make('thigh',a=>a.oval(0,0,0,.091,.63,.088,0x383138));
  const boots=make('boots',a=>{
    a.piece(new T.CylinderGeometry(.077,.051,1,10),0x47302a,0,0,0);
    a.piece(new T.CylinderGeometry(.082,.082,.11,10),oak,0,.33,0);
    a.oval(0,-.45,.045,.071,.166,.138,0x342425);
  });
  const tool=make('hoe',hoe),cup=make('cup',tankard),box=make('crate',crate);
  const cargo={};
  for(const key of ['fruit','bread','flour','tea'])cargo[key]=make(key,a=>{
    if(key==='fruit') {
      for(let i=-1;i<=1;i++)for(const s of sides)
        a.oval(i*.126,.115,s*.073,.072,.076,.072,i===s?0xa2ba3d:0xca4233);
    } else if(key==='bread') {
      for(let i=-1;i<=1;i++) {
        a.oval(i*.131,.113,0,.078,.088,.154,0xe39640);
        for(const s of sides)a.oval(i*.131,.19,s*.052,.052,.014,.018,0xffd882);
      }
    } else if(key==='flour') {
      for(const s of sides) {
        a.oval(s*.092,.132,0,.108,.142,.135,0xe2c497);
        a.piece(new T.CylinderGeometry(.046,.023,.048,9),0xf5deaf,s*.092,.276,0);
        a.piece(new T.CylinderGeometry(.039,.039,.023,9),oak,s*.092,.253,0);
      }
    } else for(const s of sides) {
      a.piece(new T.BoxGeometry(.188,.175,.29),0x27585b,s*.102,.111,0);
      a.piece(new T.BoxGeometry(.192,.183,.032),gold,s*.102,.111,0);
    }
  });
  const up=new T.Vector3(0,1,0),stamp=new T.Object3D(),matrix=new T.Matrix4();
  const shoulder=new T.Vector3(),wrist=new T.Vector3(),elbow=new T.Vector3(),axis=new T.Vector3();
  const base=new T.Vector3(),grip=new T.Vector3(),bend=new T.Vector3();
  const pose=new T.Matrix4();
  function emit(mesh) {
    stamp.updateMatrix();
    mesh.setMatrixAt(mesh.count++,matrix.multiplyMatrices(pose,stamp.matrix));
  }
  function segment(mesh,a,b) {
    axis.subVectors(a,b);
    stamp.scale.set(1,axis.length(),1);
    stamp.position.lerpVectors(a,b,.5);
    stamp.quaternion.setFromUnitVectors(up,axis.normalize());
    emit(mesh);
  }
  function draw(p,person) {
    pose.copy(person.matrix);
    const seat=!!p.seat,lean=.41*(p.work??0),offset=seat?p.seat/person.scale.y-.61:0;
    stamp.rotation.set(0,0,0);
    stamp.scale.setScalar(1);
    if(p.load) {
      stamp.position.set(0,1.015+.016*Math.sin(p.step)*p.stride,.363);
      emit(box);emit(cargo[p.load]);
    } else if(seat) {
      stamp.position.set(.154-.12*p.sip,1.07+offset+.383*p.sip,.324-.092*p.sip);
      stamp.rotation.x=-.61*p.sip;
      emit(cup);
    } else {
      base.set(.197,.56-.468*p.work,.958+.038*p.work);
      grip.set(-.387,.61+.34*p.work,-.681+.094*p.work).normalize();
      stamp.position.copy(base);
      stamp.quaternion.setFromUnitVectors(up,grip);
      emit(tool);
    }
    for(const s of sides) {
      shoulder.set(s*.209,.65+offset+.657*Math.cos(lean),.657*Math.sin(lean));
      if(seat) {
        base.set(s*.11,.635+offset,0);
        elbow.set(s*.139,.553,.325);
        wrist.set(s*.142,.066,.302);
        segment(trousers,base,elbow);
        segment(boots,elbow,wrist);
        if(s===1)wrist.set(.25-.12*p.sip,1.07+offset+.373*p.sip,.324-.092*p.sip);
        else wrist.set(-.205,1.07+offset,.337);
      } else if(p.load)wrist.set(s*.225,.98+.016*Math.sin(p.step)*p.stride,.366);
      else wrist.copy(base).addScaledVector(grip,s===1?.76:1.19);
      axis.subVectors(wrist,shoulder);
      const reach=axis.length();
      axis.normalize();
      bend.set(s*.52,-1,-.43);
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      elbow.lerpVectors(shoulder,wrist,.5).addScaledVector(bend,Math.sqrt(Math.max(.003,.105-reach*reach*.25)));
      segment(sleeve,shoulder,elbow);
      segment(forearm,elbow,wrist);
    }
    stamp.scale.setScalar(1);
    stamp.rotation.set(lean,0,0);
    stamp.position.set(0,.65+offset-.65*Math.cos(lean),-.65*Math.sin(lean));
    stamp.updateMatrix();
    return matrix.multiplyMatrices(pose,stamp.matrix);
  }
  return {draw,reset(){for(const m of parts)m.count=0;},upload(){parts.forEach(upload);}};
}
