import * as T from 'three';

// A continuous lattice of scalar noise. The shader samples it in world space,
// at multiple frequencies, along rays crossing the cloud layer.
function atmosphereNoise() {
  const size = 64;
  const data = new Uint8Array(size ** 3);
  let seed = 178439;
  for (let i = 0; i < data.length; ++i) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const map = new T.Data3DTexture(data, size, size, size);
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.format = T.RedFormat;
  map.needsUpdate = true;
  return map;
}

const vertexShader = `
  varying vec3 ray;
  void main(){
    ray = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.0);
    gl_Position = p.xyww;
  }
`;

const fragmentShader = `
  precision highp sampler3D;
  uniform sampler3D lattice;
  uniform vec3 solar, horizon, cloudEye;
  uniform float t, night, amber, aurora, storm, cloudSea, basin, bellSky;
  uniform bool low;
  varying vec3 ray;

  float noise3(vec3 p) {
    return texture(lattice, p / 64.).r;
  }
  // A kilometre of the same wind field drives the cloud deck, cast
  // shadows and valley haze. March only the occupied vertical interval.
  float puff(vec3 p, float h, bool fine) {
    vec3 q=p*vec3(3.18,3.63,3.18);
    float cell=noise3(q);
    float filaments=noise3(q*2.1+4.1);
    float coverage=.61*cell+.39*filaments;
    // Turbulent edges erode the base lobes. The slower field controls
    // their height so cloud tops don't all terminate on the same plane.
    float layer=smoothstep(0.,.13,h)*(1.-smoothstep(.3,1.,h+.26*(.5-cell)));
    float mass=coverage-.545+.185*storm-(1.-layer)*.26-.026*basin*(1.-storm);
    if(bellSky>0.){
      // Sunlit summer cloud banks north and south of the summit.
      // Anchor broad updrafts in the valley. The fine density field drifts
      // through them, so the entire cloud bank can't blow away on a long trip.
      vec2 ground=p.xz-t*vec2(.33,.18)/1100.;
      vec3 v=vec3(ground.x+18.38,(h-.56)*.31,ground.y+.104);
      float dome=length(v*vec3(10.2,9.6,13.1));
      dome=min(dome,length((v-vec3(-.082,-.019,.078))*vec3(7.1,10.4,13.)));
      dome=min(dome,length((v-vec3(-.031,-.057,-.095))*vec3(7.9,9.4,10.)));
      dome=min(dome,length((v-vec3(.035,-.054,.059))*vec3(16.,14.,18.)));
      dome=min(dome,length((v-vec3(.09,-.117,-.011))*vec3(22.,17.,17.)));
      dome=min(dome,length((v-vec3(-.23,-.081,-.065))*vec3(4.1,10.,4.85)));
      dome=min(dome,length((v-vec3(-.415,-.064,.053))*vec3(5.1,11.,9.7)));
      vec3 west=vec3(ground.x+18.4,(h-.53)*.31,ground.y-.423);
      dome=min(dome,length(west*vec3(6.2,7.,8.2)));
      dome=min(dome,length((west+vec3(.136,.08,.108))*vec3(6.9,9.6,12.5)));
      vec3 vapor=p*vec3(28.,29.,27.);
      float folds=noise3(vapor)+.49*noise3(vapor*2.4)+.24*noise3(vapor*5.7);
      float shape=.95-dome+.56*(folds-.84);
      mass=mix(mass,.97*shape+.34*storm,bellSky);
    }
    if(fine && mass>-.12){
      float rough=.52*noise3(q*5.13+.7*filaments)+.25*noise3(q*12.5-3.33)
                 +.15*noise3(q*26.1+.011*t)+.08*noise3(q*53.9);
      mass+=.36*(rough-.53);
    }
    return smoothstep(-.022,.224,mass);
  }
  float cloudRange(float height,float dy){
    // A shallow curved deck bounds the longest rays near the horizon.
    return (sqrt(dy*dy+.066*max(0.,height-cloudEye.y))-dy)/.033;
  }
  vec4 cumulus(vec3 d,float cosine) {
    vec3 light=solar.y>0.?solar:-solar;
    float entry=cloudRange(.65,d.y);
    float exitD=cloudRange(.96,d.y);
    if(exitD<=entry) return vec4(0.);
    int count=low?7:(bellSky>.5?36:24);
    float ds=(exitD-entry)/float(count);
    vec3 ambient=mix(vec3(.139,.185,.271),vec3(.187,.099,.128),amber);
    vec3 lit=mix(vec3(1.69,1.6,1.43),vec3(2.36,.89,.36),amber);
    float silver=.21/pow(max(.067,1.49-1.4*cosine),1.28);
    ambient=mix(ambient,vec3(.24,.37,.59),bellSky*(1.-amber));
    vec4 vapor=vec4(0.);
    // Break up the visible horizontal steps along the sunlit cloud base.
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float sampleOffset=mix(.5,jitter,bellSky*(low?.11:.18));
    for(int i=0;i<36;++i){
      if(i>=count||vapor.a>.994) break;
      float r=entry+(float(i)+sampleOffset)*ds;
      vec3 p=cloudEye+d*r;
      float h=(p.y+.0165*r*r-.65)/.31;
      float f=puff(p,h,!low);
      if(f<.002) continue;
      float penumbra=1.-.63*bellSky;
      float sunlight=puff(p+.067*penumbra*light,h+.22*penumbra*light.y,false);
      if(!low) sunlight+=.85*puff(p+.153*penumbra*light,h+.49*penumbra*light.y,false);
      float trans=exp((-1.72-.2*bellSky)*sunlight);
      vec3 color=ambient*(.66+h*.7)+lit*(.067+.92*trans)*(.74+silver);
      vec3 shade=mix(vec3(.184,.289,.42),vec3(.64,.77,.89),smoothstep(.09,.92,h));
      color=mix(color,shade+lit*trans*(.36+.55*h),bellSky*(1.-amber));
      color=mix(color,vec3(.012,.021,.047)*(.74+trans*1.7),night);
      float alpha=(1.-vapor.a)*(1.-exp(-f*ds*(17.+26.*bellSky)));
      vapor+=alpha*vec4(color,1.);
    }
    return vapor*smoothstep(.04,.34,d.y);
  }

  // Plane-parallel optical depth, in kilometres. The near-horizon limit
  // models a finite air mass. Mie and Rayleigh have different phase lobes.
  vec3 daylight(float h,float mu){
    vec3 molecular=vec3(.0058,.01356,.0331)*8.;
    float aerosol=.012+.08*storm;
    vec3 tau=molecular+aerosol;
    float hSun=max(0.,solar.y);
    vec3 incident=exp(-tau*(.55/sqrt(hSun*hSun+.012)));
    float g=.78;
    float mie=(1.-g*g)*.07958/pow(max(.01,1.+g*g-2.*g*mu),1.5);
    float phase=.05968*(1.+mu*mu);
    vec3 scatter=(phase*molecular+mie*aerosol)/tau;
    return vec3(12.2,15.4,18.3)*incident*scatter*(1.-exp(-tau/sqrt(h*h+.008)));
  }

  float stars(vec3 d) {
    // Select one tiny star per sparse cell on a stereographic sky dome.
    vec2 q = d.xz / (1. + d.y) * 165.;
    vec2 id = floor(q);
    vec3 rnd = fract(vec3(id.xyx) * vec3(.1031,.11369,.13787));
    rnd += dot(rnd, rnd.yzx + 19.19);
    rnd = fract((rnd.xxy + rnd.yzz) * rnd.zyx);
    vec2 dist = fract(q)-.15-.7*rnd.xy;
    float disk = exp(-144.*dot(dist,dist));
    return disk * smoothstep(.965,1.,rnd.z) * (1.+.32*sin(t*1.21 + rnd.x*84.));
  }

  void main(){
    vec3 d = normalize(ray);
    float h = max(0.,d.y);
    float mu = dot(d, solar);
    float height = pow(h,.56);
    float glint = max(0., mu);
    vec3 air = daylight(h,mu);
    // A clear blue upper atmosphere, grading to peach along the horizon.
    air*=mix(vec3(1.),vec3(.69,.87,1.045),basin*(1.-storm)*smoothstep(.09,.63,h));
    air=mix(air,vec3(.106,.249,.459),bellSky*smoothstep(.11,.54,h)*.54*(1.-storm));
    vec3 dusk = mix(vec3(2.1,.59,.19),vec3(.067,.12,.32),smoothstep(.03,.84,height));
    air = mix(air, dusk, amber*.89);
    air = mix(air, mix(vec3(.018,.036,.096),vec3(.002,.005,.019),height), night);
    if (h > 0. && night > .01) {
      air += night * stars(d) * smoothstep(.07,.34,h);
      float lunarAngle = max(0.,1.+mu);
      float disk = 1. - smoothstep(.000135,.000179,lunarAngle);
      air += night * vec3(.62,.82,1.) * (disk * (1.8+noise3(d*165.)) + .00027/(lunarAngle+.00038));
    }
    float disk = smoothstep(.99993,.999965,glint);
    vec3 sunTint = mix(vec3(1.,.86,.60),vec3(1.,.42,.139),amber);
    air += sunTint * (1.-night) * (14.*disk + .0027/(1.00085-glint) + .24*pow(glint,9.));
    if (h > .03) {
      vec3 high=cloudEye+d*(1.51-cloudEye.y)/sqrt(.03+d.y*d.y);
      vec3 wisp=high*vec3(2.3,1.,9.75);
      float streak=noise3(wisp)*.51+.29*noise3(wisp*2.61)+.2*noise3(wisp*6.41);
      air+=vec3(.078,.081,.085)*smoothstep(.46,.81,streak)*(1.-night)*(1.-.83*bellSky);
      vec4 clouds = cumulus(d, mu);
      clouds *= 1.-.73*smoothstep(.998,1.,mu);
      air = (1.-clouds.a)*air + clouds.rgb;
    }
    if (aurora > .01 && h > .04) {
      vec3 veil=vec3(0.);
      float angle=atan(d.z,d.x);
      for(int i=0;i<3;i++) {
        float k=float(i);
        float a=angle+.030*t+.72*k;
        float curve=.20+.123*k+.081*sin(a*3.+k)+.068*cos(a*7.+k+.12*t)+.022*sin(16.*a+.16*t);
        float v=h-curve;
        vec2 filament=vec2(cos(a),sin(a))*(1.+v*.08);
        float striae=.49*noise3(vec3(filament*33.,t*.15))+.32*noise3(vec3(filament*94.,3.))+.19*noise3(vec3(filament*228.,t*.37));
        float fade=smoothstep(-.027,.018,v)*exp(-max(0.,v)*(6.+k*1.3));
        float glow=pow(striae,1.7)*(.59+.32*sin(a*5.+k)+.24*cos(a*13.));
        veil+=mix(vec3(.019,1.48,.87),vec3(.51,.13,1.),smoothstep(-.024,.225,v))*fade*glow;
      }
      air+=veil*aurora*smoothstep(.03,.19,h);
    }
    air*=1.-.62*storm;
    gl_FragColor = vec4(air,1.);
    gl_FragColor.rgb = mix(horizon,gl_FragColor.rgb,smoothstep(.0,.25,h));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor.rgb += (jitter-.5) / 255.;
  }
`;

