import * as T from 'three';
import {hash} from '../land.js';

// Scatter leaves on the existing Blender crown triangles. The garden and
// the fir terraces each need one draw, sharing the forest cutout atlas.
export function crownSprays(node,rows,fineBranches,material) {
  const fir=!!fineBranches;
  const surfaces=[];
  let triangles=0;
  for(const source of fir?[node,fineBranches]:[node]) source.traverse(o=>{
    if(!o.isMesh || !['Ivy','Pine','Leaf'].includes(o.material.name)) return;
    const {index,attributes:{position}}=o.geometry;
    triangles+=(index?.count??position.count)/3;
    surfaces.push({index,position,end:triangles});
  });
  const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;
  for(let i=0;i<4;i++) uv.setXY(i,((fir?2:0)+.018+uv.getX(i)*.964)/3,(1.018+uv.getY(i)*.964)/2);
  g.setAttribute('color',new T.Float32BufferAttribute([1.3,1.3,1.3,1.3,1.3,1.3,.69,.69,.69,.69,.69,.69],3));
  const mesh=new T.InstancedMesh(g,material,(fir?526:620)*rows.length);
  const stamp=new T.Object3D(),a=new T.Vector3(),b=a.clone(),c=a.clone(),up=new T.Vector3(0,1,0);
  const dark=new T.Color(fir?0x3a6255:0x517b3d),light=new T.Color(fir?0x90ae77:0xbdce68),tint=dark.clone();
  for(let i=0;i<mesh.count;i++) {
    const row=rows[i%rows.length],random=k=>hash(i,k,fir?902:903);
    const triangle=Math.floor(random(1)*triangles);
    const {index,position,end}=surfaces.find(s=>triangle<s.end);
    const first=(index?.count??position.count)-3*(end-triangle);
    const at=j=>index?index.getX(first+j):first+j;
    a.fromBufferAttribute(position,at(0));
    b.fromBufferAttribute(position,at(1));
    c.fromBufferAttribute(position,at(2));
    const u=Math.sqrt(random(2)),v=random(3);
    const p=stamp.position.copy(a).multiplyScalar(1-u).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v);
    const h=p.y/(fir?12:8);
    const angle=Math.atan2(p.x,p.z)+row.angle;
    p.applyAxisAngle(up,row.angle).multiplyScalar(row.scale).add(row);
    stamp.rotation.set(-.12-random(4)*1.15,angle+random(8)*2.6-1.3,.84*random(5)-.42,'YXZ');
    stamp.scale.setScalar(row.scale*(fir?1.66-.62*h:1.73)*(.7+random(6)*.74));
    stamp.updateMatrix();
    mesh.setMatrixAt(i,stamp.matrix);
    mesh.setColorAt(i,tint.copy(dark).lerp(light,.54*random(7)+.42*h*h));
  }
  // Retain a solid, shaded core for the distant silhouette. Leave space
  // at the ends of branches for the atlas to break up the planar faces.
  for(const {position} of surfaces) {
    const r=fir?.78:.86;
    for(let i=0;i<position.count;i++) {
      const y=position.getY(i);
      position.setXYZ(i,position.getX(i)*r,fir?y:5.6+(y-5.6)*r,position.getZ(i)*r);
    }
  }
  mesh.layers.set(1);
  mesh.name=fir?'terrace needles':'market leaves';
  return mesh;
}
