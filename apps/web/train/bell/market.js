import * as T from 'three';
import {randomAt} from '../atlas.js';
import {canopy,canopyMaterial} from '../wildlife/canopy.js';
import {boulder} from '../flora.js';
import {bell,start,grade,lane,summit,terraces} from './grade.js';
import {fronts,fountain,vineRows} from './plan.js';
import {oriel} from './frontage.js';
import {dressSanctuary,pointedArch} from './sanctuary.js';
import {sprig,breeze} from './botany.js';
import {ground} from '../land.js';

const {sin,cos,PI,abs}=Math;
const wood=0x573520,brass=0xc69042,iron=0x292a24;
const roses=[0xf43943,0xff8b96,0xfff6db,0xbb1626,0xf68875];
const flowers=[...roses,0x6986ff,0xffc52c,0xb893ff,0xfffbea];
const lathe=(profile,n=24)=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n);
const waterArc=lift=>new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({length:13},(_,i)=>{
  const t=i/12;
  return new T.Vector3(t,t*(lift-(lift+1)*t),0);
})),12,.027,5,false);

function tiledRoof(){
  const section=new T.Shape();
  section.moveTo(-.5,0);
  section.lineTo(0,1);section.lineTo(.5,0);
  section.lineTo(.5,.04);section.lineTo(0,1.04);section.lineTo(-.5,.04);
  section.closePath();
  return new T.ExtrudeGeometry(section,{depth:1,bevelEnabled:false}).translate(0,0,-.5).rotateY(Math.PI/2);
}

