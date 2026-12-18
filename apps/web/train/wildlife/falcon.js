import * as T from 'three';
import { mantle, wing, train } from './sunfalcon.js';

// Joint-local positions are 1/4096 m signed integers. Keeping shared
// vertices indexed lets Three reconstruct the smooth loft normals.
function unpack(blob) {
  const bytes=Uint8Array.from(atob(blob),c=>c.charCodeAt(0));
  const data=new DataView(bytes.buffer);
  const count=data.getUint16(0,true);
  const p=new Float32Array(3*count), rgb=new Float32Array(3*count);
  const color=new T.Color();
  let k=2;
  for(let i=0;i<count;i++,k+=9) {
    for(let j=0;j<3;j++) p[3*i+j]=data.getInt16(k+j*2,true)/4096;
    color.setRGB(bytes[k+6]/255,bytes[k+7]/255,bytes[k+8]/255,T.SRGBColorSpace);
    color.toArray(rgb,i*3);
  }
  const indices=new Uint16Array((bytes.length-k)/2);
  for(let i=0;i<indices.length;i++,k+=2) indices[i]=data.getUint16(k,true);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setAttribute('color',new T.BufferAttribute(rgb,3));
  geo.setIndex(new T.BufferAttribute(indices,1));
  geo.computeVertexNormals();
  return geo;
}

export function sunfalcon() {
  const root=new T.Group();
  root.name='sunfalcon';
  const feathers=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,side:T.DoubleSide});
  const torso=new T.Mesh(unpack(mantle),feathers);
  const tail=new T.Mesh(unpack(train),feathers);
  tail.position.set(-1.41,.065,0);
  const primary=unpack(wing), pinion=feathers.clone();
  const flex={value:0};
  pinion.onBeforeCompile=shader=>{
    shader.uniforms.flex=flex;
    shader.vertexShader='uniform float flex;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float dihedral=flex*smoothstep(2.2,5.8,position.z);
        mat2 wrist=mat2(cos(dihedral),sin(dihedral),-sin(dihedral),cos(dihedral));
        objectNormal.yz=wrist*objectNormal.yz;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.yz=wrist*(position.yz-vec2(0.,2.2))+vec2(0.,2.2);
      `);
  };
  const pair=[-1,1].map(side=>{
    const panel=new T.Mesh(primary,pinion);
    panel.position.set(.398,.098,.296*side);
    panel.scale.z=side;
    return panel;
  });
  root.add(torso,tail,...pair);
  root.scale.setScalar(1.65);
  return {
    root,
    animate(time) {
      const phase=time*2.62;
      const flap=.16+.84*T.MathUtils.smoothstep(Math.sin(time*.58),-.54,.6);
      flex.value=.32*flap*Math.sin(phase-1.36);
      for(const panel of pair) panel.rotation.x=panel.scale.z*(flap*.47*Math.sin(phase)-.18);
      tail.rotation.z=.095*Math.sin(phase-.87);
      tail.rotation.y=.13*Math.cos(time*.69);
    }
  };
}
