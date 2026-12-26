import {settlements,point,randomAt} from './plan.js';
import {verge,blocked,deck} from './terrain.js';
import {pier,drains} from './terraces.js';

const sites=settlements.filter(s=>s.terrace);
const sides=[-1,1];

// Generate the same clumps on both sides of a tile seam. Only the owning
// tile emits a root, and the worker supplies the stitched triangle height.
export function plantBanks(ox,oz,size,lod,emit){
  for(const p of sites){
    if(Math.abs(p.x-ox-size/2)>size/2+100||Math.abs(p.z-oz-size/2)>size/2+100)continue;
    const plant=(kind,u,v,s)=>{
      const [x,z]=point(p,u,v);
      if(x<ox||x>=ox+size||z<oz||z>=oz+size)return;
      if(deck(x,z)!==null||blocked(x,z,.18)||verge(x,z)<(kind==='rocks'?2.9:kind==='grass'?.38:.04))return;
      emit(kind,x-ox,z-oz,s);
    };
    function clump(u,v,rx,rz,n){
      for(let i=0;i<n;i++){
        const t=randomAt(u,v,887+i),a=i*2.4,r=Math.sqrt((i+.5)/n);
        const kind=t<.18?'shrubs':t<.55?'blossom':'grass';
        if(lod&&kind==='grass')continue;
        plant(kind,u+rx*r*Math.cos(a),v+rz*r*Math.sin(a),
          kind==='shrubs'?.62+t*2:.28+.41*randomAt(u,v,746+i));
      }
    }
    if(p.terrace==='maple'){
      for(const s of sides){
        for(let i=0;i<47;i++){
          const t=randomAt(i,s,656),v=pier.v+s*(3.2+i*.47);
          const u=pier.land-.74+2.1*Math.sin(i*.31)+t*1.8;
          if(t>.55)plant('rocks',u,v,.38+.77*randomAt(i,s,346));
          if(!lod)plant('shingle',u-1.35,v+.23,.26+.44*t);
        }
        clump(-75,pier.v+s*7,3.2,3.6,29);
        clump(-80,pier.v+s*13,2.8,5,32);
        clump(-35+s*5.4,-40.2,2.6,.83,17);
        clump(s*9.6,-31,1.72,5.83,25);
        clump(-35+s*5,-47.95,2.4,.65,13);
      }
    }else{
      for(const {a,b,v,cross} of drains){
        for(let i=0;i<(b-a)*3;i++){
          const u=a+i/3;
          if(Math.abs(u-cross)<1.43)continue;
          for(const s of sides){
            const t=randomAt(i,v*s,901),z=v+s*(.39+t*.2);
            if(!lod)plant('shingle',u,z,.21+.36*t);
            if(s===Math.sign(v)&&t>.51)plant('reeds',u,z+s*.22,.23+.36*t);
            if(i%9===0&&s===Math.sign(v))clump(u,v+s*1.2,1.45,.46,8);
          }
        }
        for(const u of [a,b])clump(u,v,1.27,.97,18);
      }
      for(const row of [[42,9,1,5,26],[37,3.25,3.5,.35,19],[34,14,2,.54,13],
        [26,12.7,1.2,1.45,12],[-25,-12,1.3,3.4,13],[-36,15,3,1.2,14],[-15,-23.7,6,.8,26]])clump(...row);
    }
  }
}
