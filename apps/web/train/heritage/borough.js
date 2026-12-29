import { localPoint } from './wards.js';
import { garland } from './garland.js';
import {crest} from './portal.js';

const {PI,cos,sin,hypot,atan2}=Math;
const ivory=0xffedd0,stone=0xdfcbb0,ochre=0xc59660,brass=0xbb8039,gold=0xf1b74d;
const ink=0x20384c,teal=0x266478,oak=0x573320;
const sides=[-1,1];

function doors(at,x,w,h) {
  at('reveal',oak,x,.11,0,w,h,1,-PI/2);
  for(let j=-5;j<=5;j++){
    const top=h*(.98-.285*(j/5)**2);
    at('board',j%2?0x724227:0x623421,x-.04,top/2,j*w/11,.14,top,w*.088);
  }
  for(const s of sides){
    at('limestone',ivory,x-.17,h*.34,s*w*.541,.72,h*.68,w*.095);
    for(const y of [.12,.48,.67]) at('rib',brass,x-.19,y*h,s*w*.25,.25,.18,w*.45);
    at('rib',gold,x-.39,1.4,s*.35,.15,.48,.135);
    at('gem',gold,x-.35,h*.48,s*w*.22,.14,h*.17,w*.08);
  }
  at('rib',brass,x-.16,h*.48,0,.18,h*.96,.12);
}

function fortifications(plan,frame,block,far,imported) {
  for(const {x,z,gate,last} of plan.walls) {
    const tower=frame(x,z,0);
    const r=gate?4.7:3.4, h=gate?21:12;
    block(x,z,r);
    if(imported){
      if(last)block((last.x+x)/2,(last.z+z)/2,hypot(z-last.z,x-last.x)/2,1.85,-atan2(z-last.z,x-last.x));
      continue;
    }
    tower('drum',stone,0,h/2,0,r,h,r);
    tower('drum',ivory,0,h-.7,0,r*1.14,1.55,r*1.14);
    tower('steeple',ink,0,h,0,r*1.21,gate?15:7,r*1.21);
    if(!far){
      tower('drum',ochre,0,1,0,r*1.09,2,r*1.09);
      tower('gold',brass,0,h-1.53,0,r*1.15,.28,r*1.15);
      if(gate) tower('needle',gold,0,h+14,0,.57,5,.57);
      for(let i=0;i<8;i++) {
        const face=frame(x,z,i*PI/4);
        face('reveal',ink,r+.02,h-5.6,0,.68,3,1,PI/2);
        if(gate && i%2===0) face('banner',teal,r+.06,9,0,2.45,6,1,PI/2);
      }
    }
    if(!last) continue;
    const u=(last.x+x)/2,v=(last.z+z)/2;
    const a=-atan2(z-last.z,x-last.x),d=hypot(z-last.z,x-last.x);
    const wall=frame(u,v,a);
    wall('limestone',stone,0,3.72,0,d,7.5,3.3);
    wall('ashlar',ivory,0,7.52,0,d,.74,3.95);
    if(!far){
      wall('limestone',0xb09b88,0,1.36,0,d,2.75,3.87);
      for(let i=-d/2+4;i<d/2-3;i+=3.1) wall('ashlar',stone,i,8.37,0,1.68,1.15,3.66);
    }
    block(u,v,d/2,1.85,a);
  }
}