// Banked glides alternate with brief bursts of wing beats. All the birds
// share a single tiny dynamic mesh, outside the shadow pass.
function gulls() {
  const count = 7;
  const verts = new T.BufferAttribute(new Float32Array(count*16*3), 3);
  verts.setUsage(T.DynamicDrawUsage);
  const indices = [];
  for (let k=0; k<count*2; k++) {
    for (let i=0; i<3; i++) {
      const j = k*8 + i*2;
      indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', verts);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({color:0x354757, side:T.DoubleSide}));
  mesh.frustumCulled = false;
  const anchor = new T.Vector3();
  let previous;
  function drift(camera, time, originX, originZ) {
    const worldEye = mesh.position.copy(camera.position);
    worldEye.x += originX;
    worldEye.z += originZ;
    if (previous === undefined || anchor.distanceToSquared(worldEye) > 220*220) {
      anchor.copy(worldEye);
    }
    anchor.lerp(worldEye, 1-Math.exp(-Math.max(0,time-previous || 0)*.82));
    previous = time;
    mesh.position.copy(anchor);
    mesh.position.x -= originX;
    mesh.position.z -= originZ;
    let j=0;
    for (let i=0; i<count; i++) {
      const a = time*.056 + .19 + .057*i + .019*Math.sin(i*4);
      const r = 113 - i*4 + 12*Math.cos(i*2.1) + 23*Math.sin(time*.073);
      const c = Math.cos(a), s = Math.sin(a);
      const y = 25 + Math.sin(i*9+time*.12)*2.5 + 6*Math.sin(time*.16);
      const phase = time*10.1+i*1.9;
      const flutter = T.MathUtils.smoothstep(Math.sin(time*.85+i),.08,.81);
      const beat = flutter*Math.sin(phase);
      const bank = .20*Math.sin(a*5+i*.52);
      for (const side of [-1,1]) {
        const shoulder = y + .19 + beat*.32 + bank*side;
        const tip = y + .17 + .43*beat + .18*flutter*Math.sin(phase-.9) + bank*side*2;
        function wing(span, height, front, back) {
          const dist = r + span*side;
          verts.setXYZ(j++, -dist*c+front*s, height, -dist*s-front*c);
          verts.setXYZ(j++, -dist*c+back*s, height, -dist*s-back*c);
        }
        wing(0,y,.32,-.39);
        wing(.24,y+.06,.21,-.13);
        wing(.63,shoulder,.23,-.037);
        wing(1.21,tip,-.18,-.18);
      }
    }
    verts.needsUpdate = true;
  }
  return { mesh, drift };
}

export function createSky(scene) {
  const sun = new T.DirectionalLight(0xffe1b7, 2.25);
  sun.name = 'sun';
  const hemi = new T.HemisphereLight(0xc2dbff,0xb49783,1.65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{ left:-17, right:17, top:17, bottom:-17, near:.5, far:1850 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .015;
  sun.shadow.bias = -.00015;
  sun.shadow.radius = 2;
  const haze = new T.FogExp2(0xd4e5ed,.00155);
  scene.fog = haze;
  scene.background = haze.color;
  const solar = new T.Vector3(), light = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3();
  scene.userData.sunDirection = light;
  const uniforms = {
    highland:{value:0},bellSky:{value:0},
    solar:{value:solar}, horizon:{value:haze.color}, cloudEye:{value:new T.Vector3()},
    t:{value:0}, night:{value:0}, amber:{value:0}, low:{value:false},
    lattice:{value:atmosphereNoise()}, aurora:{value:0}, storm:{value:0}, cloudSea:{value:0}, basin:{value:0},
  };
  scene.userData.atmosphere=uniforms;
  const dome = new T.Mesh(new T.BoxGeometry(), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms, vertexShader, fragmentShader,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 1000; // let the depth test reject terrain and carriage pixels first
  const flock = gulls();
  scene.add(dome, sun, sun.target, hemi, flock.mesh);
  const tint = new T.Color(), forward=new T.Vector3();
  const {smoothstep,lerp} = T.MathUtils;

  function update(camera,time,hour,low,originX=0,originZ=0,arena=false) {
    const a = (hour-6)*Math.PI/12;
    solar.set(Math.cos(a),.84*Math.sin(a),-.64-.29*Math.sin(a)).normalize();
    const market=scene.userData.bell||0;
    uniforms.bellSky.value=market;
    if(market){solar.z*=1-.56*market;solar.normalize();}
    const night = 1-smoothstep(solar.y,-.22,.045);
    const amber = 1-smoothstep(Math.abs(solar.y-.02),0,.32);
    uniforms.t.value = time;
    uniforms.night.value = scene.userData.night = night;
    uniforms.amber.value = amber;
    uniforms.low.value = low;
    const eye = camera.position;
    uniforms.cloudEye.value.set((eye.x+originX+time*4)/1100, eye.y/1100, (eye.z+originZ+time*1.6)/1100);
    uniforms.cloudEye.value.x-=time*3.67/1100*market;
    uniforms.cloudEye.value.z-=time*1.42/1100*market;
    haze.density = (scene.userData.filmActive ? .00054 : .00138) * (1 + .33*night);
    haze.color.setHex(0xb6cfe2).lerp(tint.setHex(0xffb581),amber).lerp(tint.setHex(0x233755),night);
    hemi.color.setHex(0xc8dfff).lerp(tint.setHex(0xffbd9c),amber).lerp(tint.setHex(0xa7c5ff),night);
    hemi.groundColor.setHex(0xb49783).lerp(tint.setHex(0x645783),night);
    hemi.intensity = lerp(1.25,.56,night) * (1-.26*amber);
    sun.color.setHex(0xffe1b7).lerp(tint.setHex(0xff9d4d),amber).lerp(tint.setHex(0xabcaff),night);
    sun.intensity = 3.65*smoothstep(solar.y,-.015,.24) + .59*smoothstep(-solar.y,.04,.34);
    const basin=uniforms.basin.value;
    const highland=Math.max(market,1-smoothstep(Math.hypot(eye.x+originX+1235,eye.z+originZ+48),2460,3280));
    uniforms.highland.value=highland;
    haze.density*=1-highland*(scene.userData.filmActive?.65:.67);
    if(basin>0){
      // Leave the near field clear. HDR adds elevation-dependent in-scatter
      // in the film pass; on SDR the built-in fog supplies the entire range.
      haze.density*=1-basin*(scene.userData.filmActive?.44:.16);
      const day=basin*(1-night);
      haze.color.lerp(tint.setHex(0xa1c8f1),day*(1-amber)*.68);
      // Sunlit limestone supplies warm ground bounce under the arcades.
      hemi.color.lerp(tint.setHex(0xbad9ff),day*(1-amber));
      hemi.groundColor.lerp(tint.setHex(0xc8a789),day*.82);
      hemi.intensity*=1+.23*basin+.12*market;
      hemi.groundColor.lerp(tint.setHex(0xb8c7ae),market*day*.56);
      sun.color.lerp(tint.setHex(0xffdfaa),day*(1-amber)*.73);
      sun.intensity*=1+day*(.32-.095*market);
      sun.color.lerp(tint.setHex(0xffedc5),market*day*.59);
    }
    light.copy(solar).multiplyScalar(solar.y < -.03 ? -1 : 1);
    light.y = Math.max(.05,light.y);
    light.normalize();

    // Stabilize the shadow projection in absolute, light-space texel units.
    // Cover the street ahead at walking height, the valley while flying,
    // and keep a tight projection for book/coach details indoors.
    const inside=scene.userData.inCoach;
    camera.getWorldDirection(forward);
    const altitude=Math.max(0,eye.y-(scene.userData.groundLevel||0));
    const street=scene.userData.onStreet && altitude<16;
    // A whole duel fits in the central courtyard. Keep detailed moving
    // shadows on the fighters and arches without casting the distant town.
    const radius=inside?22:arena?50:street?104-market*64:altitude<28?154:altitude<130?328:512;
    const sc=sun.shadow.camera;
    if(sc.right!==radius) {
      Object.assign(sc,{left:-radius,right:radius,top:radius,bottom:-radius});
      sc.updateProjectionMatrix();
    }
    // Keep the projection snapped in world space while reducing detached
    // shadows under market stalls, low sills and pedestrians.
    sun.shadow.normalBias=radius*(.00051-.00016*basin);
    sun.shadow.bias=-radius*(1.3e-7-.45e-7*basin);
    sun.shadow.radius=1.14+.23*basin;
    const step = radius*2 / sun.shadow.mapSize.x;
    right.set(light.z,0,-light.x).normalize();
    up.crossVectors(light,right);
    const target = sun.target.position.copy(eye).addScaledVector(forward,radius*(arena?.23:street?.48:.68));
    target.x += originX;
    target.z += originZ;
    for (const axis of [right,up]) {
      const v = target.dot(axis);
      target.addScaledVector(axis,Math.round(v/step)*step-v);
    }
    target.x -= originX;
    target.z -= originZ;
    sun.position.copy(target).addScaledVector(light,920);
    flock.mesh.visible = night < .88;
    if (flock.mesh.visible) flock.drift(camera,time,originX,originZ);
    return night;
  }
  function dispose() {
    scene.remove(dome, sun, sun.target, hemi, flock.mesh);
    if (scene.fog === haze) scene.fog = null;
    if (scene.background === haze.color) scene.background = null;
    delete scene.userData.sunDirection;
    delete scene.userData.night;
    uniforms.lattice.value.dispose();
    for (const mesh of [dome, flock.mesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    sun.dispose();
  }
  return { update, dispose, shadowBudget(size){
    if(sun.shadow.mapSize.x===size)return;
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    sun.shadow.mapSize.set(size,size);
  }};
}
