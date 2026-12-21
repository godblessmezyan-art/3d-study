import * as T from 'three';
import {objects} from './ledger.js';

const gold=0xe2ae59,bronze=0x9e6434,ink=0x142f36,oak=0x633c28,stone=0x978777,jade=0x137568;
const box=(a,c,x,y,z,w,h,d,r=0)=>a.piece(new T.BoxGeometry(w,h,d),c,x,y,z,0,0,r);
const ring=(a,c,x,y,z,r,w)=>a.piece(new T.TorusGeometry(r,w,5,32),c,x,y,z);
const sides=[-1,1];
function sun(a,y,z,r) {
  ring(a,gold,0,y,z,r*.73,r*.065);
  for(let i=0;i<4;i++)box(a,gold,0,y,z,.08*r,(i%2?1.5:2.3)*r,.03,i*Math.PI/4);
  box(a,jade,0,y,z+.016,r*.66,r*.66,.05,Math.PI/4);
}

function board(a) {
  for(const s of sides) {
    box(a,oak,.91*s,.96,0,.13,2.16,.14);
    box(a,bronze,.91*s,.2,0,.17,.42,.18);
    box(a,ink,.55*s,2.12,0,1.18,.11,.66,-s*.2);
    box(a,gold,.55*s,2.12,.34,1.18,.043,.045,-s*.2);
  }
  for(let i=0;i<7;i++)box(a,i%2?0x76462c:oak,0,.78+.178*i,0,1.86,.172,.1);
  for(const y of [.65,1.96])box(a,ink,0,y,0,2.12,.106,.24);
  sun(a,2,.16,.19);
  for(const [x,y,w,h,r] of [[-.56,1.41,.42,.66,.06],[.54,1.32,.44,.72,-.1],[0,1.27,.58,.88,-.04]]) {
    box(a,0xf6d7a0,x,y,.079,w,h,.024,r);
    for(let i=0;i<6;i++)box(a,oak,x,y+h*(.27-i*.086),.094,w*(i===0?.4:i===5?.55:.72),i===0?.034:.013,.006,r);
    a.oval(x,y+h*.45,.11,.03,.03,.03,gold);
    a.oval(x+.05,y-h*.31,.11,.065,.065,.023,0x9c2f21);
  }
  return a.finish();
}
function stoneSign(a) {
  box(a,stone,0,.08,0,1.43,.37,1);
  box(a,ink,0,.32,0,1.28,.14,.84);
  box(a,stone,0,.92,0,1.06,1.24,.58);
  box(a,ink,0,.93,.3,.92,1.14,.061);
  box(a,stone,0,1.47,0,.72,.72,.55,Math.PI/4);
  for(const s of sides)box(a,gold,.43*s,.93,.34,.027,1.09,.024);
  sun(a,1.14,.36,.3);
  for(let j=-2;j<=2;j++)box(a,gold,j*.121,.6,.36,.063,.063,.03,Math.PI/4);
  return a.finish();
}

function coffer(artist) {
  const a=artist(true),b=artist(true);
  box(a,ink,0,.13,0,1.64,.24,.95);
  for(const s of sides) {
    box(a,oak,s*.77,.4,0,.095,.58,.94);
    box(a,ink,0,.4,s*.435,1.56,.55,.08);
    for(const h of [.19,.62])box(a,gold,0,h,.48*s,1.64,.05,.04);
    for(const x of [-.72,-.49,.49,.72]) {
      box(a,bronze,x,.4,s*.49,.093,.59,.052);
      for(const h of [.26,.54])a.oval(x,h,.52*s,.034,.034,.018,gold);
    }
    for(const x of [-.73,.73])box(a,bronze,x,.08,s*.397,.23,.2,.22);
    ring(a,gold,s*.82,.45,0,.12,.027);
  }
  box(a,gold,0,.48,.512,.285,.285,.045,Math.PI/4);
  box(a,jade,0,.48,.542,.172,.172,.026,Math.PI/4);
  // Local origin at the rear hinge, with the curved lid facing +Z.
  for(let j=0;j<=12;j++) {
    const angle=j*Math.PI/12;
    const y=.47*Math.sin(angle),z=.47+.47*Math.cos(angle);
    b.piece(new T.BoxGeometry(1.61,.128,.062),ink,0,y,z,-angle);
    for(const x of [-.74,-.49,.49,.74])
      b.piece(new T.BoxGeometry(.088,.138,.078),gold,x,y,z,-angle);
  }
  for(const s of sides)b.piece(new T.CylinderGeometry(.47,.47,.061,16,1,false,-Math.PI,Math.PI),
    oak,s*.77,0,.47,0,0,-Math.PI/2);
  box(b,gold,0,.012,.958,1.64,.069,.046);
  for(let i=0;i<18;i++) {
    const x=(i%6-2.5)*.229,z=(Math.floor(i/6)-1)*.239;
    const n=2+Math.round(1.5+Math.sin(i*7.86)*1.5);
    for(let j=0;j<n;j++)a.piece(new T.CylinderGeometry(.107,.107,.042,12),
      j%2?gold:0xd38d35,x+.013*Math.sin(i+j),.31+j*.042,z);
    a.piece(new T.TorusGeometry(.076,.009,4,12),0xffdc73,x,.30+n*.042,z,Math.PI/2);
  }
  sun(a,.49,-.38,.105);
  const base=a.finish(),lid=b.finish();
  lid.position.set(0,.68,-.47);
  base.add(lid);
  return {base,lid};
}

export function createRelics(scene,artist,adventure) {
  const {base,lid}=coffer(artist);
  const models={board:board(artist(true)),stone:stoneSign(artist(true)),chest:base};
  const spark=new T.Mesh(new T.OctahedronGeometry(.063),new T.MeshBasicMaterial({color:new T.Color(4,2.7,.74)}));
  spark.scale.y=1.9;
  for(const part of Object.values(models)) {
    part.traverse(mesh=>{mesh.castShadow=mesh.receiveShadow=true;});
    part.visible=false;
    scene.add(part);
  }
  scene.add(spark);
  let open=adventure.state.steps.ruin===2?1:0;
  return {
    update(p,ox,oz,dt,time,reduced) {
      spark.visible=false;
      for(const o of objects) {
        const mesh=models[o.key];
        mesh.visible=(p.x-o.x)**2+(p.z-o.z)**2<115**2 && (o.key!=='chest'||adventure.state.steps.ruin>0);
        if(!mesh.visible)continue;
        mesh.position.set(o.x-ox,o.y,o.z-oz);
        if(o.key==='chest') {
          const step=adventure.state.steps.ruin;
          if(step===2)open=reduced?1:Math.min(1,open+dt*1.6);
          lid.rotation.x=-1.93*open*open*(3-2*open);
          if(step===1) {
            spark.visible=true;
            spark.position.copy(mesh.position);
            spark.position.y+=1.55+(reduced?0:.073*Math.sin(time*2.1));
            spark.rotation.y=reduced?0:time*1.72;
          }
        }
      }
    },
    dispose() {
      for(const m of [...Object.values(models),spark]) {
        scene.remove(m);
        m.traverse(part=>{part.geometry.dispose();part.material.dispose();});
      }
    }
  };
}
