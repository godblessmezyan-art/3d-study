import * as T from 'three';
import { modules } from './loggia-mesh.js';

// Reassemble Blender's linked bays in a single buffer so the entire
// colonnade (including its return arches) needs only one instanced draw.
export function loggiaKit() {
  const position=[],color=[],index=[],tint=new T.Color();
  for(const [copies,packed] of modules) {
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    const view=new DataView(bytes.buffer);
    const count=view.getUint16(0,true);
    for(const [dx,dz,quarter] of copies) {
      const base=position.length/3;
      const c=Math.round(Math.cos(quarter*Math.PI/2)), s=Math.round(Math.sin(quarter*Math.PI/2));
      let i=2;
      for(let n=0;n<count;n++,i+=9){
        const x=view.getInt16(i,true)/2000,y=view.getInt16(i+2,true)/2000,z=view.getInt16(i+4,true)/2000;
        position.push(dx+x*c+z*s,y,dz-x*s+z*c);
        tint.setRGB(bytes[i+6]/255,bytes[i+7]/255,bytes[i+8]/255,T.SRGBColorSpace);
        color.push(tint.r,tint.g,tint.b);
      }
      for(;i<bytes.length;i+=2) index.push(base+view.getUint16(i,true));
    }
  }
  const loggia=new T.BufferGeometry();
  loggia.setIndex(index);
  loggia.setAttribute('position',new T.Float32BufferAttribute(position,3));
  loggia.setAttribute('color',new T.Float32BufferAttribute(color,3));
  loggia.computeVertexNormals();
  const normal=loggia.getAttribute('normal');
  const uv=[];
  for(let i=0;i<normal.count;i++){
    const end=Math.abs(normal.getX(i))>.7;
    const flat=Math.abs(normal.getY(i))>.7;
    uv.push(position[i*3+(end?2:0)]/4.6,position[i*3+(flat?2:1)]/4.6);
  }
  loggia.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return {loggia};
}
