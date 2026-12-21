import * as T from 'three';
import { compactKit, kit, paints, skyline } from './heritage/atelier.js';
import { buildDawn } from './heritage/dawn.js';
import {riseAt} from './heritage/hill.js';
import { landmarkGeometry, guardian, harbour } from './landmarks.js';
import {nearby, randomAt} from './atlas.js';

const palettes=[
  [0xf2dbb6,0x325581,0xfbc367,0x995446],
  [0xe0f0ff,0x419bb4,0x95ffee,0x7869cf],
  [0xc5ae81,0x316e61,0x91ffd1,0x609567],
  [0xadc6d8,0xeafcff,0x84dcff,0x506786],
  [0xf0be7c,0xe0a834,0xffec8c,0x24908e],
  [0x54404b,0x251b32,0xff6637,0x953526],
  [0xfff8e7,0x2863a1,0xffda77,0xc35b3b],
  [0x908e85,0x696864,0xd0adff,0x696548],
];
const TAU=Math.PI*2;
// At 640 x 360 across the lake these details are narrower than a pixel.
// Preserve silhouettes, the stained glass and major gold ornaments.
const dryDetails=new Set(['cordon','oriel','produce','grain','promenade','shade','post','reveal','board','cask']);
const frontage=new Set(['casement','balcony','flowerBox']);
export function createCivilization(scene,daylight){
  const stone=new T.MeshStandardMaterial({roughness:.73});
  // Metric masonry coordinates keep the joint spacing uniform on scaled
  // instances, including tapered towers. Derivatives suppress distant moiré.
  stone.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 masonry; varying float patina;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      masonry=(instanceMatrix*vec4(position,1.)).xyz;
      patina=.75+.25*smoothstep(-.5,.24,position.y);`);
    shader.fragmentShader='varying vec3 masonry; varying float patina;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 lattice=vec2(masonry.x*.73+masonry.z*.67,masonry.y*1.61);
      float axis=length(fwidth(lattice));
      lattice.x+=.49*floor(lattice.y);
      vec2 joint=abs(fract(lattice)-.5);
      float mortar=1.-.27*smoothstep(.445,.49,max(joint.x,joint.y));
      vec2 blockID=fract(floor(lattice)*vec2(.1103,.1576));
      float fleck=fract(dot(blockID,blockID.yx+.311)*551.5);
      float facing=.77+.23*abs(sin(masonry.x*.073+masonry.z*.131));
      diffuseColor.rgb*=patina*facing*mix(mortar*(.76+.36*fleck),1.,smoothstep(.65,2.,axis));`);
  };
  const fabric=new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide});
  const relic=new T.MeshStandardMaterial({roughness:.65,metalness:.09});
  const jewel=new T.MeshStandardMaterial({roughness:.27,metalness:.4,emissive:0x2f1d4a});
  const lanterns=new T.MeshStandardMaterial({roughness:.32,color:0xffedc2,emissive:0xffb95f});
  const lights=new T.MeshBasicMaterial({color:0xffffff});
  const trim=new T.MeshStandardMaterial({metalness:.26,roughness:.35});
  daylight?.bind(trim,.28);
  // Radial grounding under the buildings, independent of sun and time of day.
  const occlusion=new T.ShaderMaterial({
    uniforms:{sunward:{value:scene.userData.sunDirection || new T.Vector3(0,1,0)}},
    vertexShader:`uniform vec3 sunward;varying vec2 v;varying float fade;void main(){
      v=uv*2.-1.;
      vec4 p=instanceMatrix*vec4(position,1.);
      float reach=min(11.,length(instanceMatrix[0].xyz))*(.26+.74*max(0.,1.-sunward.y));
      p.xz-=sunward.xz*reach*(.55-.4*dot(position.xz,sunward.xz));
      vec4 eye=modelViewMatrix*p;
      fade=1.-smoothstep(115.,510.,-eye.z);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying vec2 v;varying float fade;void main(){
      gl_FragColor=vec4(.09,.058,.044,.49*fade*(1.-smoothstep(.31,1.,length(v))));
    }`,
    transparent:true,depthWrite:false,
  });
  const crown=new T.IcosahedronGeometry(1,4);
  const coords=crown.attributes.position;
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i), y=coords.getY(i), z=coords.getZ(i);
    const f=1+.16*Math.sin(5*x+4*z)*Math.cos(7*y)+.13*Math.sin(11*z+7*y)
      +.075*Math.cos(22*x+21*z-4*y)+.053*Math.sin(54*x-23*y+11*z);
    coords.setXYZ(i,x*f,y*f*.76,z*f);
  }
  crown.computeVertexNormals();
  const leaves=new T.MeshLambertMaterial();
  leaves.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 canopy;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncanopy=position;');
    shader.fragmentShader='varying vec3 canopy;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float lit=.62+.38*smoothstep(-.65,.53,canopy.y);
      vec3 f=fract(floor(canopy*32.)*vec3(.177,.367,.853));
      diffuseColor.rgb*=lit*(.85+.48*fract(1204.1*dot(f,f.zxy+.73)));`);
  };
  const heritage=paints(scene.userData.atmosphere?.storm), distant=skyline(), compact=compactKit();
  daylight?.bind(heritage.materials.rose,.53);
  daylight?.bind(heritage.materials.render,.13);
  daylight?.bind(heritage.materials.promenade,.12);
  daylight?.bind(heritage.materials.clay,.09);
  const shapes={
    ...kit(),
    ...landmarkGeometry(),
    crown,
    lantern:new T.LatheGeometry([[.18,-.49],[.39,-.34],[.46,.24],[.32,.46],[.12,.5]].map(p=>new T.Vector2(...p)),10),
    post:new T.LatheGeometry([[.64,0],[.65,.08],[.46,.12],[.44,.19],[.22,.24],[.14,.86],[.24,.9],[.22,.96],[.52,.999]].map(p=>new T.Vector2(...p)),12),
    shade:new T.PlaneGeometry(2,2).rotateX(-Math.PI*.5),
    wall:new T.BoxGeometry(), tower:new T.CylinderGeometry(.98,1,1,16),
    roof:new T.LatheGeometry([[1,0],[1.05,.04],[.96,.08],[.72,.19],[.35,.53],[.02,1]].map(p=>new T.Vector2(...p)),16),
    dome:new T.LatheGeometry([[1,0],[1.1,.14],[1.14,.28],[1.08,.44],[.9,.62],[.54,.78],[.24,.9],[.02,1]].map(p=>new T.Vector2(...p)),18),
    gold:new T.CylinderGeometry(1,1,1,16), lamp:new T.BoxGeometry(), ball:new T.SphereGeometry(1,10,8),
    ring:new T.TorusGeometry(1,.033,6,48), spike:new T.ConeGeometry(1,1,8),
    gable:new T.CylinderGeometry(.009,.83,1,4,1,false,Math.PI*.25)
  };
  function city(s,far){
    const [stoneColor,roof,gold,tile]=palettes[s.kind];
    const group=new T.Group(), batches={}, obstacles=[], details=[], adaptive=[],hands=[];
    const o=new T.Object3D(),c=new T.Color();
    let iter=0;
    const rand=()=>randomAt(++iter,s.i,s.j+541);
    function part(name,color,x,y,z,w,h,d,angle=0,tilt=0,lean=0){
      const detail=frontage.has(name);
      const trim=!far && s.id==='0,0' && Math.hypot(x,z)>150 &&
        (name==='rib' || name==='board' || name==='cask' || name==='produce' ||
          name==='pennant' || name==='linen' || name==='awning' && h<1 || name==='limestone' && Math.max(w,h,d)<3.5);
      const cell=detail?55:name==='cordon'?96:trim?96:0;
      // Isolate thin mullions, brackets and battens. Keep the wide ledges
      // casting shadows, but avoid sub-texel slivers in the sun and lake.
      const slender=s.id==='0,0' && !far && name==='rib' &&
        ((w<.36 && d<.36) || (h<.36 && (w<.36 || d<.36)));
      const bin=cell?name+':'+Math.floor(x/cell)+':'+Math.floor(z/cell):slender?'rib:trim':name;
      const poses=batches[bin]??=[];
      o.position.set(x,y,z);o.rotation.set(tilt,angle,lean,'YXZ');
      o.scale.set(w,h,d);o.updateMatrix();
      poses.push([o.matrix.clone(),c.setHex(color).clone()]);
    }
    const block=(x,z,w,d=w,a=0)=>{
      obstacles.push([x,z,w+.25,d+.25,Math.sin(a),Math.cos(a)]);
      if(far) return;
      const plaza=s.id==='0,0' && Math.hypot(x,z)<134;
      // A horizontal blob would cut through the slope and hover over the
      // downhill street. Use the shadow map and contact pass there.
      if(plaza && Math.hypot(x,z)+Math.max(w,d)*2>61) return;
      const lift=plaza?riseAt(x,z)+.095:0;
      part('shade',0xffffff,x,lift+.062,z,w*1.98,1,d*1.98,a);
    };
    function tower(x,z,r,h,base=0,hero=false){
      const spire=h*([.46,.54,.61,.6,.33,.74,.33,.3][s.kind]);
      const y=base+h;
      part('tower',stoneColor,x,base+h/2,z,r,h,r);
      part('tower',stoneColor,x,y-1,z,r*1.12,3,r*1.12);
      part('gold',gold,x,y+.64,z,r*1.15,.56,r*1.15);
      part('tower',roof,x,y-2.7,z,r*1.16,1.1,r*1.16);
      if(!far) {
        part('gold',gold,x,y-h*.42,z,r*1.05,.74,r*1.05);
        part('gold',tile,x,base+h*.1,z,r*1.04,1.2,r*1.04);
      }
      part(s.kind===4||s.kind===6?'dome':'roof',hero?gold:roof,x,y+.9,z,r*1.15,spire,r*1.15);
      part('gold',gold,x,y+spire,z,.16,5,.16);
      part('ball',gold,x,y+spire+.7,z,.75,.94,.75);
      if(!far) for(let j=0;j<8;j++){
        const a=j*TAU/8;
        const u=Math.cos(a),v=Math.sin(a);
        part('wall',stoneColor,x+u*r,base+h*.46,z+v*r,r*.13,h*.92,r*.19,-a);
        const b=a+.39;
        const px=x+Math.cos(b)*r, pz=z+Math.sin(b)*r;
        part('wall',0x213041,px,y-h*.24,pz,.29,h*.24,r*.35,-b);
        part('lamp',gold,px,y-h*.24,pz,.34,h*.21,r*.20,-b);
        if(r>6) {
          part('wall',0x384356,px,y-h*.668,pz,.25,h*.23,r*.31,-b);
          part('lamp',gold,px,y-h*.67,pz,.32,h*.19,r*.15,-b);
          part('spike',gold,x+u*r*1.14,y+r*.69,z+v*r*1.14,.8,r*1.8,.8);
        }
      }
      if(!base) block(x,z,r);
    }
    function house(x,z,h,angle){
      const w=7,d=9;
      part('wall',stoneColor,x,h*.5,z,w,h,d,angle);
      const cap=rand()<.54?tile:roof;
      part('gable',cap,x,h+2.7,z,w,5.6,d,angle);
      if(!far){
        const u=Math.cos(angle),v=Math.sin(angle);
        part('wall',0x513e39,x+3.52*u,1.6,z-3.52*v,.12,3.2,1.9,angle);
        part('wall',tile,x+2*v,h+3.3,z+2*u,.85,4.4,.95,angle);
        part('wall',tile,x,h*.42,z,w+.24,.3,d+.2,angle);
        for(const side of [-1,1]) part('wall',tile,x+3.43*u+side*4.32*v,h*.5,z-3.43*v+side*4.32*u,.39,h,.39,angle);
      }
      if(!far) {
        part('wall',roof,x,h-.5,z,w+.35,.5,d+.35,angle);
        for(const k of [-1,1]) part('lamp',gold,x+3.51*Math.cos(angle)+k*2*Math.sin(angle),h*.66,z-3.51*Math.sin(angle)+k*2*Math.cos(angle),.14,1.9,1.25,angle);
      }
      block(x,z,4.6);
    }
    if(s.kind===0) buildDawn(s,part,block,far);
    else legacyDistricts();
    function legacyDistricts(){
      // The port opens onto a processional street. Neighbourhoods occupy
      // the blocks between concentric walks and four radial boulevards.
      const k=s.kind, {sin,cos,PI}=Math;
      const avenue= k===5 ? 0x39303a : k===3 ? 0xc7dde4 : k===2 ? 0x978362 : 0xbaa286;
      for(let i=0;i<4;i++){
        const a=TAU*i/4;
        part('wall',avenue,88*cos(a),.05,88*sin(a),110,.14,10,-a);
      }
      if(![1,3,5].includes(k)) for(let r=46;r<=111;r+=21) part('ring',avenue,0,.14,0,r,r,.35,0,PI/2);
      if([4,6].includes(k)) for(let i=0;i<16;i++) {
        const a=TAU*(i+.5)/16, x=cos(a),z=sin(a);
        tower(x*116,z*116,5.2,18+rand()*10);
        if(i%4===3) continue;
        const b=TAU*(i+1)/16;
        part('wall',stoneColor,114*cos(b),6,114*sin(b),3,12,46,-b);
        part('wall',roof,114*cos(b),12,114*sin(b),3.7,.6,46,-b);
        for(let m=-5;m<=5;m++){
          const u=114*cos(b)-4*m*sin(b),v=114*sin(b)+4*m*cos(b);
          if(!far) part('wall',stoneColor,u,13,v,3,2,2.2,-b);
          block(u,v,2);
        }
      }
      if(![1,3,5].includes(k)) for(let i=0;i<3;i++){
        const r=56+21*i,n=24+i*8;
        for(let j=0;j<n;j++){
          if(j%(n/4)===0) continue;
          const a=TAU*j/n;
          if(k===7 || (k===2&&j%2)){
            if(j%3===0) continue;
            const u=cos(a)*r,v=sin(a)*r,h=8+rand()*18;
            part('tower',stoneColor,u,h/2,v,1.5,h,1.5);
            part('gold',tile,u,h,v,2,1,2);
            block(u,v,1.5);
            if(j%4===2) part('wall',stoneColor,u,h+1,v,4,2,8,-a,rand()*.24);
          } else house(cos(a)*r,sin(a)*r,7+rand()*8+3*(2-i),-a);
        }
      }
      // Match the city's silhouette to the inhabited biome, with the largest
      // landforms behind the waterfront and the smaller houses at its foot.
      if(k===1){
        // Linked floating observatories, pierced by a levitating armillary.
        const platforms=[[0,66,0,42],[-72,41,81,29],[12,46,-94,32],[-58,94,-53,23],[37,27,74,24]];
        for(const [x,y,z,r] of platforms){
          part('tower',stoneColor,x,y,z,r,5,r);
          part('gold',gold,x,y+2.7,z,r+1,.8,r+1);
          for(let tier=1;tier<5;tier++){
            const radius=r*Math.pow(.78,tier);
            part('gold',tier%2?roof:gold,x,y-2-tier*4,z,radius,2.1,radius);
          }
          part('gem',gold,x,y-30,z,3,11,3);
          part('roof',roof,x,y-2,z,r,29,r,0,PI);
          part('ring',gold,x,y-7,z,r+4,r+4,15,0,PI/2);
          const count=r===42?12:7;
          for(let j=0;j<count;j++){
            const b=TAU*j/count,u=x+.78*r*cos(b),v=z+.78*r*sin(b);
            part('tower',stoneColor,u,y+11,v,1.3,18,1.3);
            part('gold',gold,u,y+20,v,2,.8,2);
            part('gold',gold,u,y+4,v,2,2,2);
            const delta=PI/count, span=.78*r*sin(delta), run=.78*r*cos(delta);
            part('arch',stoneColor,x+run*cos(b+delta),y+20-span,z+run*sin(b+delta),span,span,12,PI/2-b-delta);
          }
          part('gold',stoneColor,x,y+21,z,r*.88,2,r*.88);
          if(x!==0){
            const a=Math.atan2(z,x),length=Math.hypot(x,z);
            part('dome',roof,x,y+22,z,r*.78,23,r*.78);
            part('spike',gold,x,y+52,z,1.5,20,1.5);
            for(const dz of [-3,0,3]){
              part('wall',dz?gold:stoneColor,x*.5,(y+66)*.5+(dz?4:2),z*.5+dz,Math.hypot(length,y-66),dz?.5:2,dz?.6:7,-a,0,Math.atan2(y-66,length));
            }
          }else{
            for(let j=0;j<4;j++) part('ring',j%2?gold:roof,0,124,0,32+j*3,32+j*3,26,PI/2+j*.54,j*.7);
            part('ball',gold,0,124,0,13,14,13);
          }
        }
        for(let j=-3;j<=3;j++) {
          if(!j) continue;
          tower(-72,34*j,7,28+rand()*21);
          house(79,28*j,8,PI);
        }
      }else if(k===3){
        // A stepped fortress on a rectangular curtain wall, ice needles behind.
        for(let j=-7;j<=7;j++) {
          const h=28+rand()*56+Math.max(0,75-Math.abs(j)*15);
          part('spike',j%2?0x729bc2:0xa2d4e5,-65,h/2,j*13,16,h,14,.22,0,.19);
          block(-65,13*j,10);
        }
        for(let i=0;i<4;i++){
          const w=112-i*20,d=139-i*28;
          part('wall',i%2?tile:stoneColor,-10,10+19*i,0,w,19,d);
          part('wall',roof,-10,20+19*i,0,w+3,2.4,d+3);
          const front=w/2-10;
          for(let j=-3;j<=3;j++){
            const z=j*d*.122,y=11+19*i;
            if(i || j) {
              part('wall',0x233850,front+.1,y,z,.5,9,4.1);
              part('arch',gold,front+.55,y+4,z,2.1,2.1,2.8,PI/2);
              for(const side of [-1,1]) part('lamp',gold,front+.33,y,z+side*.81,.22,8.5,1.12);
            }
            if(!i && !j) continue;
            for(const side of [-1,1]){
              const v=z+side*3.1;
              part('wall',stoneColor,front+.7,y-.6,v,2,19,1.6);
              part('spike',gold,front+.7,y+11,v,1.28,5,1.28);
            }
          }
          for(const side of [-1,1]){
            const z=side*(d/2-4);
            tower(front,z,5.8,28+5*i,19*i);
            if(!i) block(front,z,6);
            for(let j=0;j<5;j++){
              const u=-10+w*(j-2)/5;
              part('wall',tile,u,10+19*i,side*d*.504,3,19,2);
              part('spike',gold,u,23+19*i,side*d*.504,1.62,6.4,1.62);
            }
          }
        }
        block(-10,0,56,69.5);
        for(const side of [-1,1]) for(let j=0;j<4;j++){
          const x=46-29*j,z=side*67,h=36+rand()*19;
          part('wall',tile,x,h/2,z,16,h,16);
          for(const side of [-1,1]) {
            part('wall',stoneColor,x+8,h/2,z+side*6,2,h,2);
            part('lamp',gold,x+8.26,h*.72,z+side*2,1,h*.27,1.55);
          }
          part('wall',stoneColor,x,h-2,z,18,2.6,18);
          part('gable',roof,x,h+11,z,18,23,18);
          block(x,z,8);
          for(let m=-1;m<2;m++) house(x+m*9,side*100,8+rand()*4,PI/2);
        }
        for(let j=-1;j<=1;j++)tower(-8,j*18,8,j===0?47:25,78);
      }else if(k===5){
        // Basalt organ pipes and a glowing caldera. A crown of leaning obsidian
        // slabs parts on the east, keeping the port-to-furnace sightline open.
        for(let j=0;j<41;j++){
          const a=.37+j*(TAU-.74)/40,r=64+rand()*21,x=r*cos(a),z=r*sin(a);
          const h=19+rand()*42+72*Math.max(0,-cos(a));
          part('tower',j%2?roof:stoneColor,x,h*.48,z,8,h,8,-a,0,.11);
          part('spike',roof,x,h+7,z,8,24,8,-a,0,.11);
          part('gold',gold,x,h*.72,z,8.47,1.4,8.47);
          part('lamp',gold,x+7.8,h*.37,z,1,h*.52,2);
          block(x,z,8);
        }
        for(let j=0;j<4;j++){
          const r=49-j*7;
          part('tower',roof,0,6+j*11,0,r,11,r);
          part('gold',gold,0,11+j*11,0,r+.65,1.5,r+.65);
        }
        block(0,0,44);
        for(let j=0;j<11;j++){
          const a=j*TAU/11;
          part('spike',roof,22*cos(a),64,22*sin(a),6,43,6,-a,0,-.39);
        }
        part('dome',gold,0,45,0,16,14,16);
        for(const sign of [-1,1])for(let j=-3;j<4;j++) house(j*18,sign*116,12,PI/2);
      }else if(k===2){
        part('tower',0x654730,0,41,0,13,82,13);
        for(let i=0;i<21;i++){
          const a=i*2.4,length=39+18*sin(3*a);
          part('sleeve',i%2?0x66422b:0x705639,12*cos(a),33,12*sin(a),3.6,75,4,-a,0,.14);
          part('sleeve',0x654730,length*.48*cos(a),5,length*.48*sin(a),4,length,4,-a,0,1.23);
          if(!far) part('gem',0x7bf8cf,16*cos(a),28+7*sin(4*a),16*sin(a),.9,2,.9);
        }
        block(0,0,14);
        for(let j=0;j<22;j++){
          const a=j*2.4,r=21+rand()*48,y=65+54*rand();
          const x=cos(a)*r,z=sin(a)*r;
          const len=Math.hypot(r,y-52);
          part('tower',0x674730,x/2,(52+y)/2,z/2,3.8,len,3.8,-a,0,-Math.atan2(r,y-52));
          part('crown',j%2?0x587639:0x22624d,x,y,z,29,20,26,a);
          for(let m=0;m<5;m++){
            const phi=TAU*m/5,dx=x+19*cos(phi),dz=z+19*sin(phi);
            part('crown',m%2?0x639347:0x8da953,dx,y+8*rand(),dz,16,13,15,phi+a);
            if(!far) {
              const angle=a+phi;
              part('crown',0x6ba45a,dx+13*cos(angle),y+6,dz+13*sin(angle),8,7,10,phi);
            }
            const vine=27+rand()*24;
            if(!far) part('gold',0x527a47,dx,y-17,dz,.4,vine,.4);
          }
          part('tower',0x765738,cos(a)*15,6,sin(a)*15,3,34,3,-a,0,1.1);
        }
        for(const y of [34,49,66]){
          part('ring',gold,0,y,0,19,19,30,0,PI/2);
          part('gold',tile,0,y-1,0,19,1.8,19);
        }
      } else if(k===7){
        guardian(part,block,far);
      } else {
        for(let i=0;i<3;i++){
          const radius=50-4*i;
          part('tower',stoneColor,0,3+6*i,0,radius,6,radius);
          part('gold',gold,0,6+6*i,0,radius+.6,.62,radius+.6);
        }
        block(0,0,40);
        tower(-4,0,k===4?24:14,k===4?74:85,18,true);
        const n=k===4?6:11;
        for(let i=0;i<n;i++){
          const a=TAU*(i+.5)/n;
          const r=k===4?35:31;
          tower(r*cos(a),r*sin(a),k===4?5:7.5,37+rand()*24-12*cos(a),18,k===4&&i%2===0);
        }

      }
      if(k===4){
        for(const [x,z,r] of [[0,-167,43],[-102,-129,28],[33,169,35]]){
          part('gable',0xe9af65,x,r,z,2*r,2*r,2*r);
          part('gable',gold,x,1.85*r,z,.34*r,.34*r,.34*r);
          block(x,z,r);
        }
      }
      if(k===6){
        tower(115,-125,7,59);
        part('lamp',0xffe5a8,115,60,-125,13.5,7,13.5);
        harbour(part,far);
      }
      if(k===3 || k===4 || k===5) {
        const x=k===3?46.1:k===4?21:49.2;
        const y=k===4?18:0;
        const accent=k===3?0x285179:k===5?0x94240e:roof;
        const dark=0x201c24;
        part('wall',dark,x,y+6,0,.55,12,9);
        part('ball',dark,x+.14,y+12,0,.42,4.6,4.6);
        part('arch',gold,x+.48,y+12,0,5,5,6,PI/2);
        for(const side of [-1,1]){
          part('gold',gold,x+.48,y+6,side*5,.52,12,.52);
          part('wall',accent,x+.23,y+10,side*9,.61,16,4);
          part('wall',gold,x+.68,y+10,side*9,.14,12,.45);
          part('gem',gold,x+.84,y+11,side*9,.34,3,1.56);
        }
      }
      // Groves follow contour bands around the walls, avoiding the airstrip,
      // the shore, the four roads and the outer farms.
      if(k!==5&&k!==7) for(let j=0;j<157;j++) {
        const a=TAU*rand(), r=124+rand()*87, x=r*cos(a),z=r*sin(a);
        if(Math.abs(z)<11 || Math.abs(x)<9 || (x>125&&Math.abs(z)<35) ||
          (k===6&&x>134) || (k===4&&(Math.abs(z)>90||j%2===0)) ||
          (r>140&&r<190&&Math.cos(a*5)<-.14)) continue;
        const lush=rand(), h=6+9*rand();
        if(far && j>=46 || obstacles.some(([u,v,w,d])=>Math.abs(x-u)<w+2.6&&Math.abs(z-v)<d+2.6)) continue;
        if(k===3) {
          for(let m=0;m<3;m++){
            const w=2.6-.52*m;
            part('spike',k===3?0xd2eef1:0x405e41,x,h*(.48+m*.17),z,w,h*.59,w);
          }
        } else {
          const leaf=lush>.78 ? 0xc6a03a : lush>.43?0x71974a:0x486632;
          part('crown',leaf,x,h*.71,z,h*.31,h*.46,h*.34,TAU*lush);
          if(!far) part('crown',leaf,x+1.8,h*.58,z-1,h*.24,h*.32,h*.22,TAU*lush);
        }
        part('tower',0x54361e,x,h*.28,z,.37,h*.56,.37);
        if(!far) part('shade',0xffffff,x,.084,z,6,1,5);
        block(x,z,.37);
      }
      // Village fields and market stalls inside the port.
      for(let i=0;i<5;i++) {
        const a=TAU*(i+.54)/5;
        if(k===4||k===7||(k===6&&cos(a)>.1)) continue;
        const x=165*cos(a),z=165*sin(a);
        for(let j=-1;j<=1;j++) house(x+j*14,z,5+rand()*3,-a);
        if(k===2){
          for(let row=0;row<10;row++) part('wall',row%2?0xd3ad54:0xb49544,x,z>0?.31:.24,z-Math.sign(z)*(10+row*2),37,.5,1.8);
        }
      }
      for(const sign of [-1,1]){
        tower(124,sign*15,3.5,18);
        for(let i=0;i<5;i++){
          const x=60+14*i,z=sign*9;
          part('wall',0x754427,x,1.1,z,8,2.2,4);
          part('gable',i%2?tile:gold,x,5,z,9,2.7,6);
          for(const m of [-1,1]) part('tower',0x65361a,x+m*3.8,2,z,.18,4,.18);
          block(x,z,4,2);
        }
        for(let i=0;i<5;i++){
          const x=129+16*i,z=sign*31;
          const bronze=0x443429;
          part('post',bronze,x,0,z,.86,5.36,.86);
          part('gold',gold,x,1.02,z,.43,.16,.43);
          part('gold',gold,x,5.39,z,.55,.14,.55);
          part('lantern',0xfff3da,x,6.04,z,1.06,1.31,1.06);
          part('roof',bronze,x,6.61,z,.67,.87,.67);
          part('ball',gold,x,7.42,z,.14,.22,.14);
          if(!far){
            for(let j=0;j<6;j++){
              const a=j*PI/3;
              part('rope',bronze,x+.46*cos(a),6,z+.46*sin(a),.04,1.27,.04);
            }
            for(const y of [5.58,6.54]) part('gold',bronze,x,y,z,.54,.08,.54);
            if(i%2===0){
              const u=x+1.24;
              part('wall',bronze,x+.96,5,z,2.32,.095,.09);
              part('wall',k===3?tile:roof,u,3.76,z,1.36,2.39,.065);
              for(const side of [-1,1])part('wall',gold,u+side*.57,3.76,z,.052,2.32,.086);
              part('gem',gold,u,3.86,z,.32,.67,.085);
            }
          }
          block(x,z,.53);
        }
      }
      part('wall',stoneColor,97,.12,0,145,.23,12);
      part('tower',stoneColor,172,.14,0,28,.27,28);
      for(const r of [22.8,24.6,26.5]) part('ring',r===24.6?roof:gold,172,.29,0,r,r,.76,0,PI/2);
      if(!far){
        for(let j=0;j<48;j++){
          const a=TAU*j/48;
          part('wall',gold,172+24.6*cos(a),.324,24.6*sin(a),j%4?1:2.1,.029,j%4?.12:.31,-a);
        }
        for(const side of [-1,1]){
          for(let i=0;i<5;i++){
            const x=60+14*i,z=9*side;
            for(let n=-3;n<=3;n++){
              part('wall',n%2?0xffe4ac:i%2?tile:roof,x+n*1.13,4.01,z-side*2.68,1.1,.74,.18);
              for(let j=0;j<2;j++) part('ball',[0xd78b38,0x8f3530,0x6b9236][(i+n+j+3)%3],x+n*1.07,2.31,z-side*(.46+j*.85),.44,.36,.4);
            }
          }
          part('wall',gold,98,.258,side*5.26,102,.02,.26);
          for(let n=0;n<16;n++) part('gem',roof,55+n*5.9,.266,side*4.62,.5,.02,.37);
        }
      }
    }
    const materials={...heritage.materials,hourHand:trim,minuteHand:trim,needle:trim,oriel:trim,post:trim,lantern:lanterns,crown:leaves,shade:occlusion,lamp:lights,gold:trim,ring:trim,arch:trim,
        sleeve:relic,hood:relic,robe:relic,gem:jewel,sail:fabric,deck:fabric,keel:fabric,rope:fabric};
    for(const [bin,poses] of Object.entries(batches)){
      const [key,i,j]=bin.split(':');
      let geometry=shapes[key];
      if(s.kind===0) {
        if(far) geometry=distant[key]||geometry;
        else if(key==='arch') geometry=shapes.localArch;
      }
      const mesh=new T.InstancedMesh(geometry,materials[key]||stone,poses.length);
      if(s.id==='0,0' && dryDetails.has(key)) mesh.layers.set(1);
      mesh.name=bin;
      poses.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.castShadow=mesh.receiveShadow=!far && key!=='lamp'&&key!=='shade';
      if(['rotor','street','court','square','fruit','grain','promenade','produce'].includes(key)) mesh.castShadow=false;
      if(key==='hourHand' || key==='minuteHand'){
        hands.push({mesh,poses,period:key==='hourHand'?12:1});
      } else if(bin==='rib:trim' || bin==='pennant'){
        mesh.castShadow=false;
        mesh.layers.set(1);
        if(key==='pennant') details.push({mesh,key,x:91,z:0});
      } else if(j!==undefined && key!=='cordon' && !frontage.has(key)) {
        mesh.castShadow=false;
        mesh.layers.set(1);
        details.push({mesh,key,x:(Number(i)+.5)*96,z:(Number(j)+.5)*96,outer:true});
      } else if(frontage.has(key)) {
        mesh.castShadow=false;
        mesh.layers.set(1);
        details.push({mesh,key,x:(Number(i)+.5)*55,z:(Number(j)+.5)*55});
      } else if(s.id==='0,0' && compact[key]){
        // Preserve the full extent even if the first frame uses the
        // cheaper geometry. Vine clusters are culled per plot in flight.
        mesh.computeBoundingSphere();
        adaptive.push({mesh,key});
      }
      group.add(mesh);
    }
    // Index rotated, padded footprints, including long walls and grape
    // rows. A walking step needs only one cell even at a seam.
    const grid=new Map();
    for(const obstacle of obstacles){
      const [x,z,w,d,sn,cs]=obstacle;
      const dx=Math.abs(cs)*w+Math.abs(sn)*d, dz=Math.abs(sn)*w+Math.abs(cs)*d;
      for(let i=Math.floor((x-dx)/24);i<=Math.floor((x+dx)/24);i++)
        for(let j=Math.floor((z-dz)/24);j<=Math.floor((z+dz)/24);j++){
          const key=i+64*j;
          if(!grid.has(key)) grid.set(key,[]);
          grid.get(key).push(obstacle);
        }
    }
    return {s,far,group,obstacles:grid,details,adaptive,hands};
  }
  const active=new Map();
  const rotation=new T.Matrix4(),hand=new T.Matrix4();
  // Retain only the alternate LOD of the home port, and only until its
  // region unloads. Detached groups never participate in collision tests.
  let standby;
  function release(record){
    for(const child of record.group.children) child.dispose();
  }
  function remove(record){
    scene.remove(record.group);
    release(record);
    if(record.s.id==='0,0' && standby){release(standby);standby=null;}
    active.delete(record.s.id);
  }
  return {
    shapes,masonry:heritage.materials,
    capitalModel(){
      const current=active.get('0,0');
      if(!current) return;
      if(!current.far) return current.group;
      standby??=city(current.s,false);
      standby.group.position.copy(current.group.position);
      return standby.group;
    },
    update(x,z,ox,oz,time,night,low,height=0,hour=9){
      heritage.update(night,time);
      lights.color.setScalar(.081+night*3.3);
      lanterns.emissiveIntensity=.24+night*2.8;
      for(const record of active.values()){
        const s=record.s;
        if(Math.hypot(s.x-x,s.z-z)>1780) remove(record);
        else record.group.position.set(s.x-ox,s.y,s.z-oz);
      }
      for(const s of nearby(x,z,1720)){
        const dist=Math.hypot(s.x-x,s.z-z);
        let item=active.get(s.id);
        const range=s.id==='0,0'?(low?382:570):(low?545:745);
        const far=dist>range+(item?.far===false?50:0);
        if(!item || item.far!==far){
          if(item && s.id==='0,0'){
            scene.remove(item.group);
            const prior=item;
            item=standby??city(s,far);
            standby=prior;
          } else {
            if(item) remove(item);
            item=city(s,far);
          }
          scene.add(item.group);
          active.set(s.id,item);
        }
        for(const {mesh,poses,period} of item.hands){
          rotation.makeRotationX(TAU*hour/period);
          poses.forEach(([pose],i)=>mesh.setMatrixAt(i,hand.multiplyMatrices(pose,rotation)));
          mesh.instanceMatrix.needsUpdate=true;
        }
        for(const detail of item.details){
          const flowers=detail.key==='flowerBox', flags=detail.key==='pennant';
          const reach=detail.outer?(low?103:154):flags?160:flowers?(low?0:71):low?58:104;
          detail.mesh.visible=Math.hypot(x-s.x-detail.x,z-s.z-detail.z,height-s.y-12)<reach;
          detail.mesh.geometry=low && compact[detail.key] ? compact[detail.key] : shapes[detail.key];
        }
        for(const {mesh,key} of item.adaptive){
          const {center,radius}=mesh.boundingSphere;
          const near=Math.hypot(x-s.x-center.x,z-s.z-center.z,height-s.y-center.y)-radius;
          const simple=key==='cordon'?near>(low?24:76):low||near>90;
          mesh.geometry=simple?compact[key]:shapes[key];
        }
        item.group.position.set(s.x-ox,s.y,s.z-oz);
      }
    },
    blocked(x,z,margin=0){
      for(const {s,obstacles} of active.values()){
        const dx=x-s.x,dz=z-s.z;
        const cell=obstacles.get(Math.floor(dx/24)+64*Math.floor(dz/24));
        if (cell?.some(([u,v,w,d,sn,cs])=>
          Math.abs((dx-u)*cs-(dz-v)*sn)<w+margin && Math.abs((dx-u)*sn+(dz-v)*cs)<d+margin)) return true;
      }
      return false;
    },
    dispose(){
      for(const record of active.values()) remove(record);
      heritage.dispose();
      for(const resource of [stone,trim,lights,lanterns,leaves,fabric,relic,jewel,occlusion,...Object.values(distant),...Object.values(compact),...Object.values(shapes)]) resource.dispose();
    }
  };
}
