import * as T from 'three';
import {riseAt} from './hill.js';

const {sin,cos,PI}=Math;

// A single instanced window box. The bottom sits on the stone sill,
// facing +X. Only the flowers take the resident's choice of colour.
export function flowerBox(){
  const positions=[],colors=[],indices=[],petals=[],tint=new T.Color();
  const quad=(color,a,b,c,d,flower=false)=>{
    const n=positions.length/3;
    positions.push(...a,...b,...c,...d);
    tint.setHex(color);
    for(let i=0;i<4;i++){
      colors.push(tint.r,tint.g,tint.b);
      petals.push(+flower);
    }
    indices.push(n,n+1,n+2,n,n+2,n+3);
  };
  function band(y,h,rx,rz,color,taper=0){
    const ring=(y,r,w)=>[[r,y,w],[r,y,-w],[-r,y,-w],[-r,y,w]];
    const base=ring(y,rx-taper,rz-taper),rim=ring(y+h,rx,rz);
    for(let i=0;i<4;i++) quad(color,base[i],base[(i+1)%4],rim[(i+1)%4],rim[i]);
    quad(0x492a21,...rim);
    quad(0x653528,...base.reverse());
  }
  band(0,.204,.14,.68,0xbd5d3e,.035);
  band(.169,.024,.145,.69,0x823c2d);
  band(.193,.044,.158,.705,0xe4975d);
  const leaves=[0x416527,0x71972b,0x93ae41,0x275638];
  for(let i=0;i<9;i++){
    const z=(i-4)*.149,h=.31+.05*sin(i*7.93);
    for(let j=0;j<6;j++){
      const a=i*3.5+j*1.047, x=cos(a)*.206, w=sin(a)*.204;
      quad(leaves[(i+j)%4],[0,.221,z],[.6*x-.39*w,h+.034,z+.6*w+.39*x],
        [x,h+.081*sin(i*2+j),z+w],[.6*x+.39*w,h+.013,z+.6*w-.39*x]);
    }
    for(let k=0;k<2;k++){
      const x=.145*k-.046, y=h+.105-.054*k, u=z+.044*cos(i*2+k);
      for(let j=0;j<5;j++){
        const a=j*2*PI/5+i;
        const tip=(angle,r,depth)=>[x+depth-.38*sin(angle)*r,y+sin(angle)*r,u+cos(angle)*r];
        quad((j+i)%3?0xffefe6:0xffbca0,[x,y,u],tip(a-.64,.064,.036),
          tip(a,.094,.029),tip(a+.64,.064,.036),true);
      }
      quad(0xffc142,[x+.029,y-.025,u],[x+.039,y,u+.025],[x+.031,y+.024,u],[x+.025,y,u-.025]);
    }
  }
  for(const [z,count] of [[-.54,5],[.38,7],[.06,3]]){
    for(let i=0;i<count;i++){
      const y=.295-i*.069,u=z+.042*sin(i*.83),w=i%2?.118:-.11;
      quad(leaves[i%4],[.183,y,u],[.221,y+.018,u+.75*w],
        [.245,y-.083,u+w],[.222,y-.086,u+.14*w]);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('petal',new T.Float32BufferAttribute(petals,1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function flowers(){
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float petal;\n'+shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\nvColor.rgb=mix(color,vColor.rgb,petal);');
  };
  return m;
}

// Both the oak counter and the curved barrel use the same planks.
// Keep the pattern fixed in object space and suppress grooves below
// one pixel. The lantern hangs at the uphill or downhill end by side.
export function cooperage(){
  const m=new T.MeshStandardMaterial({roughness:.71,emissive:0xff9f51});
  m.onBeforeCompile=sh=>{
    const varyings='varying vec2 plank; varying vec3 lampOffset;\n';
    sh.vertexShader=varyings+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 p=position*span;
      vec3 site=instanceMatrix[3].xyz;
      bool roundCask=span.y>1.;
      vec2 face=vec2(abs(normal.z)>.5?p.x:p.z,p.y);
      if(roundCask) face=vec2(uv.x*2.88,p.y);
      if(abs(normal.y)>.8) face=p.xz;
      plank=(span.x>1.3 ? face.yx : face)+vec2(0.,site.x);
      float side=sign(site.z);
      float anchor=76.+20.*floor((site.x-76.)/20.+.5);
      lampOffset=vec3(site.x+p.x-anchor-side*3.28,abs(site.z+p.z)-6.92,p.y);`);
    sh.fragmentShader=varyings+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float footprint=length(fwidth(plank));
      vec2 p=vec2(plank.x/.18,plank.y);
      float n=floor(p.x);
      float seed=fract(sin(n*36.3)*1724.63);
      float u=fract(p.x),v=p.y+seed*9.;
      float wave=p.x+.033*sin(v*13.)+.073*sin(v*6.+n);
      float grain=sin(wave*39.)+.62*sin(wave*86.+v*3.)+.37*sin(wave*172.);
      float gap=1.-smoothstep(.002,.046,min(u,1.-u));
      float tone=.77+.32*seed-.51*gap+.095*grain*(1.-smoothstep(.003,.019,footprint));
      tone=max(.08,tone);
      diffuseColor.rgb*=mix(tone,1.,smoothstep(.026,.106,footprint));
      float localLight=1./(1.+dot(lampOffset,lampOffset)*.42);
      totalEmissiveRadiance=emissive*diffuseColor.rgb*(.064+.91*localLight);`);
  };
  return m;
}

export function barrel(){
  const staves=[[.91,-.5],[.95,-.41],[1.,-.16],[1.01,.08],[.98,.33],[.91,.5]];
  return new T.LatheGeometry(staves.map(p=>new T.Vector2(...p)),16);
}

// Use the two actual lamp socket heights. Every flag's top edge is
// parallel to its section of cord, even on the steepest market block.
export function festoon(at,start,side){
  const z=side*6;
  garland(at,start,z,17,riseAt(start,z)+3.88,riseAt(start+17,z)+3.88,start+side);
}
export function garland(at,start,z,length,y0,y1,offset){
  const count=13, pitch=length/count;
  const y=t=>y0+(y1-y0)*t-2.85*t*(1-t);
  const dyes=[0x18565e,0xe2a137,0x902d38,0x225078];
  for(let j=0;j<count;j++){
    const a=y(j/count),b=y((j+1)/count),len=Math.hypot(pitch,b-a);
    const x=start+(j+.5)*pitch,h=(a+b)*.5,lean=Math.atan2(b-a,pitch);
    at('rib',0x6d4927,x,h,z,len+.015,.026,.026,0,0,lean);
    if(j%4===2){
      at('rib',0xc38340,x,h-.078,z,.03,.17,.03);
      at('lantern',0xffc56e,x,h-.226,z,.234,.308,.234);
      at('rib',0x845328,x,h-.395,z,.134,.061,.134);
    } else {
      at('pennant',dyes[(j+offset)%4],x,h,z,.757,j%2?.77:.64,1,0,0,lean);
    }
  }
}

export function standard(){
  const g=new T.PlaneGeometry(1,1,6,5);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const depth=.5-p.getY(i);
    p.setY(i,-depth+.32*Math.abs(p.getX(i))*depth**3);
  }
  g.computeVertexNormals();
  return g;
}

export function embroidery(time){
  const m=new T.MeshStandardMaterial({roughness:.78,side:T.DoubleSide});
  m.onBeforeCompile=sh=>{
    sh.uniforms.windTime=time;
    sh.vertexShader='uniform float windTime; varying vec2 crestUV;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      crestUV=uv;
      float t=windTime*2.75+instanceMatrix[3].x*.88+instanceMatrix[3].z;
      float depth=1.-uv.y;
      transformed.z+=depth*(.087*sin(t+depth*3.)+.052*cos(uv.x*8.+t*1.3));
      transformed.y+=depth*.019*sin(t+uv.x*7.);`);
    sh.fragmentShader='varying vec2 crestUV;\n'+sh.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 p=abs(crestUV-vec2(.5,.54));
      float aa=clamp(length(fwidth(p)),.002,.17);
      float stem=min(p.x,p.y)+.31*max(p.x,p.y);
      float ray=abs(p.x-p.y)+.41*(p.x+p.y);
      float medallion=min(stem-.075,ray-.107);
      float line=min(abs(length(p)-.287)-.015,abs(max(p.x,p.y)-.422)-.017);
      float gilt=1.-smoothstep(-aa,aa,min(medallion,line));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.639,.244),gilt);
      diffuseColor.rgb*=.95+.12*cos(crestUV.x*8.);`);
  };
  return m;
}
