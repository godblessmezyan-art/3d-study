import {WORLD_CONFIG} from '../world-config.js';
import {mix, smooth} from './noise.js';
import {countryRandom} from '../country/seed.js';

// Each possible cave owns a single middle tile, with an untouched tile on
// each side. Both mouths, the approach and the roof fit inside that tile.
const span=3*WORLD_CONFIG.chunk.size;
export const halfLength=22;
export const widthAt=(p,z)=>7.8+1.24*Math.sin(z*.19+p.phase)+.8*Math.cos(z*.33);
export const axisAt=(p,z)=>1.83*Math.sin(z*.13+p.phase);
export const outerAt=(p,z)=>19+2.5*Math.cos(z*.26+p.phase);

export function createCaves(seed,forms,region) {
  const random=countryRandom(seed);
  const cache=new Array(32*32);
  function at(x,z) {
    const i=Math.floor(x/span),j=Math.floor(z/span),k=(i&31)+32*(j&31);
    const a=(i+.5)*span,b=(j+.5)*span;
    if(Math.abs(x-a)>90 || Math.abs(z-b)>90)return null;
    const cached=cache[k];
    if(cached?.i===i && cached.j===j)return cached.cave;
    const r=region(a,b),f=forms(a,b,r);
    let cave=null;
    if(r.d>1000 && f?.amount===1 && f.karst>.72){
      cave={x:a,z:b,y:15+random(i,j,992)*7,phase:random(i,j,993)*2*Math.PI};
    }
    cache[k]={i,j,cave};
    return cave;
  }
  function floor(x,z,h,rough) {
    const p=at(x,z);
    if(!p)return h;
    const u=Math.abs(x-p.x),v=Math.abs(z-p.z);
    const d=Math.hypot(u,Math.max(0,v-36));
    return mix(p.y+rough*.11,h,smooth(23,53,d));
  }
  function reserved(x,z,margin=0){
    const p=at(x,z);
    return !!p && Math.abs(x-p.x)<24+margin && Math.abs(z-p.z)<59+margin;
  }
  function roof(x,z){
    const p=at(x,z);
    return p && Math.abs(x-p.x)<26 && Math.abs(z-p.z)<27 ? p.y+43 : -Infinity;
  }
  function blocked(x,z,margin=0){
    const p=at(x,z);
    if(!p || Math.abs(z-p.z)>halfLength+margin+5)return false;
    const v=Math.max(-halfLength,Math.min(halfLength,z-p.z));
    const u=Math.abs(x-p.x-axisAt(p,v));
    return u<outerAt(p,v)+margin+1.5 && u>widthAt(p,v)-margin-1.65;
  }
  return {at,floor,reserved,roof,blocked};
}
