import {riseAt} from './hill.js';

// Use the two actual lamp socket heights. Every flag's top edge is
// parallel to its section of cord, even on the steepest market block.
export function festoon(at,start,side){
  const z=side*6;
  garland(at,start,z,17,riseAt(start,z)+3.88,riseAt(start+17,z)+3.88,start+side);
}
export function garland(at,start,z,length,y0,y1,offset){
  const count=13, pitch=length/count;
  const y=t=>y0+(y1-y0)*t-2.85*t*(1-t);
  const dyes=[0x18565e,0xe2a137,0x902d38,0x225078];
  for(let j=0;j<count;j++){
    const a=y(j/count),b=y((j+1)/count),len=Math.hypot(pitch,b-a);
    const x=start+(j+.5)*pitch,h=(a+b)*.5,lean=Math.atan2(b-a,pitch);
    at('rib',0x6d4927,x,h,z,len+.015,.026,.026,0,0,lean);
    if(j%4===2){
      at('rib',0xc38340,x,h-.078,z,.03,.17,.03);
      at('lantern',0xffc56e,x,h-.226,z,.234,.308,.234);
      at('rib',0x845328,x,h-.395,z,.134,.061,.134);
    } else {
      at('pennant',dyes[(j+offset)%4],x,h,z,.757,j%2?.77:.64,1,0,0,lean);
    }
  }
}
