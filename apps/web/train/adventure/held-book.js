import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {foreground,gauntlet} from '../combat/first-person.js';

// A closed copy borrows the desk's title texture, but not the animated pages.
// Draw both hands on the same near layer as the first-person weapons.
export function createHeldBook(scene,cover){
  const root=new T.Group(),parts=[];
  function block(w,h,d,x,y,z,color){
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z),rgb=new T.Color(color);
    const colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g);
  }
  for(const sign of [-1,1])block(1,1.38,.032,0,0,sign*.077,0x123e40);
  block(.96,1.33,.125,0,0,0,0xffebb7);
  block(.058,1.38,.185,-.48,0,0,0x123a3e);
  for(const y of [-.59,-.53,.53,.59])block(.064,.018,.191,-.48,y,0,0xe6b061);
  for(const z of [-.036,.006,.037])block(.956,.005,.003,0,-.667,z,0xb39665);
  block(.079,.23,.01,.22,-.732,0,0xba3633);
  const body=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const face=new T.PlaneGeometry(.993,1.374);
  const paper=foreground(new T.MeshBasicMaterial({map:cover,color:0xfff6e5}));
  const cloth=foreground(new T.MeshStandardMaterial({vertexColors:true,roughness:.76,emissive:0x211819}));
  const palm=gauntlet(false),bracer=gauntlet(true);
  const binding=new T.Mesh(body,cloth),title=new T.Mesh(face,paper);
  title.position.z=.095;
  root.add(binding,title);
  for(const side of [-1,1]){
    const hand=new T.Mesh(palm,cloth),arm=new T.Mesh(bracer,cloth);
    hand.position.set(side*.526,-.375,.04);
    hand.rotation.set(.16,-side*.87,-side*.3);
    hand.scale.set(side*1.85,2.18,1.85);
    arm.position.set(side*.563,-.468,-.02);
    arm.rotation.set(-.36,0,side*.44);
    arm.scale.set(1.9,3.8,1.9);
    root.add(hand,arm);
  }
  for(const mesh of root.children)mesh.layers.set(1);
  root.name='随身书';
  scene.add(root);
  let lift=0;
  function draw(camera,b,dt,time,reduced){
    root.visible=!!b.holdingBook;
    if(!root.visible){lift=0;return;}
    lift=reduced?1:Math.min(1,lift+dt*4.8);
    const k=1-T.MathUtils.smoothstep(lift,0,1);
    const sway=reduced?0:b.walking?.009*Math.sin(time*7):.0025*Math.sin(time*2);
    const depth=.72,h=depth*2*Math.tan(camera.fov*Math.PI/360);
    root.scale.setScalar(h*Math.min(.235,camera.aspect*.49));
    root.position.set(h*sway,h*(-.157-.49*k+sway*.6),-depth)
      .applyQuaternion(camera.quaternion).add(camera.position);
    root.rotation.set(-.51-.35*k,-.1,-.047+sway,'YXZ');
    root.quaternion.premultiply(camera.quaternion);
  }
  return {draw,dispose(){
    root.removeFromParent();
    for(const part of [body,face,paper,palm,bracer,cloth])part.dispose();
  }};
}
