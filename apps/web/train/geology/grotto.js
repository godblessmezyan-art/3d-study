import * as T from 'three';
import {axisAt, widthAt, outerAt, halfLength} from './caves.js';
import {hash,noise} from './noise.js';

// A hollow limestone ridge. Each ring spans the tunnel vault, both feet
// and the outer skyline. The two end faces leave the passage open.
export function grotto(p) {
  const points=[],colors=[],indices=[];
  const rand=(i,j)=>hash(p.x+i,p.z+j,Math.floor(p.phase*10007));
  function vertex(x,y,z,tint,light=1) {
    points.push(x,y,z);
    colors.push(tint[0]*light,tint[1]*light,tint[2]*light);
    return points.length/3-1;
  }
  const quad=(a,b,c,d)=>indices.push(a,b,c,c,b,d);
  const rock=[.285,.265,.23],shade=[.18,.2,.213],moss=[.137,.163,.072];
  const steps=32,n=steps+1;
  let prev;
  for(let z=-halfLength;z<=halfLength;z++){
    const base=points.length/3,axis=axisAt(p,z);
    for(let layer=0;layer<2;layer++)for(let i=0;i<n;i++){
      const t=i/steps,angle=(t-.5)*Math.PI,c=Math.cos(angle),s=Math.sin(angle);
      const width=layer?outerAt(p,z):widthAt(p,z);
      const grain=noise(p.x+i*2,p.z+z,7,781),chip=noise(p.x+i,p.z+z,1.8,401);
      const x=axis+s*width+(grain+.6*chip)*(layer?1.85:.73)*Math.sqrt(c);
      const height=layer?28+grain*7+4*Math.sin(z*.21+p.phase)+2*chip:11+grain*2+Math.sin(z*.33)+chip;
      const y=-1.3+height*Math.pow(c,layer?.52:.8);
      const tint=layer?(c>.62 && grain>.14?moss:rock):shade;
      const light=(.77+.36*rand(i,z)+.16*Math.cos(y*1.25))*(layer?1:.48+.8*Math.abs(z)/halfLength);
      const a=vertex(x,y,z,tint,light);
      if(i && prev!==undefined)quad(a-1,a,prev+i-1+layer*n,prev+i+layer*n);
    }
    if(Math.abs(z)===halfLength){
      // Recess the mouth behind a jagged overhanging lip. Separate normals
      // at the two creases keep the triplanar cliff texture sharp.
      for(let j=0;j<=6;j++)for(let i=0;i<n;i++){
        const t=j/6,inner=3*(base+i),outer=inner+3*n;
        const blend=k=>points[inner+k]*(1-t)+points[outer+k]*t;
        const grain=noise(p.x+i*2,p.z+z+j*2,5,516);
        const ledge=Math.sin(t*Math.PI)*(2.6+grain*1.76+rand(i,j));
        const a=vertex(blend(0),blend(1),z+Math.sign(z)*ledge,j?rock:shade,.74+grain*.27+rand(i,j)*.32);
        if(i && j)quad(a-n-1,a-1,a-n,a);
      }
    }
    prev=base;
  }
  // Faceted calcite tapers in uneven clusters. The main path remains open.
  const stoneCount=points.length/3;
  for(let i=0;i<124;i++){
    const z=(rand(i,31)-.5)*41,up=i%3===0;
    const side=rand(i,32)<.5?-1:1;
    const x=axisAt(p,z)+widthAt(p,z)*side*(up?.92:rand(i,33)*.78);
    const height=up?1.1+rand(i,36)*2.28:3.8+rand(i,37)*3.5;
    const tint=up?[.123,.53,.445]:[.36,.295,.203];
    for(let j=0;j<(up?4:1);j++){
      const h=height*(j?.35+.41*rand(i,j):1);
      const radius=(up?.36+.34*rand(i,34):.68+rand(i,35))*(j?.64:1);
      const lean=(rand(i+j,22)-.5)*1.16;
      for(let l=0;l<4;l++)for(let k=0;k<6;k++){
        const t=k*Math.PI/3,f=[0,.41,.8,1][l];
        const r=radius*(up?[1.47,.83,.68,.03]:[1.4,.93,.37,.028])[l]*(.75+.46*rand(i,k));
        const y=up?-.38+h*f:13-h*f;
        const b=vertex(x+lean*f+r*Math.cos(t),y,z+.44*j+r*Math.sin(t),tint,
          (up?.22+f*1.47:.71)*(.72+.47*rand(k,i+j)));
        const next=k===5?b-5:b+1;
        if(l)quad(b-6,next-6,b,next);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const deposits=new Float32Array(points.length/3*2);
  for(let k=0;k<stoneCount;k++)deposits[2*k]=1;
  geo.setAttribute('deposits',new T.BufferAttribute(deposits,2));
  geo.setAttribute('tracks',new T.BufferAttribute(new Float32Array(points.length/3),1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
