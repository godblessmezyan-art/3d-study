import {randomAt} from './atlas.js';

const clamp=t=>Math.max(0,Math.min(1,t));
export function fade(a,b,x) {
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}

// One variant per cluster, selected independently of camera, LOD and load order.
// The survey fixes hydraulic and road anchors. Only dry lots can change size.
export function clusterType(district,inside) {
  return class LandmarkCluster {
    constructor(key,profile,x,z,variant=randomAt(x,z,837)>.5?1:0) {
      this.id=district+'/'+key;
      this.profile=profile;
      this.x=x; this.z=z; this.variant=variant;
      this.parts=[];
    }
    lot(key,model,dx,dz,y,rx,rz,height,angle=0,scale=1) {
      const x=this.x+dx,z=this.z+dz;
      const [min,max]=this.profile.height;
      if(y<min || y>max || !inside(x,z)) throw Error('Invalid lot '+key);
      this.parts.push({id:this.id+'/'+key,model,x,z,y,rx,rz,height,angle,scale,
        finish:this.variant,style:this.profile.style});
      return this;
    }
  };
}

export function createSurvey(pads,routes,ecology) {
  // Catmull-Rom survey line, indexed once in 16 m bins in each worker.
  const grid=new Map();
  const bin=(x,z)=>Math.floor(x/16)*128+Math.floor(z/16);
  function index(item,x0,z0,x1,z1) {
    for(let i=Math.floor(x0/16);i<=Math.floor(x1/16);i++)
      for(let j=Math.floor(z0/16);j<=Math.floor(z1/16);j++) {
        const k=i*128+j;
        if(!grid.has(k)) grid.set(k,[]);
        grid.get(k).push(item);
      }
  }
  for(const p of pads) {
    const {x,z,rx,rz,angle}=p, r=Math.hypot(rx,rz)+12;
    index({...p,c:Math.cos(angle),s:Math.sin(angle)},x-r,z-r,x+r,z+r);
  }
  for(const path of routes) for(let i=1;i<path.length;i++) {
    const a=path[i-2]||path[i-1],b=path[i-1],c=path[i],d=path[i+1]||c;
    let [x,z,y]=b;
    for(let j=1;j<=6;j++) {
      const t=j/6;
      const [u,v,h]=b.map((k,l)=>k+.5*t*(c[l]-a[l]+t*(2*a[l]-5*k+4*c[l]-d[l]+t*(3*(k-c[l])+d[l]-a[l]))));
      const roads=ecology(x,z,y).roads;
      const width=path.halfWidth??(path.length<=3?1.6:roads==='switchbacks'||roads==='passes'?1.85:roads==='causeway'?2.25:2.1);
      index({x,z,y,dx:u-x,dz:v-z,dy:h-y,len:(u-x)**2+(v-z)**2,width},
        Math.min(x,u)-9,Math.min(z,v)-9,Math.max(x,u)+9,Math.max(z,v)+9);
      x=u;z=v;y=h;
    }
  }
  return function survey(x,z) {
    let verge=100,course=0,edge=100,floor=0,weight=0;
    const nearby=grid.get(bin(x,z));
    if(nearby) for(const p of nearby) {
      const u=x-p.x,v=z-p.z;
      if(p.model) {
        const h=Math.max(Math.abs(u*p.c-v*p.s)-p.rx*p.scale,Math.abs(u*p.s+v*p.c)-p.rz*p.scale);
        edge=Math.min(edge,h);
        // Overlapping aprons share the earthwork. Avoid nearest-lot cliffs
        // between two buildings of different elevations.
        const w=fade(10,0,h)**2/(.04+Math.max(0,h-.9)**2);
        floor+=p.y*w;
        weight+=w;
      } else {
        const t=clamp((u*p.dx+v*p.dz)/p.len);
        const h=Math.sqrt((u-t*p.dx)**2+(v-t*p.dz)**2)-p.width;
        if(h<verge) { verge=h;course=p.y+p.dy*t; }
      }
    }
    return {verge,course,edge,floor:weight?floor/weight:0};
  };
}
