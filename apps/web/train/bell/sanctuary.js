import * as T from 'three';
import {start,summit} from './grade.js';
import {cloister,plots} from './plan.js';

const {PI,sin,cos}=Math;
const ivory=0xeee9d9,pale=0xd4d6ce,bronze=0x916935;

// The opening starts at the impost. Both ends of the extruded vault are
// open so the cloister can be entered from any bay of the courtyard.
export function pointedArch(){
  const arch=new T.Shape();
  arch.moveTo(-3,0);
  arch.lineTo(-2.44,0);
  arch.quadraticCurveTo(-2.37,2.43,0,4.06);
  arch.quadraticCurveTo(2.37,2.43,2.44,0);
  arch.lineTo(3,0);arch.lineTo(3,4.55);arch.lineTo(-3,4.55);arch.closePath();
  return new T.ExtrudeGeometry(arch,{depth:1,curveSegments:9,bevelEnabled:true,
    bevelThickness:.06,bevelSize:.055,bevelSegments:2}).translate(0,0,-.5);
}

export function dressSanctuary(add){
  const {s,z,span,count}=cloister;
  const stone=(u,y,v,width,height,depth,tint=ivory)=>
    add('ashlar',tint,u,summit+y,v,width,height,depth);
  const drum=(u,y,v,r,h,tint=ivory)=>add('drum',tint,u,summit+y,v,r,h,r);
  // A recessed run of paired lancets behind the outer ribs and columns.
  const mid=z+span*count/2;
  stone(507.6,5.8,mid,3.05,11.94,span*count+.94,pale);
  for(const [h,w,d] of [[9.08,.43,7.68],[9.43,.33,7.32],[10.03,.91,7.05],[10.57,.21,7.41]])
    stone(505.08,h,mid,d,w,span*count+1.28);
  for(let i=0;i<=count;i++){
    const v=z+i*span;
    for(const [h,r,b] of [[.26,.82,.48],[.59,.71,.2],[2.44,.57,3.51],[4.15,.68,.23],[4.42,.81,.32]])
      drum(s,h,v,r,b);
    for(const side of [-1,1]){
      drum(s-.42,2.43,v+side*.345,.19,3.65,pale);
      drum(s-.42,4.08,v+side*.345,.26,.23);
    }
    stone(s-.19,6.7,v,1.11,4.51,.61);
    drum(s,10.97,v,.55,.82);
    add('steeple',pale,s,summit+11.34,v,.56,2.84,.56);
    if(i===count)continue;
    const center=v+span/2;
    add('vault',ivory,s,summit+4.46,center,1,1,1.04,PI/2);
    add('vault',pale,s-.61,summit+4.46,center,1,.98,.24,PI/2);
    for(const dir of [-1,1]){
      const q=center+dir*1.05;
      add('reveal',0x596267,506,summit+1.38,q,1.89,5.31,1,PI/2);
      add('choir',i%2?0x37658a:0x436a6e,505.96,summit+1.52,q,1.51,4.8,1,PI/2);
      stone(505.88,3.69,q,.18,4.43,.102);
      stone(505.86,4.86,q,.17,.115,1.64);
      stone(505.91,1.34,q,.36,.175,1.95);
    }
    add('tube',bronze,s+.88,summit+7.95,center,.038,2.97,.038);
    add('lamp',0xffdf95,s+.88,summit+6.11,center,.276,.66,.276);
    for(const h of [5.74,6.47])add('tube',bronze,s+.88,summit+h,center,.32,.13,.32);
  }
  // The imported nave has a separate finial at local Z=.447. Join it to
  // the facade with a corbelled turret, including its return into the roof.
  const nave=plots.find(p=>p.model==='duomo');
  const u=start-nave.x-.447*nave.d*sin(nave.angle),v=nave.z+.447*nave.d*cos(nave.angle);
  const ledge=nave.y-summit+.837*nave.h;
  stone(u+3.5,ledge-9,v,8.2,16.2,2.8,pale);
  drum(u,ledge-7,v,1.73,14);
  for(const h of [-14,-12,-2,-.6])drum(u,ledge+h,v,2.05,.77);
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    add('lancet',0x334251,u-1.75*sin(a),summit+ledge-10,v+1.75*cos(a),.84,6.4,1,a);
  }
  add('steeple',pale,u,summit+ledge-.23,v,2.04,4,2.04);
  // Octagonal lantern and lead cap above the crossing.
  drum(511,86,0,4.22,12.8,pale);
  for(const h of [80,81,91,92.3])drum(511,h,0,4.91,.62);
  for(let i=0;i<8;i++){
    const angle=i*PI/4;
    const u=511-4.24*sin(angle),v=4.24*cos(angle);
    add('lancet',0x374953,u,summit+82,v,1.52,7.58,1,angle);
    const a=angle+PI/8;
    drum(511-4.13*sin(a),86,4.13*cos(a),.39,10.82);
  }
  add('steeple',0xb9cbd1,511,summit+92,0,4.63,18,4.63);
  add('tube',bronze,511,summit+110,0,.19,6,.19);
}
