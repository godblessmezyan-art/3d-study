import * as T from 'three';
import cragColor from './aerial_rocks_04_diff_1k.jpg';
import cragNormal from './aerial_rocks_04_nor_gl_1k.jpg';
import cragRoughness from './aerial_rocks_04_rough_1k.jpg';
import soilColor from './grass_path_2_diff_1k.jpg';
import soilNormal from './grass_path_2_nor_gl_1k.jpg';
import soilRoughness from './grass_path_2_rough_1k.jpg';
import mossColor from './aerial_grass_rock_diff_1k.jpg';

// MeshStandardMaterial keeps the train's sun, shadow, fog and post passes.
// Vertex albedo supplies biome, accumulated snow, beach and vegetation AO.
const varyings = `
  varying vec3 vLandPosition, vLandNormal;
  varying vec2 vDeposits;
  varying float vTrack;
`;
const surface = `
  uniform sampler2D cragColor, cragNormal, cragRoughness;
  uniform sampler2D soilColor, soilNormal, soilRoughness, mossColor, geologicalNoise;
  uniform vec2 terrainOrigin;
  uniform float geologyReady, valley;
  uniform vec3 patrol[2];
  struct Sample {
    vec3 tint;
    vec3 perturb;
    float rough;
  };
  // World-space surface gradients, preserving the base normal when the
  // sampled normal is flat. The same UV basis drives all three channels.
  Sample cliff(vec2 p, vec2 dx, vec2 dy, vec3 u, vec3 v) {
    vec3 color = textureGrad(cragColor, p, dx, dy).rgb;
    vec2 slope = textureGrad(cragNormal, p, dx, dy).xy - vec2(.477,.484);
    float rough = textureGrad(cragRoughness, p, dx, dy).r;
    float value = dot(color, vec3(.24,.68,.08));
    vec3 tint = mix(vec3(value*10.),color*vec3(7.35,11.,24.),.15);
    return Sample(clamp(tint,.12,2.5), u*slope.x+v*slope.y, rough);
  }

  Sample surfaceAt(vec3 p, vec3 n, float dist) {
    // All frequencies wrap at 4096m, even when the floating origin crosses 0.
    vec3 weights = n*n; weights *= weights;
    weights /= dot(weights,vec3(1.));
    vec3 warp = texture2D(geologicalNoise,p.xz/4096.).rgb-.5;
    vec3 fine = texture2D(geologicalNoise,p.xz/1024.).rgb-.5;
    vec2 uv = (p.xz+warp.xz*3.3+fine.xz*.55)*.25;
    vec2 du = dFdx(uv), dv = dFdy(uv);
    vec3 q = (p+warp*3.8+fine*.39)/32.;
    vec3 dx = dFdx(q), dy = dFdy(q);
    vec3 moss = texture2D(mossColor,p.xz/64.+warp.xz*.38+fine.xy*.056).rgb;
    float patches = (moss.g-.123)*2.4+warp.g*.19+fine.g*.13;
    float shore = 1.-smoothstep(-1.53,1.8,p.y);
    // Snow clings to ledges and breaks into wind-scoured seams along
    // the rock. Use a 3D projection here too, including vertical faces.
    float drift = dot(weights,vec3(
      texture2D(geologicalNoise,p.zy/2048.).g,
      texture2D(geologicalNoise,p.xz/2048.).g,
      texture2D(geologicalNoise,p.xy/2048.).g))-.5;
    float snow = smoothstep(.015,.84,vDeposits.y+drift*.42*smoothstep(0.,.22,vDeposits.y));
    float grit = vDeposits.x;
    float exposure = 1.-smoothstep(.56,.93,n.y+patches*.54-grit*.13);
    exposure = max(exposure,.68*smoothstep(68.,146.,p.y));
    float cover = smoothstep(.0,1.,exposure);
    vec3 tint = vec3(1.);
    vec3 detail = vec3(0.);
    float rough = .85;
    float nearSoil=1.-smoothstep(8.,82.,dist);
    if (cover < 1. && nearSoil > 0.) {
      vec3 soil = textureGrad(soilColor,uv,du,dv).rgb;
      vec2 bump = textureGrad(soilNormal,uv,du,dv).xy-.5;
      rough = mix(rough,textureGrad(soilRoughness,uv,du,dv).r,nearSoil);
      detail = vec3(bump.x,0.,bump.y)*nearSoil;
      vec3 loam = mix(soil*vec3(3.52,4.3,7.3),vec3(dot(soil,vec3(1.,2.65,.5))),.68);
      tint = mix(tint,loam,nearSoil);
    }
    tint *= 1.+clamp(patches*1.4,-.44,.32);
    if (cover > 0.) {
      vec3 X=vec3(1.,0.,0.), Y=X.zxy, Z=X.yzx;
      Sample x = cliff(q.zy,dx.zy,dy.zy,Z,Y);
      Sample y = cliff(q.xz,dx.xz,dy.xz,X,Z);
      Sample z = cliff(q.xy,dx.xy,dy.xy,X,Y);
      vec3 stone = x.tint*weights.x+y.tint*weights.y+z.tint*weights.z;
      vec3 bump = x.perturb*weights.x+y.perturb*weights.y+z.perturb*weights.z;
      float matte = dot(weights,vec3(x.rough,y.rough,z.rough));
      // Long tilted beds in the cliff, with broken seams and scoured
      // gullies at a second frequency. The phase wraps with the origin.
      float level=(p.y*.037+p.x*(35./4096.)+p.z*(21./4096.)+drift*.24+fine.y*.065);
      float band=.5+.5*sin(6.2831853*level);
      vec3 beds=mix(vec3(.74,.82,.97),vec3(1.07,.98,.87),band);
      stone*=mix(vec3(1.),beds,.83)*(1.+.34*drift);
      tint = mix(tint,stone,cover);
      detail = mix(detail,bump,cover);
      rough = mix(rough,matte,cover);
    }
    float wet = shore*(1.-smoothstep(-.6,1.,p.y));
    // Reuse wrapped noise to grade exposed shale and the wet sand band.
    float lowland=valley*(1.-smoothstep(13.,55.,p.y))*(1.-snow);
    float pasture=smoothstep(-.31,.31,patches+fine.r*.54+warp.z*.36);
    tint*=mix(vec3(1.),mix(vec3(1.16,.94,.84),vec3(.74,1.09,.97),pasture),
              lowland*(1.-shore)*(1.-cover));
    wet=mix(wet,1.-smoothstep(-1.54,-.72,p.y+fine.r*.57+warp.z*.24),lowland);
    tint*=1.+lowland*shore*clamp(.68*fine.b+.43*warp.g,-.29,.35);
    tint = mix(tint,vec3(1.04,1.09,1.11),snow*.83)*(1.-wet*.36);
    detail -= n*dot(detail,n);
    detail *= mix(1.85,1.18,cover)*(1.-snow*.6)*(1.-.58*smoothstep(340.,880.,dist));
    return Sample(tint,detail,mix(rough,.38,wet));
  }
`;

