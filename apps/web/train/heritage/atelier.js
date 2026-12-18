import * as T from 'three';
import {pastureKit,pastureMaterials,fieldGeometry,cordon} from './farmland.js';
import {loggiaKit} from './loggia.js';
import {promenade} from './quarter.js';
import {balcony,casement} from './joinery.js';

// Geometry axes on the houses: local +X faces the street, +Z follows
// the lot frontage. Each pitched roof has a ridge and two closed ends.
function pitch(hip) {
  const v=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5+hip,1,0],[.5-hip,1,0]];
  const roof=new T.BufferGeometry();
  const faces=[0,4,5,0,5,1,1,5,2,2,5,4,2,4,3,3,4,0,0,1,2,0,2,3];
  roof.setAttribute('position',new T.Float32BufferAttribute(faces.flatMap(i=>v[i]),3));
  roof.computeVertexNormals();
  return roof;
}

function lancet() {
  const arch=new T.Shape();
  arch.moveTo(-.5,0);arch.lineTo(.5,0);arch.lineTo(.5,.68);
  arch.quadraticCurveTo(.5,.89,0,1);
  arch.quadraticCurveTo(-.5,.89,-.5,.68);
  return new T.ShapeGeometry(arch,3);
}

// A single strip of canvas over a ridge pole. The last row on either
// side drops below the eave, with a rounded hem for each sewn panel.
function awning(compact=false) {
  const points=[],uv=[],indices=[];
  const panels=9,steps=panels*(compact?2:4);
  const profile=compact?[[-.5,-.19],[-.5,0],[0,1],[.5,0],[.5,-.19]]:
    [[-.5,-.19],[-.5,0],[-.34,.21],[-.17,.54],[0,1],
    [.17,.54],[.34,.21],[.5,0],[.5,-.19]];
  for(const [j,[z,y]] of profile.entries()) for(let i=0;i<=steps;i++){
    const u=i/steps, fold=Math.sin(Math.PI*panels*u)**2;
    const sag=(1-(2*u-1)**2)*.084;
    points.push(u-.5,y-sag-fold*(y<0?.09:.024),z);
    uv.push(u,y<0?0:.2+(.5-Math.abs(z))*1.6);
    if(i&&j) {
      const k=j*(steps+1)+i;
      indices.push(k-steps-2,k-1,k,k-steps-2,k,k-steps-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Half-circle intrados, solid spandrel and a full-depth stone soffit.
function archway() {
  const arch=new T.Shape();
  arch.moveTo(-1.18,0);
  arch.lineTo(-1,0);
  arch.absarc(0,0,1,Math.PI,0,true);
  arch.lineTo(1.18,0);
  arch.lineTo(1.18,1.28);
  arch.lineTo(-1.18,1.28);
  arch.closePath();
  return new T.ExtrudeGeometry(arch,{depth:1,curveSegments:18,bevelEnabled:false}).translate(0,0,-.5);
}

// Keep full silhouettes on the ground. Only reduce hardware, fold
// subdivisions and individual fruit when they occupy very few pixels.
export function compactKit() {
  return {awning:awning(true),produce:new T.IcosahedronGeometry(1,0),
    cordon:cordon(true),casement:casement(true),balcony:balcony(true)};
}

export function skyline() {
  return {
    grain:fieldGeometry(4),
    drum:new T.CylinderGeometry(1,1,1,10),
    gold:new T.CylinderGeometry(1,1,1,8),
    steeple:new T.LatheGeometry([[1.05,0],[.54,.31],[.012,1]].map(p=>new T.Vector2(...p)),10),
    arch:new T.TorusGeometry(1,.097,4,12,Math.PI),
    ring:new T.TorusGeometry(1,.033,4,24),
  };
}

export function kit() {
  return {
    ...pastureKit(),
    ...loggiaKit(),
    clay:pitch(.21), limestone:new T.BoxGeometry(), render:new T.BoxGeometry(),
    promenade:promenade(),casement:casement(),balcony:balcony(),
    produce:new T.IcosahedronGeometry(1,1),
    awning:awning(),
    archway:archway(),
    localArch:new T.TorusGeometry(1,.097,6,22,Math.PI),
    steeple:new T.LatheGeometry([[1.04,0],[1.06,.035],[.97,.066],[.68,.21],[.44,.43],[.13,.81],[.012,1]].map(p=>new T.Vector2(...p)),18),
    ashlar:new T.BoxGeometry(), street:new T.BoxGeometry(),
    square:new T.CylinderGeometry(1,1,1,96),
    drum:new T.CylinderGeometry(1,1,1,16),
    facade:new T.BoxGeometry(), slate:pitch(0), hip:pitch(.22),
    rib:new T.BoxGeometry(), needle:new T.ConeGeometry(1,1,8),
    lancet:lancet(), reveal:lancet(), rose:new T.CircleGeometry(1,56),
    oriel:new T.TorusGeometry(1,.075,4,10),
    banner:new T.PlaneGeometry(1,1,5,6),
  };
}

// One texture set per surface. Size comes from the instance's basis,
// so a tower and a chimney share the same physical masonry courses.
function dressed(maps,paving=false,curve=false,homes=false,finish='') {
  const m=new T.MeshStandardMaterial({...maps,roughness:.89});
  if(finish==='piazza') m.vertexColors=true;
  if(finish==='piazza') m.emissive.setHex(0xffa357);
  m.normalScale.setScalar(finish==='plaster'?.46:paving?.77:.84);
  m.customProgramCacheKey=()=>'masonry:'+[paving,curve,homes,finish].join('/');
  m.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 bay; varying vec3 extent;\n'+sh.vertexShader.replace(
      '#include <uv_vertex>',`#include <uv_vertex>
      vec3 scaleM=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 localM=position*scaleM;
      vec3 worldM=(instanceMatrix*vec4(position,1.)).xyz;
      bool endGable=abs(normal.x)>.5;
      bay=vec3(endGable?localM.z:localM.x,localM.y+.5*scaleM.y,worldM.y);
      ${finish==='piazza'?'bay.xy=worldM.xz;':''}
      extent=vec3(endGable?scaleM.z:scaleM.x,scaleM.y,instanceMatrix[3].x);
      #ifdef USE_MAP
        vec2 metric=${paving?'worldM.xz':curve?'vec2(uv.x*max(1.,floor(scaleM.x*6.283/4.6))*4.6,worldM.y)':'abs(normal.y)>.5?worldM.xz:vec2(bay.x,worldM.y)'};
        vMapUv=metric/${finish==='limestone'?'2.68':paving?'3.75':'4.6'};
        vNormalMapUv=vMapUv;
        vAoMapUv=vMapUv;
        vRoughnessMapUv=vMapUv;
      #endif`);
    sh.fragmentShader='varying vec3 bay; varying vec3 extent;\n'+sh.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      #ifdef USE_MAP
        vec3 wash=diffuseColor.rgb;
        // Chalk and warm limewash soften the ochre aggregate.
        diffuseColor.rgb=mix(wash,vec3(dot(wash,vec3(.24,.55,.21))),.41)*${finish==='limestone'?'1.46':paving?'2.1':'3.29'}+vColor.rgb*${paving?'.023':'.139'};
        ${finish==='plaster'?'diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb,.38);':''}
      #endif
      ${finish==='piazza'?`
        // Repeated pools under the ten actual lamps. One analytic falloff
        // instead of adding ten point lights to every material in the scene.
        vec2 lightPos=vec2(57.+17.*clamp(floor((bay.x-57.)/17.+.5),0.,4.),6.);
        vec2 delta=vec2(bay.x,abs(bay.y))-lightPos;
        float lightPool=1.-smoothstep(.5,7.6,length(delta));
        totalEmissiveRadiance=emissive*lightPool*lightPool*diffuseColor.rgb;
      `:''}
      ${paving?'':`
        #ifdef USE_MAP
        float edge=1.-smoothstep(.02,.31,min(bay.y,extent.y-bay.y)/max(extent.y,.01));
        float streak=.5+.19*sin(vMapUv.x*37.)+.17*sin(vMapUv.x*18.68)+.13*sin(vMapUv.x*91.);
        diffuseColor.rgb*=(.31+.69*smoothstep(0.,5.+4.*streak,bay.z))*(1.-edge*streak*.36);
        #endif
      `}
      ${homes?`
        vec2 bays=vec2(max(2.,floor(extent.x/2.8)),max(1.,floor(extent.y/3.5+.5)));
        vec2 cell=(bay.xy/extent.xy+vec2(.5,0.))*bays;
        vec2 p=fract(cell)-.5;
        vec2 g=abs(p-vec2(0.,.065));
        float aa=clamp(length(fwidth(cell))*.43,.007,.4);
        float paint=fract(extent.z*.7139);
        float crown=${finish==='plaster'?'0.':'.108*step(.44,paint)*smoothstep(.022,.234,g.x)'};
        float reveal=max(g.x-.223,max(g.y-.267,p.y-.332+crown));
        float glazing=max(reveal+.043,max(.013-g.x,.011-abs(p.y-.117)));
        float recess=1.-smoothstep(-aa,aa,reveal);
        float pane=1.-smoothstep(-aa,aa,glazing);
        float beam=smoothstep(.448-aa,.448+aa,abs(p.y));
        float oak=smoothstep(.463-aa,.463+aa,abs(p.x));
        float age=fract(sin(dot(floor(cell),vec2(33.41,17.1))+extent.z)*1742.);
        float fade=1.-smoothstep(.16,.46,aa);
        diffuseColor.rgb*=1.-fade*(.73*beam+.49*oak-.31*beam*oak)*${finish==='plaster'?'.18':'1.'};
        // Timber shutters open at different angles. The header, sill and
        // their short cast shadows stay in the same cell as the window.
        float width=.041+.054*age;
        float leaf=max(abs(g.x-.235-width)-width,g.y-.255);
        float shutter=(1.-smoothstep(-aa,aa,leaf))*step(.22,age)*step(.14,paint);
        vec3 stain=mix(vec3(.045,.125,.105),vec3(.2,.067,.038),step(.61,paint));
        float slats=.77+.22*smoothstep(.04,.22,fract(p.y*15.))*(1.-smoothstep(.018,.049,aa));
        diffuseColor.rgb=mix(diffuseColor.rgb,stain*slats,shutter*fade);
        float sill=max(g.x-.284,abs(p.y+.223)-.023);
        float below=max(g.x-.28,abs(p.y+.284)-.043);
        diffuseColor.rgb*=1.-.52*fade*(1.-smoothstep(-aa,aa+.022,below));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.355,.241),fade*(1.-smoothstep(-aa,aa,sill)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.129,.074,.037),recess*fade);
        float skylight=smoothstep(-.12,.26,p.y)*(.52+.48*age);
        float shade=.5+.5*smoothstep(.035,.109,-reveal);
        vec3 glass=mix(vec3(.018,.033,.043),vec3(.15,.285,.385),skylight)*shade;
        diffuseColor.rgb=mix(diffuseColor.rgb,glass,pane*fade);
        totalEmissiveRadiance=emissive*pane*step(.42,age)*fade*shade;
      `:''}`);
    // Keep the stone normal and roughness off the window glass.
    if(homes) sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal=normalize(mix(normal,nonPerturbedNormal,pane*fade));
      roughnessFactor=mix(roughnessFactor,.21,pane*fade);`);
  };
  return m;
}

function maps(diff,normal,arm,albedo) {
  if(typeof document==='undefined') return {};
  // All three samplers need valid values before the first network image
  // arrives. Keep the material and program stable when each map resolves.
  const load=(url,colour)=>{
    const swatch=document.createElement('canvas');
    swatch.width=swatch.height=1;
    const ctx=swatch.getContext('2d');
    ctx.fillStyle=colour;
    ctx.fillRect(0,0,1,1);
    const map=new T.CanvasTexture(swatch);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    new T.ImageLoader().load(url.href,image=>{
      // WebGL2 allocates immutable storage. Release the 1px allocation
      // before replacing the texture source with its full-size image.
      map.dispose();
      map.image=image;
      map.needsUpdate=true;
    });
    return map;
  };
  const map=load(diff,albedo), normalMap=load(normal,'#8080ff'), roughnessMap=load(arm,'#f4c900');
  map.colorSpace=T.SRGBColorSpace;
  return {map,normalMap,roughnessMap,aoMap:roughnessMap,aoMapIntensity:.7};
}

export function paints() {
  const stone=maps(new URL('./stone_wall_02_diff_1k.jpg',import.meta.url),
    new URL('./stone_wall_02_nor_gl_1k.jpg',import.meta.url),
    new URL('./stone_wall_02_arm_1k.jpg',import.meta.url),'#5e5046');
  const pavers=maps(new URL('./cobblestone_floor_03_diff_1k.jpg',import.meta.url),
    new URL('./cobblestone_floor_03_nor_gl_1k.jpg',import.meta.url),
    new URL('./cobblestone_floor_03_arm_1k.jpg',import.meta.url),'#777161');
  const facade=dressed(stone,false,false,true);
  facade.emissive.setHex(0xf5944b);
  const render=dressed(stone,false,false,true,'plaster');
  render.emissive.copy(facade.emissive);
  const blocks=maps(new URL('./medieval_blocks_05_diff_1k.jpg',import.meta.url),
    new URL('./medieval_blocks_05_nor_gl_1k.jpg',import.meta.url),
    new URL('./medieval_blocks_05_arm_1k.jpg',import.meta.url),'#a18261');
  const roof=maps(new URL('./clay_roof_tiles_diff_1k.jpg',import.meta.url),
    new URL('./clay_roof_tiles_nor_gl_1k.jpg',import.meta.url),
    new URL('./clay_roof_tiles_arm_1k.jpg',import.meta.url),'#59331c');
  const clay=new T.MeshStandardMaterial({...roof,roughness:.91,aoMapIntensity:.64});
  clay.normalScale.setScalar(.93);
  // Resolve UVs in the physical roof plane, so channels run downhill
  // on both short hips and long slopes, regardless of lot dimensions.
  clay.onBeforeCompile=sh=>{
    sh.vertexShader='varying float lift;\n'+sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 scaleM=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 roofPoint=position*scaleM;
      vec3 n=normalize(normal/scaleM);
      vec3 ridge=abs(n.y)>.999?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n));
      vec3 up=cross(n,ridge);
      vec2 tileUV=vec2(dot(roofPoint,ridge),dot(roofPoint,up))/3.92+instanceMatrix[3].xz*.181;
      lift=position.y;
      #ifdef USE_MAP
        vMapUv=tileUV;
        vNormalMapUv=tileUV;
        vAoMapUv=tileUV;
        vRoughnessMapUv=tileUV;
      #endif`);
    sh.fragmentShader='varying float lift;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb=diffuseColor.rgb*vec3(2.36,2.67,2.78)+vColor.rgb*vec3(.049,.025,.017);
      diffuseColor.rgb*=.66+.34*smoothstep(.0,.18,lift);`);
  };
  const loggia=new T.MeshStandardMaterial({...blocks,roughness:.85,vertexColors:true,aoMapIntensity:.4});
  loggia.normalScale.setScalar(.26);
  loggia.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb=.58*vColor.rgb+diffuseColor.rgb*.94;`);
  };
  const tile=new T.MeshStandardMaterial({roughness:.67});
  tile.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 course; varying float roofLift;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      roofLift=position.y;
      bool curved=normal.y>.001&&abs(normal.y-.4472136)>.002;
      float tangentM=abs(normal.z)>.1?position.x*dims.x:position.z*dims.z;
      course=vec2(curved?atan(position.x,position.z)*dims.x:tangentM,position.y*dims.y)*vec2(1.47,1.92);`);
    sh.fragmentShader='varying vec2 course; varying float roofLift;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float aa=length(fwidth(course));
      vec2 q=course+vec2(floor(course.y)*.5,0.);
      float grain=fract(673.29*sin(dot(floor(q),vec2(51.1,9.71))));
      float slat=(.68+.5*grain)*(.64+.36*smoothstep(.03,.19,fract(q.y)));
      float patina=smoothstep(.0,.3,roofLift)*.41+.96+.18*grain;
      float lip=.38+.68*smoothstep(.03,.23,fract(q.y));
      diffuseColor.rgb*=mix(patina*slat*lip,.97,smoothstep(.26,1.2,aa));`);
  };
  const glass=new T.MeshStandardMaterial({roughness:.21,metalness:.19,side:T.DoubleSide});
  const silk=new T.MeshStandardMaterial({roughness:.68,side:T.DoubleSide});
  silk.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 flagUV;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      flagUV=uv; transformed.z+=.18*sin(14.*uv.x+uv.y*4.)*(1.-uv.y);
      transformed.y+=.19*abs(uv.x-.5)*(1.-uv.y);`);
    sh.fragmentShader='varying vec2 flagUV;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=(flagUV-.5)*vec2(1.,2.17);float angle=atan(p.y,p.x);
      float ray=cos(8.*angle);float r=length(p);
      float crest=min(abs(r-.21)-.016,r-(.064+.09*pow(max(ray,0.),5.)));
      float mark=min(min(abs(abs(p.x)-.45)-.018,crest),max(abs(p.x)-.014,abs(p.y)-.56));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.55,.126),1.-smoothstep(-.006,.006,mark));`);
  };
  const wall=dressed(stone),street=dressed(pavers,true);
  const canvas=new T.MeshStandardMaterial({roughness:.96,side:T.DoubleSide});
  canvas.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 bolt;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbolt=uv;');
    sh.fragmentShader='varying vec2 bolt;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float panel=bolt.x*9.;
      float aa=clamp(fwidth(panel),.002,.32);
      float linen=smoothstep(.5-aa,.5+aa,abs(fract((panel+.5)*.5)*2.-1.));
      float piping=1.-smoothstep(.022,.022+aa,min(fract(panel),1.-fract(panel)));
      float edge=abs(bolt.y-.052);
      float hem=1.-smoothstep(.013,.014+fwidth(bolt.y),edge);
      float folds=.93+.067*cos(panel*6.283)+.035*cos(panel*12.566);
      vec3 dye=mix(diffuseColor.rgb,vec3(.84,.69,.45),linen*.83);
      diffuseColor.rgb=mix(dye,vec3(.77,.42,.12),.83*hem)*folds*(1.-.26*piping);`);
  };
  const timber=new T.MeshStandardMaterial({roughness:.82});
  const joinery=new T.MeshStandardMaterial({roughness:.74,vertexColors:true});
  joinery.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      if(color.r<.99) vColor.rgb=color.rgb;`);
  };
  const seconds={value:0};
  const materials={...pastureMaterials(seconds),awning:canvas,fruit:timber,archway:wall,steeple:tile,ashlar:wall,street,square:street,facade,drum:dressed(stone,false,true),
    slate:tile,hip:tile,rib:timber,reveal:timber,lancet:glass,rose:glass,banner:silk,
    limestone:dressed(blocks,false,false,false,'limestone'),promenade:dressed(pavers,true,false,false,'piazza'),
    loggia,render,clay,casement:joinery,balcony:joinery,produce:timber};
  return {materials,update(night,time){
    seconds.value=time;
    facade.emissiveIntensity=1.55*night;
    render.emissiveIntensity=facade.emissiveIntensity;
    materials.promenade.emissiveIntensity=night*1.27;
    glass.emissive.setHex(0xf9a847).multiplyScalar(1.03*night);
  },dispose(){
    for(const x of new Set([...Object.values(stone),...Object.values(pavers),...Object.values(blocks),...Object.values(roof),...Object.values(materials)])) x.dispose?.();
  }};
}
