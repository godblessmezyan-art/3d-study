import * as T from 'three';
import {surface} from '../airspace.js';
import {counters,marketOpen} from './daily.js';

const brass=0xdaad54,oak=0x71432c,rim=0x373334,pine=0xb47642,teal=0x12615d;
const pi=Math.PI,sides=[-1,1];
const plank=(a,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>a.piece(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
const axle=(a,c,x,y,z,r,len,n=10)=>a.piece(new T.CylinderGeometry(r,r,len,n),c,x,y,z,0,0,pi/2);
const ring=(a,c,x,y,z,r,t)=>a.piece(new T.TorusGeometry(r,t,5,22),c,x,y,z,0,pi/2);

export function wheel(a) {
  ring(a,oak,0,0,0,.393,.046);
  ring(a,rim,0,0,0,.426,.018);
  axle(a,oak,0,0,0,.105,.17);
  for(const s of sides) axle(a,brass,.092*s,0,0,.061,.031);
  for(let i=0;i<6;i++)plank(a,pine,0,0,0,.041,.757,.033,i*pi/6);
  return a.finish();
}
export function frame(a) {
  axle(a,rim,0,0,0,.064,1.46);
  for(const s of sides) {
    plank(a,oak,s*.24,.139,-.105,.085,.103,1.55,.14);
    plank(a,oak,s*.24,.36,-.773,.064,.067,.55,.92);
    plank(a,oak,s*.24,.503,-.89,.067,.071,.26);
    axle(a,brass,s*.24,.503,-.995,.048,.085);
    for(let i=0;i<3;i++) {
      plank(a,i===2?teal:pine,s*.518,.267+i*.13,0,.052,.119,1.35);
      plank(a,oak,0,.267+i*.13,s*.675,1.12,.119,.052);
    }
    for(const t of sides) {
      plank(a,oak,s*.527,.384,t*.615,.088,.533,.083);
      plank(a,brass,s*.527,.643,t*.615,.098,.041,.098);
    }
    plank(a,brass,s*.552,.56,0,.016,.024,1.34);
  }
  plank(a,pine,0,.186,0,1.036,.085,1.34);
  // A small pennant and a brass sun buckle identify the relay at a distance.
  a.piece(new T.CylinderGeometry(.019,.024,1.37,7),oak,-.498,1.08,-.606);
  a.oval(-.498,1.797,-.606,.047,.061,.047,brass);
  for(let j=0;j<5;j++)plank(a,j===1?brass:teal,-.498+.04*Math.sin(j),1.54,-.66-j*.078,.018,.307-j*.041,.089,0,.34*Math.cos(j));
  a.piece(new T.CylinderGeometry(.108,.108,.035,12),brass,0,.348,.723,pi/2);
  return a.finish();
}
export function bales(a) {
  for(let i=0;i<5;i++) {
    const z=i===4?0:i<2?.292:-.292;
    const x=i===4?0:i%2?.223:-.223,y=i===4?.98:.614;
    a.oval(x,y,z,.273,.325,.329,i%2?0xb99564:0xe2bd7d);
    a.oval(x,y+.31,z,.115,.106,.112,0xd6af73);
    a.piece(new T.CylinderGeometry(.082,.097,.064,8),oak,x,y+.273,z);
  }
  return a.finish();
}
function honeyBarrel(a) {
  const profile=[[.31,.23],[.36,.31],[.405,.63],[.405,.76],[.36,1.08],[.31,1.16]];
  for(let i=0;i<16;i++)a.piece(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),1,
    i*pi/8,pi/8-.009),i%2?0xb06a35:0x904723,0,0,0);
  for(const [y,r] of [[.315,.364],[.467,.392],[.931,.392],[1.07,.366]]) {
    a.piece(new T.CylinderGeometry(r,r,.066,16,1,true),rim,0,y,0);
    a.piece(new T.CylinderGeometry(r+.002,r+.002,.014,16,1,true),brass,0,y,0);
  }
  a.piece(new T.CylinderGeometry(.327,.327,.042,16),pine,0,1.15,0);
  a.piece(new T.CylinderGeometry(.072,.072,.052,10),oak,.16,1.19,0);
  for(const s of sides) {
    a.piece(new T.CylinderGeometry(.156,.156,.022,6),brass,s*.411,.725,0,0,0,pi/2);
    a.piece(new T.CylinderGeometry(.117,.117,.026,6),teal,s*.425,.725,0,0,0,pi/2);
    for(const [z,y] of [[0,.77],[.039,.705],[-.039,.705]])
      a.piece(new T.CylinderGeometry(.034,.034,.03,6),brass,s*.435,y,z,0,0,pi/2);
  }
  return a.finish();
}
function rolls(a) {
  for(let i=0;i<5;i++) {
    const y=i<3?.686:1.001,z=.384*(i<3?i-1:i-3.5);
    axle(a,[teal,0x964046,0xd8aa66,0x628e94,0x824269][i],0,y,z,.195,1.004);
    for(const s of sides) {
      axle(a,brass,s*.309,y,z,.202,.044);
      axle(a,oak,s*.512,y,z,.072,.062);
    }
  }
  return a.finish();
}