// Local +X is the approach to the court. The buildings face back down
// the avenue. Keep the footprint of each wing separate from the forecourt.
function palace(at,foot,ward,frame,far,banner,light,belfry) {
  const point=(u,v)=>localPoint(ward,u,v);
  const p=point(43,0), front=frame(p.x,p.z,ward.a+PI);
  at('render',ivory,43,13.4,0,31,26.62,83);
  at('hip',ink,43,26.7,0,86,13,33,PI/2);
  foot(43,0,15.5,41.5);
  for(const s of sides) {
    at('render',ivory,28,10.6,38*s,37,21,13);
    at('hip',teal,28,21,38*s,39,8.4,15);
    foot(28,38*s,18.5,6.5);
    for(const [x,z,r,h,spire] of [[11,38,7.1,31,19],[53,40,6.4,40,22],[28,19,4.4,34,16]]){
      const q=point(x,s*z);
      belfry(q.x,q.z,r,h,0,spire);
      foot(x,s*z,r,r);
    }
    for(const y of [2,8.7,20.6]){
      at('limestone',stone,28,y,s*38,37.6,.75,14.2);
    }
  }
  for(const y of [1.2,9,18,26.1]) at('limestone',stone,43,y,0,32,.82,84);
  // A drum above the blue mansard carries a ribbed gilded cupola.
  at('drum',ivory,43,36,0,15.4,21,15.4);
  at('gold',brass,43,46,0,16.6,1.6,16.6);
  at('dome',0xf6b649,43,46.6,0,14.5,23,14.5);
  at('drum',ivory,43,69,0,3.68,8,3.68);
  at('steeple',teal,43,73,0,4.6,11,4.6);
  at('needle',gold,43,84,0,.75,8,.75);
  at('ball',gold,43,88,0,.96,.96,.96);
  for(let i=0;i<16;i++) {
    const bay=frame(p.x,p.z,ward.a+i*PI/8);
    if(!far){
      light(bay,15.42,36.2,0,2.6,8.1);
      bay('limestone',ivory,15.13,40,2.92,1.05,11,.89);
      bay('needle',gold,16.1,48.4,0,.68,5.8,.68);
      bay('reveal',ink,3.7,68,0,.75,4,1,PI/2);
      const profile=[[14.5,46.6],[15.95,49.82],[16.53,53.04],[15.66,56.72],[13.05,60.86],[7.83,64.54],[3.48,67.3]];
      for(let k=1;k<profile.length;k++) {
        const [x,y]=profile[k-1],[u,v]=profile[k];
        bay('gold',0xffda75,(x+u)/2+.07,(y+v)/2,0,.155,hypot(u-x,v-y)+.1,.155,0,0,atan2(x-u,v-y));
      }
    }
  }
  front('limestone',ivory,15.6,13.2,0,2.1,26.4,31);
  front('hip',teal,15.6,26.4,0,32,9.2,10,PI/2);
  if(!far) doors(at,26.2,7.8,13);
  foot(26.5,0,1,15.5);
  for(const side of sides) for(let i=0;i<3;i++){
    const z=side*(5.3+4.1*i);
    front('drum',ivory,18.1,11.6,z,.84,23.2,.84);
    foot(24.9,-z,.87,.87);
    if(!far) {
      for(const y of [.72,2.33,21.8,22.9]) front('gold',y===2.33?brass:stone,18.1,y,z,1.19,.64,1.19);
      if(i<2) light(front,16.75,12.6,z+side*2.05,2.28,7.5);
      banner(front,19.12,11.7,z,2.57,10.6,ink);
    }
  }
  front('limestone',stone,17.5,24,0,5.41,2.21,31.2);
  crest(front,20.34,24.4,1.35);
}

function guildHall(at,foot,sector,far) {
  const tile=sector===5?teal:0x843f34;
  at('render',sector===5?ivory:0xeaab72,35,8.97,0,22,17.75,45);
  at('hip',tile,35,17.8,0,47,9.2,24,PI/2);
  foot(35,0,11,22.5);
  at('limestone',ivory,26,17.6,0,10,35,11);
  at('hip',ink,26,35,0,12,10,13);
  at('needle',gold,26,45,0,.4,4,.4);
  foot(26,0,5,5.5);
  for(const y of [1,11,22.4,34.6]) at('limestone',stone,26,y,0,11,1.1,12);
  at('dial',0xffedc2,20.95,28.5,0,.19,8.1,8.1);
  for(const s of sides){
    at('rib',gold,20.77,28.5+4*s,0,.18,.18,8.2);
    at('rib',gold,20.77,28.5,s*4,.18,8.2,.18);
  }
  if(far) return;
  for(let i=0;i<12;i++){
    const a=i*PI/6,r=3.42/Math.max(Math.abs(cos(a)),Math.abs(sin(a)));
    at('rib',ink,20.74,28.5+r*cos(a),r*sin(a),.15,.76,i%3?.21:.33,0,a);
  }
  at('hourHand',ink,20.58,28.5,0,1,1,1);
  at('minuteHand',ink,20.46,28.5,0,1,1,1);
  at('ball',gold,20.39,28.5,0,.23,.23,.23);
  for(const side of sides) {
    for(let i=0;i<=3;i++){
      const z=side*(5.4+i*5.6);
      at('limestone',ivory,21.4,3.13,z,1.35,6.21,1.36);
      foot(21.4,z,.68,.68);
      if(i<3) at('archway',stone,21.4,6.21,z+side*2.8,2.8,3,1.35,PI/2);
    }
    at('banner',tile,20.16,13.4,side*3.74,2.3,9,1,PI/2);
  }
  doors(at,20.35,5,8);
  at('limestone',ivory,22.25,10.32,0,4.36,.85,46);
}

