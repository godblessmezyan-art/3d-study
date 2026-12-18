import * as T from 'three';
import { randomAt } from './atlas.js';

// Precipitation wraps in a camera-relative volume, with an exclusion volume
// around the actual cabin. High clouds are ray-marched in sky.js.
export function createWeather(scene) {
  const a=scene.userData.atmosphere;
  const v={t:a.t,lattice:a.lattice,night:a.night,solar:a.solar,
    origin:{value:new T.Vector3()},snow:{value:0},amount:{value:0},car:{value:new T.Vector3()},
    dir:{value:0}, layer:{value:0}, haze:{value:scene.fog.color}};
  const seeds=new Float32Array(4000*3);
  for(let i=0;i<seeds.length;i++) seeds[i]=randomAt(i,734);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(seeds,3));
  const precipitation=new T.Points(g,new T.ShaderMaterial({
    uniforms:v,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float t,snow,dir;
      uniform vec3 origin,car;
      varying float fade;
      void main(){
        vec3 p=position*40.+vec3(t*1.4+snow*sin(t*1.2+position.z*92.),-t*mix(23.,2.2,snow),t*.7);
        vec3 local=mod(p-origin+20.,40.)-20.;
        vec3 q=local+cameraPosition-car;
        vec2 xz=mat2(cos(dir),sin(dir),-sin(dir),cos(dir))*q.xz;
        fade=1.-smoothstep(13.,21.,length(local));
        if(abs(xz.x)<2. && abs(xz.y)<11.8 && q.y>-1. && q.y<5.) fade=0.;
        vec4 view=viewMatrix*vec4(local+cameraPosition,1.);
        gl_PointSize=clamp(mix(88.,31.,snow)/max(-view.z,.1),1.,21.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform float snow,amount; varying float fade;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.x=(p.x+p.y*.12)*mix(8.,1.,snow);
        gl_FragColor=vec4(.87,.94,1.,fade*amount*(1.-smoothstep(.05,.5,length(p)))*mix(.48,.91,snow));
      }`
  }));
  precipitation.frustumCulled=false;
  precipitation.renderOrder=12;
  const sheet=new T.Mesh(new T.PlaneGeometry(4600,4600).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:v,transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`varying vec3 pos;void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:`precision highp sampler3D;
    varying vec3 pos;
    uniform sampler3D lattice;
    uniform vec3 origin,solar,haze;
    uniform float t,night,layer;
    float f(vec3 p){return texture(lattice,p/64.).r;}
    void main(){
      float d=distance(pos,cameraPosition);
      vec3 dir=normalize(pos-cameraPosition);
      vec3 p=(pos-cameraPosition+origin+vec3(3.*t,0.,t))*.006;
      // Integrate a second bank of clouds below the upper atmosphere.
      // The world-space volume is sampled from either side of the layer.
      vec4 vapor=vec4(0.);
      for(int i=0;i<7;i++){
        float h=(float(i)-3.)*.043;
        vec3 q=p+dir*h/max(abs(dir.y),.22);
        float density=f(q)*.52+.28*f(q*2.08)+.135*f(q*5.13)+.065*f(q*13.);
        float mist=smoothstep(.345,.71,density-5.1*h*h);
        float shade=clamp(.58+2.6*(f(q)-f(q+solar*.27))-.46*mist-h*sign(dir.y),.0,1.);
        vec3 rgb=mix(vec3(.34,.44,.59),vec3(1.,.96,.87),shade);
        rgb=mix(rgb,vec3(.075,.13,.21),night);
        vapor+=vec4(rgb,1.)*mist*(1.-vapor.a);
        if(vapor.a>.975) break;
      }
      float a=layer*(1.-smoothstep(1130.,2000.,d))*vapor.a;
      gl_FragColor=vec4(mix(vapor.rgb/max(.001,vapor.a),haze,smoothstep(600.,1600.,d)),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  sheet.renderOrder=6;
  const bolt=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:52},(_,i)=>
    new T.Vector3(6*Math.sin(i*.38)+randomAt(i,31)*9-i*.69,320-i*6,randomAt(i,10)*10))),
    new T.LineBasicMaterial({color:0xeeffff,fog:false}));
  scene.add(sheet,precipitation,bolt);
  const stormTint=new T.Color(0x637893), golden=new T.Color(0xe2bb88);
  const sun=scene.getObjectByName('sun');
  let prev=0, fog=0;
  return {
    update(camera,t,night,low,s,choice,ox,oz,train) {
      const p=camera.position;
      const auto=choice==='auto';
      const phase=Math.sin(t*.023+s.seed*48);
      let type=choice;
      if(auto) type=s.kind===3?'snow':s.kind===1?'cloud':
        (s.kind===2 || s.kind===6) && phase>.64 ? (phase>.93?'storm':'rain'):'sun';
      const storm=type==='storm', snow=type==='snow', rain=type==='rain'||storm;
      const k=1-Math.exp(-T.MathUtils.clamp(t-prev,0,1)*2);
      prev=t;
      v.origin.value.set(p.x+ox,p.y,p.z+oz);
      v.car.value.set(train.x-ox,train.y,train.z-oz); v.dir.value=train.yaw;
      v.snow.value=+snow;
      v.amount.value+=(Number(snow||rain)-v.amount.value)*k;
      precipitation.visible=v.amount.value>.01;
      g.setDrawRange(0,low?1450:4000);
      a.aurora.value=choice==='aurora'?1:(s.kind===3 && auto?night:0);
      a.storm.value+=((storm?1:rain?.42:0)-a.storm.value)*k;
      const cloud=type==='cloud'?1:.56*T.MathUtils.smoothstep(p.y,315,520);
      v.layer.value+=(cloud-v.layer.value)*k;
      sheet.visible=v.layer.value>.02;
      sheet.position.set(p.x,type==='cloud'?Math.min(135,Math.max(48,p.y*.56)):162,p.z);
      fog+=((snow?.72:rain?.92:0)-fog)*k;
      scene.fog.density*=1+fog;
      scene.fog.color.lerp(stormTint,a.storm.value*.72);
      if(s.kind===4) scene.fog.color.lerp(golden,.32*(1-night));
      const stamp=t%9.7;
      bolt.visible=storm && (stamp<.12 || stamp>.26 && stamp<.33);
      bolt.position.set(p.x-146,0,p.z-127);
      sun.intensity*=bolt.visible?3.7:1-.68*a.storm.value;
    },
    get precipitation(){return v.amount.value*(1-.79*v.snow.value);},
    get thunder(){return bolt.visible;},
    dispose(){ for(const o of [sheet,precipitation,bolt]) {scene.remove(o);o.geometry.dispose();o.material.dispose();} }
  };
}
