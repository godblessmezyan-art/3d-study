import {point,fields} from './plan.js';
import {ground} from '../land.js';
import {dressYards} from './yard-details.js';
import {dressFrontages} from './frontages.js';

// Built once per visible settlement by the same instanced batches as the
// market. Sample the actual two-metre triangles for sloping stair treads.
export function dressTerraces(site,part,at){
  const floor=(u,v)=>{
    const [x,z]=point(site,u,v);
    return ground(x,z)-site.y;
  };
  const lime=0xdac9a5,slate=0x908577;
  dressYards(site,at,floor);
  dressFrontages(site,part);
  function coping(a,b,v,depth,plant=false){
    const n=Math.ceil((b-a)/3.8),step=(b-a)/n;
    for(let i=0;i<n;i++){
      const u=a+step*(i+.5),y=floor(u,v);
      at('ashlar',slate,u,y-.52,v,step+.012,1.36,depth);
      at('limestone',lime,u,y+.19,v,step-.015,.13,depth+.14);
      if(plant&&i%5!==2)at('cordon',0xffffff,u,y+.23,v,step,.62,.68);
    }
  }
  if(site.terrace==='maple'){
    // Split ramps on the same lattice as the terrain and tilt each slab
    // around its local z axis, keeping the pavement continuous at the bends.
    for(const line of site.walks.slice(1))for(let i=1;i<line.length;i++){
      const [x,z,y]=line[i-1],[u,v,h]=line[i];
      const length=Math.hypot(u-x,v-z),n=y===h?1:Math.ceil(length/2);
      let last=y;
      for(let j=1;j<=n;j++){
        const t=(j-.5)/n,end=j===n?h:ground(x+(u-x)*j/n,z+(v-z)*j/n);
        part('street',0xd7c5a9,x+(u-x)*t,(last+end)/2+.014+((i+j)%2)*.006,z+(v-z)*t,
          Math.hypot(length/n,end-last)+(n===1?.52:.05),.064,3.8,Math.atan2(z-v,u-x),0,
          Math.atan2(end-last,length/n));
        last=end;
      }
    }
    const court=floor(0,-45);
    at('court',0xe1cfb2,0,court+.035,-45,18,.09,13);
    at('street',0xd7c5a9,0,court+.018,-31.25,14.5,.064,5.4,Math.PI/2);
    at('street',0xd7c5a9,0,.018,-13,6,.064,5.4,Math.PI/2);
    // Shallow stone treads with a pair of stepped side stringers.
    for(let i=0;i<20;i++){
      const v=-16-.4*i,y=floor(0,v-.4);
      at('limestone',lime,0,y-.115,v-.2,5.45,.30,.417);
      if(i%2===1)for(const s of [-1,1]){
        at('ashlar',slate,s*2.94,y-.16,v,.5,.8,.81);
        at('limestone',lime,s*2.94,y+.26,v,.61,.12,.82);
      }
    }
    // Break the wall at the cross-slope instead of spanning the drop.
    coping(-64,-14,-22,1.4,true);
    coping(-10,-6,-22,1.4,true);
    coping(6,64,-22,1.4,true);
    for(const s of [-1,1]){
      coping(s*39-22,s*39+22,s>0?22:18,1.25,true);
    }
  }else{
    // The downhill lip is stone, the uphill edge is a timber fence.
    // Keep the gaps beside the field paths open for a continuous walk.
    for(const f of fields)if(f.owner===site.id){
      const u=f.x-site.x,v=f.z-site.z;
      const edge=v+f.rz+.56;
      const upper=v< -40;
      coping(upper?-2.5:u-f.rx+.4,u+f.rx-.4,edge,.94);
      if(v<0){
        const n=Math.floor((f.rx*2-2)/4);
        for(let i=0;i<n;i++)
          at('cordon',0xffffff,u+(i-(n-1)/2)*4,f.y-site.y,v-f.rz+.1,4,.83,.87);
      }
    }
    // Short timber risers lead through the gap at the high field.
    for(let i=0;i<16;i++){
      const v=-34.25-i*.5;
      at('rib',0x926643,-4,floor(-4,v)-.06,v,2,.27,.16);
    }
  }
}