// One bolt stretched from a low leading edge to the wall. The pleated
// valance hangs vertically, independently of the pitch of the stays.
function shopCanvas(){
  const points=[],uv=[],index=[];
  const panels=9,steps=panels*6;
  for(let j=0;j<=7;j++)for(let i=0;i<=steps;i++){
    const u=i/steps,t=Math.max(0,(j-1)/6),fold=sin(u*panels*PI)**2;
    const y=t*(.64+.36*t)-.047*(1-(2*u-1)**2);
    points.push(u-.5,y-(j?.017*fold:.17+.085*fold),t-.5);
    uv.push(u,j?.2+.8*t:0);
    if(i&&j){
      const k=j*(steps+1)+i;
      index.push(k-steps-2,k-1,k,k-steps-2,k,k-steps-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}

function wash(map){
  const m=new T.MeshStandardMaterial({roughness:.95});
  m.onBeforeCompile=shader=>{
    shader.uniforms.renderMap={value:map};
    shader.vertexShader='varying vec2 plasterUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
      plasterUV=vec2(p.x+p.z,p.y)/3.7;`);
    shader.fragmentShader='uniform sampler2D renderMap; varying vec2 plasterUV;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec3 fleck=texture2D(renderMap,plasterUV).rgb;
      diffuseColor.rgb*=.74+clamp(dot(fleck,vec3(.32,.61,.11)),.02,.32);`);
  };
  return m;
}

// Ripples travel out from the twelve impact points in each bowl. Keep the
// pattern in object space so rebasing the train never moves the foam.
function poolWater(clock){
  const m=new T.MeshStandardMaterial({roughness:.19,metalness:.23});
  m.onBeforeCompile=shader=>{
    shader.uniforms.poolTime=clock;
    shader.vertexShader='varying vec3 bowl;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      bowl=vec3(position.xz,instanceMatrix[3].y);`);
    shader.fragmentShader='uniform float poolTime; varying vec3 bowl;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float r=length(bowl.xy),t=poolTime*4.1;
      float angle=atan(bowl.y,bowl.x+.00001);
      float phase=bowl.z<.5?.26:bowl.z<1.?.81:1.26;
      float fold=mod(angle+phase+.2618,.5236)-.2618;
      float d=length(vec2(r*cos(fold)-.866,r*sin(fold)));
      float wave=sin(r*41.-t+sin(7.*angle+t*.4))*.14;
      float spray=exp(-12.*d)*(.68+.32*cos(d*99.-t*2.));
      float visible=1.-smoothstep(.02,.14,fwidth(r));
      diffuseColor.rgb*=.68+wave*visible;
      diffuseColor.rgb+=vec3(.43,.72,.81)*spray*visible;
      diffuseColor.rgb+=vec3(.11,.16,.19)*pow(1.-min(1.,abs(dot(normalize(vViewPosition),normalize(vNormal)))),3.);`);
  };
  return m;
}

export function dressMarket(root,own,shapes,materials){
  const clock={value:0};
  const foliage=own(breeze(clock)),stone=own(new T.MeshStandardMaterial({roughness:.83}));
  const plaster=own(wash(materials.ashlar.map));
  const lamp=own(new T.MeshStandardMaterial({color:0xffda94,emissive:0xffbb66}));
  const canopies=own(new T.MeshLambertMaterial());
  const leaves=own(canopyMaterial());
  const compact=new Map(['rose','daisy','foliage'].map(name=>[name,own(sprig(name,true))]));
  const rockMap=own(new T.TextureLoader().load(new URL('../geology/cliff_side.webp',import.meta.url).href));
  rockMap.wrapS=rockMap.wrapT=T.RepeatWrapping;
  rockMap.colorSpace=T.SRGBColorSpace;
  const cliff=own(new T.MeshStandardMaterial({map:rockMap,roughness:.94,vertexColors:true}));
  cliff.color.setScalar(2.8);
  cliff.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float grain=dot(diffuseColor.rgb,vec3(.27,.63,.1));
      diffuseColor.rgb=vec3(.87,.924,.936)*clamp(grain*1.19,.072,.56);`);
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 face=(instanceMatrix*vec4(position,1.)).xyz;
      vMapUv=vec2(face.z+face.x*.48,face.y*.48+face.x*.27)/11.;`);
  };
  const types={
    limewash:[shapes.rib,plaster],
    fountain:[shapes.fountain,own(poolWater(clock))],
    vault:[own(pointedArch()),materials.ashlar],
    hoop:[own(new T.CylinderGeometry(1,1,1,16)),stone],
    jet:[own(waterArc(.39)),materials.jet],
    spray:[own(waterArc(9)),materials.jet],
    awning:[own(shopCanvas()),materials.awning],
    glazing:[shapes.rib,materials.lancet],
    gableWall:[shapes.slate,plaster],
    tiledGable:[own(tiledRoof()),materials.clay],
    foliage:[own(sprig('foliage')),foliage],
    daisy:[own(sprig('daisy')),foliage],
    rose:[own(sprig('rose')),foliage],
    lamp:[own(new T.CylinderGeometry(.78,1,1,6)),lamp],
    pottery:[own(lathe([[0,0],[.61,0],[.94,.8],[1,.81],[1,1],[.84,1],[.8,.86],[0,.86]],14)),stone],
    bowl:[own(lathe([[.01,0],[.47,.04],[.62,.38],[.96,.71],[1,.8],[1,.98],[.9,1],[.87,.73],[.05,.65]],44)),stone],
    pedestal:[own(lathe([[.86,0],[1,.07],[.96,.13],[.65,.16],[.39,.29],[.45,.6],[.77,.83],[.77,.93],[1,.97],[1,1]])),stone],
    rim:[own(lathe([[.84,0],[1,0],[1,.15],[.96,.23],[.96,.82],[1,.85],[1,1],[.85,1],[.85,0]],16)),stone],
    tube:[own(new T.CylinderGeometry(1,1,1,7)),stone],
    leaf:[own(new T.SphereGeometry(1,6,4)),canopies],
    canopy:[own(canopy('broad',1,0)),leaves.material],
    grove:[own(canopy('broad',2,1)),leaves.material],
    crag:[own(boulder(0,1)),cliff],
    outcrop:[own(boulder(0,0)),cliff]
  };
  const batches=new Map(),mover=new T.Object3D(),assets=[];
  let seed=0;
  const rnd=()=>randomAt(++seed,825,16);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  function add(name,tint,s,h,z,w,y,d,yaw=0,tilt=0,lean=0){
    const far=s>400||['grove','canopy','crag','outcrop','limestone','pedestal','steeple'].includes(name)||name==='leaf'&&s>230;
    const group=far?0:1+Math.floor((s+14)/48);
    const key=name+group;
    if(!batches.has(key))batches.set(key,{name,group,rows:[]});
    mover.position.set(start-s,h,z);
    mover.rotation.set(tilt,yaw,lean,'YXZ');
    mover.scale.set(w,y,d);mover.updateMatrix();
    batches.get(key).rows.push([mover.matrix.clone(),new T.Color(tint)]);
  }
  function bush(s,y,z,r,stretch=1){
    add('foliage',0xffffff,s,y,z,r,r*stretch,r,rnd()*6,rnd()*.5);
  }
  function bloom(s,y,z,r,color,kind='rose'){
    add(kind,color,s,y,z,r,r,r,rnd()*6,1.68*rnd(),-1+rnd()*2);
  }
  function lantern(s,y,z){
    add('lamp',0xffe2a5,s,y,z,.136,.32,.136);
    for(const a of [-1,1]){
      add('tube',iron,s,y+a*.184,z,.168,.059,.168);
      for(const b of [-1,1])add('tube',iron,s+a*.088,y,z+b*.088,.016,.37,.016);
    }
    add('pottery',iron,s,y+.34,z,.195,.15,.195,0,PI);
    add('tube',iron,s,y+.51,z,.024,.38,.024);
  }
  // A bowed iron frame with a higher opening at its centre. Each
  // trailing spray is shorter near the lamp, keeping the spire visible.
  for(const s of vineRows){
    const y=grade(s),peak=s===22?5.89:5.61;
    const top=z=>peak-.042*z*z;
    for(let j=-12;j<12;j++){
      const z=(j+.5)*.5;
      add('rib',iron,s,y+top(z),z,.18,.14,.524,0,.066*z);
    }
    for(const side of [-1,1]){
      add('rib',iron,s,y+4.29,side*5.1,.13,.17,2.39,0,side*.74);
      add('rib',wood,s,y+4.3,side*5.85,.19,1.88,.13);
    }
    for(let i=0;i<94;i++){
      const z=(i/93-.5)*11.65;
      const tail=rnd()<.23?Math.floor(1+rnd()*(1.2+abs(z)*1.58)):0;
      for(let t=0;t<=tail;t++){
        const u=s+.2*sin(3.1*z)-.2*rnd();
        const v=z+.13*sin(t*1.42+i),h=y+top(z)-.25*t+.21*(rnd()-.5);
        const r=(.24+rnd()*.23)/(1+.21*t);
        bush(u,h,v,r,1.19);
        for(let k=0;k<3;k++)bloom(u-r*.68,h+r*(rnd()-.42),v+.34*(rnd()-.5),.049+rnd()*.076,pick(roses));
      }
    }
    lantern(s,y+peak-.72,0);
  }
  // Thicker springs at the brackets, with tendrils falling inside the arch.
  for(const side of [-1,1])for(let j=0;j<4;j++){
    const z=side*(1.1+.72*j),h=5.89-.042*z*z;
    for(let k=0;k<4+j*2;k++){
      const s=21.79+.085*cos(k*1.4+j),v=z+.1*sin(k*1.22+j),b=h-.17*k;
      bush(s,b,v,.305-.021*k,1.44);
      if(k%3!==2)bloom(s-.163,b+.04,v,.081,roses[(j+k)%5]);
    }
  }
  // Kerbs, moss-dark gutters, stone footings and timber shop galleries.
  for(const sign of [-1,1])for(let s=-16;s<248;s+=2){
    const y=grade(s);
    const slope=-Math.atan((grade(s+1)-grade(s-1))/2);
    add('limestone',pick([0xd7c5a5,0xb6aa99,0xbbb49b]),s,y+.081,sign*4.04,1.985,.147,.28,0,0,slope);
    add('rib',0x55513c,s,y+.082,sign*3.8,2.01,.022,.145,0,0,slope);
    if(rnd()>.62)bush(s,y+.12,sign*3.87,.126,.45);
  }
  for(const lot of fronts){
    const {side,s,w,edge,i,h}=lot;
    const y=grade(s),offset=randomAt(i,side,172);
    const green=side>0 && i===1;
    const color=green?0x427561:side>0&&i===2?0xb7442b:pick(side>0?[0xc25b36,0xc0893b,0x993824,0x3c6858]:[0x7c3324,0x866749,0x385461,0x3c5545]);
    const span=w*(i%3===1?.72:i%3===2?.84:.53);
    if(i<12){
      const chimneyZ=side*(edge+3.65);
      add('limestone',0xccbaa0,s-w*.21,y+h-2.47,chimneyZ,1.04,6.49,1.18);
      for(const dy of [.4,.78])add('limestone',0xd4c09f,s-w*.21,y+h+dy,chimneyZ,1.22,.21,1.39);
      for(const a of [-1,1])add('tube',0x734530,s-w*.21+a*.26,y+h+1.22,chimneyZ,.195,.76,.195);
    }
    add('limestone',0x9e866b,s,y-.33,side*(edge+4.3),w-.21,1.2,7.4);
    if(i<6||i%3===1)oriel(add,lot);
    // Leave breaks between the canvases over the stable doors and alleys.
    if(side>0?i%5!==4:i%3!==2){
      const projection=green?3.52:side>0?2.53+.55*offset:1.54+.67*offset;
      const height=y+(green?2.49:2.31+offset*.47);
      const reach=edge-projection,depth=projection+(green?.09:1.24);
      const rise=green?1.72:.78+.21*offset;
      const center=reach+depth/2;
      add('board',wood,s,height+rise,side*(reach+depth),span,.19,.32);
      for(const a of [-1,1]){
        const p=s+a*(span/2-.16);
        const post=height+rise-y;
        add('rib',wood,p,y+post/2,side*(reach+depth),.19,post,.21);
        add('rib',wood,p,height+rise*.5-.16,side*center,.084,.07,Math.hypot(depth,rise),0,-side*Math.atan(rise/depth));
        add('rib',wood,p,height-.17,side*(reach+depth-.68),.12,.11,1.89,0,side*.74);
      }
      add('awning',color,s,height,side*center,span,rise,depth,side>0?0:PI);
      add('rib',wood,s,height-.062,side*(reach+.045),span,.075,.075);
    }
    if((i+(side>0?0:1))%3===1){
      const sign=s+w*(offset>.5?-.39:.39),sy=y+3.66+.53*offset;
      add('rib',iron,sign,sy+.64,side*(edge+.17),.075,.08,3.28);
      add('board',wood,sign,sy,side*(edge-.76),.155,.85,1.14);
      for(const a of [-1,1]){
        add('tube',brass,sign,sy+.48,side*(edge-.76+a*.36),.023,.41,.023);
        add('rib',brass,sign,sy+a*.345,side*(edge-.76),.17,.03,1.05);
      }
      add(i%2?'daisy':'rose',i%2?0xffcc62:0xe98c47,sign-.1,sy,side*(edge-.76),.265,.164,.265,0,0,-PI/2);
      lantern(sign,sy-.12,side*(edge-1.45));
    }
    if(i>10)continue;
    if(side<0){
      for(let j=0;j<3;j++){
        const u=s+2.08+j*.69, v=-4.57-.1*sin(j*24+i), height=1.02+.13*sin(i+j);
        add('cask',0xab713a,u,y+.14+height/2,v,.33,height,.33);
        for(const t of [.1,.5,.9])add('hoop',iron,u,y+.14+height*t,v,t===.5?.35:.33,.061,t===.5?.35:.33);
        add('tube',0x885936,u,y+.13+height,v,.297,.045,.297);
      }
      continue;
    }
    for(const a of [-1,1])for(let k=0;k<3;k++){
      add('board',wood,s+a*span*.44,y+.25+k*.21,2.92+k*.62,.16,.51+k*.42,.13);
    }
    for(let step=0;step<3;step++){
      const z=2.86+step*.61,base=y+step*.42+.13;
      add('board',wood,s,base-.13,z,span,.27,.64);
      for(let k=0;k<10;k++){
        const a=s+(k-4.5)*span/10,sz=.21+rnd()*.084;
        const fruit=i>2&&(i%3===2||i%3===0&&step>0);
        if(fruit){
          add('board',0xb07c47,a,base+.09,z,span/10-.025,.19,.6);
          const dye=pick([0xcc3d16,0xeaa439,0xc9d642,0x82a03c]);
          for(let m=0;m<13;m++)add('produce',dye,a+(rnd()-.5)*.46,base+.19+rnd()*.1,z+(rnd()-.5)*.48,.094,.1,.098);
        }else{
          const top=base+sz*1.46;
          add('pottery',pick([0xb86038,0x905330,0xb97344,0xd7b583]),a,base,z,sz,sz*1.48,sz);
          bush(a,top+.13,z,sz*1.45,1.27);
          const tint=pick(flowers);
          for(let m=0;m<14;m++){
            const t=m*2.4,b=sz*Math.sqrt(m/14);
            bloom(a+cos(t)*b,top+.18+rnd()*.15+.18*(1-b/sz),z+sin(t)*b,.061+rnd()*.064,tint,m%3?'rose':'daisy');
          }
        }
      }
    }
    for(let j=0;j<7;j++){
      const u=s-w*.403;
      bush(u,y+2.98+.38*j,side*edge,.49,1.47);
      bloom(u-.32,y+3+.38*j,side*(edge-.3),.14,pick(roses));
    }
  }

  const {s,z}=fountain;
  add('rim',0xcab898,s,.065,z,1.19,.26,1.19);
  add('rim',0xe7dbbf,s,.31,z,1.215,.063,1.215);
  add('fountain',0x3497a3,s,.311,z,1.052,.034,1.052);
  let pool=.33, radius=1.04;
  for(const [base,r] of [[.26,.56],[.81,.377],[1.26,.237]]){
    add('pedestal',0xd8c8a9,s,base,z,r*.48,.44,r*.48);
    add('bowl',0xe8debd,s,base+.32,z,r,.21,r);
    add('fountain',0x75cecc,s,base+.505,z,r*.88,.018,r*.88);
    // A spill from each lip lands inside the bowl immediately below it.
    for(let k=0;k<12;k++){
      const a=k*PI/6+base,reach=radius*.87-r;
      add('jet',0xb9eeff,s-cos(a)*r,base+.519,z-sin(a)*r,reach,base+.519-pool,.26,a);
    }
    radius=r;pool=base+.514;
  }
  add('pedestal',0xe8debd,s,pool,z,.083,.112,.083);
  for(let k=0;k<7;k++)add('spray',0xc8efff,s,pool+.105,z,.182,.106,.18,k*.9);
  for(let i=0;i<520;i++){
    const u=rnd()*98;
    add('leaf',pick(flowers),u,grade(u)+.091,(rnd()-.5)*7.8,.045,.006,.022,rnd()*PI);
  }


  // Stone treads, parapets and finials lead from the bridge to the cloister.
  for(let j=0;j<820;j++){
    const u=316+j*.2,h=grade(u),v=lane(u);
    add('limestone',j%5===0?0xd7c7ab:0xc7b99e,u,h-.04,v,.211,.51,6.9);
    if(j%5)continue;
    for(const a of [-1,1]){
      const dz=lane(u+1)-v;
      add('limestone',0xbcb597,u+.5,h+.23,v+dz*.5+a*3.42,1.03*Math.hypot(1,dz),1.56,.41,Math.atan(dz));
      if(j%30===0){
        add('limestone',0xdfdbce,u,h+.51,v+a*3.42,.68,1.9,.68);
        add('limestone',0xe2d6b8,u,h+1.49,v+a*3.42,.81,.16,.81);
      }
    }
  }
  // Extend the buttresses to the ground on the downhill side of each cut.
  for(const {s,z,count,y} of terraces){
    add('limestone',0xac9e85,s,y-14.1,z,18.8,28,count*14+.5);
    if(s!==330)for(let i=0;i<=count*2;i++){
      const u=s-12.7,v=z+(i-count)*7;
      if(abs(v-lane(u))<6)continue;
      const groundY=ground(bell.x+start-u,bell.z+v)-bell.y;
      const foot=Math.min(groundY-2,y-4);
      add('limestone',0xc7bda6,u,(y+foot)/2,v,1.83,y-foot,1.46);
      add('limestone',0xe3d5b9,u,y+.12,v,2.02,.49,1.81);
      const r=3+randomAt(i,s,27)*3.5;
      const tint=i%2?0x54823f:0x335d35;
      add('grove',tint,u-.91,y-r*1.17,v+.7,r*1.95,r*1.22,r*2.49,i);
      if(i%3!==0)add('canopy',tint,u-1,groundY-1,v,r*2.64,r*2.17,r*3.1,i);
    }
    for(let k=0;k<44;k++){
      const v=z+(rnd()-.5)*count*15;
      const u=s-15-rnd()*6;
      if(abs(v-lane(u))<8)continue;
      const h=ground(bell.x+start-u,bell.z+v)-bell.y;
      const r=5+rnd()*6;
      add('grove',pick([0x537949,0x3c7043,0x679742]),u,h-2,v,r*1.63,r,r*1.62,rnd()*PI);
    }
  }
  dressSanctuary(add);
  // Rows of broken stone ribs and clustered, overlapping tree crowns.
  for(let i=0;i<2600;i++){
    const s=239+rnd()*345,z=rnd()*342-180;
    if(abs(z-lane(s))<10||s>468&&z>-36&&z<126||s<256)continue;
    if(terraces.some(p=>abs(p.s-s)<16&&abs(p.z-z)<p.count*7+3))continue;
    const y=ground(bell.x+start-s,bell.z+z)-bell.y;
    if(y<=3)continue;
    const r=2.6+rnd()*5.9;
    if(s>396&&y>134&&y<summit-11&&abs(z-42)<94&&rnd()>.3){
      add(i%2?'crag':'outcrop',0xfff7e9,s,y-9,z,r*2.72,22+rnd()*31,r*2.3,rnd()*2,.09,-.15);
      continue;
    }
    const tint=pick([0x386137,0x356143,0x517636,0x304f2b,0x749249,0x31563b]);
    add('canopy',tint,s,y-r*.35,z,r*3.33,r*2.36,r*3.51,rnd()*PI);
    add('grove',tint,s+3,y-r*.58,z-3,r*3.9,r*2.13,r*3.97,rnd()*PI);
  }

  // Sheltered orchards on both sides of the low town. Keep the port and
  // the cross-streets free for the approach by air and on foot.
  for(let i=0;i<780;i++){
    const s=rnd()*224-9,z=(i%2?1:-1)*(66+rnd()*105);
    if(s<5&&abs(z)<80||Math.hypot(s-126,z-89)<14)continue;
    const h=6+rnd()*10;
    add('grove',pick([0x507444,0x436538,0x758744]),s,grade(s)-.5,z,h,h,h,rnd()*PI);
  }
  const fine=new Set(['rose','daisy','produce','flowerBox']);
  for(const {name,rows,group} of batches.values()){
    const [shape,mat]=types[name]??[shapes[name],materials[name]];
    const mesh=own(new T.InstancedMesh(shape,mat,rows.length));
    mesh.name='bell-'+name;
    if(fine.has(name)||name==='leaf'||name==='glazing'||name==='casement')mesh.layers.set(1);
    rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.castShadow=!['rose','daisy','leaf','jet','spray','canopy','grove','crag','outcrop'].includes(name);
    mesh.receiveShadow=true;
    root.add(mesh);
    if(group)assets.push({mesh,center:(group-.5)*48-14,trim:fine.has(name),shape,small:compact.get(name)});
  }
  const petals=own(new T.InstancedMesh(types.leaf[0],canopies,112));
  petals.layers.set(1);
  for(let i=0;i<petals.count;i++)petals.setColorAt(i,new T.Color(pick(roses)));
  petals.frustumCulled=false;
  root.add(petals);
  return (x,y,z,t,night,low)=>{
    leaves.update(t,-root.position.x,-root.position.z);
    clock.value=t;lamp.emissiveIntensity=.21+2.6*night;
    for(const a of assets){
      const distance=Math.hypot(start-x-a.center,z,y-grade(a.center));
      a.mesh.visible=distance<(a.trim?(low?44:67):low?80:120);
      if(!a.small||!a.mesh.visible)continue;
      const geometry=low||distance>38?a.small:a.shape;
      if(a.mesh.geometry!==geometry){
        a.mesh.geometry=geometry;
        a.mesh.boundingSphere=null;
      }
    }
    petals.visible=abs(x-start)<109&&abs(z)<53;
    if(!petals.visible)return;
    for(let i=0;i<petals.count;i++){
      mover.position.set(start-(i*33.39+t*.61)%91,8.4-(i*7.4+t*.57)%8.29,4.8*sin(i*11+t*.36));
      mover.scale.set(.042,.007,.026);
      mover.rotation.set(t+i,t*2.3,i+1.6*t);mover.updateMatrix();
      petals.setMatrixAt(i,mover.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  };
}
