import * as T from 'three';
import {randomAt} from '../atlas.js';
import {ground} from '../land.js';
import {pasture,penPoint} from './plan.js';
import {flock} from './workday.js';

const sides=[-1,1],tau=Math.PI*2;
const gold=0xf1b64b,hide=0x493032,cream=0xffebc5,coal=0x281c22;

// A scalloped fleece, dark points, swept horns and the brass bell of
// Golden Ear. Keep the poll and hocks articulated even on a grazing stop.
function fleece(a) {
  const g=new T.SphereGeometry(1,32,22),p=g.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.023*Math.sin(16*x+5*z)*Math.sin(15*z+9*y)+.017*Math.cos(14*y-4*x);
    p.setXYZ(i,x*(.303-.038*y)*r,y*.335*r,z*.545*r);
  }
  g.computeVertexNormals();
  a.piece(g,0xf4dbb5,0,.645,0);
  for(let i=0;i<77;i++) {
    const h=.99-1.79*i/77,r=Math.sqrt(1-h*h),t=i*2.39996;
    const w=.071+randomAt(i,72)*.047;
    a.oval(.264*r*Math.sin(t),.645+.288*h,.474*r*Math.cos(t),w,w*.95,w*1.18,
      h<-.46?0xd9bd94:i%3?0xf9e5bd:0xffedcc);
  }
  a.oval(0,.63,-.519,.097,.158,.102,0xe4c8a3);
}

function head(a) {
  a.oval(0,.078,.145,.183,.199,.255,cream);
  a.oval(0,.108,.355,.155,.173,.181,hide);
  a.oval(0,.037,.484,.119,.119,.161,hide);
  a.oval(0,-.004,.593,.096,.063,.071,coal);
  a.oval(0,.164,.455,.033,.071,.042,0xfaf0d9);
  a.oval(0,.237,.355,.154,.087,.131,cream);
  for(const s of sides) {
    a.oval(.112*s,.224,.322,.071,.075,.094,0xf7d9a8);
    a.oval(.132*s,.136,.431,.032,.035,.032,coal);
    a.oval(.151*s,.145,.448,.009,.009,.01,0xfff4c5);
    a.oval(.205*s,.154,.314,.123,.046,.064,hide,-s*.39);
    a.oval(.223*s,.148,.355,.088,.022,.022,0xc57970,-s*.37);
    a.oval(.044*s,.012,.646,.019,.012,.019,0x120e11);
  }
  a.piece(new T.CylinderGeometry(.189,.188,.075,16),0x236565,0,.072,.196,Math.PI*.458);
  a.piece(new T.CylinderGeometry(.034,.072,.106,10),gold,0,-.124,.218);
  a.oval(0,-.182,.218,.023,.026,.021,0xab6329);
}

function horns(a) {
  for(const s of sides) {
    const points=[];
    for(let i=0;i<=25;i++) {
      const u=i/25,t=u*5.28+.32,r=.16-.092*u;
      points.push(new T.Vector3(s*(.11+.127*u),.207+r*Math.sin(t),.33+r*Math.cos(t)));
    }
    a.curve(points,.034,0xb78b59);
    for(let j=0;j<21;j+=2) {
      const p=points[j];
      a.oval(p.x,p.y,p.z,.039,.04,.038,0xe0ba7f);
    }
  }
}

function leg(a) {
  a.oval(0,-.09,0,.079,.174,.085,0xe1c69d);
  a.piece(new T.CylinderGeometry(.062,.035,.273,9),hide,0,-.292,.005);
  a.oval(0,-.44,.021,.05,.053,.076,coal);
}