function well(at,foot,far) {
  foot(0,0,3.25,3.25);
  at('limestone',ochre,0,.31,0,6.94,.46,6.94);
  at('limestone',ivory,0,.61,0,6.54,.49,6.54);
  at('basin',0x448c9e,0,.87,0,5.98,.066,5.98);
  at('drum',ivory,0,1.73,0,.58,1.8,.58);
  at('drum',stone,0,2.29,0,.82,.46,.82);
  at('drum',ivory,0,2.59,0,1.31,.26,1.31);
  at('ball',gold,0,3.24,0,.53,.54,.53);
  if(far) return;
  for(const s of sides){
    at('limestone',ivory,0,.44,s*3.17,6.79,.97,.47);
    at('limestone',ivory,s*3.17,.44,0,.47,.97,5.88);
  }
  for(let i=0;i<10;i++) at('jet',0x9edce7,0,0,0,1,1,1,i*PI/5);
}

const dyes=[0x265776,0xac3735,0x317363,0xe09c3d];
const crops=[0xe7a84e,0x8db73f,0x652649,0xf8d04c];
const blooms=[0xffae21,0xe63557,0xffedd6,0x985bee];
function stall(booth,frame,block,far) {
  const {x,z,a,j,sector}=booth,at=frame(x,z,a);
  const paint=dyes[(sector+j)%4];
  block(x,z,1.78,3.24,a,true);
  at(far?'hip':'awning',paint,0,3.17,0,7.13,1.29,4.45,PI/2);
  at('board',oak,1.16,.59,0,1,.97,6.29);
  if(far) return;
  at('board',0xc3874c,1.17,1.088,0,1.23,.12,6.51);
  at('board',paint,1.68,.74,0,.065,.69,5.6);
  for(const side of sides) {
    at('board',oak,0,4.31,side*3.15,.14,.2,.14);
    for(const s of sides) {
      at('board',oak,s*1.75,1.74,side*3.15,.15,3.46,.15);
      at('board',oak,s*1.45,2.95,side*3.15,.1,1.04,.14,0,0,-s*.82);
    }
    at('rib',brass,1.79,2.89,side*2.75,.04,.75,.04);
    at('lantern',0xffda98,1.79,2.43,side*2.75,.41,.49,.41);
    at('roof',brass,1.79,2.67,side*2.75,.25,.26,.25);
    at('board',oak,side*1.75,3.37,0,.16,.13,6.51);
  }
  for(let k=-3;k<=3;k++){
    const v=k*.8, dye=dyes[(k+4+j)%4];
    if(sector===1) {
      at('banner',dye,-1.68,2.18,v,.76,2.36,1,PI/2);
      for(let i=0;i<3;i++) at('drum',i===1?ivory:dye,1.23,1.27+i*.199,v,.176,.92,.176,0,0,PI/2);
    } else if(sector===2) {
      at('board',0x946039,1.24,1.21,v,.92,.12,.74);
      for(let n=-1;n<=1;n++) for(const s of sides) at('produce',crops[j],1.2+.18*s,1.4,v+n*.226,.14,.128,.123);
    } else if(sector===4){
      const h=.44+.24*cos(k*2+j);
      at('cask',j%2?0x609096:0xc47a3a,1.22,1.16+h*.5,v,.23,h,.23);
      at('gold',brass,1.22,1.16+h,v,.17,.09,.17);
      at('rib',brass,1.22,1.16+.67*h,v+.21,.088,.18,.12);
    } else if(sector===5) {
      for(let n=0;n<2+(k+4)%3;n++) {
        at('board',dye,1.22,1.21+n*.14,v,.59,.133,.43,n*.085);
        at('board',ivory,1.22,1.21+n*.14,v,.61,.091,.397,n*.085);
      }
    } else {
      at('cask',0xa76037,1.22,1.35,v,.25,.41,.25);
      for(let n=-2;n<=2;n++) {
        at('rib',0x4d752e,1.2,1.69,v+n*.054,.037,.48,.037,0,n*.132);
        at('produce',blooms[j],1.2+.074*cos(n),1.91-.067*Math.abs(n),v+n*.133,.131,.123,.128);
      }
    }
  }
}

