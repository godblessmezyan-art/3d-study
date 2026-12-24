import * as T from 'three';
import {hash} from '../land.js';

// Six cutouts, in sRGB. The script also fills the alpha fringe before
// compression so distant foliage doesn't acquire a black outline.
let sharedAtlas, owners=0;
export function canopyMaterial() {
  const url = new URL('./canopy.webp', import.meta.url);
  const map=sharedAtlas??=(typeof document==='undefined'?new T.Texture():new T.TextureLoader().load(url.href));
  owners++;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const material=new T.MeshLambertMaterial({
    vertexColors:true, side:T.DoubleSide, map, alphaTest:.278
  });
  const breeze={value:new T.Vector3()};
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    shader.vertexShader='uniform vec3 breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 plant=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      // Use periods dividing 4096 so moving the origin never jerks the stems.
      vec2 phase=(plant.xz+breeze.xy)*.09817477;
      float bend=max(0.,position.y);
      if(uv.y<.5 && uv.x>.333) {
        // Adapted from beyond-fable GRASS_VERTEX (MIT, terrain-licenses.txt).
        // Keep both long waves in world space, independent of clump yaw.
        vec2 anchor=(modelMatrix*instanceMatrix[3]).xz+breeze.xy;
        float t=breeze.z;
        vec2 q=anchor*(6.2831853/4096.);
        float wave=sin(dot(q,vec2(71.,33.))-t*2.1)*.55
                  +sin(dot(q,vec2(25.,12.))-t*1.13+1.3)*.45;
        float flutter=dot(q,vec2(463.,346.));
        float jitter=sin(t*1.6+flutter)*.14+sin(t*2.4+flutter*2.)*.06;
        float sway=(wave*.55+jitter)*bend*bend;
        vec2 wind=vec2(.89,.41);
        vec2 local=vec2(dot(normalize(instanceMatrix[0].xz),wind),
                        dot(normalize(instanceMatrix[2].xz),wind));
        transformed.xz+=local*sway*.34;
        transformed.y-=abs(sway)*.085;
      } else {
        float gust=sin(phase.x*2.+phase.y*3.+breeze.z*1.49)+sin(phase.y*7.+breeze.z*2.05);
        transformed.xz+=vec2(.89,.41)*gust*bend*bend*.008;
      }
    `);
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      if(uv.y<.5 && uv.x<.333) vColor.xyz=color.xyz;
    `);
    // Leaf normals follow the canopy volume on both sides of a thin spray.
    // The timber still uses its actual surface normal.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      if(vMapUv.y>.5 || vMapUv.x>.333) normal*=faceDirection;
    `);
  };
  return {
    material,
    update(t,ox=0,oz=0) { breeze.value.set(ox%4096,oz%4096,t); },
    dispose() { material.dispose();if(--owners===0){map.dispose();sharedAtlas=null;} }
  };
}

// A unit plant with roots at the origin. Bake boughs, bark and leaf sprays
// into one indexed geometry for each growth habit and level of detail.
export function canopy(name,lod,variant) {
  const V=T.Vector3;
  const positions=[],normals=[],colors=[],uv=[],indices=[];
  let seed=0;
  const random=()=>hash(seed++,734,variant*477);
  const spruce=name==='trees', grass=name==='grass';
  function vertex(point,normal,tint,shade,cell,u,v) {
    positions.push(...point); normals.push(...normal);
    colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
    uv.push((cell%3+.017+u*.966)/3,(1-Math.floor(cell/3)+.017+v*.966)/2);
    return positions.length/3-1;
  }
  const timber=new T.Color(0x896756);
  function stem(points,widths,n) {
    const axis=new V(1,0,0);
    let last;
    for(let j=0;j<points.length;j++) {
      const along=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      const across=axis.clone().cross(along).normalize();
      axis.crossVectors(along,across).normalize();
      const ring=[];
      for(let i=0;i<=n;i++) {
        const a=i*2*Math.PI/n;
        const normal=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(across,Math.sin(a));
        const p=points[j].clone().addScaledVector(normal,widths[j]*(1+.083*Math.sin(a*3+1)));
        const k=vertex(p,normal,timber,.58+.49*Math.min(1,p.y*3),3,i/n,j/(points.length-1));
        ring.push(k);
        if(i && j) indices.push(last[i-1],k-1,k,last[i-1],k,last[i]);
      }
      last=ring;
    }
  }
  function spray(cell,center,angle,tilt,w,h,tint,shade,taper=1) {
    const c=Math.cos(angle),s=Math.sin(angle),d=Math.sin(tilt);
    const right=new V(c,0,s).multiplyScalar(w);
    const up=new V(-s*d,Math.cos(tilt),c*d).multiplyScalar(h);
    const start=positions.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
      // Narrow the roots rather than leaving a long straight edge across
      // the soil when looking down on several cards at a grazing angle.
      const width=y>0?taper:(grass?.61:1);
      const point=center.clone().addScaledVector(right,x*width).addScaledVector(up,y);
      const normal=grass?new V(c*x,.92,s*x).normalize():
        new V(point.x,Math.max(.06,point.y-(spruce?.34:.48)),point.z).normalize();
      vertex(point,normal,tint,shade*(y<0?(grass?.39:.57):1.29),cell,.5+x*.5,.5+y*.5);
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  if(name==='willow') {
    const fork=new V(.047,.39,-.06);
    stem([new V(0,-.12,0),new V(-.028,.18,.02),fork],[.056,.031,.024],lod?5:9);
    const count=lod===2?6:11;
    for(let i=0;i<count;i++){
      const a=i*2.4+random()*.6, c=Math.cos(a),s=Math.sin(a);
      const h=.64+.26*random(),r=.17+.18*random();
      const top=new V(c*r,h,s*r);
      const tip=new V(c*(r+.12),h-.12,s*(r+.12));
      stem([fork,new V(c*r*.49,h-.06,s*r*.49),top,tip],[.016,.012,.008,.003],lod?3:5);
      const tint=new T.Color(0xe2ea97);
      spray(1,top,a+1.57,.34,.235,.208,tint,1);
      spray(0,top,a,1.48,.235,.21,tint,.86);
      for(let j=0;j<(lod?3:8);j++) {
        const b=a+random()-.5,l=.16+.18*random();
        const p=new V(tip.x+.067*Math.cos(b+1.3*j),tip.y-l*.65,tip.z+.11*Math.sin(b+1.3*j));
        spray(1,p,b+1.72,.14,.055+lod*.023,l,tint,.81+.28*random(),1.77);
      }
    }
  } else if(name==='cypress') {
    // Italian cypress. Build the narrow ascending crown from side shoots
    // spiralling around the leader. Each spray has a raised spine and two
    // swept wings, so the silhouette holds up when seen from above.
    const tint=new T.Color(0xfffbed);
    if(lod) stem([new V(0,-.035,0),new V(0,.4,0)],[.018,.006],4);
    else stem([new V(0,-.035,0),new V(0,.14,0),new V(0,.91,0)],[.018,.012,.002],7);
    const count=[62,12,6][lod];
    for(let i=0;i<count;i++) {
      const u=i/count, a=2.4*i+random()*.23, c=Math.cos(a), s=Math.sin(a);
      const y=.083+u*.785, radius=(.058+random()*.021)*(1-u**2*.79);
      const breadth=radius*[.71,1.18,1.52][lod];
      const height=(.121+.107*(1-u)+random()*.031)*(lod?1.41:1);
      const level=(.71+random()*.34)*(.86+.59*u);
      const start=positions.length/3;
      for(const t of [0,1]) for(const k of [-1,0,1]) {
        const side=k*breadth*(1-.21*t);
        const run=radius*(.41+.68*t-.32*Math.abs(k));
        const p=new V(c*run-s*side,y+height*t-Math.abs(k)*.019,s*run+c*side);
        const n=new V(c-s*k*.74,.19+.23*t+.46*u**2,s+c*k*.74).normalize();
        vertex(p,n,tint,level*(.47+.77*t),2,(k+1)/2,t);
      }
      for(let j=start;j<start+2;j++) indices.push(j,j+1,j+3,j+3,j+1,j+4);
    }
    for(let i=0;i<3;i++){
      spray(2,new V(0,.58,0),i*2.094,0,lod?.089:.064,.455,tint,.63,lod?.45:.33);
    }
  } else if(name==='stonepine') {
    // Umbrella pines keep their lower crowns clear. Irregular curved limbs
    // support low fans of needles with smaller sunlit tufts on the outside.
    const lean=variant?.046:-.039;
    const fork=new V(lean,.48,-.017), tint=new T.Color(0xfffae7);
    const trunk=lod?[new V(0,-.067,0),fork,new V(lean*.4,.85,0)]:
      [new V(0,-.067,0),new V(0,.025,0),new V(lean*.38,.269,.01),fork,new V(lean*.4,.85,0)];
    stem(trunk,lod?[.022,.014,.004]:[.037,.024,.018,.016,.004],lod===2?3:lod?4:8);
    const count=[11,8,6][lod];
    for(let i=0;i<count;i++) {
      const a=i*2.4+random()*.44, u=i/count;
      const r=(.241+.072*random())*Math.sqrt(1-u);
      const x=r*Math.cos(a),z=r*Math.sin(a),y=.672+.204*u+.047*random();
      const tip=new V(lean+x,y,z);
      if(!lod) {
        const elbow=new V(lean+x*.66,y-.124,z*.61);
        stem([fork,elbow,tip],[.009,.006,.002],4);
        stem([elbow,new V(lean+x*.67-z*.35,y+.047,z*.72+x*.35)],[.005,.001],3);
      }
      const span=(.114+.059*random())*[1,1.23,1.48][lod];
      const level=.77+.42*u+.16*random();
      // Lay needles across the bough, with smaller broken sprays on top.
      // A vertical full-size conifer card reads as a spike at lake level.
      spray(2,tip,a+.44,.87,span*1.27,span*.81,tint,level);
      if(lod<2 || i%2===0) spray(2,tip,a+2.12,1.26,span,span*1.26,tint,level);
      if(lod===0) for(let j=0;j<4;j++) {
        const b=a+j*1.57;
        const tuft=new V(tip.x+Math.cos(b)*.085,y+.043*random(),z+Math.sin(b)*.089);
        spray(j%2?1:2,tuft,b+1.57,-1.16+.5*random(),span*.85,span*.77,tint,level+.23,.9);
      }
    }
  } else if(name==='shrubs') {
    const green=new T.Color(0xbadc75);
    for(let i=0;i<(lod?6:12);i++){
      const a=i*2.4, h=.36+random()*.21, d=random()*.54;
      spray(i%2,new V(-Math.sin(a)*d,h*.58,Math.cos(a)*d),a,.37+.85*random(),h*1.14,h,green,.65+random()*.62);
    }
  } else if(grass) {
    const straw=new T.Color(0xfffde4);
    // A fan of three sprays shares a root. Compensate for the tilt at the
    // base so the sprays meet even when seen from above.
    for(let i=0;i<(lod?3:6);i++) {
      const a=2.4*i, root=lod?0:(i<3?-.34:.34);
      const h=.51+random()*.38;
      const tilt=.22+.29*random(), run=h*Math.sin(tilt);
      const center=new V(root-run*Math.sin(a),h*Math.cos(tilt)-.14,run*Math.cos(a));
      spray(i===2 && variant===1?5:4,center,a,tilt,.79,h,straw,1.2,1.18);
    }
  } else if(spruce) {
    const green=new T.Color(variant===1?0x7a945b:0x608264);
    stem([new V(0,-.066,0),new V(0,.925,0)],[.015,.002],lod?4:8);
    // Overlapping short shoots keep the centre shaded between the whorls.
    // Only the distant silhouette spans the full trunk.
    const far=lod===2;
    for(let j=0;j<3;j++) {
      const a=j*2.094;
      if(far) {
        spray(2,new V(0,.557,0),a,.02,.215,.466,green,1.15,.39);
      } else {
        for(let m=0;m<3;m++) {
          const b=a+m*1.56,r=.021-.006*m;
          spray(2,new V(-Math.sin(b)*r,.37+m*.225,Math.cos(b)*r),b,.127-.034*m,
            (.109-.032*m)*(lod?1.27:1),.196,green,.87+.19*m,.75);
        }
      }
    }
    const count=[48,24,12][lod];
    for(let i=0;i<count;i++) {
      const u=i/count, a=i*2.4+random()*.29, c=Math.cos(a),s=Math.sin(a);
      const h=.267+.669*u+.037*(random()-.5);
      const r=(.216-.163*u)*(.84+.34*random());
      const drop=r*(.39+.31*random()-.42*u);
      const w=(.09-.041*u)*[1,1.32,1.49][lod];
      const shade=.84+.56*u+random()*.25;
      if(far) {
        spray(2,new V(-s*r*.53,h-drop*.63,c*r*.53),a,2.12,w,r*.64,green,shade,.87);
        continue;
      }
      // Fold each needle spray along its rachis. The wings hang below the
      // spine, breaking up edge-on silhouettes without pinching the atlas.
      const k=positions.length/3;
      for(const t of [0,1]) for(const x of [-1,0,1]) {
        const run=r*(t+(t?-.09:.18)*Math.abs(x));
        const width=w*x*(t?.77:1);
        const y=h-drop*t-Math.abs(width)*(.88+.51*random());
        const p=new V(-s*run+c*width,y,c*run+s*width);
        const n=new V(-s+c*x*.85,.59+t*.33+u*.32,c+s*x*.85).normalize();
        vertex(p,n,green,shade*(.76+.46*t-.16*Math.abs(x)),2,(x+1)/2,t);
      }
      for(let j=k;j<k+2;j++) indices.push(j,j+1,j+3,j+3,j+1,j+4);
      if(!lod) {
        const side=i%2?1:-1;
        spray(2,new V(-s*r*.6+c*w*side*.48,h-drop*.61-w*.66,c*r*.6+s*w*side*.48),
          a+side*.38,2.48-.27*u,w*.65,r*.42,green,shade*.93,.84);
      }
    }
  } else {
    const lean=variant===1?.038:-.028;
    const fork=new V(lean,.326,.01);
    const trunk=lod?[new V(0,-.09,0),fork,new V(lean*.44,.82,0)]:
      [new V(0,-.085,0),new V(0,.02,0),new V(.013,.213,.008),fork,new V(lean*.44,.82,0)];
    stem(trunk,lod?[.03,.018,.005]:[.064,.036,.027,.022,.006],lod?4:9);
    const count=[16,10,6][lod], tint=new T.Color(0xfffbe9);
    for(let i=0;i<count;i++) {
      const a=i*2.4+random()*.7, u=i/count;
      const rad=(.67+random()*.58)*(variant===1?.146:.192)*(1-u*u);
      const x=rad*Math.cos(a),z=rad*Math.sin(a),y=.44+.384*u+.069*random();
      const tip=new V(x+lean,y,z);
      if(!lod) stem([fork,new V(x*.65+lean,y-.137,z*.63),tip],[.011,.007,.002],4);
      const r=(.136+.048*random())*[1,1.14,1.35][lod];
      for(let j=0;j<[3,2,1][lod];j++) {
        const angle=a+j*2.13;
        const tilt=j===2 || (lod && i%4===2) ? 1.23 : random()*1.56-.78;
        spray(variant===1?1:0,tip,angle,tilt,r,r*1.17,tint,.72+.64*u+.31*random());
      }
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [id,values] of Object.entries({position:positions,normal:normals,color:colors,uv}))
    geometry.setAttribute(id,new T.Float32BufferAttribute(values,id==='uv'?2:3));
  geometry.setIndex(indices);
  return geometry;
}
const shades=[0x488160,0x779448,0x8ca553,0xe8a636,0xffbcbe].map(t=>new T.Color(t));
export function treeTint(color,hue) {
  return color.copy(shades[hue<.16?0:hue<.51?1:hue<.81?2:hue<.93?3:4]).multiplyScalar(.86+.27*hue);
}
