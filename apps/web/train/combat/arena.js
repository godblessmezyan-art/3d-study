import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {arena,arenaDistance,pillars,bays,sector} from './grounds.js';

const ivory=0xffefd1,stone=0xd9c9b7,shadow=0x958a84,gold=0xf1b453,lit=0xffde8d,
  blue=0x255d69,red=0x9b2941,bronze=0x467170;
const pi=Math.PI;
function build() {
  const model=new T.Group(),parts=[];
  model.name=arena.name;
  // Bake one stonework batch for the entire ring. Coordinates in a bay
  // use +Z towards the exterior, -Z towards the duelling ground.
  let angle=0;
  function add(geo,color,x,y,z,rz=0,rx=0) {
    if(geo.index)geo=geo.toNonIndexed();
    geo.deleteAttribute('uv');
    geo.rotateZ(rz).rotateX(rx).translate(x,y,z).rotateY(angle);
    const tint=new T.Color(color),rgb=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(geo);
  }
  const box=(color,x,y,z,w,h,d,a=0)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,a);
  const drum=(color,x,y,z,r,h,top=r,n=12)=>add(new T.CylinderGeometry(top,r,h,n),color,x,y,z);
  const jewel=(color,x,y,z,w,h,d,tilt=0)=>add(new T.OctahedronGeometry(1).scale(w,h,d),color,x,y,z,tilt);
  const orb=(color,x,y,z,w,h,d)=>add(new T.SphereGeometry(1,12,8).scale(w,h,d),color,x,y,z);
  const ring=(r,w,c,y=.049)=>add(new T.RingGeometry(r-w,r,144),c,0,y,0,0,-pi/2);
  drum(stone,0,-.084,0,19.7,.244,19.7,144);
  for(let r=2;r<17;r+=1.8)ring(r,.023,shadow);
  for(const r of [2.4,4.6,4.78,14.5,15,15.28])ring(r,.11,gold,.063);
  ring(4.56,2.15,blue,.055);
  ring(14.98,.35,blue,.05);
  for(let i=0;i<48;i++) {
    angle=i*pi/24;
    if(i%2===0)box(shadow,0,.044,10,.026,.009,10);
    jewel(lit,0,.069,14.82,.12,.016,.16);
    const long=i%6===0;
    if(i%2===0)jewel(long?lit:gold,0,.077,2.26,.28,.024,long?2.2:1.17);
    jewel(gold,0,.07,4.13,.09,.016,.18);
  }
  function knight(z) {
    // A patinated guardian holding a gilded spear and a sun-emblazoned shield.
    drum(shadow,0,.51,z,1.18,1.02,1.03,8);
    drum(gold,0,.92,z,1.09,.086,1.09,8);
    drum(ivory,0,1.11,z,1.15,.24,1.15,8);
    for(const side of [-1,1]) {
      drum(bronze,side*.24,1.89,z,.154,1.39,.21);
      orb(bronze,side*.24,1.34,z-.085,.195,.165,.34);
      orb(gold,side*.24,1.92,z-.09,.18,.205,.128);
      orb(bronze,side*.52,3.24,z,.29,.31,.31);
      orb(gold,side*.52,3.39,z,.31,.18,.31);
      box(bronze,side*.6,2.97,z-.21,.22,.82,.32);
      orb(bronze,side*.62,2.83,z-.41,.169,.154,.208);
      for(let k=0;k<5;k++)jewel(k%2?ivory:lit,side*(.62+k*.12),3.7-k*.16,z+.3,.215,.98-k*.05,.14,-side*(.36+k*.16));
    }
    drum(bronze,0,2.48,z,.57,.59,.37);
    drum(gold,0,2.74,z,.43,.093);
    drum(bronze,0,3.08,z,.37,.67,.55);
    orb(bronze,0,3.81,z,.342,.43,.32);
    drum(gold,0,3.88,z,.355,.074);
    box(blue,0,3.8,z-.301,.47,.085,.055);
    jewel(gold,0,3.87,z-.32,.065,.28,.084);
    jewel(gold,0,4.21,z,.113,.375,.336);
    drum(gold,.69,3.14,z-.51,.047,3.93);
    jewel(lit,.69,5.27,z-.51,.15,.46,.11);
    orb(gold,-.51,2.76,z-.56,.549,.66,.12);
    orb(blue,-.51,2.76,z-.605,.48,.585,.132);
    jewel(lit,-.51,2.76,z-.75,.145,.45,.045);
    jewel(lit,-.51,2.76,z-.76,.354,.13,.05);
  }
  function banner(z,color) {
    box(gold,0,6.64,z,1.96,.087,.11);
    box(color,0,5.31,z,1.46,2.6,.062);
    for(const s of [-1,1]) {
      box(gold,s*.67,5.31,z,.046,2.6,.078);
      box(lit,s*.26,5.02,z-.052,.065,.97,.036,-s*.55);
    }
    jewel(color,0,4.02,z,.73,.75,.031);
    jewel(lit,0,5.56,z-.066,.145,.72,.052);
    jewel(gold,0,5.56,z-.068,.454,.175,.066);
    jewel(blue,0,5.56,z-.13,.137,.137,.028);
  }
  for(const [i,p] of pillars.entries()) {
    angle=sector(i);
    const z=18.4;
    for(const [h,r,y,c] of [[.26,.83,.13,shadow],[.55,.71,.51,ivory],[.14,.76,.83,gold],
      [.2,.59,1,stone],[.17,.54,4.16,gold],[.28,.67,4.36,ivory],[.13,.73,4.55,gold]])drum(c,0,y,z,r,h);
    drum(ivory,0,2.6,z,.5,3.16,.405);
    for(let j=0;j<10;j++)drum(stone,.441*Math.sin(j*pi/5),2.6,z+.441*Math.cos(j*pi/5),.058,2.9,.039,6);
    box(ivory,0,4.71,z,1.44,.26,1.53);
    box(stone,0,6,z,1.01,2.49,1.32);
    box(gold,0,7.59,z,1.47,.16,1.56);
    drum(ivory,0,7.99,z,.42,.76,.26);
    jewel(gold,0,8.79,z,.29,.74,.29);
    if(p.statue)knight(16.92);
    else if(i%2===0)banner(17.46,i%4?red:blue);
    angle=i*2*pi/bays;
    const gate=i%6===0;
    if(!gate)for(let j=0;j<3;j++) {
      box(j===2?ivory:stone,0,.17+j*.16,16.59+j*.53,4.49,.34+j*.32,.59);
      box(gold,0,.32+j*.32,16.58+j*.53,4.49,.05,.63);
    }
    // Individual radial voussoirs around each opening, with a gold intrados.
    for(let j=0;j<15;j++) {
      const a=(j-7)*pi/15;
      box(j===7?gold:j%2?ivory:stone,2.13*Math.sin(a),4.78+2.13*Math.cos(a),18.23,.51,j===7?.88:.59,1.1,-a);
      box(lit,1.83*Math.sin(a),4.78+1.83*Math.cos(a),18.23,.41,.094,1.19,-a);
    }
    for(const [y,h,d,c] of [[7.14,.44,1.54,ivory],[7.37,.09,1.65,gold],[7.48,.16,1.81,stone]])box(c,0,y,18.25,4.86,h,d);
    if(gate) {
      orb(gold,0,7.32,17.34,.75,.75,.18);
      orb(blue,0,7.32,17.25,.62,.62,.19);
      for(let j=0;j<4;j++)jewel(lit,0,7.32,17.03,.143,j%2?.45:.84,.06,j*pi/4);
      for(const s of [-1,1]) {
        box(gold,s*1.29,7.92,18.28,.069,3.61,.069);
        jewel(lit,s*1.29,9.87,18.28,.127,.33,.127);
        box(s>0?red:blue,s*1.29+.52,9.21,18.28,1.05,.63,.054);
        jewel(lit,s*1.29+.52,9.21,18.23,.13,.227,.045);
      }
    }
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.71}));
  mesh.castShadow=mesh.receiveShadow=true;
  model.add(mesh);
  return model;
}

export function createArena(scene) {
  let model;
  return {update(p,ox,oz) {
    const near=arenaDistance(p.x,p.z)<620;
    if(!model && near){model=build();scene.add(model);}
    if(model) {
      model.visible=near;
      model.position.set(arena.x-ox,arena.y,arena.z-oz);
    }
  },dispose() {
    model?.removeFromParent();
    model?.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
  }};
}