// Drop a striped, weighted blind over the produce after closing. The
// stall, canopy and footprint stay exactly where they are during the day.
function blind(a,east) {
  const width=east?4.63:3.73,height=east?2.23:2.44;
  const depth=east?1.62:1.13;
  for(let j=-6;j<=6;j++) {
    const x=j*width/13;
    plank(a,j%2?0x295657:0x356664,x,height*.51,depth,.002+width/13,height,.078,0,.089*(j%2?1:-1));
    plank(a,brass,x,.244,depth+.053,width/13,.035,.027);
  }
  for(const s of sides){
    plank(a,0x204f51,s*width*.5,height*.51,depth*.5,.067,height,depth);
    plank(a,oak,s*width*.32,height*.51,depth+.06,.062,height,.04);
    plank(a,brass,s*width*.32,height*.59,depth+.09,.091,.112,.035);
  }
  axle(a,oak,0,.096,depth,.061,width+.14);
  axle(a,oak,0,height,depth,.097,width+.16);
  plank(a,brass,0,1.22,depth+.084,.315,.315,.021,0,0,pi/4);
  plank(a,teal,0,1.22,depth+.106,.232,.232,.021,0,0,pi/4);
  return a.finish();
}

// A light travelling with a patrol should not change the number of
// lights and force the whole world to recompile its material programs.
export function patrolLight(a) {
  a.piece(new T.TorusGeometry(.065,.01,4,12),brass,0,-.036,0);
  for(const y of [-.11,-.304])a.piece(new T.CylinderGeometry(.107,.103,.025,6),brass,0,y,0);
  a.piece(new T.CylinderGeometry(.037,.108,.061,6),rim,0,-.081,0);
  a.piece(new T.CylinderGeometry(.088,.079,.19,6),new T.Color(5.4,2.52,.57),0,-.206,0);
  for(let i=0;i<6;i++)plank(a,oak,.087*Math.sin(i*pi/3),-.207,.087*Math.cos(i*pi/3),.012,.216,.012);
  const model=a.finish();
  model.material.dispose();
  model.material=new T.MeshBasicMaterial({vertexColors:true});
  return model;
}

export function createFreight(root,capacity,artist,instances,upload) {
  const make=(shape,n,label,shadow=true)=>{
    const mesh=instances(shape,n,'freight-'+label,shadow);
    mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  };
  const body=make(frame(artist(true)),capacity,'frame');
  const wheels=make(wheel(artist(true)),capacity*2,'wheels');
  const sacks=make(bales(artist(true)),capacity,'bales');
  const cloth=make(rolls(artist(true)),capacity,'rolls');
  const honey=make(honeyBarrel(artist(true)),capacity,'honey');
  const curtains={town:make(blind(artist(true),false),4,'town',false),
    city:make(blind(artist(true),true),8,'city',false)};
  const parts=[body,wheels,sacks,cloth,honey,...Object.values(curtains)];
  const pivot=new T.Object3D(),spin=new T.Matrix4(),wheelPose=new T.Matrix4();
  const drapes=counters.map(c=>({...c,z:c.z+c.side*.24,y:surface(c.x,c.z)}));
  return (carts,visible,ox,oz,hour,low,cityReady)=>{
    for(const m of parts)m.count=0;
    for(const c of carts) {
      const x=c.x-ox,z=c.z-oz;
      if(visible(x,c.y+1,z,2.6,low?115:218)===Infinity)continue;
      const dx=Math.sin(c.yaw),dz=Math.cos(c.yaw);
      const left=surface(c.x-dz*.656,c.z+dx*.656),right=surface(c.x+dz*.656,c.z-dx*.656);
      const rear=surface(c.x-dx,c.z-dz),front=surface(c.x+dx,c.z+dz);
      pivot.position.set(x,(left+right)*.5+.444,z);
      pivot.rotation.set(-Math.atan2(front-rear,2),c.yaw,Math.atan2(right-left,1.312),'YXZ');
      pivot.updateMatrix();
      body.setMatrixAt(body.count++,pivot.matrix);
      const load=c.cargo==='蜂蜜'?honey:/药草|染布|山茶|茶叶|边关邮袋/.test(c.cargo)?cloth:sacks;
      load.setMatrixAt(load.count++,pivot.matrix);
      for(const s of sides) {
        spin.makeRotationX(c.travel/.444).setPosition(.656*s,0,0);
        wheels.setMatrixAt(wheels.count++,wheelPose.multiplyMatrices(pivot.matrix,spin));
      }
    }
    for(const c of drapes) {
      if(marketOpen(c.owner,hour) || c.owner==='city' && !cityReady) continue;
      const x=c.x-ox,z=c.z-oz;
      if(visible(x,c.y+1,z,3,low?160:228)===Infinity)continue;
      pivot.position.set(x,c.y,z);
      pivot.rotation.set(0,c.yaw,0);
      pivot.updateMatrix();
      const m=curtains[c.owner];
      m.setMatrixAt(m.count++,pivot.matrix);
    }
    for(const m of parts) {
      m.castShadow=!low && m!==curtains.city && m!==curtains.town;
      upload(m);
    }
  };
}
