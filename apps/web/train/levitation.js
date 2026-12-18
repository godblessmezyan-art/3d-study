import * as T from 'three';
import { nearby, randomAt } from './atlas.js';
import { islands, islandHeight } from './navigation.js';

const TAU=Math.PI*2;
function outcrop(leaf) {
  const p=[],col=[],faces=[], n=14;
  for(let j=0;j<=10;j++) for(let i=0;i<n;i++) {
    const a=i*TAU/n,q=j*.1;
    const w=leaf?(j===0?.31:j%2?.99:.64)*(1-q):Math.pow(1-q,.52)*(.66+randomAt(i,55)*.39);
    const r=w*(.84+.3*randomAt(j,i));
    const tint=leaf? .68+q*.47+randomAt(i,j)*.22 : .43+.75*(1-q)+randomAt(i,j)*.25;
    p.push(Math.sin(a)*r,leaf?q:-q,Math.cos(a)*r);
    col.push(tint,tint,tint);
    const k=j*n+i,l=j*n+(i+1)%n;
    if(j<10)faces.push(k,k+n,l,l,k+n,l+n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}
// The rim is shared with the analytical walkable surface. Eroded basalt
// striations narrow under it and continue below the suspended city.
function meadow({rim}) {
  const n=rim.length, verts=[0,0,0], rgb=[.126,.221,.074], faces=[];
  const c=new T.Color();
  for(let i=0;i<n;i++) {
    const p=rim[i], k=1+2*i, l=1+2*((i+1)%n);
    verts.push(p.x*p.k,0,p.z*p.k,p.x,p.y,p.z);
    c.setHex(0x7d9b56).multiplyScalar(.92+.14*Math.cos(11*i/n*TAU));
    rgb.push(c.r,c.g,c.b);
    c.setHex(p.y<0?0x697549:0x8fa964).multiplyScalar(.77+.3*randomAt(i,n));
    rgb.push(c.r,c.g,c.b);
    faces.push(0,k,l,k,k+1,l+1,k,l+1,l);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}
function crag({r,rim}, seed) {
  const n=rim.length, h=24, verts=[], rgb=[], faces=[];
  const c=new T.Color();
  for(let j=0;j<=h;j++) for(let i=0;i<n;i++) {
    const a=i/n*TAU, q=j/h;
    const flute=.36*Math.sin(a*5+seed)+.18*Math.cos(a*11)+.29*Math.sin(a*17+3*q)+.34*randomAt(i,seed);
    const factor=q===0 ? 1 : Math.pow(1-q,.63)*Math.min(1,.936+.072*flute+.048*Math.cos(q*21+flute)+randomAt(j,i)*.04);
    const depth=q*(.6+.09*Math.sin(12*q+7*a)*(1-q)+flute*.13*(1-q));
    const p=rim[i];
    verts.push(p.x*factor,p.y*(1-q)-r*depth,p.z*factor);
    c.setHex(j===0 ? 0x85a968 : j<3 ? 0x728974 : j<10 ? 0x726966 : 0x3d4352);
    c.multiplyScalar(.9+flute*.28+randomAt(i,j,seed)*.23);
    rgb.push(c.r,c.g,c.b);
    const k=j*n+i, l=j*n+(i+1)%n;
    if(j<h) faces.push(k,k+n,l,l,k+n,l+n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}
// Each water column starts at the interpolated cliff lip, even in a notch.
function cascade({rim,r},angle,length,width) {
  const cols=26, rows=19, n=rim.length;
  const g=new T.PlaneGeometry(1,1,cols,rows);
  const pos=g.attributes.position;
  for(let i=0;i<=cols;i++) {
    const u=(angle+(i/cols-.5)*width/r)*n/TAU;
    const k=Math.floor(u), f=u-k, p=rim[k%n], q=rim[(k+1)%n];
    const x=p.x+(q.x-p.x)*f, y=p.y+(q.y-p.y)*f, z=p.z+(q.z-p.z)*f;
    for(let j=0;j<=rows;j++) {
      const t=j/rows, outward=1+(.13+1.9*Math.sqrt(t)+t*t*4)/r;
      pos.setXYZ(i+j*(cols+1),x*outward,y+.08-length*t,z*outward);
    }
  }
  return g;
}
function tuft() {
  const g=new T.BufferGeometry(), p=[], colors=[];
  for(let i=0;i<9;i++) {
    const a=i*2.4, x=Math.sin(a), z=Math.cos(a);
    const h=.46+randomAt(i,15)*.72, lean=.18+.56*randomAt(i,31);
    p.push(.19*x-.12*z,0,.19*z+.12*x,.19*x+.12*z,0,.19*z-.12*x,lean*x,h,lean*z);
    colors.push(.27,.41,.17,.27,.41,.17,.99,1,.71);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}
export function createIslands(scene) {
  const u={t:{value:0},dark:{value:0}};
  const stone=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89});
  const green=new T.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const falls=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,
    vertexShader:`
      varying vec2 st;uniform float t;
      void main(){
        st=uv;vec3 p=position;
        p.xz+=normalize(p.xz)*(.18*sin(uv.x*45.+uv.y*4.+t*1.9)*sqrt(1.-uv.y));
        p.x+=sin(t*1.5+uv.y*3.)*(1.-uv.y)*.26;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 st;uniform float t,dark;
      void main(){
        float x=st.x+.017*sin(st.y*11.+t*2.);
        float fil=.5+.5*sin(x*164.+sin(x*61.+st.y*8.+t)*4.);
        float rip=.5+.5*sin(61.*st.y+7.*sin(x*52.)+t*12.);
        float fade=smoothstep(.0,.45,st.y)*smoothstep(0.,.14,min(st.x,1.-st.x));
        vec3 c=mix(vec3(.26,.76,.84),vec3(1.),.36+.32*rip+.32*fil);
        gl_FragColor=vec4(c*(1.-.67*dark),fade*(.39+.47*fil));
      }`
  });
  const fleck=outcrop(false), spruce=outcrop(true), blades=tuft();
  const boulder=new T.IcosahedronGeometry(1,1);
  const rockPos=boulder.attributes.position;
  for(let i=0;i<rockPos.count;i++) {
    const x=rockPos.getX(i), y=rockPos.getY(i), z=rockPos.getZ(i);
    const d=1+.14*Math.sin(5*x+3*y-2*z)+.08*Math.sin(9*z+6*y);
    rockPos.setXYZ(i,d*x,d*y,d*z);
  }
  boulder.computeVertexNormals();
  const moss=new T.MeshLambertMaterial();
  const basalt=new T.MeshStandardMaterial({color:0x756e6b,vertexColors:true,side:T.DoubleSide});
  const canopy=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
  for(const m of [stone,basalt,green]) m.onBeforeCompile=shader=>{
    shader.uniforms.rockNoise=scene.userData.atmosphere.lattice;
    shader.vertexShader='varying vec3 facePos;\n'+shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 rockPosition=vec4(position,1.);
      #ifdef USE_INSTANCING
        rockPosition=instanceMatrix*rockPosition;
      #endif
      facePos=(modelMatrix*rockPosition).xyz;`);
    shader.fragmentShader='varying vec3 facePos; uniform highp sampler3D rockNoise;\n'+shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p0=facePos*vec3(.0625,.016,.0625);
      float layer=texture(rockNoise,p0).r*.32+texture(rockNoise,p0*4.).r*.19+texture(rockNoise,p0*.25).r*.49;
      diffuseColor.rgb*=.48+smoothstep(.13,.84,layer);`);
  };
  const records=new Map();
  function add(s) {
    const root=new T.Group(), owned=[];
    for(const [id,isle] of islands(s).entries()) {
      const {x,y,z,r}=isle;
      const group=new T.Group();group.position.set(x-s.x,y,z-s.z);root.add(group);
      const rim=crag(isle,id+13), top=meadow(isle);
      owned.push(rim,top);
      group.add(new T.Mesh(rim,stone),new T.Mesh(top,green));
      const shards=new T.InstancedMesh(fleck,basalt,68);
      const obj=new T.Object3D();
      for(let i=0;i<68;i++){
        const a=i*2.4, p=isle.rim[Math.floor((a%TAU)/TAU*isle.rim.length)];
        const f=.48+randomAt(i,id)*.39, rad=r*f, w=.052+randomAt(id,i)*.081;
        obj.position.set(p.x*f,-r*.044,p.z*f);
        obj.scale.set(r*w,r*(.34+randomAt(i,3)*.28-.21*(rad/r)),r*w);
        obj.rotation.set(-.06*Math.cos(a),a,.04*Math.sin(a));
        obj.updateMatrix();shards.setMatrixAt(i,obj.matrix);
      }
      group.add(shards);
      const springs=id?[1.17]:[.47,1.18,1.28,2.02,2.3,4.28];
      for(const angle of springs) {
        const curtain=cascade(isle,angle,Math.min(y,126+randomAt(id,4)*68),id?6:14);
        owned.push(curtain);
        group.add(new T.Mesh(curtain,falls));
      }
      // Low weathered ledges and grass clumps break up the horizon without
      // intruding on the airstrip or the streets within the inner ring.
      const n=id?65:320;
      const rocks=new T.InstancedMesh(boulder,moss,n);
      const grass=new T.InstancedMesh(blades,canopy,n*3);
      const tint=new T.Color();
      let rockCount=0, grassCount=0;
      for(let i=0;i<n;i++) {
        const j=Math.floor(randomAt(i,id,44)*isle.rim.length), p=isle.rim[j];
        const a=j*TAU/isle.rim.length;
        if(springs.some(b=>Math.abs(a-b)*r<(id?4:10))) continue;
        const scale=(id?.72:1.6)*(.36+randomAt(i,id,12)**2*1.65);
        obj.rotation.set(.21*Math.sin(a),a,.24*Math.sin(j));
        obj.position.set(p.x,p.y-.37*scale,p.z);
        obj.scale.set(1.95*scale,.59*scale,scale);
        obj.updateMatrix();
        rocks.setMatrixAt(rockCount,obj.matrix);
        rocks.setColorAt(rockCount++,tint.setHex(i%3?0x677147:0x7e755e).multiplyScalar(.68+.56*randomAt(i,id,738)));
        for(let k=0;k<3;k++) {
          const f=1-(1-p.k)*(.23+.77*randomAt(i,k,142));
          const xx=p.x*f, zz=p.z*f;
          const h=islandHeight(isle,xx,zz)-y;
          obj.position.set(xx,h-.09,zz);
          const size=.37+randomAt(i,k,25)*1.6;
          obj.scale.set(size*1.9,size,size*1.9);
          obj.rotation.set(0,a+2*k,0);
          obj.updateMatrix();grass.setMatrixAt(grassCount,obj.matrix);
          grass.setColorAt(grassCount++,tint.setHex(k?0xa3b961:0xe1c876));
        }
      }
      rocks.count=rockCount;grass.count=grassCount;
      group.add(rocks,grass);
      if(id) {
        const grove=new T.InstancedMesh(spruce,canopy,109);
        for(let i=0;i<109;i++){
          const a=i*2.4, rad=.92*Math.sqrt(randomAt(i,id)), height=4+randomAt(id,i,7)*12;
          const p=isle.rim[Math.floor((a%TAU)/TAU*isle.rim.length)];
          const xx=rad*p.x, zz=rad*p.z;
          obj.position.set(xx,islandHeight(isle,xx,zz)-y-.26,zz);
          obj.rotation.set(0,a,0);
          obj.scale.set(height*.28,height,height*.28);
          obj.updateMatrix();grove.setMatrixAt(i,obj.matrix);
          grove.setColorAt(i,new T.Color().setHSL(.21+randomAt(i,id)*.19,.39,.19+randomAt(i,id,4)*.22));
        }
        group.add(grove);
      }
    }
    scene.add(root);
    return {root,dispose(){scene.remove(root);root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});owned.forEach(g=>g.dispose());}};
  }
  return {
    update(x,z,ox,oz,t,night,low){
      u.t.value=t;u.dark.value=night;
      const present=new Set();
      for(const s of nearby(x,z,low?1350:1750)) if(s.kind===1){
        present.add(s.id);
        if(!records.has(s.id)) records.set(s.id,add(s));
        records.get(s.id).root.position.set(s.x-ox,0,s.z-oz);
      }
      for(const [id,item] of records) if(!present.has(id)){item.dispose();records.delete(id);}
    },
    dispose(){records.forEach(i=>i.dispose());for(const i of [stone,green,falls,fleck,basalt,spruce,canopy,boulder,moss,blades])i.dispose();}
  };
}
