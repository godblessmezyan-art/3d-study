import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Grip is the origin. The bore runs along -Z. Bake all stationary metalwork
// into one vertex-coloured mesh, keeping only the magazine and flash separate.
export function forgeRifle(){
  const gun=new T.Group(),parts=[];
  gun.name='GEO-rifle';
  const gold=0xefbd65,steel=0x344b57,wood=0x793e2a,jade=0x217577,crystal=0x75ffff;
  function piece(g,c,x,y,z){
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    g.translate(x,y,z);
    const rgb=new T.Color(c),data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3)rgb.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g);
  }
  const box=(w,h,d,c,y,z,x=0)=>piece(new T.BoxGeometry(w,h,d),c,x,y,z);
  const barrel=(r,d,c,z,y=.104)=>piece(new T.CylinderGeometry(r,r,d,12).rotateX(Math.PI/2),c,0,y,z);
  const band=(z,r=.049)=>barrel(r,.014,gold,z);
  function bake(name){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.4}));
    mesh.name=name;
    for(const g of parts)g.dispose();
    parts.length=0;
    gun.add(mesh);
    return mesh;
  }
  box(.067,.16,.075,wood,0,0);
  box(.074,.015,.081,gold,-.066,0);
  box(.085,.086,.31,wood,.089,.19);
  box(.092,.11,.024,gold,.085,.33);
  box(.108,.119,.361,steel,.09,-.11);
  box(.113,.022,.36,gold,.145,-.11);
  box(.114,.068,.30,jade,.09,-.11);
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)piece(new T.OctahedronGeometry(1).scale(.018,.03,.046),i===1?crystal:gold,side*.055,.092,-.21+i*.098);
    box(.012,.018,.26,gold,.066,-.387,side*.039);
  }
  barrel(.045,.31,jade,-.425);
  barrel(.029,.41,steel,-.668);
  for(let i=0;i<6;i++)band(-.313-.048*i);
  for(const z of [-.58,-.72,-.84])band(z,.035);
  barrel(.044,.09,steel,-.864);
  band(-.902);
  box(.014,.064,.022,gold,.161,-.78);
  box(.016,.014,.025,crystal,.196,-.78);
  for(const z of [-.19,.004]){
    box(.058,.066,.029,gold,.17,z);
    barrel(.056,.028,gold,z,.215);
  }
  barrel(.047,.29,steel,-.102,.215);
  barrel(.055,.045,gold,.034,.215);
  barrel(.048,.01,0x102532,.058,.215);
  barrel(.036,.01,jade,.064,.215);
  piece(new T.OctahedronGeometry(1).scale(.008,.015,.009),crystal,0,.215,.07);
  bake('Starforged');
  box(.078,.166,.093,jade,0,0);
  box(.084,.026,.1,gold,-.076,0);
  box(.079,.012,.097,crystal,-.04,0);
  bake('Cell').position.set(0,-.04,-.183);
  const flame=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    color:0xffcf65,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  flame.position.set(0,.104,-.973);
  flame.name='Flash';
  flame.visible=false;
  gun.add(flame);
  return gun;
}

export function riflePose(model,a,now,reduced,localElapsed){
  const t=a?T.MathUtils.clamp((now-a.start)/(a.end-a.start),0,1):0;
  const shot=['attack','tech','heavy'].includes(a?.kind);
  const elapsed=localElapsed??(shot?now-a.start-(a.windup||0):Infinity);
  const reload=a?.kind==='reload'?T.MathUtils.smoothstep(t,.06,.35)*(1-T.MathUtils.smoothstep(t,.56,.81)):0;
  const flash=model.getObjectByName('Flash');
  flash.visible=elapsed>=0&&elapsed<82&&!reduced;
  if(flash.visible){
    const size=.103*(1-elapsed/95);
    flash.scale.set(size,size*.73,size*2.3);
    flash.rotation.z=elapsed*.12;
  }
  const cell=model.getObjectByName('Cell');
  cell.position.y=-.04-.27*reload;
  cell.rotation.x=-.24*reload;
  const kick=reduced||elapsed<0?0:Math.exp(-elapsed/54);
  return {kick,reload,tilt:a?.kind==='reload'?Math.sin(t*Math.PI):0};
}
