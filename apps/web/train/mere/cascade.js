import * as T from 'three';
import {stream,drops,fade} from './plan.js';
import {hash} from '../land.js';

// Follow the two-metre bed lattice, with arc length along the steep sections.
// Carry foam past each lip and across the pool instead of scrolling uphill.
export function cascade() {
  const group=new T.Group(), vertices=[],uv=[],indices=[],color=[];
  const clock={value:0}, daylight={value:1};
  const steps=24;
  let run=0,prev;
  for(let x=90;x<=288;x++) {
    const {y,z,width}=stream(x), slope=(stream(x+1).y-stream(x-1).y)*.5;
    if(prev) run+=Math.hypot(1,z-prev.z,y-prev.y);
    prev={y,z};
    const pool=Math.max(...drops.map(d=>fade(11,1,Math.abs(x-d+5))));
    for(let j=0;j<=steps;j++) {
      const u=j/steps*2-1;
      // The spillway narrows at the lip. Its margins extend into the banks.
      const v=z+(width+1.6)*u;
      const id=vertices.length/3;
      // Let free jets separate from the rock, then spread on impact.
      const jet=fade(.2,1.8,slope)*(.84+.25*Math.sin(17*u)+.2*Math.cos(26*u));
      vertices.push(x-jet,y+.075*Math.cos(v*1.37+x*.85)+.03*Math.sin(x*3+v),v);
      uv.push(u,run);
      color.push(fade(.15,2,slope),pool,fade(.39,1,Math.abs(u)));
      if(x>90 && j) indices.push(id-steps-2,id-steps-1,id,id-steps-2,id,id-1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.38});
  material.onBeforeCompile=sh=>{
    sh.uniforms.riverTime=clock;
    sh.vertexShader='attribute vec3 color; varying vec2 track; varying vec3 whitewater;\n'+
      sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        track=uv; whitewater=color;`);
    sh.fragmentShader=`
      uniform float riverTime;
      varying vec2 track;
      varying vec3 whitewater;
      float salt(vec2 p) {
        vec3 t=fract(p.xyx*vec3(.1031,.1030,.0973));
        t+=dot(t,t.yzx+33.33);
        return fract((t.x+t.y)*t.z);
      }
      float swell(vec2 p) {
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(salt(i),salt(i+vec2(1,0)),f.x),
          mix(salt(i+vec2(0,1)),salt(i+1.),f.x),f.y);
      }
    `+sh.fragmentShader.replace('#include <color_fragment>',`
      float rapid=whitewater.x;
      vec2 p=vec2(track.x*19.,track.y+riverTime*4.2);
      float s=swell(p*vec2(.5,.18));
      float thread=swell(vec2(p.x*1.5+s,p.y*mix(.6,.084,rapid)));
      float fleck=swell(p*vec2(3.,.82)+s*.98);
      float curtain=swell(vec2(p.x*.72,track.y*.035))+swell(vec2(p.x*1.4,.1))*.39;
      float crest=thread*.31+fleck*.21+s*.27+curtain*.21;
      float foam=smoothstep(.55,.94,crest+.081*rapid+.19*whitewater.y+.046*whitewater.z);
      vec3 jade=mix(vec3(.008,.076,.096),vec3(.065,.32,.29),crest);
      vec3 falls=mix(vec3(.013,.066,.083),vec3(.49,.73,.8),smoothstep(.3,1.16,curtain));
      vec3 base=mix(jade,falls,rapid);
      diffuseColor.rgb=mix(base,vec3(.81,.94,1.)*(.45+.5*fleck),foam);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor+=foam*.38+rapid*.18;`);
  };
  const flow=new T.Mesh(geometry,material);
  // The flow shader already carries its own foam and depth variation. Water
  // receiving the scene shadow map added a full-screen shadow lookup to a
  // 200-metre strip and produced little visible gain from the train camera.
  flow.receiveShadow=false;
  group.add(flow);
  const points=[],seeds=[];
  for(const drop of drops) for(let j=0;j<125;j++) {
    const x=drop-5-hash(j,drop,11)*4,r=stream(x);
    points.push(x,r.y+.25,r.z+(hash(j,drop,41)-.5)*r.width*1.85);
    seeds.push(hash(j,drop,21),hash(j,drop,31));
  }
  const spray=new T.BufferGeometry();
  spray.setAttribute('position',new T.Float32BufferAttribute(points,3));
  spray.setAttribute('uv',new T.Float32BufferAttribute(seeds,2));
  const mist=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{tick:clock,daylight},
    vertexShader:`
      uniform float tick;
      varying float alpha;
      void main(){
        float f=fract(tick*(.36+.38*uv.x)+uv.y);
        vec3 p=position+vec3(-4.*f,4.*f*(1.-f)*(1.+3.*uv.x),sin(36.*uv.x)*f);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((500.+2400.*f)/max(1.,-view.z),1.,125.);
        alpha=sin(f*3.14159)*.22;
      }`,
    fragmentShader:`
      varying float alpha;
      uniform float daylight;
      void main(){
        gl_FragColor=vec4(vec3(.78,.91,1.)*daylight,alpha*(1.-smoothstep(.08,.48,length(gl_PointCoord-.5))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const plume=new T.Points(spray,mist);
  plume.layers.set(1);
  group.add(plume);
  return {group,update(t,night,detail){
    clock.value=t;daylight.value=1-.87*night;plume.visible=detail;
  },dispose(){
    for(const resource of [geometry,spray,material,mist]) resource.dispose();
  }};
}
