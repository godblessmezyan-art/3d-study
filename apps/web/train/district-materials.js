import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Share the existing CC0 maps, PMREM and solar clock without taking ownership
// of the city's textures. The same material is used by many glTF primitives.
export function finish(m,palette,light,tints={}) {
  const source={Ashlar:'limestone',Limestone:'facade',Slate:'clay',Clay:'clay'}[m.name];
  if(source) {
    const {map,normalMap,roughnessMap}=palette[source];
    Object.assign(m,{map,normalMap,roughnessMap,aoMap:roughnessMap,aoMapIntensity:.45});
    m.normalScale.setScalar(.79);
    m.color.setRGB(...(tints[m.name]??{Ashlar:[1.3,1.22,1.06],Limestone:[1.82,1.76,1.57],
      Slate:[.17,1.16,1.86],Clay:[1.14,.84,.61]}[m.name]));
  }
  if(source) light.bind(m,.14);
}

// One draw per kit component for plaster, timbers, brass, glazing and iron.
// Pack roughness/metalness and the lamp mask beside the baked linear colour.
export function joinery() {
  const m=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffa749});
  m.onBeforeCompile=sh=>{
    const v='varying vec3 grain; varying vec4 finish;\n';
    sh.vertexShader='attribute vec4 pbr;\n'+v+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n grain=position; finish=pbr;');
    sh.fragmentShader=v+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float p=grain.x*28.+grain.z*21.+sin(grain.y*3.+grain.z)*.8;
      diffuseColor.rgb*=mix(1.,.91+.05*sin(p*4.)+.09*cos(p*.45)+.06*sin(p*1.31),finish.w);
      diffuseColor.rgb*=.7+.3*smoothstep(-.32,1.18,grain.y);
      float lit=fract(sin(dot(floor(grain*vec3(.31,.28,.31)),vec3(7.,32.,13.)))*974.2);
      totalEmissiveRadiance*=finish.z*(.44+.56*smoothstep(.09,.28,lit));
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=finish.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=finish.y;');
  };
  return m;
}

// Household lamps share the same solar clock as the streets. The instance
// matrix contains the surveyed lot centre, unaffected by floating origins.
// Keep public lamps, ships, bridges and landmark glazing on the normal clock.
export function homeWindows(light,gain) {
  const m=joinery(),clock={value:0},compile=m.onBeforeCompile;
  light.bind(m,gain);
  m.customProgramCacheKey=()=>'home-windows';
  m.onBeforeCompile=shader=>{
    compile(shader);
    shader.uniforms.localHour=clock;
    shader.vertexShader='varying float household;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      household=fract(dot(instanceMatrix[3].xz,vec2(.2360679,.4142136)));
    `);
    shader.fragmentShader='uniform float localHour; varying float household;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        if(finish.z>.8) {
          float shift=fract(household+step(3.4,grain.y)*.382);
          float supper=17.1+shift*1.6;
          float sleepAt=20.35+3.3*fract(shift*3.1);
          float breakfast=4.48+2.08*shift;
          float litHome=smoothstep(supper,supper+.24,localHour)*(1.-smoothstep(sleepAt,sleepAt+.22,localHour))
            +smoothstep(breakfast,breakfast+.23,localHour)*(1.-smoothstep(6.8,7.5,localHour));
          float brightness=max(litHome,shift<.093?.51:.035);
          outgoingLight-=totalEmissiveRadiance*(1.-brightness);
        }
        #include <opaque_fragment>
      `);
  };
  m.userData.hour=clock;
  return m;
}
export function primitives(node,trim,geometry) {
  const faces=[],plain=[];
  node.traverse(o=>{
    if(!o.isMesh) return;
    const m=o.material,g=o.geometry;
    if(m.map) {faces.push(o);return;}
    const n=g.attributes.position.count;
    const color=new T.BufferAttribute(new Uint8Array(3*n),3,true);
    const pbr=new T.BufferAttribute(new Uint8Array(4*n),4,true);
    const timber=['Larch','Oak','Walnut'].includes(m.name);
    const glow=m.name==='Glass'?1:m.name==='Brass'?.041:['Azure','Wine'].includes(m.name)?.13:0;
    for(let i=0;i<n;i++){
      color.setXYZ(i,m.color.r,m.color.g,m.color.b);
      pbr.setXYZW(i,m.roughness,m.metalness,glow,timber?1:0);
    }
    g.setAttribute('color',color);
    g.setAttribute('pbr',pbr);
    plain.push(g);
  });
  if(plain.length) {
    const g=mergeGeometries(plain);
    geometry.add(g);
    faces.push({geometry:g,material:trim});
    for(const part of plain) { geometry.delete(part);part.dispose(); }
  }
  return faces;
}
