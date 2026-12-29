import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader=`
  varying vec2 coord;
  void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

// A quarter-resolution highlight pyramid with soft thresholding in linear
// scene radiance. Do not threshold or tone-map the full image before bloom.
const highlights=`
  #include <packing>
  varying vec2 coord;
  uniform sampler2D colorMap, zMap, sunDepth;
  uniform vec2 pixel, clip;
  uniform mat4 fromClip, eyeWorld, toSun;
  uniform float basin, night, storm;
  uniform vec3 solar;
  // Integrate sunlight through the first 190 m of valley air. Reuse the
  // sun's PCF depth atlas and the spare alpha channel in the bloom pass.
  // The camera and light matrices are both in the current floating frame.
  float litPath() {
    if(basin<=0. || solar.y<=.01 || storm>.98 || eyeWorld[3].y>280.) return 0.;
    vec3 v=(fromClip*vec4(coord*2.-1.,1.,1.)).xyz;
    float raw=texture2D(zMap,coord).r;
    float reach=min(190.,length(v)*clip.x/(1.-raw*(1.-clip.x/clip.y)));
    vec3 dir=mat3(eyeWorld)*normalize(v);
    vec3 start=(toSun*eyeWorld[3]).xyz;
    vec3 stepSun=mat3(toSun)*dir*(reach/16.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 q=start+jitter*stepSun;
    float height=eyeWorld[3].y+jitter*dir.y*(reach/16.);
    float density=0.;
    for(int i=0;i<16;i++){
      vec2 border=abs(q.xy-.5);
      float inside=1.-smoothstep(.44,.5,max(border.x,border.y));
      float depth=unpackRGBAToDepth(texture2D(sunDepth,q.xy));
      density+=inside*step(q.z,depth)*(1.-smoothstep(18.,117.,height));
      q+=stepSun;
      height+=dir.y*(reach/16.);
    }
    return density*(reach/(16.*190.))*(1.-smoothstep(160.,280.,eyeWorld[3].y));
  }
  vec3 bright(vec2 st) {
    vec3 c=texture2D(colorMap,st).rgb;
    float b=dot(c,vec3(.2126,.7152,.0722));
    return min(c,vec3(8.))*smoothstep(.48,1.78,b);
  }
  void main(){
    vec2 p=pixel*1.16;
    gl_FragColor=vec4((bright(coord+p)+bright(coord-p)+
      bright(coord+vec2(p.x,-p.y))+bright(coord+vec2(-p.x,p.y)))*.25,litPath());
  }
`;

const finish=`
  uniform vec3 ripple;
  precision highp sampler3D;
  varying vec2 coord;
  uniform sampler2D colorMap, zMap, glow;
  uniform sampler3D lattice;
  uniform vec2 pixel, clip;
  uniform mat4 fromClip, eyeWorld;
  uniform vec3 solar, cloudEye, haze;
  uniform float night, amber, storm, basin, highland, bellSky;

  float distanceAt(vec2 uv) {
    float raw=texture2D(zMap,uv).r;
    return clip.x/(1.-raw*(1.-clip.x/clip.y));
  }
  vec3 viewAt(vec2 uv) {
    return (fromClip*vec4(uv*2.-1.,1.,1.)).xyz*distanceAt(uv);
  }
  // A depth-only horizon estimate. Pick the nearer depth slope on each
  // axis so a skyline never inherits the normals of the mountains behind it.
  vec3 slope(vec3 p,vec2 stepUV){
    vec3 l=p-viewAt(coord-stepUV),r=viewAt(coord+stepUV)-p;
    return abs(l.z)<abs(r.z)?l:r;
  }
  float contact(vec3 p,float noise) {
    vec3 n=cross(slope(p,vec2(pixel.x,0.)),slope(p,vec2(0.,pixel.y)));
    n*=inversesqrt(max(1.e-16,dot(n,n)));
    float radius=clamp(-p.z*.052,.12,12.);
    float angle=noise*6.283;
    vec2 dir=vec2(cos(angle),sin(angle));
    vec2 span=pixel*clamp(radius/(-p.z*pixel.y),3.,30.);
    float horizon=0.;
    for(int i=0;i<12;++i){
      vec3 dv=viewAt(coord+dir*span*(.077+float(i)*.074))-p;
      float len=max(.0001,length(dv));
      horizon+=max(0.,dot(n,dv)/len-.095)*(1.-smoothstep(.05,1.,len/radius));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return 1.-min(.5,horizon*.168);
  }

  vec3 airLight(vec3 c,vec3 view,float d){
    vec3 ray=mat3(eyeWorld)*view;
    vec3 world=cloudEye*1100.+ray;
    float mu=max(0.,dot(ray,solar)/d);
    // Approximate the cloud optical depth along the sun ray. Keep it in
    // world space, including wind and camera origin rebasing.
    vec3 mid=(world+solar*((803.-world.y)/max(.08,solar.y)))/1100.*vec3(3.18,3.63,3.18);
    float shadow=.61*texture(lattice,mid/64.).r+.39*texture(lattice,(mid*2.1+4.1)/64.).r;
    shadow=smoothstep(.5,.73,shadow)*smoothstep(.04,.23,solar.y)*(1.-storm);
    c*=1.-shadow*(.32+.075*basin)*smoothstep(4.,22.,d);
    // Denser, cooler air at the valley floor. Extinction falls away as
    // peaks rise out of the mist. Leave cockpit surfaces clear.
    float base=exp(-max(0.,world.y*.7+cloudEye.y*330.)*.009);
    float shaft=pow(mu,6.)*(1.-night);
    float depth=max(0.,d-18.)*(.00012+.00019*base+.00072*storm)*smoothstep(75.,620.,d);
    // A vertical view through the dry upper layer is far clearer than a
    // grazing view across the humid basin. Separate the distant ridges
    // without turning the rooftops grey when seen from altitude.
    float grazing=1.-smoothstep(.15,.83,abs(ray.y/d));
    float valley=.0001*base+(.00032+.00059*grazing)*smoothstep(390.,1000.,d);
    depth=mix(depth,max(0.,d-23.)*(valley+.00072*storm),basin);
    // Separate successive forested ridges beyond the capital. Keep
    // roofs, plazas and vertical views through the clear upper air crisp.
    depth+=(1.-basin)*grazing*smoothstep(255.,890.,d)
      *(.21+.28*base)*(1.-.7*night)*(1.-.65*storm);
    depth*=1.-highland*(.28+.34*smoothstep(10.,130.,world.y))*(1.-storm);
    depth+=bellSky*(.00031*max(0.,d-22.)+.127*base*smoothstep(36.,235.,d))*(1.-night*.7);
    vec3 extinction=1.-exp(-vec3(.83,.97,1.08)*depth);
    vec3 light=haze*mix(vec3(.53,.74,.96),vec3(1.,.74,.56),amber*.7);
    light+=vec3(1.,.71,.4)*shaft*(.24+.32*amber);
    vec3 aerial=mix(c,light,extinction);
    if(bellSky>0.){
      // Slight cool fill in occluded shop fronts and the wooded scarp.
      float shade=1.-smoothstep(.02,.48,dot(c,vec3(.21,.72,.07)));
      aerial+=bellSky*(1.-night)*shade*vec3(.005,.016,.014);
    }
    // The last few hundred metres of the view cross bands of damp air
    // in the valley. Integrate the density along the segment, so looking
    // down onto the town stays clear and peaks rise above the mist.
    if(basin>0. && d>265. && night<1.) {
      float nearD=max(265.,d*.48);
      float lowY=max(0.,world.y);
      float highY=max(0.,eyeWorld[3].y+ray.y*(nearD/d));
      float span=abs(highY-lowY)/58.;
      float mean=exp(-min(lowY,highY)/58.)*
        (span<.005?1.-span*.5:(1.-exp(-span))/span);
      float banks=smoothstep(340.,760.,d)*(.22+.78*grazing)*mean;
      float optical=banks*(.5+.49*amber)*(1.-.75*storm);
      vec3 mist=mix(haze*vec3(.82,.94,1.1),vec3(1.,.59,.28),amber*(.21+.6*shaft));
      aerial=mix(aerial,mist,basin*(1.-night)*(1.-exp(-optical)));
    }
    if(basin>0. && solar.y>.01) {
      float path=textureLod(glow,coord,.45).a;
      float direct=smoothstep(.01,.14,solar.y)*(1.-storm);
      float forward=.00004+.00058*shaft+.0018*pow(mu,36.);
      vec3 glowColor=mix(vec3(1.,.86,.61),vec3(1.,.49,.16),amber);
      aerial+=glowColor*direct*basin*forward*min(190.*path,d);
    }
    float ridge=highland*(.77+.23*smoothstep(10.,85.,world.y));
    return mix(aerial,haze,smoothstep(1000.+ridge*1150.,1370.+ridge*1670.,d));
  }
  void main(){
    float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec2 sampleAt=coord;
    if(ripple.z>0.){
      vec2 delta=coord-ripple.xy;
      float d=length(delta)-.22*(1.-ripple.z);
      sampleAt+=delta*sin(d*82.)*exp(-abs(d)*30.)*.086*ripple.z;
    }
    vec3 c=texture2D(colorMap,sampleAt).rgb;
    vec3 view=viewAt(coord);
    float d=length(view);
    if(-view.z<clip.y*.96) {
      if(d<480.) c*=mix(contact(view,rand),1.,smoothstep(340.,480.,d));
      c=airLight(c,view,max(.001,d));
    }
    vec3 halo=.35*textureLod(glow,coord,1.2).rgb+
      .36*textureLod(glow,coord,2.6).rgb+.29*textureLod(glow,coord,4.1).rgb;
    c+=halo*(.092+.75*night+.028*basin);
    float luma=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(luma),c,.975);
    c*=mix(vec3(.905,.976,1.045),vec3(1.042,1.,.966),smoothstep(.05,.66,luma));
    c*=1.-.24*dot(coord-.5,coord-.5);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(rand-.5)/255.;
  }
`;

export function createFilm(renderer,scene,camera,antialias=true) {
  const shadow=scene.getObjectByName('sun').shadow;
  const gl=renderer.getContext();
  const supported=renderer.extensions.has('EXT_color_buffer_float');
  // Some drivers round a requested sample count up independently for
  // color and depth. Only request a count shared by both attachments.
  const msaa=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)?.includes(2);
  const samples=antialias && supported && msaa(gl.RGBA16F) && msaa(gl.DEPTH_COMPONENT24) ? 2:0;
  const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  const glow=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  scene.userData.ripple=new T.Vector3();
  const uniforms={...scene.userData.atmosphere,ripple:{value:scene.userData.ripple},
    sunDepth:{value:null},toSun:{value:shadow.matrix},
    pixel:{value:new T.Vector2()},clip:{value:new T.Vector2()},colorMap:{value:buffer.texture},
    zMap:{value:buffer.depthTexture},glow:{value:glow.texture},haze:{value:scene.fog.color},
    fromClip:{value:camera.projectionMatrixInverse},eyeWorld:{value:camera.matrixWorld}};
  const pass=fragmentShader=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false});
  const down=pass(highlights), output=pass(finish), screen=new FullScreenQuad(output);
  let active=false;
  const districts=new Set();
  renderer.info.autoReset=false;
  return {
    prepareDistrict(root) { districts.add(root); },
    prepare(group,terrain,car) {
      // Match the colour space, tone mapping and light count of the
      // main pass. Compilation can overlap the initial terrain jobs.
      const target=renderer.getRenderTarget();
      try {
        if(active) renderer.setRenderTarget(buffer);
        // The first approach can also reveal the train interior at 64 m.
        // Compile the attached scene once, including its hidden meshes.
        renderer.compile(scene,camera);
        const visible=car.visible;
        try {
          terrain.prepare(renderer,camera);
          // The train's point lights leave the scene on distant walks.
          // Prepare that light count too, before any water or palm is visible.
          car.visible=!visible;
          terrain.prepare(renderer,camera);
        } finally { car.visible=visible; }
        if(!group)return;
        const detached=!group.parent;
        if(detached) renderer.compile(group,camera,scene);
        // Compilation does not upload instance buffers or prepare vertex
        // layouts. Warm the visible city and coach in the existing HDR
        // target once, before terrain arrives, with minimal fragment work.
        if(active) {
          const viewport=buffer.viewport.clone();
          try {
            if(detached) scene.add(group);
            buffer.viewport.set(0,0,4,4);
            renderer.setRenderTarget(buffer);
            renderer.render(scene,camera);
          } finally {
            buffer.viewport.copy(viewport);
            if(detached) scene.remove(group);
          }
        }
      } finally {renderer.setRenderTarget(target);}
    },
    resize(width,height,low) {
      active=scene.userData.filmActive=!low && supported;
      if(!active){buffer.setSize(1,1);glow.setSize(1,1);return;}
      buffer.setSize(width,height);
      glow.setSize(Math.max(1,width>>2),Math.max(1,height>>2));
      uniforms.pixel.value.set(1/width,1/height);
    },
    render() {
      // New kits arrive between frames. Submit shader links after daylight
      // binds the environment and before any of their batches enter view.
      if(districts.size) {
        const target=renderer.getRenderTarget();
        try {
          if(active) renderer.setRenderTarget(buffer);
          for(const root of districts) renderer.compile(root,camera,scene);
        } finally { districts.clear();renderer.setRenderTarget(target); }
      }
      renderer.info.reset();
      if(!active){ renderer.render(scene,camera);return; }
      uniforms.clip.value.set(camera.near,camera.far);
      renderer.setRenderTarget(buffer);
      renderer.render(scene,camera);
      uniforms.sunDepth.value=renderer.shadowMap.enabled?shadow.map?.texture??null:null;
      renderer.setRenderTarget(glow);
      screen.material=down;
      screen.render(renderer);
      renderer.setRenderTarget(null);
      screen.material=output;
      screen.render(renderer);
    },
    dispose(){buffer.dispose();glow.dispose();down.dispose();output.dispose();screen.dispose();}
  };
}
