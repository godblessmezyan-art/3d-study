import * as T from 'three';
import cragColor from './rock_face_03.webp';
import cragXYH from './rock_face_03_xyh.jpg';
import bedColor from './cliff_side.webp';
import bedXYH from './cliff_side_xyh.jpg';
import grassColor from './grass_ground.webp';
import grassXYH from './grass_ground_xyh.jpg';
import soilColor from './grass_path_2.webp';
import soilXYH from './grass_path_2_xyh.jpg';
import riverColor from './dry_river_pebbles.webp';
import riverXYH from './dry_river_pebbles_xyh.jpg';
import { WATER } from '../land.js';
import surface from './surface.glsl?raw';
import mossColor from './aerial_grass_rock_diff_1k.jpg';

// MeshStandardMaterial keeps the train's sun, shadow, fog and post passes.
// Vertex albedo supplies biome, accumulated snow, beach and vegetation AO.
const varyings = `
  varying vec3 vLandPosition, vLandNormal;
  varying vec2 vDeposits;
  varying float vTrack;
`;
export function createSurface(offset,noise,valley,highland={value:0}) {
  const loader = new T.TextureLoader();
  const ready = { value: 0 };
  const maps = {
    cragColor,cragXYH,bedColor,bedXYH,grassColor,grassXYH,
    soilColor,soilXYH,riverColor,riverXYH,mossColor
  };
  const textures = [];
  const uniforms = {
    terrainOrigin:{value:offset},geologyReady:ready,geologicalNoise:{value:noise},
    valley,highland,seaLevel:{value:WATER},terrainLow:{value:0}
  };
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
  material.userData.crag={color:uniforms.cragColor,relief:uniforms.cragXYH,ready};
  material.userData.riverbed={riverColor:uniforms.riverColor,geologyReady:ready};
  material.userData.terrainLow=uniforms.terrainLow;
  material.name='Windward · meadow and slate';
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = varyings+'attribute vec2 deposits; attribute float tracks;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vLandPosition = (modelMatrix*vec4(position,1.)).xyz;
      vLandNormal = normal;
      vDeposits = deposits; vTrack = tracks;`);
    shader.fragmentShader = 'uniform float highland;\n'+varyings+surface+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec3 baseNormal = normalize(vLandNormal);
      Sample land = surfaceAt(vLandPosition+vec3(terrainOrigin.x,0.,terrainOrigin.y),
                              baseNormal,length(vViewPosition),diffuseColor.rgb);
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
        float ridge=highland*(.77+.23*smoothstep(10.,85.,vLandPosition.y));
        float horizon = smoothstep(885.+ridge*1310.,1340.+ridge*1720.,length(vViewPosition));
        gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,horizon);
      #endif`);
  };
  material.addEventListener('dispose',()=>textures.forEach(texture=>texture.dispose()));
  return material;
}
