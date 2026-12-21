import { capitals } from '../atlas.js';
import { planFor } from '../heritage/plan.js';
import { plainRadius } from '../heritage/bounds.js';

// Bake the actual farm plan once per worker, in metre-wide cells. The
// exclusion margin covers both cell rounding and the outer wildflower
// sprays. Farm lanes, stoops and the port stay clear at every camera LOD.
let exclusion;
const half=plainRadius+8;
const cell=(x,z)=>half+Math.round(x)+2*half*(half+Math.round(z));

function bake() {
  const mask=new Uint8Array(4*half*half);
  const {lots,fields,lanes,mills,roads}=planFor(capitals[0]);
  function reserve({x,z,a,w,d},margin=1.5) {
    const ux=Math.cos(a),uz=-Math.sin(a);
    const half=d*.5+margin, width=w*.5+margin;
    const dx=Math.abs(half*ux)+Math.abs(width*uz);
    const dz=Math.abs(half*uz)+Math.abs(width*ux);
    for(let i=Math.ceil(x-dx);i<=x+dx;i++) for(let j=Math.ceil(z-dz);j<=z+dz;j++) {
      if(Math.abs((i-x)*ux+(j-z)*uz)<=half && Math.abs((j-z)*ux-(i-x)*uz)<=width)
        mask[cell(i,j)]=1;
    }
  }
  reserve({x:173,z:0,a:0,w:67,d:65});
  for(const shape of lanes) reserve(shape);
  for(const shape of fields) reserve(shape,.77);
  for(const shape of mills) reserve({...shape,w:10,d:10});
  for(const lot of lots) if(lot.zone===3 || Math.hypot(lot.x,lot.z)>137) {
    reserve(lot);
    const reach=lot.d*.5+3;
    reserve({x:lot.x+reach*Math.cos(lot.a),z:lot.z-reach*Math.sin(lot.a),a:lot.a,w:3,d:9});
  }
  for(const {start,finish,width,a} of roads) {
    const r=(start+finish)*.5;
    reserve({x:r*Math.cos(a),z:r*Math.sin(a),a:-a,w:width,d:finish-start});
  }
  return mask;
}

export function farmVerge({u,v,d}) {
  if(d<=300 || d>=plainRadius) return false;
  exclusion??=bake();
  return !exclusion[cell(u,v)];
}
