import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {influence} from './atlas.js';
import { SIZE, WATER, region } from './land.js';

// Reuse the bed vertices, winding and LOD of the actual terrain. The fragment
// shader sees a signed water depth even at a steep or winding shoreline.
// The terrain depth test clips the plane. Only retain triangles touching water.
function surface(tile) {
  const n=SIZE/(2<<tile.lod);
  const positions=tile.positions.subarray(0,3*(n+1)**2);
  const indices=[];
  for(let i=0;i<n*n*6;i+=3) {
    const a=tile.indices[i],b=tile.indices[i+1],c=tile.indices[i+2];
    if(Math.min(positions[a*3+1],positions[b*3+1],positions[c*3+1])<=WATER+.1) indices.push(a,b,c);
  }
  if(!indices.length) return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setIndex(indices);
  const biomes=new Uint8Array((n+1)**2*3);
  for(let j=0;j<=n;j++) for(let i=0;i<=n;i++) {
    const pos=3*(j*(n+1)+i);
    const climate=region((tile.cx+i/n)*SIZE,(tile.cz+j/n)*SIZE);
    biomes[pos]=255*influence(climate,5);
    biomes[pos+1]=255*influence(climate,3);
    biomes[pos+2]=255*influence(climate,6);
  }
  geometry.setAttribute('province',new T.BufferAttribute(biomes,3,true));
  geometry.boundingSphere=new T.Sphere(new T.Vector3(SIZE/2,WATER,SIZE/2),SIZE*.71);
  return geometry;
}

