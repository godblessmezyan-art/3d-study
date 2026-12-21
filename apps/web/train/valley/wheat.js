import * as T from 'three';
import {randomAt} from '../atlas.js';
import {fields,pasture} from './plan.js';
import {rows} from './workday.js';

// One 2 x 2 m tile, including blades, grain heads and awns. Shade each stem
// from root to tip. The wind uses surveyed XZ, so adjacent tiles bend together.
function ears() {
  const positions=[],colors=[],indices=[];
  function strip(x,z,dx,dz,angle,levels) {
    const first=positions.length/3;
    for(const [h,r,k] of levels) {
      const u=x+dx*h*h,v=z+dz*h*h;
      for(const s of [-1,1]) {
        positions.push(u+s*r*Math.cos(angle),h,v+s*r*Math.sin(angle));
        colors.push(k,k*.96,.69*k);
      }
      const i=positions.length/3-2;
      if(i>first)indices.push(i-2,i-1,i,i,i-1,i+1);
    }
  }
  for(let i=0;i<40;i++) {
    const angle=randomAt(i,262)*Math.PI*2;
    const x=(i%5-2)*.39+.13*(randomAt(i,17)-.5);
    const z=(Math.floor(i/5)-3.5)*.25+.19*(randomAt(i,43)-.5);
    const h=.58+.33*randomAt(i,19),dx=.22*Math.cos(angle),dz=.22*Math.sin(angle);
    const stalk=[[-.02,.018,.31],[h*.57,.013,.74],[h,.01,.96]];
    const head=[[h-.016,.009,.95],[h+.043,.04,1.41],[h+.135,.029,1.14],[h+.21,0,1.63]];
    for(const a of [angle,angle+Math.PI/2]) {
      strip(x,z,dx,dz,a,stalk);
      strip(x,z,dx,dz,a,head);
    }
    for(const s of [-1,1]) {
      const k=s>0?.32:.51;
      const u=x+dx*k*k,v=z+dz*k*k;
      strip(u-s*dz*k*k,v+s*dx*k*k,s*dz,-s*dx,angle,[[k,.013,.59],[k+.143,.05,.9],[k+.224,0,1.1]]);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function crops(group,colors) {
  const beds=group.children.find(m=>m.name==='grain');
  const plots=fields.filter(p=>p!==pasture);
  const breeze={value:0},material=new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.94
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 field=(instanceMatrix*vec4(position,1.)).xz;
      float sway=.102*sin(dot(field,vec2(.65,.44))+breeze*2.)+.035*cos(field.y*1.9+breeze*3.1);
      transformed.xz+=vec2(sway,.37*sway)*position.y*position.y;
    `);
  };
  const geo=ears(),stamp=new T.Object3D(),tint=new T.Color();
  const patches=plots.map((p,index)=>{
    const patch=new T.InstancedMesh(geo,material,99);
    const paths=rows.filter(row=>row.field===p).map(row=>row.dx);
    const base=new T.Matrix4();
    beds.getMatrixAt(index,base);
    patch.name='wheat-'+p.id;
    patch.position.set(p.x,p.y,p.z);
    patch.rotation.y=p.angle;
    patch.receiveShadow=true;
    for(let i=-4;i<=4;i++)for(let j=-5;j<=5;j++) {
      let u=i*2,w=2;
      // Narrow the two strips beside a worker's path, leaving the full
      // path open to boots and the hoe. Use the same local frame as the row.
      for(const path of paths)if(Math.abs(u-path)===1) {
        w=1.27;u+=.365*Math.sign(u-path);
      }
      stamp.position.set(u,0,j*2);
      stamp.rotation.y=randomAt(i,j+91)>.5?0:Math.PI;
      stamp.scale.set(w*.5,.82+.23*randomAt(i,j+883),1);
      stamp.updateMatrix();
      const k=11*(i+4)+j+5;
      patch.setMatrixAt(k,stamp.matrix);
      patch.setColorAt(k,tint.setHex(colors[p.crop]).multiplyScalar(.82+.3*randomAt(i,j+508)));
    }
    group.add(patch);
    return {p,index,patch,base,amount:-1};
  });
  return {
    update(eye,low,time) {
      breeze.value=time;
      for(const tile of patches) {
        const {p,index,patch,base}=tile;
        const d=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
        const weight=1-T.MathUtils.smoothstep(d,low?19:30,low?31:48);
        if(weight===tile.amount)continue;
        tile.amount=weight;
        patch.visible=weight>0;
        patch.scale.y=Math.max(.001,weight);
        stamp.matrix.copy(base);
        stamp.matrix.elements[5]=.74-.70*weight;
        stamp.matrix.elements[13]-=.047*weight;
        beds.setMatrixAt(index,stamp.matrix);
        beds.instanceMatrix.needsUpdate=true;
      }
    },
    dispose(){geo.dispose();material.dispose();}
  };
}
