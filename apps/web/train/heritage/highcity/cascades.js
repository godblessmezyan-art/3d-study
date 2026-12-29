import * as T from 'three';
import {home,bend,stepHeight,streamZ,streamRadius} from './terraces.js';

// Follow the graded riverbeds through all four falls. Duplicate the lip
// samples along the cross-section so the water meets the curved banks.
export function cascades(){
  const positions=[],uv=[],indices=[],spray=[];
  for(const side of [-1,1]){
    let distance=0;
    for(let s=405;s<=976;s++){
      const fall=stepHeight(s,176)-stepHeight(s-1,176);
      distance+=Math.hypot(1,fall);
      const radius=(streamRadius(s)+4.6)*Math.min(1,(s-405)/10,(976-s)/12);
      const pool=Math.exp(-(((s-421-132*Math.round((s-421)/132))/8)**2));
      for(let j=-5;j<=5;j++){
        const v=side*(streamZ(s)+radius*j/5);
        const k=positions.length/3;
        positions.push(home.x+bend(v)-s,stepHeight(s,v)-.78+Math.sin(s*.3+j)*.09+pool*.38,home.z+v);
        spray.push(pool);
        uv.push(j/5,distance);
        if(j>-5 && s>405)indices.push(k-12,k-1,k,k-12,k,k-11);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('spray',new T.Float32BufferAttribute(spray,1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,fog:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),clock:{value:0},night:{value:0}},
    vertexShader:`
      attribute float spray;
      varying vec2 flow; varying float drop, froth;
      #include <fog_pars_vertex>
      void main(){
        flow=uv;
        drop=1.-abs(normal.y);
        froth=spray;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform float clock,night;
      varying vec2 flow; varying float drop, froth;
      #include <fog_pars_fragment>
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
      float field(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      void main(){
        float r=flow.y+clock*(2.4+drop*10.);
        float ripple=field(vec2(flow.x*6.,r*.88));
        float strands=field(vec2(flow.x*47.+ripple*.5,r*.12));
        float lace=field(vec2(flow.x*31.+strands,r*1.8));
        float edge=smoothstep(.64,.96,abs(flow.x)+strands*.15);
        vec3 water=mix(vec3(.018,.16,.19),vec3(.13,.52,.49),ripple*.6+.14);
        float foam=drop*(.46+strands*.93)+froth*(.37+lace*.83)+edge*.63;
        vec3 color=mix(water,vec3(.84,.98,1.),min(1.,foam+.15*lace));
        gl_FragColor=vec4(color*mix(vec3(1.),vec3(.11,.19,.35),night),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const mesh=new T.Mesh(geo,material);
  mesh.name='双泉瀑布';
  return mesh;
}