// One shared obliquely clipped mirror for the whole visible watershed.
// Reflector handles rolled cameras and restores XR / shadow state. Its matrix
// maps local XY coordinates on the mirror to homogeneous texture coordinates.
export function createWater(scene,detail,riverbed) {
  // A 64 KiB height atlas for devices without a planar reflection pass.
  // Even the coarsest terrain supplies a sample every 16 m. The 4096 m
  // period exceeds the widest visible diameter and matches the wave UVs.
  const heights=new Uint8Array(256*256);
  const relief=new T.DataTexture(heights,256,256,T.RedFormat);
  relief.wrapS=relief.wrapT=T.RepeatWrapping;
  relief.minFilter=relief.magFilter=T.LinearFilter;
  const cells=SIZE/16;
  function setHeights({cx,cz,lod,positions}) {
    const step=16/(2<<lod),pitch=cells*step+1;
    for(let j=0;j<cells;j++) for(let i=0;i<cells;i++) {
      const k=((cz*cells+j)&255)*256+((cx*cells+i)&255);
      const y=positions?.[3*step*(j*pitch+i)+1];
      heights[k]=positions ? Math.max(0,Math.min(255,Math.round(y-WATER))) : 0;
    }
    relief.needsUpdate=true;
  }
  const mirror=new Reflector(new T.PlaneGeometry(1,1),{textureWidth:640,textureHeight:360,multisample:0});
  mirror.rotation.x=-Math.PI/2;
  mirror.position.y=WATER;
  mirror.updateMatrixWorld();
  const tiles=new Map();
  const uniforms={
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    ...riverbed,
    detail:{value:detail},relief:{value:relief},clock:{value:0},offset:{value:new T.Vector2()},
    sunlight:{value:new T.Vector3()},night:{value:0},storm:scene.userData.atmosphere.storm,
    reflected:mirror.material.uniforms.tDiffuse,projection:mirror.material.uniforms.textureMatrix,
    hasMirror:{value:false},level:{value:WATER},basin:scene.userData.atmosphere.basin
  };
  const material=new T.ShaderMaterial({
    uniforms,fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      uniform mat4 projection;
      uniform float level;
      attribute vec3 province;
      varying vec3 climate,world;
      varying vec4 reflection;
      varying float bed;
      void main(){
        bed=level-position.y;
        world=(modelMatrix*vec4(position.x,level,position.z,1.)).xyz;
        climate=province;
        reflection=projection*vec4(world.x,-world.z,0.,1.);
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 climate,world;
      varying vec4 reflection;
      varying float bed;
      uniform sampler2D detail,reflected,relief,riverColor;
      uniform float night,storm,clock,basin,geologyReady;
      uniform vec2 offset;
      uniform vec3 sunlight;
      uniform bool hasMirror;
      // Periods divide the 4096m floating-origin wrap. Filter out waves
      // below a pixel to avoid sparkle crawl when the train climbs.
      vec2 waves(vec2 p,float dist){
        vec2 q=p/4096.*6.2831853;
        vec4 phase=vec4(dot(q,vec2(303.,157.)),dot(q,vec2(-107.,637.)),
                        dot(q,vec2(1041.,534.)),dot(q,vec2(214.,1727.)));
        vec4 s=sin(phase+clock*vec4(1.14,1.94,3.06,4.1));
        vec2 n=.019*s.xy+.012*s.zw;
        vec2 uv=p/128.;
        vec2 flow=texture2D(detail,uv+vec2(.002,.0028)*clock).rg-.5;
        vec2 a=texture2D(detail,uv*vec2(1.,3.)+.09*flow/32.+vec2(.002,.004)*clock).gb-.5;
        vec2 b=texture2D(detail,uv*vec2(4.,2.)-.08*flow/32.-vec2(.003,.004)*clock).br-.5;
        n+=.043*flow+.046*a+.031*b;
        return n*mix(1.,.34,smoothstep(88.,590.,dist))*(1.+1.7*storm);
      }
      // Project the reflected ray against the actual opposite shore. This
      // cheap fallback needs no extra scene draw or float render target.
      vec3 shoreLight(vec2 p,vec3 ray,vec3 sky,float dist){
        sky*=mix(vec3(.52,.68,.81),vec3(1.),smoothstep(.02,.42,ray.y));
        if(dist>=530. || ray.y>.68) return sky;
        float reach=14., cover=0., ridge=0.;
        for(int i=0;i<9;i++){
          float h=textureLod(relief,(p+ray.xz*reach+8.)/4096.,0.).r*255.;
          float hit=smoothstep(0.,1.8+.046*reach,h-max(.002,ray.y)*reach);
          float weight=(1.-cover)*hit;
          ridge+=weight*smoothstep(8.,120.,h);
          cover+=weight;
          reach*=1.58;
        }
        vec3 bank=mix(vec3(.033,.084,.052),vec3(.115,.143,.166),ridge);
        bank*=mix(.24,1.,smoothstep(-.03,.55,sunlight.y))*(1.-.72*night);
        return mix(sky,bank,.91*cover*(1.-smoothstep(320.,530.,dist))*(1.-smoothstep(.48,.68,ray.y)));
      }
      void main(){
        vec2 p=world.xz+offset;
        vec3 eye=cameraPosition-world;
        float dist=length(eye);
        eye/=max(dist,.0001);
        float depth=max(0.,bed);
        vec2 n=waves(p,dist)*mix(.4,1.,smoothstep(.06,1.8,depth));
        vec3 normal=normalize(vec3(n.x,1.,n.y));
        vec3 dir=reflect(-eye,normal);
        float ndv=clamp(dot(normal,eye),0.,1.);
        float fresnel=.02037+.97963*pow(1.-ndv,5.);
        vec3 sky=mix(fogColor,vec3(.048,.221,.491),smoothstep(.02,.72,dir.y));
        sky*=mix(1.,.09,night);
        if(hasMirror){
          vec2 uv=reflection.xy/reflection.w;
          // Fade the displacement, never the reflected radiance. Fading to
          // fog here left two bright vertical bands on a calm lake.
          vec2 inset=.5/vec2(textureSize(reflected,0));
          vec2 fade=smoothstep(vec2(0.),vec2(.035,.065),min(uv,1.-uv));
          vec2 shift=n*vec2(.26,.58)*smoothstep(.25,4.,depth)*fade;
          sky=texture2D(reflected,clamp(uv+shift,inset,1.-inset)).rgb;
        } else {
          sky=shoreLight(p,dir,sky,dist);
        }
        // Refracted optical distance from Snell's law, then per-band
        // extinction: red disappears first in deep water.
        float path=depth*inversesqrt(1.-(1.-ndv*ndv)/1.777);
        vec3 transmittance=exp(-path*vec3(.77,.28,.21));
        vec3 deep=mix(vec3(.005,.095,.127),vec3(.002,.044,.131),climate.b);
        vec2 flow=(p+vec2(0.,clock*.42))/256.;
        float grain=texture2D(detail,flow/6.).r;
        vec3 shoal=vec3(.312,.399,.259)*(.71+.6*grain);
        // Continue the shore projection from geology/surface.glsl across
        // the waterline. Only displace the submerged part by refraction.
        float shallows=(1.-smoothstep(.17,1.65,depth))*(1.-smoothstep(16.,82.,dist));
        vec2 dx=dFdx(p),dy=dFdy(p);
        if(shallows>0. && geologyReady>0.) {
          vec2 warp=textureGrad(detail,p/4096.,dx/4096.,dy/4096.).xz-.5;
          vec2 fine=textureGrad(detail,p/1024.,dx/1024.,dy/1024.).xz-.5;
          vec2 bedUV=(p+warp*2.6+fine*.48+depth*(n*1.32-eye.xz*.31))*.75;
          vec3 gravel=textureGrad(riverColor,bedUV,dx*.75,dy*.75).rgb;
          vec3 mineral=mix(gravel,vec3(dot(gravel,vec3(.25,.65,.1))),.55);
          vec3 silt=vec3(.027,.054,.041)+min(mineral,vec3(.39))*vec3(.48,.63,.56);
          shoal=mix(shoal,silt,shallows*.97);
        }
        vec3 body=mix(deep,shoal,transmittance);
        body*=mix(.42,1.,smoothstep(.01,.62,sunlight.y))*(1.-.54*storm);
        float foam=(1.-smoothstep(.02,.49,depth))*smoothstep(.1,.88,
          .24+.26*sin(depth*13.-clock*2.7+grain*4.)+4.*n.x+.33*grain);
        // Break the continuous white strip into wavelets on the shallows.
        float drift=texture2D(detail,p/32.+vec2(.003,-.002)*clock).r;
        float line=depth+.062*sin(clock*1.82+grain*8.)+.1*(drift-.5);
        float lace=(1.-smoothstep(.015,.13,abs(line-.062)))*
          smoothstep(.32,.76,drift+.17*sin(36.*line-clock*2.7));
        foam=mix(foam,.27*foam+.64*lace,basin*(1.-storm));
        foam*=1.-shallows*.66*(1.-storm);
        body*=1.+basin*(1.-smoothstep(.18,2.4,depth))*(drift-.5)*.37;
        body=mix(body,vec3(.83,.91,.9),foam);
        body=mix(body,mix(vec3(.14,.38,.49),vec3(.74,.84,1.),grain*.7+.25),climate.g*.91);
        body*=mix(vec3(1.),vec3(.065,.11,.2),night);
        vec3 water=mix(body,sky,fresnel*(1.-climate.g*.72));
        float spec=max(0.,dot(dir,sunlight));
        float glint=.57*pow(spec,123.)+7.7*pow(spec,1650.);
        water+=mix(vec3(1.,.748,.42),vec3(.09,.16,.32),night)*glint*(1.-storm)*smoothstep(0.,.17,sunlight.y);
        if(climate.r>.001) {
          float basalt=texture2D(detail,(flow+n*.001)/3.).b;
          float crack=1.-smoothstep(.01,.19,abs(.52-.67*basalt-.33*grain));
          vec3 lava=mix(vec3(.098,.014,.014),vec3(2.5,.19,.007),crack);
          lava+=pow(crack,9.)*vec3(2.1,.91,.08);
          water=mix(water,lava,climate.r);
        }
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  });
  // Only water surviving the opaque depth test needs a planar reflection.
  // Reuse the real water draw as the query. Never wait for the GPU, and
  // keep the height-atlas fallback available as a bank comes into view.
  const probes=new Map();
  function visibleWater(mesh,renderer,camera) {
    const gl=renderer.getContext();
    let p=probes.get(mesh);
    if(!p) {
      const query=gl.createQuery();
      if(!query) return true;
      p={gl,query,visible:true,pending:false,open:false,delay:0,
        eye:new T.Vector3(),rotation:new T.Quaternion()};
      probes.set(mesh,p);
    }
    if(p.pending && gl.getQueryParameter(p.query,gl.QUERY_RESULT_AVAILABLE)) {
      p.visible=gl.getQueryParameter(p.query,gl.QUERY_RESULT);
      p.pending=false;
      p.delay=p.visible?6:0;
    }
    // A camera cut, zoom or origin change invalidates an old occlusion.
    const cut=p.eye.distanceToSquared(camera.position)>16 ||
      Math.abs(p.rotation.dot(camera.quaternion))<.998 || p.fov!==camera.fov || p.aspect!==camera.aspect;
    if(!p.pending && (cut || p.delay--<=0)) {
      if(cut) p.visible=true;
      p.eye.copy(camera.position);
      p.rotation.copy(camera.quaternion);
      p.fov=camera.fov;
      p.aspect=camera.aspect;
      p.open=true;
    }
    return cut || p.visible;
  }
  function endProbe() {
    const p=probes.get(this);
    if(!p?.open) return;
    p.gl.endQuery(p.gl.ANY_SAMPLES_PASSED);
    p.open=false;
    p.pending=true;
  }
  function release(mesh) {
    const p=probes.get(mesh);
    if(p) {
      p.gl.deleteQuery(p.query);
      probes.delete(mesh);
    }
    mesh.geometry.dispose();
  }
  let captured=false, lastShot=-Infinity;
  const lastEye=new T.Vector3(), lastRotation=new T.Quaternion();
  let lastFov,lastAspect;
  function reflect(renderer,world,camera){
    if(captured || camera.position.y<=WATER+.05 || camera.position.y>125 ||
       !renderer.extensions.has('EXT_color_buffer_float')) return;
    const center=this.geometry.boundingSphere.center;
    const dx=center.x+this.parent.position.x-camera.position.x;
    const dz=center.z+this.parent.position.z-camera.position.z;
    if(dx*dx+dz*dz>340*340) return;
    // The hidden river below Bell's market also intersects the frustum.
    // Reuse the capital's depth probe before rendering a second city.
    const visible=!(this.userData.dawn || scene.userData.bell) || visibleWater(this,renderer,camera);
    if(visible) {
      captured=true;
      const now=uniforms.clock.value, travel=camera.position.distanceToSquared(lastEye);
      // At flight altitude a short step moves the reflected banks less than
      // the wave distortion. Reproject with the matching texture matrix for
      // at most one frame. Always refresh on cuts, zoom or origin changes.
      const reuse=this.userData.dawn && camera.position.y>55 && now>lastShot &&
        now-lastShot<.04 && travel<3 &&
        Math.abs(lastRotation.dot(camera.quaternion))>.99996 &&
        camera.fov===lastFov && camera.aspect===lastAspect;
      if(reuse) lastShot=-Infinity;
      else {
        material.visible=false;
        try {
          mirror.onBeforeRender(renderer,world,camera);
          lastEye.copy(camera.position);
          lastRotation.copy(camera.quaternion);
          lastFov=camera.fov;
          lastAspect=camera.aspect;
          lastShot=now;
        } finally {material.visible=true;}
      }
      uniforms.hasMirror.value=true;
      scene.userData.terrain.mirrored=true;
    }
    // Begin *after* the nested reflection so its pixels cannot count.
    const p=probes.get(this);
    if(p?.open) p.gl.beginQuery(p.gl.ANY_SAMPLES_PASSED,p.query);
  }
  return {
    material,
    add(group,tile){
      setHeights(tile);
      group.userData.waterCell={cx:tile.cx,cz:tile.cz,lod:tile.lod};
      if(!tile.wet) return;
      const geometry=surface(tile);
      if(!geometry) return;
      const water=new T.Mesh(geometry,material);
      water.userData.dawn=tile.dawn;
      water.renderOrder=1;
      water.onBeforeRender=reflect;
      water.onAfterRender=endProbe;
      tiles.set(group,water);
      group.add(water);
    },
    remove(group){
      if(group.userData.waterCell) {
        setHeights(group.userData.waterCell);
        delete group.userData.waterCell;
      }
      if(tiles.has(group)) release(tiles.get(group));
      tiles.delete(group);
    },
    update(ox,oz,t,low) {
      captured=low;
      if(low || ox%4096!==uniforms.offset.value.x || oz%4096!==uniforms.offset.value.y) lastShot=-Infinity;
      if(scene.userData.terrain) scene.userData.terrain.mirrored=false;
      uniforms.hasMirror.value=false;
      uniforms.offset.value.set(ox%4096,oz%4096);
      uniforms.clock.value=t;
      uniforms.night.value=scene.userData.night??0;
      uniforms.sunlight.value.copy(scene.userData.sunDirection);
    },
    dispose(){
      for(const tile of tiles.values()) release(tile);
      tiles.clear();
      relief.dispose();
      mirror.geometry.dispose();
      mirror.dispose();
      material.dispose();
    }
  };
}
