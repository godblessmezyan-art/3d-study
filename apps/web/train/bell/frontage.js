import {randomAt} from '../atlas.js';
import {grade} from './grade.js';

const oak=0x543627, dark=0x38251c, brass=0xb87f35;
const petals=[0xff94a6,0xffedc7,0xc32339,0xed556d];

// Shop bays extend back into the imported buildings. The front plane of
// each asset varies with its eaves, so the returns need real depth.
export function oriel(add,{side,s,w,i,edge,h,model}){
  const y=grade(s), r=randomAt(i,side,81);
  const wide=i===2&&side>0||i===3&&side<0||i===4||i===1&&side>0;
  const center=s+(i===2?.07:(r-.5)*.38)*w;
  const width=wide?w*(i===2?.58:.69):w*.48, half=width/2;
  const face=edge-(i===2&&side>0?.95:.23+r*.46);
  const depth=model==='tudor'?4.45:3.58;
  const base=y+3.64;
  const tall=h>=13.4&&i!==4||i===2&&side<0;
  const eave=y+(tall?9.29+.66*r:7.17+.19*r);
  const rise=Math.min(y+h+.4-eave,half*(1.22+r*.33));
  const cream=[0xeadbbd,0xf2dfbf,0xffefd2,0xd9c49f][(i+(side>0?1:0))%4];
  const timber=r>.55?dark:oak;
  const z=offset=>side*(face+offset);
  const top=eave+rise;
  const shutters=[0x597060,0x906348,0x684532,0x385562][(i+(side>0?2:0))%4];
  const frame=(x,b,offset,dx,dy,dz,lean=0)=>
    add('rib',timber,center+x,b,z(offset),dx,dy,dz,0,0,lean);

  add('limewash',cream,center,(base+eave)/2,z(depth/2),width,eave-base,depth);
  // The closed gable faces the road. A wider tiled shell projects beyond
  // the bargeboards and the ridge cap runs back to the original roof.
  add('gableWall',cream,center,eave,z(depth/2),depth,rise,width,side*Math.PI/2);
  const over=.27, slope=rise/half;
  add('tiledGable',r>.5?0xca8863:0xb77c5a,center,eave-over*slope,z(depth/2-.17),depth+.54,rise+over*slope,width+2*over,side*Math.PI/2);
  add('tube',0xa5502d,center,top+.016,z(depth/2-.2),.14,depth+.56,.14,0,Math.PI/2);
  add('tube',dark,center,top+.17,z(-.38),.045,.8,.045);
  add('pottery',brass,center,top+.36,z(-.38),.094,.11,.094);
  frame(0,eave+rise*.5,-.04,.19,rise,.17);
  frame(0,eave+rise*.29,-.045,width*.7,.15,.18);
  for(const a of [-1,1]){
    const x=a*(half-.075);
    frame(x,(base+eave)/2,0,.21,eave-base,.23);
    frame(a*half*.5,eave+rise*.5,-.16,Math.hypot(half,rise)+.51,.24,.27,a*Math.atan(slope));
    frame(a*half*.37,eave+rise*.31,-.03,.135,rise*.62,.15);
    frame(a*(half+.15),eave-over*slope,depth/2-.17,.24,.18,depth+.57);
    // Each exposed return gets a post, cross braces and a load-bearing knee.
    frame(x,(base+eave)/2,1.68,.22,eave-base,.18);
    add('rib',timber,center+x,base-.39,z(.39),.19,.2,1.29,0,side*.75);
    for(const dir of [-1,1]){
      add('rib',timber,center+x,base+1.49,z(.84),.2,.13,3.24,0,dir*1.036);
    }
    if(tall){
      const at=center+a*half, sill=base+3.46;
      add('glazing',0x38474b,at,sill+1,z(.84),.15,1.89,.87);
      add('casement',shutters,at+a*.075,sill+1,z(.84),1,1,1.92,a>0?Math.PI:0);
      add('flowerBox',petals[i%4],at+a*.26,sill,z(.84),1.36,1.32,1.08,a>0?Math.PI:0);
      frame(a*(half+.09),sill+1,.84,.07,1.86,.049);
      frame(a*(half+.09),sill+1.23,.84,.07,.051,.87);
    }
  }
  for(const b of [base,eave,...(tall?[base+2.89]:[])]){
    frame(0,b,-.04,width+.31,.24,.28);
    for(const a of [-1,1])frame(a*half,b,depth/2,.18,.23,depth);
  }
  const bays=wide?3:2, spacing=(width-.42)/bays;
  for(let j=0;j<bays;j++){
    const x=(j-(bays-1)/2)*spacing;
    if(j)frame(x-spacing/2,(base+eave)/2,-.027,.155,eave-base,.18);
    for(let floor=0;floor<(tall?2:1);floor++){
      const sill=base+.61+floor*2.89, at=center+x;
      add('glazing',0x344b53,at,sill+1,z(-.045),1.04,1.9,.15);
      add('casement',shutters,at,sill+1,z(-.11),1,1,2.25,side*Math.PI/2);
      for(const a of [-1,1])frame(x+a*.17,sill+1,-.14,.045,1.91,.07);
      frame(x,sill+1.17,-.14,1.05,.056,.07);
      const balcony=!floor&&j===1&&i%3===1;
      if(balcony)add('balcony',oak,at,sill-.06,z(-.095),1,1,spacing,side*Math.PI/2);
      if(!floor||j!==i%3){
        add('flowerBox',petals[(i+j+floor)%4],at,sill+.01,z(balcony?-.81:-.27),1.34,1.26,1.14,side*Math.PI/2);
      }
      for(const a of [-1,1]){
        frame(x+a*.56,sill-.31,.01,.115,.67,.17,-a*.66);
        frame(x+a*.45,sill-.14,-.17,.104,.26,.45);
      }
    }
  }
}
