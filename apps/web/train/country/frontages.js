import {randomAt,settlements} from './plan.js';

// Local +Z faces the street. Match the lodge dimensions and gallery posts
// in skybound_masonry.py and the Mere and Marches kits, before lot scaling.
const houses={
  baker:[9.8,8.1,4.5,3.1],croft:[10.6,8.3,4,4.4],stable:[12.8,7.6,3.76,3.65],
  guilder:[12,9,7.24,5],guild:[10.8,8,10.23,4.2],chalet:[11.9,9,7.48,5.18],
};
const galleries={guild:[0,5.13,3.55,2.085],guilder:[2,6.07,3.44,1.625],chalet:[0,5.95,3.63,1.666]};
const oak=0x59301e,iron=0x372932,gold=0xf6bf57;
const sides=[-1,1];
// Linear multipliers on the shared glTF surfaces. No per-house materials.
const maple=[
  [[1,.87,.68],[1.12,.65,.76],0x236364,0xffb333],
  [[.78,.90,.98],[.88,.72,1.03],0x8b2932,0xf25356],
  [[1,.72,.51],[1.69,1.03,.71],0x25486c,0xffeff1],
  [[1.04,1,.92],[1.05,1.21,1.12],0x87502e,0xf27597],
];
const hill=[
  [[1,.85,.59],[1.36,1,.67],0x526938,0xffbb39],
  [[1,.67,.46],[.89,.56,.52],0x763733,0xffefbb],
  [[.84,.96,.78],[1.18,1.36,1.12],0x285750,0xf74851],
];
const finishes=new Map();
for(const s of settlements)if(s.terrace)for(const lot of s.lots){
  if(!houses[lot.model])continue;
  const palette=s.terrace==='maple'?maple:hill;
  const index=Math.floor(randomAt(lot.x,lot.z,392)*palette.length);
  const [wall,roof,paint,flowers]=palette[index];
  finishes.set(lot,{wall,roof,paint,flowers,index});
}
export function houseFinish(lot){return finishes.get(lot);}

function dormer(at,u,d,h,pitch,paint){
  // The upper slope ends at .34 * depth. Seat the back inside the roof
  // and raise the sill just above the tiles at the window plane.
  const front=.319*d,base=h+pitch+.26-(pitch*.76+.19)*front/(.34*d);
  at('limestone',0xf8dfa9,u,base+.49,front-1.12,2.36,1.98,2.26);
  at('slate',paint,u,base+1.43,front-1.05,2.94,.99,2.84,Math.PI/2);
  at('rib',oak,u,base+.77,front+.06,1.58,1.4,.14);
  at('pane',0x67868a,u,base+.79,front+.15,1.29,1.08,.06);
  at('rib',oak,u,base+.79,front+.2,.1,1.19,.09);
  at('rib',oak,u,base+.86,front+.2,1.36,.095,.09);
  at('rib',paint,u,base+.14,front+.17,1.97,.15,.41);
}

// Project from a load-bearing post, leaving the entrance and pavement clear.
function sign(at,u,v,y,paint,mark){
  at('rib',oak,u,y,v+1,.15,.16,2.4);
  at('rib',iron,u,y-.19,v+.31,.09,.09,.78,0,-.52);
  const z=v+1.21;
  for(const s of sides)at('rib',iron,u,y-.2,z+s*.48,.08,.45,.07);
  at('rib',gold,u,y-.88,z,.14,1.16,1.68);
  at('rib',paint,u,y-.88,z,.17,1.01,1.53);
  const stroke=(a,b,h,d,angle=0)=>at('rib',gold,u,y-.88+b,z+a,.196,h,d,0,angle);
  if(mark===0){ // wheat
    stroke(0,-.05,.71,.06);
    for(const s of sides)for(let i=0;i<3;i++)stroke(.14*s,-.19+i*.21,.29,.11,s*.92);
  }else if(mark===1){ // crossed tools
    for(const s of sides){
      stroke(0,0,.91,.091,s*.78);
      stroke(.28*s,.28,.135,.35,s*.78);
    }
  }else if(mark===2){ // a stack of bound books
    for(let i=-1;i<=1;i++)stroke(i*.084,i*.228,.15,.91-.15*i);
  }else{ // apothecary flask
    stroke(0,-.13,.39,.39,Math.PI/4);
    stroke(0,.19,.3,.15);
    stroke(0,.33,.08,.33);
  }
}