function grass(a) {
  const points=[],colors=[];
  const tint=new T.Color();
  // One small patch is repeated with independent rotations. Blade colours
  // darken at their roots and the gaps expose the natural ground.
  for(let j=0;j<106;j++) {
    const x=randomAt(j,41)*2-1,z=randomAt(j,42)*2-1;
    const u=randomAt(j,45)*tau,h=.07+.117*randomAt(j,38);
    tint.setHex(j%3===1?0x949844:0x648040);
    const dx=.018*Math.sin(u),dz=.018*Math.cos(u);
    points.push(x-dx,-.032,z-dz,x+dx,-.032,z+dz,x+dz*3,h,z-dx*3);
    for(const k of [.46,.46,1.26])colors.push(tint.r*k,tint.g*k,tint.b*k);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  a.piece(g,0xffffff,0,0,0);
  for(let i=0;i<4;i++) {
    const x=randomAt(i,26)*1.8-.9,z=randomAt(i,33)*1.8-.9;
    a.oval(x,.129,z,.037,.019,.038,i%2?0xffcc5e:0xffffdb);
  }
}

export function createFlock(root,artist,instances,upload,contactShadows) {
  const parts=[],stamp=new T.Object3D(),n=flock.length;
  function make(name,build,count=n,dynamic=true) {
    const a=artist(true);
    build(a);
    const model=instances(a.finish(),count,'pasture-'+name,true);
    root.add(model);
    if(dynamic)parts.push(model);
    return model;
  }
  const body=make('wool',fleece),poll=make('head',head),curls=make('horns',horns);
  const legs=make('legs',leg,4*n),shadow=contactShadows(root,n);
  shadow.name='pasture-shadow';
  parts.push(shadow);
  const meadow=make('grass',grass,99,false);
  meadow.castShadow=false;
  meadow.receiveShadow=true;
  for(let i=-4;i<=4;i++)for(let j=-5;j<=5;j++) {
    const {x,z}=penPoint(2*i,2*j);
    stamp.position.set(x-pasture.x,ground(x,z),z-pasture.z);
    stamp.rotation.set(0,randomAt(i,j+120)*tau,0);
    stamp.updateMatrix();
    meadow.setMatrixAt(meadow.count++,stamp.matrix);
  }
  upload(meadow);
  const pose=new T.Matrix4(),temp=new T.Matrix4();
  function place(part,x,y,z,pitch,yaw=0,sx=1,sy=1,sz=1) {
    stamp.position.set(x,y,z);
    stamp.rotation.set(pitch,yaw,0,'YXZ');
    stamp.scale.set(sx,sy,sz);
    stamp.updateMatrix();
    part.setMatrixAt(part.count++,temp.multiplyMatrices(pose,stamp.matrix));
  }
  return (animals,visible,ox,oz,low)=>{
    for(const m of parts) {m.count=0;m.castShadow=m!==shadow && !low;}
    meadow.position.set(pasture.x-ox,0,pasture.z-oz);
    meadow.visible=visible(meadow.position.x,pasture.y,meadow.position.z,16,low?56:95)!==Infinity;
    for(const p of animals) {
      const x=p.x-ox,z=p.z-oz;
      const distance=visible(x,p.y+.56,z,1.3,low?68:132);
      if(distance===Infinity)continue;
      stamp.position.set(x,p.y,z);
      stamp.rotation.set(0,p.yaw,p.recoil||0,'YXZ');
      stamp.scale.setScalar(p.scale);
      stamp.updateMatrix();
      pose.copy(stamp.matrix);
      const dy=-.305*p.rest+.013*Math.sin(p.step*2)*p.walk+.004*p.bob;
      const nod=1.29*p.graze+.036*p.bob+.12*p.rest;
      place(body,0,dy,0,.052*p.graze);
      place(poll,0,.644+dy,.34,nod,p.turn);
      if(p.ram)place(curls,0,.644+dy,.34,nod,p.turn);
      if(distance<36)place(shadow,0,.021,0,0,0,1.28,1,1.86);
      for(const s of sides)for(const fore of sides) {
        const angle=.41*p.walk*Math.sin(p.step)*s*fore+fore*p.rest*1.28;
        place(legs,s*.16,.494+dy,fore*.314,angle);
      }
    }
    for(const m of parts)upload(m);
  };
}
