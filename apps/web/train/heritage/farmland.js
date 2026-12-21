import * as T from 'three';
import {canopyMaterial} from '../wildlife/canopy.js';

// X points along the axle; the four vanes form one shared, rigid rotor.
function rotor() {
  const geometry=new T.BufferGeometry(),vertices=[],uv=[],index=[];
  for(let vane=0;vane<4;vane++){
    const a=vane*Math.PI/2,c=Math.cos(a),s=Math.sin(a),base=vane*4;
    for(const [r,t,u,v] of [[.01,-.02,0,0],[.01,.025,1,0],[1,.23,1,1],[1,-.02,0,1]]) {
      vertices.push(.013*u,c*r-t*s,s*r+t*c);
      uv.push(u,v);
    }
    index.push(base,base+1,base+2,base,base+2,base+3);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Ground the outer ring below the terrain. Uneven verges transition to
// furrows without a vertical lip or an artificial perimeter shadow.
export function fieldGeometry(n) {
  const g=new T.PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    const boundary=Math.max(Math.abs(x),Math.abs(z))>.499;
    const variation=Math.sin(x*14+z*6)*Math.cos(16*z+3*x);
    p.setY(i,boundary?-.36:.64+.13*variation);
  }
  if(n>4) {
    // A handful of overlapping sheaves break the lip of the planted bed.
    // Append to the same batch, keeping distant plots as just the ground.
    const positions=Array.from(p.array),indices=Array.from(g.index.array);
    for(let j=0;j<16;j++) {
      const dir=j*Math.PI*.5, along=.33*Math.sin(7.71*j);
      const x=.394*Math.cos(dir)-along*Math.sin(dir);
      const z=.394*Math.sin(dir)+along*Math.cos(dir);
      for(let k=0;k<6;k++){
        const a=k*2.4+j, u=Math.cos(a),v=Math.sin(a),i=positions.length/3;
        const h=1.39+.42*Math.sin(j*3.9+k);
        positions.push(x-v*.009,-.03,z+u*.009,x+v*.009,-.03,z-u*.009,
          x+u*.019,h,z+v*.019);
        indices.push(i,i+1,i+2);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.deleteAttribute('normal');
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

// A planted ridge with sloping shoulders. The distant mesh uses this same
// profile above the ridge to retain the dark bands of foliage in flight.
function ridge() {
  const g=new T.BufferGeometry();
  const points=[];
  for(const x of [-.5,.5]) for(const [y,z] of [[0,-.5],[1,-.22],[1,.22],[0,.5]])
    points.push(x,y,z);
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex([0,1,4,1,5,4,1,2,5,2,6,5,2,3,6,3,7,6,0,3,1,3,2,1,4,5,7,7,5,6]);
  g.computeVertexNormals();
  return g;
}

// A span of three vines between two stakes. Boughs, leaf sprays and
// clusters all use the same two existing canopy cells in one draw call.
export function cordon(compact=false) {
  const p=[],uv=[],tint=[],indices=[];
  const V=T.Vector3, shade=new T.Color();
  function point(v,u,w,colour,gain,bark=false) {
    p.push(...v);
    uv.push((.025+.95*u)/3,((bark?0:1)+.025+.95*w)/2);
    tint.push(...shade.setHex(colour).multiplyScalar(gain));
    return p.length/3-1;
  }
  for(let j=0;j<3;j++) {
    const x=(j-1)/3;
    // Two successive bends carry each woody stem onto the lower wire.
    let prev;
    for(const [y,dx,r] of [[.08,0,.061],[.65,-.11,.044],[1.04,.11,.027]]) {
      if(compact && y===.65) continue;
      const ring=[];
      for(let i=0;i<=3;i++) {
        const a=i*2*Math.PI/3;
        const k=point(new V(x+(dx+r*Math.cos(a))/4,y,r*Math.sin(a)),i/3,y*.87,0x77553c,.91,true);
        if(prev && i) indices.push(prev[i-1],k-1,k,k,prev[i],prev[i-1]);
        ring.push(k);
      }
      prev=ring;
    }
    for(let i=0;i<7;i++) {
      const a=2.4*i+j, c=Math.cos(a),s=Math.sin(a);
      const lean=i===6?1.37:.42+.55*Math.cos(3.4*j+i*1.56);
      const width=.43+.12*Math.sin(i*5+j);
      const start=p.length/3;
      for(const [u,v] of [[-1,0],[1,0],[-1,1],[1,1]]) {
        const h=v*(.97+.21*Math.sin(i*5.7+j));
        const pos=new V(x+(u*width*c-s*(.21+h*Math.sin(lean)))*.25,
          .79+h*Math.cos(lean)+(i===6?.64:0),u*width*s+c*(.16+h*Math.sin(lean)));
        point(pos,(u+1)/2,v,i%3===1?0xb5c656:0x90ac48,(v?.96:.5)+.12*Math.cos(i+j));
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3);
    }
    if(compact || j===1) continue;
    // Fruit hangs below the leaves on alternating faces of the trellis.
    const base=p.length/3;
    for(const t of [0,1]) for(let n=0;n<3;n++) {
      const a=n*2*Math.PI/3;
      const bough=new V(x+(.102-.046*t+.017*Math.cos(a))*.25,
        1.022+.017*Math.sin(a),t*.314*(j-1));
      point(bough,n*.37,t,0x714a2e,.88,true);
    }
    for(let i=0;i<3;i++) {
      const a=base+i,b=base+(i+1)%3;
      indices.push(a,b,b+3,a,b+3,a+3);
    }
    for(const [dx,y,z,r] of [[-.06,1,.29,.083],[.055,.99,.32,.073],[0,.884,.298,.066]]) {
      const start=p.length/3;
      for(const [u,v,w] of [[0,1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,-1,0]])
        point(new V(x+(dx+u*r)/4,y+v*r,z*(j-1)+w*r),.5,.44,0x68456d,1+.35*v,true);
      for(let k=0;k<4;k++) {
        const a=start+1+k,b=start+1+(k+1)%4;
        indices.push(start,b,a,a,b,start+5);
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,values,n] of [['position',p,3],['uv',uv,2],['color',tint,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(values,n));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function pastureKit() {
  return {rotor:rotor(),grain:fieldGeometry(10),fruit:new T.IcosahedronGeometry(1,0),
    cordon:cordon(),ridge:ridge()};
}

export function pastureMaterials(time) {
  const rotor=new T.MeshStandardMaterial({roughness:.78,side:T.DoubleSide});
  rotor.onBeforeCompile=shader=>{
    shader.uniforms.spin=time;
    shader.vertexShader='uniform float spin; varying vec2 cloth;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      float theta=spin*.52+instanceMatrix[3].z;
      transformed.yz=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*position.yz;
      cloth=uv;`);
    shader.fragmentShader='varying vec2 cloth;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float bar=min(min(abs(cloth.x-.55),cloth.x),1.-cloth.x);
      float grain=min(bar,fract(cloth.y*15.));
      float weave=smoothstep(.041,.063,grain)*smoothstep(.13,.2,cloth.y);
      diffuseColor.rgb*=.18+.82*weave;`);
  };
  const grain=new T.MeshStandardMaterial({roughness:.94,side:T.DoubleSide});
  grain.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 rowM; varying vec2 fieldUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      // Bend and clip different corners on every parcel without moving
      // its survey boundary, the farm lanes, or the neighbouring plots.
      vec2 center=instanceMatrix[3].xz;
      vec2 scaleM=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
      fieldUV=position.xz;
      vec2 warp=sin(center*.79+fieldUV.yx*7.)+sin(center.yx*.17+fieldUV.yx*15.)*.41;
      float corner=smoothstep(.56,.97,abs(fieldUV.x)+abs(fieldUV.y));
      vec2 trim=.047+.036*warp+corner*(.097+.052*sin(center*.1+fieldUV.yx*5.));
      transformed.xz*=1.-trim;
      rowM=transformed.xz*scaleM+center;`);
    shader.fragmentShader=`varying vec2 rowM; varying vec2 fieldUV;
      float fieldSeed(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.1137,.1379));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float fieldNoise(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(fieldSeed(i),fieldSeed(i+vec2(1.,0.)),f.x),
          mix(fieldSeed(i+vec2(0.,1.)),fieldSeed(i+1.),f.x),f.y)-.5;
      }
      `+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float metre=length(fwidth(rowM));
      float drift=fieldNoise(rowM*.136);
      float fleck=fieldNoise(rowM*vec2(.56,.77))*(1.-smoothstep(.7,1.55,metre));
      float furrow=rowM.y*1.58+.58*drift+.17*fleck;
      // Fade individual stalks and rows separately before they alias
      // into checkerboard patterns on high-altitude flyovers.
      float stalk=fieldNoise(rowM*vec2(5.3,7.7))*(1.-smoothstep(.13,.38,metre));
      float blade=(fieldSeed(floor(rowM*17.))-.5)*(1.-smoothstep(.015,.096,metre));
      float row=cos(furrow*6.283+stalk*1.44)*(1.-smoothstep(.15,.61,fwidth(furrow)));
      float fringe=.5-max(abs(fieldUV.x),abs(fieldUV.y))+.048*fleck+.061*drift+.047*stalk;
      vec3 verge=mix(vec3(.21,.122,.047),vec3(.146,.189,.058),.5+drift);
      vec3 crop=diffuseColor.rgb*(.99+.36*drift+.22*fleck+.13*row+.53*stalk+.45*blade);
      diffuseColor.rgb=mix(verge,crop,smoothstep(.022,.128,fringe));`);
  };
  // Reuse the loaded leaf atlas without applying the forest's wind sway to
  // tied vines. The material owner releases this reference with the city.
  const atlas=canopyMaterial();
  const cordon=atlas.material.clone();
  function release() {
    cordon.removeEventListener('dispose',release);
    atlas.dispose();
  }
  cordon.addEventListener('dispose',release);
  return {rotor,grain,cordon,ridge:new T.MeshStandardMaterial({roughness:.93,side:T.DoubleSide})};
}

function vineyard(at,block,{x,z,a,w,d},far) {
  const count=Math.floor((w-2)/3.2);
  const spans=Math.max(1,Math.round((d-2.4)/4.25));
  for(let row=0;row<count;row++) {
    const side=(row-(count-1)/2)*3.2;
    const length=d-2.47+.52*Math.sin(x+row*1.7);
    const step=length/spans;
    const height=1+.064*Math.sin(z+row*2.41);
    block(x+side*Math.sin(a),z+side*Math.cos(a),length/2,.34,a);
    at('ridge',0x725238,0,-.04,side,length+.6,.39,1.52);
    if(far) {
      at('ridge',0x607734,0,.26,side,length,1.15*height+.43,1.43);
      continue;
    }
    for(const y of [.88,1.44]) at('rib',0x604127,0,y*height,side,length+.16,.053,.06);
    for(let k=0;k<=spans;k++) {
      const u=k*step-length/2;
      at('rib',k%2?0x896441:0x704f34,u,height*.98,side,.13,height*2.08,.13);
      if(k===spans) break;
      const tint=[0xfff5c1,0xeef4cf,0xd9e9b7,0xffda88][(row+k*3)%4];
      at('cordon',tint,u+step/2,0,side,step,height+.09*Math.sin(x+row+4*k),1,(row+k)%2*Math.PI);
    }
  }
}

export function farms(plan,part,block,frame,far,royal=false) {
  const harvest=[0xcfa555,0x92833a,0xb77d46,0x88974c,0xdbb864];
  for(const field of plan.fields) {
    const {x,z,a,w,d,crop,along}=field;
    const h=crop===2?.23:.59;
    const at=frame(x,z,a);
    if(royal && crop===2) {
      at('grain',0xb78c5a,0,0,0,d,h,w);
      vineyard(at,block,field,far);
      continue;
    }
    at('grain',harvest[crop],0,0,0,along?d:w,h,along?w:d,along?0:Math.PI/2);
    if(far) continue;
    // A broken fence and a dry verge. Keep collision height below a step.
    if(crop===0||crop===3) {
      const u=crop===0?1:-1;
      for(let k=0;k<d-7;k+=3.45) {
        at('rib',0x5e412a,k-d*.5,.52,u*w*.5,.17,1.04,.13);
        at('rib',0x7c5b37,k+1.62-d*.5,.81,u*w*.5,3.47,.12,.1);
      }
    }
  }
  plan.lanes.forEach(({x,z,a,w,d,urban,court},i)=>part(court?'court':'street',urban?0xe1ceb4:0xc39569,x,
    court?.091:urban?.063+(i%7)*.003:.021+(i%3)*.005,z,d,.07,w,a));
  for(const {x,z,a,d,zone} of plan.lots) if(zone===3) {
    const at=frame(x,z,a);
    at('street',0xc69d71,d*.5+3.31,.022,0,7.1,.042,2.12);
    if(!far) for(const side of [-1,1]) {
      at('rib',0x815c3e,d*.5+.86,.61,3.5*side,.18,1.21,.17);
      at('rib',0x815c3e,d*.5+.86,.86,2.6*side,.18,.17,2.41);
    }
  }
  for(const {x,z,a} of plan.mills) {
    const at=frame(x,z,a);
    const timber=0x573d2b;
    at('drum',0xf4dfb3,0,6,0,3.34,12,3.34);
    at('drum',timber,0,1,0,3.46,2,3.46);
    at('gold',timber,0,12,0,3.79,.58,3.79);
    at('steeple',0x643c31,0,12,0,4,6.36,4);
    at('rib',timber,3.27,1.67,0,.43,3.34,1.71);
    at('rib',timber,3.72,10.4,0,2.31,.89,.89);
    at('rotor',0xf0d3a0,4.51,10.4,0,8.98,8.98,8.98);
    at('gold',timber,4.78,10.4,0,.68,.78,.68,0,0,Math.PI/2);
    if(!far) for(let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      const face=frame(x,z,a+angle);
      face('rib',timber,3.34,6,0,.24,12,.24);
      if(i%2) face('lancet',0x203147,3.46,6,0,1.46,2.74,1,Math.PI/2);
    }
    block(x,z,3.5);
  }
}