export function createSurface(offset,noise,valley) {
  const loader = new T.TextureLoader();
  const ready = { value: 0 };
  const maps = {cragColor,cragNormal,cragRoughness,soilColor,soilNormal,soilRoughness,mossColor};
  const textures = [];
  const uniforms = {terrainOrigin:{value:offset},geologyReady:ready,geologicalNoise:{value:noise},valley};
  let loaded=0;
  for (const [name,url] of Object.entries(maps)) {
    const map = loader.load(url,()=>{
      if (++loaded === textures.length) ready.value=1;
    });
    if (name.endsWith('Color')) map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=2;
    uniforms[name]={value:map};
    textures.push(map);
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
  uniforms.patrol={value:Array.from({length:2},()=>new T.Vector3(0,-1000,0))};
  material.userData.patrol=uniforms.patrol.value;
  material.userData.crag=uniforms.cragColor.value;
  material.name='Windward · meadow and slate';
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = varyings+'attribute vec2 deposits; attribute float tracks;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vLandPosition = (modelMatrix*vec4(position,1.)).xyz;
      vLandNormal = normal;
      vDeposits = deposits; vTrack = tracks;`);
    shader.fragmentShader = varyings+surface+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec3 baseNormal = normalize(vLandNormal);
      Sample land = surfaceAt(vLandPosition+vec3(terrainOrigin.x,0.,terrainOrigin.y),
                              baseNormal,length(vViewPosition));
      if(vTrack>.19) {
        vec2 bankUV=vLandPosition.xz+terrainOrigin;
        vec2 gravel=texture2D(geologicalNoise,bankUV*(9./4096.)).rg-.5;
        float path=vTrack+gravel.x*.136+gravel.y*.079;
        float wear=smoothstep(.37,.58,path);
        float edge=1.-smoothstep(.005,.11,abs(path-.68));
        vec3 dust=mix(vec3(.399,.276,.155),vec3(.285,.255,.237),vDeposits.y)*(.9+.28*gravel.y+.25*edge);
        diffuseColor.rgb=mix(diffuseColor.rgb,dust,wear);
      }
      diffuseColor.rgb *= mix(vec3(1.),land.tint,geologyReady);`
    ).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,land.rough,geologyReady);`
    ).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal = normalize(normal+mat3(viewMatrix)*land.perturb*geologyReady);`
    ).replace('#include <opaque_fragment>',`
      if(patrol[0].y>-900.) for(int i=0;i<2;i++) {
        vec3 delta=patrol[i]-vLandPosition;
        float d2=dot(delta,delta);
        float falloff=(1.-smoothstep(1.,6.,d2))/(.34+d2);
        outgoingLight+=diffuseColor.rgb*vec3(2.9,1.14,.32)*falloff*max(.0,dot(baseNormal,delta));
      }
      #include <opaque_fragment>`
    ).replace('#include <fog_fragment>',`#include <fog_fragment>
      #ifdef USE_FOG
        // Resolve the far skyline against the same horizon as the sky
        // before MSAA. At crest pixels the resolved depth may be sky.
        float horizon = smoothstep(885.,1340.,length(vViewPosition));
        gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,horizon);
      #endif`);
  };
  material.addEventListener('dispose',()=>textures.forEach(texture=>texture.dispose()));
  return material;
}
