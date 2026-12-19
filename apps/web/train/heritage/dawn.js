import {planFor,bazaar as stalls} from './plan.js';
import {farms} from './farmland.js';
import {piazza,townhouse} from './quarter.js';
import {riseAt,hill} from './hill.js';
import {dressPortal} from './portal.js';
import {festoon} from './market.js';
import {buildWards} from './borough.js';

const {PI,sin,cos,atan2}=Math;
const TAU=2*PI;
const alabaster=0xeee8d9, stone=0xdfd3bf, base=0x9d8977, oak=0x54372a;
const gold=0xf1b752, brass=0xb47d43, midnight=0x344757, enamel=0x38687d, glass=0x194363;

export function buildDawn(s,emit,block,far) {
  const plan=planFor(s);
  const royal=s.id==='0,0';
  let datum=0;
  const part=(shape,color,x,y,z,...dims)=>emit(shape,color,x,y+datum,z,...dims);
  // Each local frame faces +X; the other axis runs along a street.
  function frame(x,z,a,baseY=0) {
    const u=cos(a),v=sin(a);
    return (shape,color,f,y,l,w,h,d,yaw=0,tilt=0,lean=0)=>
      part(shape,color,x+f*u+l*v,y+baseY,z-f*v+l*u,w,h,d,a+yaw,tilt,lean);
  }

  function banner(at,f,y,l,w,h,color=midnight) {
    if(far) return;
    at('rib',brass,f,y+h*.5,l,.14,.14,w+.7);
    for(const sign of [-1,1]) at('needle',gold,f,y+h*.5,l+sign*(w*.5+.36),.18,.74,.18,0,sign*PI/2);
    at('banner',color,f,y,l,w,h,1,PI/2);
  }
  function light(at,f,y,l,w,h) {
    if(far) return;
    at('reveal',base,f+.13,y-.17,l,w+.48,h+.54,1,PI/2);
    at('reveal',0x241c1b,f+.26,y,l,w,h,1,PI/2);
    at('lancet',glass,f+.41,y+.28,l,w*.79,h-.58,1,PI/2);
    at('rib',base,f+.51,y+.42*h,l,.15,h*.81,.12);
    at('rib',stone,f+.29,y,l,.87,.34,w+.79);
    if(h>5.5) {
      at('rib',base,f+.52,y+.46*h,l,.19,.18,w*.87);
      at('oriel',brass,f+.52,y+.75*h,l,w*.27,w*.29,.71,PI/2);
      for(const side of [-1,1]) at('rib',stone,f+.37,y+.31*h,l+side*w*.57,.35,h*.68,.27);
    }
  }
  function pinnacle(x,y,z,r,h) {
    if(far) {
      part('needle',midnight,x,y+.49*h,z,r*1.44,h,r*1.44);
      return;
    }
    part('drum',alabaster,x,y+.18*h,z,r,.36*h,r);
    part('gold',gold,x,y+.35*h,z,r*1.23,.072*h,r*1.23);
    part('needle',midnight,x,y+.64*h,z,r*1.33,.56*h,r*1.33);
    part('needle',gold,x,y+.89*h,z,r*.37,.24*h,r*.37);
  }
  function belfry(x,z,r,h,y,spire,hero=false) {
    part('drum',alabaster,x,y+h/2,z,r,h,r);
    if(far) {
      part('gold',stone,x,y+h*.95,z,r*1.16,.084*h,r*1.16);
      part('steeple',hero?enamel:midnight,x,y+h,z,r*1.18,spire,r*1.18);
      if(hero) for(let j=0;j<8;j++) {
        const a=j*PI/4;
        part('needle',midnight,x+cos(a)*r,y+h+spire*.2,z+sin(a)*r,r*.19,spire*.49,r*.19);
      }
      return;
    }
    for(const [dy,radius,col,height] of [[.05,1.13,base,.1],[.126,1.09,stone,.038],[.62,1.14,base,.028],
      [.648,1.18,stone,.024],[.935,1.12,stone,.043],[.981,1.17,gold,.022]]){
      part(col===gold?'gold':'drum',col,x,y+h*dy,z,r*radius,h*height,r*radius);
    }
    part('steeple',hero?enamel:midnight,x,y+h,z,r*1.18,spire,r*1.18);
    part('needle',gold,x,y+h+spire*.966,z,r*.179,spire*.31,r*.179);
    for(let i=0;i<8;i++) {
      const a=i*TAU/8,at=frame(x,z,a),u=r*1.01;
      at('ashlar',stone,u,y+h*.49,0,r*.18,h*.96,r*.19);
      const bay=frame(x,z,a+PI/8);
      light(bay,r+.04,y+h*.69,0,r*.42,h*.215);
      if(!hero && r>4) {
        light(bay,r+.03,y+h*.3,0,r*.284,h*.21);
        at('rib',base,u,y+h*.605,0,r*.26,h*.077,r*.32);
      }
      if(hero) {
        light(bay,r+.06,y+h*.24,0,r*.46,h*.298);
        const radius=r*.157;
        at('ashlar',stone,u,y+h*.954,0,radius*2,h*.098,radius*2);
        pinnacle(x+cos(a)*u,y+h-.1,z-sin(a)*u,radius,spire*.51);
        at('rib',brass,r*.58,y+h+spire*.22,0,.2,spire*.56,.23,0,0,atan2(r,spire*.52));
      }
    }
  }

  // Shape grammar: frontage -> plinth + occupied bays + eaves +
  // either a nave and belfry, a workshop and flue, or a cross gable.
  function house({x,z,a,w,d,type,seed,zone}) {
    const at=frame(x,z,a);
    if(type==='garden') {
      at('street',base,0,.034,0,d,.07,w);
      if(!far) for(const sign of [-1,1]) at('rib',oak,1,.56,sign*w*.39,3,.27,.52);
      return;
    }
    const manor=type==='manor', shop=type==='shop', bell=type==='belfry';
    const width=Math.min(w,13.8), floors=zone===3?1+(seed>.52):manor?5:shop?3+(seed>.55):2+Math.floor(2*seed);
    const h=floors*3.55, gable=width*(.36+seed*.28);
    const tint=[0xe3c69f,0xc39272,0xffebcc,0xf2d4a8,0xcab79f,0xfdeccd][Math.floor(seed*6)];
    const slate=zone===0||bell?midnight:[0x723d32,0x8a5040,0x4c535d,0x4d5665,0x663836,0x2b4358][Math.floor(seed*6)];
    at('facade',manor?alabaster:tint,0,h*.5,0,d,h,width);
    at(manor||type==='forge'?'hip':'slate',slate,0,h,0,d+.84,gable,width+.71);
    block(x,z,d/2,width/2,a);
    if(bell) belfry(x,z,2.57,h*.48+4,h+1,zone===3?7:12);
    if(far) return;
    at('ashlar',base,0,.55,0,d+.19,1.1,width+.2);
    at('rib',oak,0,h-.11,0,d+.61,.45,width+.57);
    at('rib',oak,d*.5+.08,1.41,0,.25,2.82,1.55);
    if(!bell) {
      const flue=type==='forge'?5:2.2;
      at('ashlar',base,-d*.27,h+gable*.45+flue*.5,width*.19,.87,flue+gable*.56,.94);
      at('rib',oak,-d*.27,h+gable*.73+flue,width*.19,1.18,.28,1.23);
    }
    if(shop||manor) {
      // The jetty runs around the corner so side streets also read as
      // occupied upper storeys rather than a flat plaster box.
      at('rib',manor?stone:oak,0,3.51,0,d+.27,.26,width+.33);
      if(floors>3) at('rib',manor?base:oak,0,h-3.54,0,d+.29,.23,width+.28);
      at('rib',oak,d*.5+.42,3.55,0,1.27,.26,width+.18);
      if(shop) {
        const paint=[0x984633,enamel,0x4b704e,0xa0703b][Math.floor(seed*4)];
        at('rib',paint,d*.5+.68,3.04,0,1.68,.17,width,0,0,-.24);
        at('rib',brass,d*.5+1.49,2.82,0,.13,.11,width+.07);
        at('rib',brass,d*.5+.24,1.29,.47,.14,.18,.14);
        for(const sign of [-1,1]) at('rib',oak,d*.5+1.2,1.54,sign*(width*.5-.31),.16,3.08,.16);
        if(zone===1) {
          // Projecting painted trade signs read from either direction.
          const l=(seed>.5?1:-1)*(width*.5-.64);
          at('rib',oak,d*.5+1,5.37,l,2,.14,.16);
          at('rib',paint,d*.5+1.35,4.69,l,1.12,1.24,.16);
          at('gem',gold,d*.5+1.35,4.69,l,.35,.49,.23);
          for(const dy of [4.11,5.23]) at('rib',brass,d*.5+1.35,dy,l,1.16,.072,.21);
        }
      } else at('hip',slate,0,h,0,d*.61,gable+.86,width*1.1,PI/2);
    }
    if(zone===3 || shop) for(const sign of [-1,1]){
      at('rib',oak,d*.5,h/2,sign*(width*.5-.1),.33,h,.28);
      at('rib',oak,d*.5+.12,1.81,sign*.43,.15,.2,1.24,0,.77*sign);
    }
  }

  function cathedral() {
    // Cruciform nave with wide stairs, paired bell towers and a lantern.
    const east=frame(0,0,0);
    for(let i=0;i<9;i++) {
      const len=88-i*1.55;
      east('ashlar',i%2?stone:alabaster,0,i*.36+.17,0,len,.37,57-i*.91);
    }
    east(royal?'limestone':'ashlar',alabaster,-4,28,0,74,50,31);
    east('slate',midnight,-4,53,0,76,19,33);
    // Vaulted west front. Rather than a dark flat gable, continue dressed
    // masonry up the tympanum; copings follow the two roof pitches.
    for(let i=0;i<10;i++){
      east('ashlar',stone,34.4,53.63+i*1.74,0,.97,1.76,29.5-i*3);
    }
    for(let side of [-1,1]) {
      east('ashlar',alabaster,35.1,62.4,side*8.25,1.7,26.1,1.46,0,side*-.715);
      east('rib',gold,36.1,62.4,side*8.25,.37,26.2,.36,0,side*-.715);
      for(let j=1;j<5;j++) pinnacle(35.21,52.6+j*3.85,side*(16.56-j*3.34),.45,4.23);
      for(let j=0;j<3;j++) light(east,35,53,side*(1.45+j*3.27),2.18,12.45-j*3.26);
    }
    pinnacle(35.05,70.8,0,1.18,11);
    east(royal?'limestone':'ashlar',stone,-10,22,0,26,40,79);
    east('slate',enamel,-10,42,0,81,16,28,PI/2);
    block(0,0,43,28);block(-10,0,13,40);
    for(const dy of [9,32,49,52]) east('ashlar',dy===49?base:stone,-4,dy,0,75,1.15,32.4);
    for(const side of [-1,1]) {
      const z=side*19;
      belfry(26,z,7.2,67,3.1,37,true);
      belfry(-35,z,6.6,53,3.1,30);
      belfry(-10,side*36,6,40,2,21);
      // Slender buttress piers, flying arches, lancets and corner finials.
      for(let j=0;j<7;j++){
        const x=-31+8.6*j;
        const sideBay=frame(x,0,-side*PI/2);
        if(!far) light(sideBay,15.68,35,0,4.85,12.5);
        if(x>-24&&x<4) continue;
        const u=x+4;
        east('ashlar',stone,u,17,side*24,2.65,29,3);
        east('ashlar',alabaster,u,35,side*20,1.61,14,1.82,0,-side*.81);
        east('ashlar',base,u,38,side*20,1.91,14,1.06,0,-side*.81);
        pinnacle(u,31,side*24,1.33,15);
      }
      for(const f of [30,15,0,-15,-30]) {
        pinnacle(f,2,side*28,1.67,17);
        if(!far) banner(east,f+.51,12,side*28,2.4,5.8);
      }
      for(const f of [34,38]){
        east('ashlar',alabaster,f,19,side*12,2.43,33,2.5);
        pinnacle(f,35,side*12,1.5,21);
      }
      banner(east,34.6,24,side*9.7,3.3,12);
      const portal=frame(-10,0,-side*PI/2);
      for(const dy of [6,15,34,41.6]) portal('ashlar',alabaster,0,dy,0,80.8,1.36,27.7);
      for(const edge of [-1,1]) {
        portal('ashlar',stone,39.6,21,edge*11.5,3.4,42,2.61);
        pinnacle(-10+edge*11.5,42,side*39.6,1.69,19);
        for(let j=0;j<3;j++){
          const x=edge*13.25;
          const casement=frame(-10+x,side*(18.9+j*7.34),edge<0?PI:0);
          light(casement,.12,18.09,0,4.52,14.32);
          light(casement,.12,7.47,0,3.01,6.52);
          casement('ashlar',stone,.49,19,3.36,1.75,38,1.78);
          if(!far) banner(casement,1.54,12,2.82,2.14,5.25);
        }
        light(portal,39.73,18,edge*8.6,2.55,14);
      }
      light(portal,42.2,7,0,5.36,25);
    }
    if(royal) {
      // The western choir is exposed to the vineyards. A solid apse,
      // shallow chapels and buttresses carry the nave out to the plaza.
      part('drum',alabaster,-39,23,0,10.52,46,10.52);
      part('steeple',midnight,-39,45.65,0,11.4,17.7,11.4);
      block(-39,0,10.8);
      for(const y of [3.2,12,25,44.6,45.8]){
        const r=y===3.2?11.52:11;
        part('drum',stone,-39,y,0,r,1.08,r);
      }
      for(let i=-3;i<=3;i++){
        const a=PI+i*PI/8, pier=frame(-39,0,a);
        pier('limestone',stone,10.79,20.4,0,2.07,40.8,1.2);
        pier('limestone',base,11,5.6,0,2.37,11.2,1.51);
        block(-39+11*cos(a),-11*sin(a),2.37/2,1.51/2,a);
        pinnacle(-39+11*cos(a),40,-11*sin(a),.92,10);
        if(i<3){
          const bay=frame(-39,0,a+PI/16);
          light(bay,10.38,26.4,0,2.39,15.65);
          light(bay,10.38,13.1,0,2.21,10);
          if(!far) for(const y of [30.4,34,37.6]) bay('rib',brass,10.97,y,0,.12,.13,2.17);
        }
      }
      if(!far) for(const side of [-1,1]) {
        const west=frame(-41,0,PI);
        light(west,.02,33,side*12,3.04,14.53);
        banner(west,1.04,23,side*11.6,2.76,11.3);
      }
    }
    belfry(-9,0,15,47,55,51,true);
    for(let i=0;i<8;i++) {
      const a=i*TAU/8;
      const column=frame(-9,0,-a);
      column('ashlar',alabaster,16,27.65,0,5.61,55.3,5.6);
      pinnacle(-9+16*cos(a),55,16*sin(a),3,45+7*(i%2));
    }
    // A solar astrolabe behind the lantern; its height stays within
    // the navigation envelope, even at the ends of the longest rays.
    for(const r of [25,29]) east('ring',gold,-21,124,0,r,r,14,PI/2);
    for(let i=0;i<32;i++) {
      const a=i*TAU/32;
      east('gem',gold,-21,124+29*cos(a),29*sin(a),.74,i%4?3.4:8,i%4?.61:1.55,0,a);
    }
    // Recessed archivolts and an inset rose window with lead tracery.
    for(let i=0;i<4;i++) {
      const r=7+i;
      east('arch',i===1?gold:stone,36.1+i*.64,17,0,r,r,9,PI/2);
      for(const side of [-1,1]) east('drum',i===1?gold:stone,36.1+i*.64,10,side*r,.69,14,.69);
    }
    east('ashlar',base,34.5,15,0,3.5,24,21);
    east('reveal',oak,36.32,3,0,14.4,21.5,1,PI/2);
    for(const dy of [6,12,16]) east('rib',brass,36.4,dy,0,.21,.27,14);
    east('rib',brass,36.66,13,0,.2,19,.31);
    if(!far) {
      for(let i=-6;i<=6;i++){
        const h=18.74-.12*i*i;
        east('rib',i%2?0x4d3120:0x60361c,36.37,3+h*.5,i,.14,h,.9);
        if(i%2) for(const y of [6,12,16]) east('gem',gold,36.65,y,i,.24,.22,.22);
      }
      east('ring',gold,36.9,12,0,3.76,3.76,5,PI/2);
      for(let j=0;j<12;j++) {
        const a=j*TAU/12;
        east('gem',gold,36.77,12+2.2*cos(a),2.2*sin(a),.27,1.76,.41,0,a);
      }
      for(const z of [-.71,.71]) east('oriel',gold,36.81,9,z,.55,.64,1.27,PI/2);
    }
    east('rose',midnight,33.78,39,0,10,10,1,PI/2);
    if(royal && !far) dressPortal(east);
    for(const r of [2.5,8.4,10,10.9]) east('ring',r===10?alabaster:gold,34.41,39,0,r,r,7,PI/2);
    for(let i=0;i<16;i++){
      const a=i*TAU/16;
      east('rib',gold,34.71,39+4.7*cos(a),4.7*sin(a),.44,9.7,.2,0,a);
      if(!far) {
        const b=a+PI/16,y=39+5.4*cos(b),z=5.4*sin(b);
        east('rose',i%2?0x699ea2:0xd09048,34.1,y,z,.92,2.79,1,PI/2,0,b);
        east('oriel',gold,34.5,y,z,.95,2.81,1,PI/2,0,b);
      }
    }
  }


  function rampart() {
    // Curved wall split at each avenue. Corner towers and guardrooms
    // flank the openings, leaving all eight roads physically traversable.
    const r=137;
    for(const [i,{a}] of plan.roads.entries()) {
      const b=plan.roads[i+1]?.a??TAU,first=a+(i===0?.128:.073),last=b-(i===7?.128:.073);
      const n=Math.ceil((last-first)*r/44),step=(last-first)/n;
      for(let j=0;j<=n;j++) {
        const t=first+j*step, x=r*cos(t),z=r*sin(t);
        const gate=t===first&&i===0||j===n&&i===7;
        if(gate||j===0||j===n||j%2) {
          const radius=gate?6.47:4.38;
          belfry(x,z,radius,gate?34:16+(j%2)*5,0,gate?21:11);
          block(x,z,radius);
        }
        if(j===n) continue;
        const m=t+step/2,u=r*cos(step/2),len=2*r*sin(step/2);
        const at=frame(u*cos(m),u*sin(m),-m);
        at(royal?'limestone':'ashlar',stone,0,5,0,3.4,10,len+.6);
        at('ashlar',base,0,1.47,0,4.4,3,len+.74);
        at('ashlar',alabaster,0,10,0,4.1,.88,len+.73);
        block(u*cos(m),u*sin(m),2,len/2,-m);
        if(!far) for(let k=-len/2+1;k<len/2;k+=3.45)
          at('ashlar',stone,0,11, k,3.8,1.42,1.86);
      }
    }
  }

  function sunGate() {
    // The intrados and soffit span the full road. Keep the axis clear
    // and the rose window framed at a pedestrian's eye height.
    const at=frame(136,0,0);
    at('archway',stone,0,11,0,11.44,13.4,4.72,PI/2);
    if(far) return;
    for(const edge of [-1,1]) {
      const face=frame(136,0,edge===1?0:PI);
      face('arch',alabaster,2.54,11,0,11.58,13.43,8.65,PI/2);
      face('arch',royal?0xa9763b:gold,3.41,11,0,11.42,13.47,1.78,PI/2);
      if(royal) for(let i=-11;i<=11;i++){
        const a=i*PI/24;
        face('limestone',i%2?stone:alabaster,3.71,11+13.61*cos(a),11.54*sin(a),.79,1.25,1.36,0,a);
      }
      face('ashlar',base,2.04,26.87,0,1.21,.65,24);
      face('ashlar',alabaster,2.13,28.25,0,1.61,1.81,24);
      for(let i=-4;i<=4;i++) {
        face('rib',brass,3.05,28.55,i*2.54,.35,.23,2.59);
        face('rib',base,2.95,27.81,i*2.54,.86,1.31,.62);
        face('ashlar',alabaster,1.53,29.87,i*2.54,2.39,1.46,1.27);
      }
      for(let i=-7;i<=7;i++){
        const a=i*PI/16;
        face('ashlar',stone,2.37,11+14.62*cos(a),12.77*sin(a),1.17,1.72,1.82,0,a);
      }
      face('rose',midnight,3.68,27.03,0,2.82,2.82,1,PI/2);
      face('oriel',gold,3.95,27.03,0,2.79,2.79,1.63,PI/2);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        face('gem',gold,4.07,27.03+1.26*cos(a),1.26*sin(a),.37,1.04,.41,0,a);
      }
      for(const side of [-1,1]){
        const z=17.51*side;
        face('drum',alabaster,2.41,5.65,side*11.54,1.24,11.3,1.24);
        face('drum',base,2.41,1.41,side*11.54,1.47,2.82,1.47);
        for(const h of [2.89,10.39,11.25]) face('gold',gold,2.41,h,side*11.54,1.42,.37,1.42);
        banner(face,7.51,12.26,z,4.69,12.71,0x163357);
        for(const sign of [-1,1]) {
          const v=z+sign*3.16;
          face('ashlar',stone,5.56,4.45,v,2.37,8.9,1.51);
          face('ashlar',base,5.56,1.58,v,3.16,3.16,1.83);
          face('drum',alabaster,6.23,12,v,.62,14,.62);
          for(const h of [3.28,8.68,18.92]) face('gold',brass,6.26,h,v,.94,.44,.94);
          face('lantern',0xffdea3,6.26,19.91,v,1.43,1.66,1.43);
          face('needle',midnight,6.26,21.73,v,.94,2.45,.94);
        }
        for(const y of [3.91,5.46]) face('rib',brass,6.66,y,z,.75,.23,5.04);
        for(const sign of [-1,1]){
          face('rib',oak,7.2,4.71,z+1.34*sign,1.66,.23,.21);
          face('lantern',0xffdea3,7.95,4.03,z+1.34*sign,.78,.99,.78);
          face('needle',midnight,7.95,4.71,z+1.34*sign,.5,.71,.5);
        }
      }
    }
  }

  function bazaar() {
    // Colonnades frame the approach, including a continuous open sightline
    // from the train door to the cathedral's rose.
    for(const side of [-1,1]) {
      const at=frame(0,0,0);
      const dyes=side===1?[0x994839,0xc38836,0x286365]:[0x2c5372,0x507348,0xa13d2b];
      const wares=[[0xce7320,0xf9b245,0x982e1c],[0x7da746,0x98aa43,0xd4b343],
        [0x6d3040,0xba3523,0xe89037],[0x638138,0xcbb751,0x83a234]];
      for(let i=0;i<3;i++) {
        const stall=stalls[i+(side===1?3:0)],{x,z}=stall;
        // Level roof and uprights on a stepped stone trading platform.
        const bed=royal?stall.bed:0;
        const board=royal?'board':'rib';
        const at=frame(0,0,0,bed);
        if(royal) at('limestone',0xc9ae8c,x,-.87,z,8.12,1.98,4.67);
        const height=3.02+.14*(i+side),rise=1.27+.14*((i+2*side+4)%3);
        if(royal && !far) {
          at(board,oak,x,.58,z-side*1.33,7.8,.94,1.16);
          at(board,0xc88d57,x,1.069,z-side*1.34,7.99,.102,1.34);
          at(board,0x72492d,x,.46,z+side*1.61,7.66,.7,.57);
          at(board,0xc28e5d,x,.843,z+side*1.61,7.82,.083,.65);
          for(const j of [-1,1]) at(board,oak,x+j*3.79,.461,z,.152,.69,3.66);
        } else at('rib',oak,x,.58,z,7.8,.94,3.81);
        at(far?'hip':'awning',dyes[i],x,height,z,8.7,rise,4.94);
        block(x,z,3.94,2);
        if(far) continue;
        for(const y of [.21,.98]) at(board,0xb48655,x,y,z-side*1.98,7.86,.13,.16);
        for(const j of [-1,1]) {
          const u=x+j*4.39;
          at('rib',oak,x+j*3.94,(height+rise)*.5,z,.16,height+rise,.16);
          for(const edge of [-1,1]) {
            at('rib',oak,x+j*3.82,height*.5,z+edge*2.25,.14,height,.14);
            at('rib',0x92653c,x+j*3.82,height+rise*.4,z+edge*1.12,.09,.13,2.67,0,edge*.48);
          }
          const cask=royal?frame(0,0,0,riseAt(u,z)+.14):at;
          cask(royal?'cask':'drum',royal?0x986239:0x7c502e,u,.59,z,.47,1.18,.47);
          if(royal) cask('gold',oak,u,1.147,z,.43,.041,.43);
          for(const y of [.14,.84,1.11]){
            const radius=royal?(y===.84?.48:.456):.5;
            cask('gold',brass,u,y,z,radius,.062,radius);
          }
          block(u,z,.54);
        }
        const hook=x+side*3.28;
        at('rib',brass,hook,height-.39,z-side*2.08,.037,.83,.037);
        at('lantern',0xffe7b2,hook,height-.92,z-side*2.08,.43,.51,.43);
        at('roof',brass,hook,height-.69,z-side*2.08,.25,.22,.25);
        for(let j=-3;j<=3;j++) {
          const u=x+j*1.05, colors=wares[(j+2*i+side+8)%wares.length];
          at(board,j%2?0x96643c:0x81502a,x+j*1.11,.58,z-side*1.94,1.08,.89,.13);
          at(board,0x986939,u,1.12,z-side*1.29,.98,.15,.87);
          at(board,0xc29460,u,1.24,z-side*1.71,.98,.15,.073);
          for(const k of [-1,0,1]) {
            const r=.11+.019*((k+j+5)%3);
            at(royal?'produce':'fruit',colors[k+1],u+.251*k,1.19+r,z-side*(1.35-.18*(k===0)),r,r*(i===0?.69:1),r);
            if(royal) at('produce',colors[(k+2)%3],u+.243*k,1.19+r,z-side*1.56,r,r*.92,r);
          }
        }
      }
      const z=side*30;
      for(let j=0;j<6;j++) {
        const x=143+j*11;
        at(royal?'limestone':'ashlar',royal?stone:base,x,.92,z,2.9,1.84,2.9);
        if(royal && !far){
          for(const dy of [.23,1.7]) at('limestone',alabaster,x,dy,z,3.28,.37,3.28);
          for(const dy of [2.7,10.85]) at('drum',stone,x,dy,z,1.1,.23,1.1);
          for(let i=-3;i<=3;i++) {
            const theta=i*.36;
            at('rib',stone,x+.94*sin(theta),6.74,z-side*.94*cos(theta),.104,7.96,.12,-theta*side);
          }
        }
        at('drum',alabaster,x,6.7,z,.93,11,.93);
        for(const y of [2.1,11.3,12.1]) at('gold',y===11.3?gold:stone,x,y,z,1.28,.51,1.28);
        if(j!==5) at('arch',stone,x+5.5,11.46,z,5.61,5.62,15);
        if(j%2===0) banner(at,x+1.14,10.2,z,3.8,7.3);
        block(x,z,1.41);
      }
      at('ashlar',alabaster,170.5,17.56,z,58,1.94,3.1);
      for(let j=0;j<5;j++) {
        at('archway',stone,148.5+11*j,11.46,z,5.47,5.53,2.37);
        at('arch',brass,148.5+11*j,11.46,z-side*1.2,5.45,5.55,2.72);
      }
      at('rib',gold,170.5,18.4,z,58.3,.27,3.59);
      for(let j=0;j<6;j++) pinnacle(143+j*11,18.6,z,1.36,j%5?7.1:13);
      if(far) continue;
      for(let i=0;i<5;i++) {
        const x=57+17*i,v=side*6;
        const at=frame(0,0,0,royal?riseAt(x,v):0);
        at('post',oak,x,.13,v,.78,4.21,.78);
        at('lantern',alabaster,x,4.66,v,1.02,.95,1.02);
        at('roof',brass,x,5.1,v,.62,.83,.62);
        at('gold',gold,x,4.24,v,.51,.18,.51);
        if(royal) {
          // Cast brass hoops and a six-sided cage around the opal glass.
          if(i<4) festoon(frame(0,0,0),x,side);
          for(const [y,r,h] of [[.39,.41,.09],[1.09,.23,.14],[3.85,.21,.11],[5.08,.54,.095]])
            at('gold',brass,x,y,v,r,h,r);
          for(let j=0;j<6;j++) {
            const angle=j*PI/3;
            at('rib',oak,x+.478*cos(angle),4.68,v+.478*sin(angle),.062,.81,.062,-angle);
          }
          at('ball',gold,x,5.96,v,.114,.16,.114);
          at('needle',gold,x,6.15,v,.079,.32,.079);
        }
        block(x,v,.42);
      }
    }
  }
  const east=frame(0,0,0);
  if(royal) piazza(part,block,far);
  for(const road of plan.roads) {
    const {a,finish,width}=road;
    const start=royal?133:road.start;
    const mid=(start+finish)/2;
    part('street',stone,mid*cos(a),.035,mid*sin(a),finish-start,.09,width,-a);
  }
  if(!royal) for(const r of [63,97,131]) {
    const n=56;
    for(let i=0;i<n;i++) {
      const a=i*TAU/n, len=2*r*Math.tan(PI/n);
      part('street',stone,r*cos(a),.083+i*.00025,r*sin(a),5.6,.11,len+.27,-a);
    }
  }
  if(!royal) {
    east('square',alabaster,0,.027,0,54,.11,54);
    east('street',alabaster,98,.12,0,147,.23,12);
  } else east('street',alabaster,152,.055,0,38,.13,12);
  east('square',alabaster,172,.14,0,28,.27,28);
  for(const r of [22.8,24.6,26.5]) east('ring',r===24.6?midnight:gold,172,.29,0,r,r,.76,0,PI/2);
  if(!royal) for(const side of [-1,1]) {
    east('rib',gold,95,.25,side*5.26,103,.02,.31);
    east('rib',midnight,95,.25,side*4.95,103,.02,.22);
  }
  for(const [x,,z] of plan.trees) block(x,z,.31);
  for(const lot of plan.lots) {
    if(royal) townhouse(lot,frame,block,far,belfry);
    else house(lot);
  }
  farms(plan,part,block,frame,far,royal);
  datum=royal?hill(0):0;
  cathedral();
  datum=0;
  rampart();sunGate();bazaar();
  if(royal) buildWards(plan,frame,block,far,banner,light,belfry);
}

