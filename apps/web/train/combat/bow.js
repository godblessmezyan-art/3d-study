import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bowCharge} from './armory.js';

const smooth=x=>T.MathUtils.smoothstep(x,0,1);

// The same pose drives the hands, limbs, nocked arrow and string. The
// fingers continue back briefly while the released string springs forward.
export function bowPose(f,now){
  const {action:a,nock}=f;
  if(nock){
    const t=bowCharge(nock.kind,now-nock.start);
    return {raise:smooth(t*2.6),pull:t,hand:t,arrow:true,kick:0};
  }
  if(!['attack','heavy','tech'].includes(a?.kind))return;
  const elapsed=now-a.start-(a.windup||0);
  if(elapsed<0){
    const t=smooth(1+elapsed/a.windup);
    return {raise:smooth(t*2.6),pull:t,hand:t,arrow:true,kick:0};
  }
  const hold=1-smooth((elapsed-115)/330),power=a.charge??1;
  if(!hold)return;
  return {raise:smooth(power*2.6)*hold,pull:power*(1-smooth(elapsed/70)),
    hand:power*hold,arrow:false,kick:smooth(elapsed/80)*hold*(.32+.68*power)};
}

// forge-skybound.py exports a straight gold cord between the two tip gems.
// Replace just that cord and bake one shared morph for the bending limbs.
const tipX=-.116,tipY=.819;
export function prepareBow(model){
  model.traverse(m=>{
    if(!m.isMesh)return;
    const g=m.geometry,p=g.attributes.position;
    if(m.material.name==='Electrum'){
      const cord=i=>Math.abs(p.getX(i)-tipX)<.003&&Math.abs(p.getZ(i))<.003&&Math.abs(Math.abs(p.getY(i))-tipY)<.003;
      const indices=g.index.array,keep=[];
      for(let i=0;i<indices.length;i+=3){
        if(!cord(indices[i])||!cord(indices[i+1])||!cord(indices[i+2]))keep.push(indices[i],indices[i+1],indices[i+2]);
      }
      g.setIndex(keep);
    }
    const bent=p.clone();
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),flex=smooth((Math.abs(y)-.17)/(tipY-.17));
      bent.setXY(i,p.getX(i)-.105*flex,y-Math.sign(y)*.085*flex);
    }
    g.morphAttributes.position=[bent];
    m.updateMorphTargets();
  });
}

// The origin is the nock and local +Z points down the shaft.
const arrowLength=.94;
export function createArrow(tech=false,trail=false){
  const parts=[],trim=tech?0x74ffda:0xffc458;
  function part(g,color,z){
    g.rotateX(Math.PI/2).translate(0,0,z);
    const tint=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  part(new T.CylinderGeometry(.011,.012,.86,8),0xb66331,.43);
  for(const z of [.025,.205,.234,.816,.854])part(new T.CylinderGeometry(.014,.014,.024,8),trim,z);
  for(let i=0;i<3;i++){
    part(new T.BoxGeometry(.033,.128,.005).translate(.02,0,0).rotateZ(-.13).rotateY(i*2.094),
      i===0?0xfff2c0:0x22ceb8,.117);
  }
  part(new T.ConeGeometry(.043,.102,4).scale(1,1,.56),0xe8fbff,arrowLength-.051);
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const arrow=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true}));
  if(trail){
    const streak=new T.Mesh(new T.ConeGeometry(.041,1.2,8).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:trim,transparent:true,opacity:.54,depthWrite:false,blending:T.AdditiveBlending}));
    streak.position.z=-.42;
    arrow.add(streak);
  }
  return arrow;
}

// Ease the near-camera model into the world-space flight path. The arrow
// tip is the simulated position, while the rest of the mesh trails it.
export function placeArrow(arrow,travel,first,manual){
  const emerge=1-smooth(travel/4);
  const near=first?1-smooth(travel/2):0;
  if(manual)arrow.translateY(-.14*emerge);
  if(first){
    arrow.translateX(-.10*emerge);
    arrow.translateZ(.93*emerge);
    arrow.rotateY(-.48*near);
    arrow.rotateX(-.09*near);
  }
  arrow.scale.setScalar(1-.44*near);
  arrow.translateZ(-arrowLength*arrow.scale.z);
  if(arrow.children.length)arrow.children[0].visible=travel>2;
}

export function nockPoint(out,pull){
  return out.set(tipX-.56*pull,.142,-.045);
}

export function rigBow(model,foreground){
  const geometry=new T.CylinderGeometry(.0034,.0034,1,6);
  const material=new T.MeshBasicMaterial({color:0xffe3a1});
  const arrow=createArrow(),limbs=[];
  model.traverse(m=>{if(m.morphTargetInfluences)limbs.push(m);});
  const cords=[new T.Mesh(geometry,material),new T.Mesh(geometry,material)];
  if(foreground){
    foreground(material);
    foreground(arrow.material);
    for(const part of [...cords,arrow])part.layers.set(1);
  }
  arrow.rotation.y=Math.PI/2;
  model.add(...cords,arrow);
  const axis=new T.Vector3(0,1,0),span=new T.Vector3();
  return {pose(pose){
    const pull=pose?.pull||0;
    for(const m of limbs)m.morphTargetInfluences[0]=pull;
    arrow.visible=!!pose?.arrow;
    const nock=nockPoint(arrow.position,pull);
    if(!arrow.visible)nock.z*=pull;
    for(const [i,cord] of cords.entries()){
      span.set(tipX-.105*pull,(i?1:-1)*(tipY-.085*pull),0).sub(nock);
      cord.position.copy(nock).addScaledVector(span,.5);
      cord.scale.y=span.length();
      cord.quaternion.setFromUnitVectors(axis,span.normalize());
    }
  },dispose(){
    geometry.dispose();material.dispose();
    arrow.geometry.dispose();arrow.material.dispose();
  }};
}