function lamp(at,x,z,base=0) {
  at('post',oak,x,base,z,.7,3.53,.7);
  at('gold',brass,x,base+3.54,z,.42,.12,.42);
  at('lantern',0xffd792,x,base+3.95,z,.84,.82,.84);
  at('roof',brass,x,base+4.35,z,.54,.65,.54);
}

// Solid wheels share one axle. A split shaft and a tilted rest support
// each loaded barrow at the edge of the landing plaza.
function wagon(at,x,z,y) {
  at('board',oak,x,y+.74,z,3.24,.19,1.62);
  at('rib',ink,x,y+.64,z,.17,.17,2.26);
  for(const s of sides){
    const v=z+s;
    at('gold',oak,x,y+.64,v,.62,.124,.62,0,PI/2);
    at('gold',brass,x,y+.64,v,.14,.35,.14,0,PI/2);
    for(let i=0;i<3;i++) at('board',0xb37b4a,x,y+.95+i*.19,z+s*.77,3.19,.157,.11);
    at('board',oak,x+2.09,y+.7,z+s*.51,2.54,.107,.12,0,0,.08);
    at('board',oak,x+1.48,y+.36,z+s*.62,.12,.79,.12,0,0,-.26);
    for(const k of sides) at('board',oak,x+k*1.48,y+1.17,z+s*.83,.13,1,.11);
  }
  for(let i=-1;i<=1;i++) {
    const u=x+i*1.013;
    at('cask',0x975633,u,y+1.46,z,.485,1.25,.485);
    for(const h of [1.64,1.99])at('gold',ink,u,y+h,z,h>1.9?.466:.494,.068,h>1.9?.466:.494);
    at('board',0xb9814c,u,y+2.079,z,.59,.052,.59);
  }
}

export function buildWards(plan,frame,block,far,banner,light,belfry,imported) {
  fortifications(plan,frame,block,far,imported);
  for(const booth of plan.booths) stall(booth,frame,block,far);
  if(!far) for(const {x,z,a,seed} of plan.lines) {
    const at=frame(x,z,a);
    for(let i=-3;i<=3;i++) {
      const u=i*1.23,h=5.41+u*u*.042,lean=atan2(u*.084,1);
      at('rib',oak,u,h,0,1.25/cos(lean),.033,.034,0,0,lean);
      if(i===-3 || i===3) continue;
      const dye=[0xffefca,0x72a4af,0xd26e55,0xe7b860,0xf9f4df][(i+3+Math.floor(seed*21))%5];
      at('linen',dye,u,h,0,.86+.16*sin(i*8+x),1.27+.41*cos(x+i*4),1,0,0,lean);
    }
  }
  const port=frame(0,0,0);
  for(const side of sides) {
    const x=side===1?164:184,z=side*16;
    if(!far) wagon(port,x,z,.275);
    block(x+.78,z,2.57,1.07);
  }
  for(const ward of plan.wards) {
    const {x,z,a,sector}=ward,at=frame(x,z,a);
    const foot=(u,v,w,d)=>{
      const p=localPoint(ward,u,v);
      block(p.x,p.z,w,d,a);
    };
    if(sector===3) palace(at,foot,ward,frame,far,banner,light,belfry);
    if(sector===2 || sector===5) guildHall(at,foot,sector,far);
    if(sector!==3) well(at,foot,far);
    if(!far && sector!==3) for(const side of sides){
      const across=frame(x,z,a-PI/2);
      garland(across,-8.85,side*10,17.7,4.39,4.39,sector+side);
    }
    if(!far) for(const side of sides) for(const s of sides){
      const u=side*15,v=s*6;
      lamp(at,u,v,.11);
      foot(u,v,.36,.36);
      if(sector!==3){
        at('board',oak,u,.65,s*12,.69,.17,4.32);
        at('board',oak,u+side*.36,.98,s*12,.13,.55,4.28);
        for(const k of sides) at('limestone',ivory,u,.31,s*12+k*1.72,.64,.59,.42);
        foot(u,s*12,.41,2.17);
      }
    }
  }
}