function lamp(at,u,v,y){
  at('rib',iron,u,y,v+.21,.09,.12,.75);
  at('rib',iron,u,y-.18,v+.53,.078,.38,.078);
  at('lantern',0xffca78,u,y-.6,v+.53,.51,.59,.51);
  for(const s of sides)at('rib',iron,u,y-.6+s*.26,v+.53,.413,.096,.415);
  for(const s of sides)for(const t of sides)at('rib',iron,u+s*.15,y-.6,v+.53+t*.15,.036,.5,.036);
}

export function dressFrontages(site,part){
  const town=site.terrace==='maple';
  for(const lot of site.lots){
    const finish=houseFinish(lot);
    if(!finish)continue;
    const {x,y,z,angle,scale:k,model}=lot,{paint,flowers,index}=finish;
    const c=Math.cos(angle),s=Math.sin(angle);
    const at=(key,tint,u,b,v,w,h,d,yaw=0,tilt=0)=>
      part(key,tint,x+k*(u*c+v*s),y+k*b,z+k*(v*c-u*s),w*k,h*k,d*k,angle+yaw,tilt);
    const [w,d,h,pitch]=houses[model],gallery=galleries[model];
    const street=town && Math.abs(z-site.z)<15;
    if(model==='guild'||model==='guilder'){
      const guild=model==='guild',u=guild?-2.085:-1.25,v=gallery[1];
      if(street || index===0){
        // Stagger trades down each market row, independent of the plaster.
        const trade=1+(Math.round(Math.abs(x-site.x)/15)+(z>site.z?1:0))%3;
        sign(at,u,v,4.42,maple[trade-1][2],trade);
      }
      lamp(at,guild?2.085:2,v,3.67);
    }else if(model==='baker'){
      sign(at,-2.87,d/2,4.07,paint,0);
      lamp(at,-1.24,d/2,3.53);
    }else if(model==='croft'){
      lamp(at,-1.96,d/2,3.47);
    }else if(model==='stable'){
      for(const side of sides)lamp(at,side*2,d/2,3.52);
    }
    if(gallery){
      const [center,v,deck,step]=gallery;
      for(const i of (index%2?[-1,1]:[-1.5,-.5,.5,1.5])){
        at('flowerBox',flowers,center+i*step,deck+.64,v+.21,1.2,1.28,1.06,-Math.PI/2);
      }
    }
    if(model==='croft'||model==='stable'||model==='chalet'||model==='guilder'){
      if(model==='chalet'||model==='guilder' && index===1){
        for(const side of sides)dormer(at,side*2.54,d,h,pitch,paint);
      }else if(model!=='croft'||index!==1)dormer(at,index===2?1.92:0,d,h,pitch,paint);
    }
    if(model!=='stable'){
      const top=h+pitch;
      at('ashlar',index%2?0x8e513d:0xb49270,-.31*w,top+1.21,-.85,1.17,.28,1.39);
      // Coloured shutters on the exposed gable lights, beyond the verge beams.
      for(const side of sides)for(const edge of sides){
        const u=side*(w/2+.055),v=edge*1.18;
        at('rib',paint,u,h+.36+pitch*.125,v,.14,pitch*.26,.54);
        for(const t of sides)at('rib',oak,u+side*.09,h+.36+pitch*(.125+t*.081),v,.07,.065,.56);
        if(model==='croft'||model==='baker'){
          const rise=h-2.76;
          at('rib',oak,u,2.68+rise/2,edge*.117*d,.15,Math.hypot(rise,.232*d),.155,0,edge*Math.atan2(.232*d,rise));
          at('rib',oak,u,2.68,edge*.18*d,.18,.14,d*.36);
        }
      }
    }
  }
}
