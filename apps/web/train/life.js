import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { site, SCALE, PROVINCE, randomAt } from './atlas.js';
import { foil, whaleSkin } from './wildlife/whale.js';
import { sunfalcon } from './wildlife/falcon.js';
import { createFlora } from './flora.js';
import { bazaar, planFor, processionalWalk, royalTrees } from './heritage/plan.js';
import { routines } from './heritage/routines.js';
import { riseAt } from './heritage/hill.js';
import { createIslands } from './levitation.js';
import {surface} from './airspace.js';
import {createDailyLife,counters,marketOpen,marketSign} from './valley/daily.js';
import {createFreight,patrolLight} from './valley/freight.js';
import {workday,additionalPeople} from './valley/workday.js';
import {createFlock} from './valley/sheep.js';
import {skyAnimal} from './ecology/pasture.js';
import {gestures} from './valley/gestures.js';
import {countryLife} from './country/daily.js';

const sin=Math.sin,cos=Math.cos,pi=Math.PI;
function recoil(animal,time) {
  const ms=time*1000-animal?.flash;
  return ms>=0 && ms<185?.11*sin(ms*.028):0;
}
// Bake the detailed static parts of each creature into a single draw. Moving
// membranes, tails and legs are posed independently around their joints.
export function artist(coarse=false) {
  const parts=[];
  function piece(g,tint,x,y,z,rx=0,ry=0,rz=0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c=new T.Color(tint),rgb=[];
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(c.r,c.g,c.b);
    if(!g.hasAttribute('color')) g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.deleteAttribute('uv');
    parts.push(g.index?g.toNonIndexed():g);
    if(g.index)g.dispose();
  }
  function oval(x,y,z,a,b,c,tint,rz=0,ry=0) {
    piece(new T.SphereGeometry(1,coarse?7:18,coarse?5:11).scale(a,b,c),tint,x,y,z,0,ry,rz);
  }
  function curve(points,r,color) {
    piece(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),20,r,7,false),color,0,0,0);
  }
  function finish() {
    const g=mergeGeometries(parts); parts.forEach(p=>p.dispose());
    return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.66}));
  }
  return {piece,oval,curve,finish};
}
// Sweep elliptical ribs along the spine. Pigment and throat pleats follow
// the skin, so they stay attached as the whale banks and changes scale.
function whaleBody(piece,oval,curve) {
  const profile=new T.CatmullRomCurve3([
    [-4.82,.045,.09],[-4.18,.26,.34],[-3.13,.51,.55],[-1.79,.99,.91],
    [-.36,1.35,1.14],[1.41,1.52,1.30],[3.2,1.40,1.29],[4.36,1.08,1.06],
    [5.13,.63,.65],[5.46,.025,.025]
  ].map(v=>new T.Vector3(...v)));
  const pos=[],rgb=[],indices=[],rows=74,n=48;
  const blue=new T.Color(0x286180), pearl=new T.Color(0xc4e4e1), color=new T.Color();
  for(let i=0;i<=rows;i++) {
    const {x,y,z}=profile.getPoint(i/rows);
    for(let j=0;j<n;j++) {
      const a=2*pi*j/n, up=cos(a), side=sin(a);
      const wave=.05*sin(x*3+side*4)+.026*sin(7*x-3*up);
      const belly=1-T.MathUtils.smoothstep(up+wave,-.39,-.17);
      const grooves=belly*Math.max(0,cos(a*28))*T.MathUtils.smoothstep(x,-1,1);
      const light=.92+.18*up+.062*sin(a*5-x*2)+.055*randomAt(i,j,31);
      const spot=up>-.16 && randomAt(i,j,211)>.981 ? .126 : 0;
      color.copy(blue).lerp(pearl,belly).multiplyScalar(light-.28*grooves);
      rgb.push(color.r+spot*.3,color.g+spot,color.b+spot);
      pos.push(x,.10*sin(x*.8)+y*up*(1-.021*grooves),z*side);
      if(i<rows) {
        const k=i*n+j, next=i*n+(j+1)%n;
        indices.push(k,next,k+n,k+n,next,next+n);
      }
    }
  }
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  skin.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  skin.setIndex(indices);skin.computeVertexNormals();piece(skin,0xffffff,0,0,0);
  for(const side of [-1,1]) {
    curve([[3.49,-.31,1.23*side],[4.4,-.29,1.04*side],[5.1,-.21,.68*side],[5.46,-.106,0]],.021,0x163649);
    oval(3.88,-.02,1.194*side,.131,.111,.073,0x11314c);
    oval(3.93,.021,1.25*side,.036,.03,.028,0xb5fff9);
  }
}
function leviathan(kind) {
  const root=new T.Group(), {oval,curve,finish,piece}=artist();
  const whale=kind===0;
  const upper=whale?0x335d79:0x57283b;
  const lower=0xdf9147;
  const len=whale?5.2:3.8;
  const r=.66;
  if(whale) whaleBody(piece,oval,curve);
  else {
    oval(.3,0,0,len,r,r*.86,upper);
    oval(.68,-.32*r,0,len*.9,r*.79,r*.81,lower);
    curve([[2,0,0],[3.8,.12,0],[4.65,.92,0],[5.64,1.16,0]],.4,upper);
    oval(5.89,1.22,0,.83,.42,.44,upper);
    for(const side of [-1,1]) {
      curve([[5.86,1.37,side*.23],[5.43,1.66,side*.47],[4.82,1.94,side*.62]],.089,0xefce93);
      oval(6.12,1.32,.35*side,.12,.066,.085,0xffbb3f);
    }
    for(let i=0;i<18;i++) piece(new T.ConeGeometry(.21,.72,10),0xaa5440,3-i*.45,.7+.1*cos(i*.3),0,0,0,.67);
    curve([[-2,0,0],[-4,-.08,0],[-6,-.65,.37],[-8,.1,1.2]],.24,upper);
  }
  const body=finish(),song={value:0};
  root.add(body);
  const wings=[], tail=new T.Group();
  tail.position.x=whale?-4.48:-len*.78;
  root.add(tail);
  for(const side of [-1,1]) {
    const a=artist();
    if(whale) a.piece(foil(side,true),upper,0,0,0);
    else a.oval(-1.04,.06,side*.43,1.23,.125,.38,upper,0,-side*.28);
    tail.add(a.finish());
    const w=artist();
    if(whale) w.piece(foil(side),upper,0,0,0);
    else {
      const p=[],faces=[];
      for(let j=0;j<=10;j++) for(let i=0;i<=36;i++) {
        const f=i/36, v=j/10,span=6.7;
        const edge=2.45*sin(f*pi*.95)-1.23*f;
        const chord=3.64*Math.pow(1-f,.49)*(1-.18*Math.abs(sin(f*pi*5)));
        p.push(edge-v*chord,1.16*sin(f*pi*.9)+.25*sin(v*pi)+.08*sin(f*81)*v,side*span*f);
        const k=i+37*j;
        if(i<36 && j<10)faces.push(k,k+1,k+37,k+37,k+1,k+38);
      }
      const skin=new T.BufferGeometry();
      skin.setAttribute('position',new T.Float32BufferAttribute(p,3));skin.setIndex(faces);skin.computeVertexNormals();
      w.piece(skin,0x9b4851,0,0,0);
      const sample=(i,j)=>p.slice((i+37*j)*3,(i+37*j)*3+3);
      w.curve([0,8,18,27,36].map(i=>sample(i,0)),.09,upper);
      for(const i of [6,13,20,28,35]) w.curve([sample(16,0),sample(i,5),sample(i,10)],.043,upper);
    }
    const wing=w.finish();
    if(whale) wing.position.set(1.28,-.41,side*.91);
    else wing.position.set(.77,0,side*.35);
    root.add(wing);wings.push([side,wing]);
  }
  if(whale) root.traverse(m=>{if(m.isMesh) whaleSkin(m,song);});
  root.scale.setScalar(whale?4.7:2.8);
  return {root,animate(t) {
    song.value=t;
    for(const [side,wing] of wings)wing.rotation.x=side*(whale?.42+.19*sin(t*.86):.5*sin(t*1.65)-.24);
    tail.rotation.z=.26*sin(t*(whale?.93:1.66));
    tail.rotation.y=(whale?.073:.2)*cos(t);
  }};
}
function merchant(coarse) {
  const a=artist(),gold=0xe0a14a,canvas=0xf4dfb6,navy=0x1d4262,ruby=0xaf4334;
  // Sewn gores narrow to metal cuffs. The keel and stabilizers share the
  // same longitudinal station coordinates at both levels of detail.
  const stations=[[-9.2,.15],[-7.4,1.28],[-5.7,2.21],[-3.5,2.83],[0,3.02],[3.9,2.89],[6.23,2.23],[7.7,1.37],[8.5,.13]];
  const n=coarse?12:24;
  const p=[],rgb=[],color=new T.Color();
  function point(x,y,z,tint,brightness=1) {
    p.push(x,y,z);
    color.set(tint).multiplyScalar(brightness);
    rgb.push(color.r,color.g,color.b);
  }
  for(let i=1;i<stations.length;i++) for(let j=0;j<n;j++) {
    const dye=i===1||i===8?gold:i===2||i===7?navy:j%3===1?ruby:canvas;
    for(const [l,k] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
      const [x,r]=stations[i-1+l],t=(j+k)*pi*2/n;
      point(x,.82+r*sin(t),r*cos(t),dye,.83+.17*sin(t));
    }
  }
  for(const side of [-1,1]) {
    point(-5.9,.88,1.1*side,navy);point(-10.4,.41,3.65*side,gold);point(-8.7,.37,0,ruby);
    point(-5.8,1,0,navy);point(-9.8,.92+3.53*side,0,ruby);point(-9,.83,0,gold);
  }
  const silk=new T.BufferGeometry();
  silk.setAttribute('position',new T.Float32BufferAttribute(p,3));
  silk.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  silk.computeVertexNormals();a.piece(silk,canvas,0,0,0);
  const box=(x,y,z,w,h,d,tint,angle=0)=>a.piece(new T.BoxGeometry(w,h,d),tint,x,y,z,0,0,angle);
  box(.39,-3.9,0,8.3,1.32,2.18,navy);
  box(.39,-4.43,0,8.65,.18,2.25,gold);
  box(.17,-4.74,0,7.48,.49,1.76,0x613c2e);
  for(const sign of [-1,1]) {
    box(.39+4.58*sign,-3.71,0,2.36,.66,2.07,navy,.42*sign);
    for(const x of [-3,3]) box(x,-2.36,sign*1.09,.087,2.6,.096,gold,.25*Math.sign(x));
  }
  if(!coarse) {
    for(const [x,r] of stations) a.piece(new T.TorusGeometry(r,.057,4,24),gold,x,.82,0,0,pi/2);
    for(const side of [-1,1]) {
      for(const x of [-3,3]) a.curve([[x,-3.61,side],[x*1.14,-1.84,1.68*side],[x*1.38,.72,side*2.82]],.041,gold);
      for(let j=-4;j<=4;j++) box(j*.82+.32,-3.8,side*1.099,.42,.45,.084,0xffd484);
    }
  }
  return a.finish();
}
// Dynamic instances are compacted into the visible prefix each frame.
// Refresh bounds after both origin shifts and changes to the active prefix.
function instances(model,capacity,label,shadow=false) {
  const m=new T.InstancedMesh(model.geometry,model.material,capacity);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.castShadow=shadow;
  m.name=label;
  m.count=0;
  return m;
}
function upload(mesh) {
  mesh.visible=mesh.count>0;
  if(!mesh.visible) return;
  mesh.computeBoundingSphere();
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
}
// Tailored travelling uniform. Build the garment from elliptical cross
// sections so the waist, hem and shoulders share a continuous silhouette.
function outfit(a,b,coat,vendor=false,shopper=false,pushing=false,pose='') {
  const gold=0xf2bd5e, cloth=new T.Color(coat).multiplyScalar(1.38);
  const velvet=new T.Color(coat).multiplyScalar(.47), leather=0x533329;
  const boots=0x39272a, linen=0xffedcb, hair=0x442a22, skin=0xe7ab83;
  function form(dst,rows,tint,folds=0,n=16) {
    const p=[],f=[];
    for(let i=0;i<rows.length;i++) {
      const [y,w,d,z=0]=rows[i];
      for(let j=0;j<n;j++) {
        const u=j*2*pi/n, q=1+folds*sin(7*u+y*3);
        p.push(w*sin(u)*q,y,z+d*cos(u)*q);
        if(i) {
          const k=(i-1)*n+j,h=(i-1)*n+(j+1)%n;
          f.push(k,h,k+n,k+n,h,h+n);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setIndex(f);geo.computeVertexNormals();dst.piece(geo,tint,0,0,0);
  }
  const strip=(color,x,y,z,w,h,d,angle=0)=>a.piece(new T.BoxGeometry(w,h,d),color,x,y,z,0,0,angle);
  if(shopper) {
    // A pleated overskirt, shoulder shawl, gathered hair and a basket.
    // Leave the lower legs free to use the same walking cycle.
    form(a,[[.37,.295,.245],[.59,.25,.19],[.95,.16,.123]],coat,.047,24);
    form(a,[[.37,.301,.25],[.401,.294,.249]],0xe5b574,.047,24);
    form(a,[[.94,.166,.13],[1.25,.206,.132],[1.37,.18,.124],[1.42,.08,.07]],linen);
    form(a,[[1.17,.25,.154],[1.34,.25,.149],[1.433,.102,.088]],cloth,.04,22);
    form(a,[[.924,.179,.143],[.987,.173,.135]],leather);
    a.oval(0,1.446,0,.079,.083,.077,skin);
    a.oval(0,1.252,.156,.03,.04,.023,gold);
    for(const s of [-1,1]) {
      a.oval(s*.214,1.14,.019,.07,.21,.074,linen,s*.12);
      a.oval(s*.236,.931,.03,.051,.104,.054,skin);
      a.oval(s*.24,.848,.073,.047,.06,.052,skin);
    }
    portrait();
    a.oval(0,1.677,-.128,.099,.111,.094,hair);
    a.oval(0,1.669,-.033,.128,.037,.126,coat);
    a.oval(.303,.65,.126,.138,.135,.178,0xa7622e);
    a.oval(.303,.71,.126,.157,.041,.19,0xd9a85f);
    a.piece(new T.TorusGeometry(.131,.013,5,12,pi),0xb87539,.303,.71,.126,0,pi/2,0);
    for(let j=-1;j<=1;j++)a.oval(.30,.756,.12+j*.091,.061,.059,.069,j?0xcd4534:0xaabd43);
    return;
  }
  if(vendor) {
    // Rolled sleeves, canvas apron and the dyed ribbon of a sun hat.
    form(a,[[.57,.23,.16],[.97,.162,.13],[1.32,.204,.138],[1.41,.071,.074]],linen,.034,22);
    form(a,[[.586,.239,.17],[.96,.173,.134],[1.012,.176,.138]],coat,.025,20);
    form(a,[[.96,.182,.139],[1.016,.181,.147]],leather);
    strip(cloth,0,1.154,.144,.26,.319,.012);
    strip(velvet,0,1.094,.154,.17,.112,.015);
    strip(0xeeba68,0,1.143,.165,.17,.014,.009);
    a.oval(0,1.434,0,.084,.088,.083,skin);
    form(a,[[1.331,.15,.131],[1.394,.109,.103],[1.439,.086,.084]],coat);
    for(const s of [-1,1]){
      strip(leather,.112*s,1.324,.135,.032,.125,.019,-s*.19);
      a.oval(.11*s,1.29,.157,.012,.012,.008,gold);
      if(pose)continue;
      a.oval(.209*s,1.216,.024,.081,.176,.085,linen,s*.148);
      a.oval(.227*s,1.126,.046,.093,.064,.09,0xdabe91);
      if(pushing) {
        a.piece(new T.CylinderGeometry(.058,.044,.263,10),skin,.232*s,1.02,.192,-.94);
        a.oval(.24*s,.956,.318,.061,.067,.067,leather);
      } else {
        a.oval(.224*s,1.019,.113,.056,.14,.065,skin,.11*s);
        a.oval(.207*s,.922,.143,.061,.073,.064,skin);
      }
    }
    portrait();
    if(pose==='guest' || pose==='shawl') {
      form(a,[[1.131,.22,.156],[1.338,.254,.172],[1.433,.105,.109]],cloth,.026,24);
      form(a,[[1.134,.226,.161],[1.161,.229,.164]],gold,.025,24);
      a.oval(0,1.338,.181,.039,.036,.021,gold);
      if(pose==='shawl') {
        a.oval(0,1.646,-.01,.132,.084,.125,hair);
        a.oval(0,1.596,-.146,.099,.096,.085,hair);
        form(a,[[1.63,.143,.151],[1.671,.143,.15],[1.719,.07,.072]],coat,0,24);
      } else {
        form(a,[[1.623,.148,.165],[1.68,.166,.163],[1.737,.115,.124],[1.761,.018,.02]],coat,.05,24);
        form(a,[[1.632,.156,.174],[1.659,.169,.175]],gold,0,24);
      }
      return;
    }
    form(a,[[1.628,.244,.25],[1.655,.194,.209],[1.67,.15,.148],
      [1.75,.142,.141],[1.79,.09,.092],[1.799,.001,.001]],0xdfab60,.016,24);
    form(a,[[1.66,.159,.161],[1.705,.153,.155]],coat,0,24);
    form(a,[[1.625,.245,.251],[1.638,.246,.252]],0x9f642d,0,24);
    return;
  }
  form(a,[[.57,.243,.173],[.69,.224,.161],[.92,.161,.118],[1,.154,.114],
    [1.24,.193,.139],[1.337,.206,.119],[1.39,.142,.1],[1.4,.058,.065]],cloth,.023,28);
  form(a,[[.589,.245,.177],[.607,.241,.174]],gold,.023,28);
  form(a,[[.907,.172,.128],[.979,.167,.124]],leather);
  strip(gold,0,.944,.129,.084,.062,.015);
  strip(boots,0,.944,.137,.059,.04,.009);
  strip(gold,0,.944,.145,.019,.022,.004);
  strip(velvet,0,.748,.149,.028,.318,.01);
  strip(gold,.013,.749,.157,.006,.31,.009);
  // Ivory cravat, velvet lapels, braided sash and enamel rank badge.
  a.oval(0,1.308,.122,.072,.095,.035,linen);
  strip(leather,-.003,1.168,.151,.044,.491,.016,-.695);
  strip(gold,-.001,1.158,.161,.005,.485,.007,-.695);
  form(a,[[1.324,.154,.138],[1.389,.114,.113],[1.443,.106,.094]],velvet);
  form(a,[[1.428,.11,.099],[1.445,.108,.098]],gold);
  a.oval(0,1.459,0,.073,.098,.078,skin);
  for(const s of [-1,1]){
    strip(velvet,s*.069,1.296,.133,.054,.198,.015,-s*.49);
    strip(gold,s*.05,1.291,.146,.009,.184,.01,-s*.49);
    for(let j=0;j<4;j++) a.oval(s*.054,1.012+j*.064,.134,.009,.009,.009,gold);
    a.oval(s*.209,1.234,-.019,.075,.18,.079,cloth,s*.17);
    a.oval(s*.201,1.355,-.015,.096,.038,.115,velvet,-s*.11);
    a.oval(s*.21,1.341,-.01,.094,.019,.114,gold,-s*.16);
    const arm=s<0?.25:.19;
    a.piece(new T.CylinderGeometry(.062,.048,.247,10),coat,s*.227,1.012,.015, -arm,0,-s*.1);
    for(let j=0;j<2;j++) a.piece(new T.CylinderGeometry(.054,.054,.014,10),gold,s*(.216+.002*j),.918+j*.032,.034,-arm,0,-s*.1);
    a.oval(s*.214,.851,.058,.044,.071,.051,leather,-s*.12);
    a.oval(s*.186,.863,.094,.019,.032,.022,leather,s*.38);
  }
  strip(gold,-.139,1.259,.115,.049,.049,.026,.785);
  strip(0x77e2cf,-.139,1.26,.132,.033,.033,.014,.785);
  strip(leather,-.182,.886,.079,.103,.119,.08,-.12);
  strip(0x885032,-.182,.913,.124,.107,.05,.02,-.12);
  a.oval(-.182,.9,.14,.012,.012,.009,gold);
  portrait();
  function portrait() {
    // Shaped jaw, brow line, eyelids, ears, nose and a slight smile.
    form(a,[[1.449,.03,.04,.044],[1.466,.067,.079,.034],[1.513,.094,.099,.024],
      [1.561,.109,.107,.014],[1.625,.11,.11,.006],[1.683,.077,.085]],skin,0,20);
    a.oval(0,1.583,-.053,.122,.134,.102,hair);
    a.oval(0,1.546,.122,.016,.028,.017,0xd89873);
    for(const s of [-1,1]){
      a.oval(s*.102,1.547,.004,.02,.033,.021,skin);
      a.oval(s*.099,1.59,.018,.016,.052,.043,hair,s*.13);
      a.oval(s*.043,1.565,.112,.017,.007,.006,linen);
      a.oval(s*.042,1.565,.118,.007,.008,.004,0x34251f);
      a.oval(s*.044,1.583,.111,.025,.005,.005,hair,-s*.11);
      a.oval(s*.012,1.507,.121,.014,.0035,.003,0x873f32,s*.16);
    }
  }
  // Peaked air-port cap with polished visor and a winged pin.
  form(a,[[1.617,.12,.121],[1.66,.141,.145],[1.696,.154,.163],
    [1.716,.138,.152],[1.738,.06,.078],[1.74,0,0]],velvet,0,24);
  form(a,[[1.637,.135,.135],[1.654,.143,.145]],gold,0,24);
  a.oval(0,1.615,.106,.139,.011,.104,boots);
  for(const s of [-1,1]) strip(gold,s*.034,1.674,.15,.056,.011,.012,s*.24);
  strip(gold,0,1.675,.159,.031,.031,.01,.785);
  form(b,[[-.38,.066,.072],[-.207,.077,.079],[.024,.085,.087]],0x34313a);
  form(b,[[-.57,.061,.073],[-.447,.056,.066],[-.305,.072,.074],[-.274,.075,.079]],boots);
  form(b,[[-.301,.079,.084],[-.274,.079,.084]],leather);
  form(b,[[-.65,.068,.124,.046],[-.619,.069,.125,.046]],0x221c1c);
  form(b,[[-.62,.069,.125,.046],[-.57,.065,.114,.042],[-.534,.06,.077,.012]],leather);
  b.oval(0,-.56,.063,.064,.041,.089,leather);
}
function contactShadows(root,capacity) {
  const geometry=new T.PlaneGeometry(1.46,1.28).rotateX(-pi*.5);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`varying vec2 v;void main(){
      v=position.xz;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 v;void main(){
      vec2 foot=vec2(abs(v.x)-.101,(v.y-.045)*.57);
      float d=length(v*vec2(1.,1.17));
      float a=.38*(1.-smoothstep(.02,.65,d))+.49*(1.-smoothstep(.035,.163,length(foot)));
      gl_FragColor=vec4(.048,.039,.047,a);
    }`
  });
  const dark=instances({geometry,material},capacity,'resident-contact');
  root.add(dark);
  return dark;
}
function paving(kind,x,z) {
  if(Math.hypot(x-172,z)<27.4) return .275;
  if(x>24.5 && x<169.5 && Math.abs(z)<6) return .235;
  const r=Math.hypot(x,z);
  if(![1,3,5].includes(kind) && [46,67,88,109].some(a=>Math.abs(r-a)<a*.033)) return .152;
  if(Math.min(Math.abs(x),Math.abs(z))<5 && r>33 && r<143) return .12;
  return 0;
}
function figures(root,coat,coarse,capacity) {
  const a=artist(true), b=artist(true);
  if(!coarse) outfit(a,b,coat);
  else {
    a.piece(new T.CylinderGeometry(.207,.247,.83,16),coat,0,1,0);
    a.oval(0,1.565,0,.115,.15,.12,0xdeb58c);
    a.oval(0,1.665,-.025,.143,.084,.132,0x493025);
    a.oval(0,1.646,0,.186,.025,.165,coat);
    a.oval(0,1.38,0,.232,.052,.124,0xc09243);
    for(const s of [-1,1]) a.oval(s*.224,1.136,0,.062,.306,.08,coat,s*.11);
    b.oval(0,-.29,0,.086,.35,.094,0x382d29);
  }
  const torso=a.finish(),leg=b.finish();
  const parts=[torso,leg,leg];
  if(coat===robes[0] && !coarse) {
    const vendor=artist(true), shopper=artist(true),driver=artist(true);
    outfit(vendor,null,coat,true);
    outfit(shopper,null,coat,false,true);
    outfit(driver,null,coat,true,false,true);
    parts.push(vendor.finish(),shopper.finish(),driver.finish());
    for(const pose of ['worker','guest','shawl']) {
      const model=artist(true);
      outfit(model,null,coat,true,false,false,pose);
      parts.push(model.finish());
    }
  }
  for(const body of parts) if(coat===robes[0] && body!==leg) {
    // Only the dyed cloth changes livery. Separate the wool from skin,
    // buttons, cravat and belt once, before the geometry is uploaded.
    const rgb=body.geometry.attributes.color;
    const wool=new Float32Array(rgb.count), dye=new T.Color(coat);
    for(let i=0;i<rgb.count;i++) {
      const exposure=rgb.getZ(i)/dye.b;
      if(Math.abs(rgb.getX(i)-dye.r*exposure)<1e-6 && Math.abs(rgb.getY(i)-dye.g*exposure)<1e-6)
        wool[i]=exposure;
    }
    body.geometry.setAttribute('wool',new T.BufferAttribute(wool,1));
    const guest=body===parts[7] || body===parts[8];
    body.material.customProgramCacheKey=()=>guest?'resident-guest':'resident-livery';
    body.material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float wool;\n'+shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        vColor.xyz=wool>0.?instanceColor*wool:color;
      `);
      // The sun and road lights do not reach below the tavern ceiling.
      if(guest)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*vec3(.46,.258,.114);
        #include <opaque_fragment>
      `);
    };
  }
  const labels=['resident-vendor','resident-shopper','resident-driver','resident-worker','resident-guest','resident-shawl'];
  const models=parts.map((m,i)=>instances(m,capacity,labels[i-3]??(coarse?'resident-far':'resident-near'),!coarse));
  // The uniform dye shader needs the instance colour attribute even
  // during precompilation, before the first resident enters the frustum.
  if(coat===robes[0]){
    for(const m of models) if(m.geometry.attributes.wool) m.setColorAt(0,livery[0]);
  }
  root.add(...models);
  return models;
}
const robes=[0x335779,0x5fa9aa,0x478467,0x45668c,0xca603c,0x602539,0x19545c,0x73647f];
const livery=[0x335779,0x7d3541,0x31665c,0x68526f,0x405788,0x8d6332,0x4a3942].map(c=>new T.Color(c));
const marketLines=[
  '今早的果子刚从西坡送来，露水还没干呢。','走上坡顶就到教堂了，别错过门上的玫瑰窗。',
  '穿过城门，沿着麦田走，就能看见风车。','河谷的葡萄熟了，傍晚来尝尝新榨的葡萄汁吧。',
  '挑一串金黄的吧，带上列车正好当点心。','抬头看，灯下的星纹和教堂的花窗是一对。'
];
function residents(kind,additional) {
  const root=new T.Group(), coat=robes[kind];
  const day=kind===0?routines(planFor(site(0,0))):[], evening=day.filter(r=>r.late);
  const capacity=32+day.length+additional;
  const detail=figures(root,coat,false,capacity), distant=figures(root,coat,true,capacity);
  const shadow=contactShadows(root,capacity), all=[...detail,...distant,shadow];
  const hands=kind===0 && additional?gestures(root,artist,instances,upload):null;
  const lamps=additional?instances(patrolLight(artist(true)),additional,'patrol-lamp'):null;
  if(lamps){root.add(lamps);all.push(lamps);}
  const person=new T.Object3D(),tmp=new T.Object3D();
  const lines=['钟楼上能看到整条金色河谷。','我们用凝结的云露为浮岛补水。','世界树的种子会跟着季风远行。','等星星出来，抬头看看北方。','水比黄金贵，沿绿洲走才不会迷路。','小心山口，入夜后常有龙群经过。','满潮时，鲸群会在港外换气。','别忘了回望遗迹，巨像还守着旧城。'];
  const people=[];
  return {root,people,update(s,t,night,low,visible,populated,visitors) {
    const count=populated?(night>.6?10:32):0;
    const royal=s.id==='0,0';
    const schedule=populated && royal?(night>.6?evening:day):[];
    for(const m of all) m.count=0;
    hands?.reset();
    people.length=0;
    for(let j=0;j<count+schedule.length;j++){
      const route=j<count?null:schedule[j-count], i=route?.index??j;
      const u=t*.086+i*5.18, r=i<6?0:49+Math.floor(i%4)*21;
      const x=i<6?162-i*4+sin(u)*5:r*cos(u*.5), z=i<6?((i%2?-1:1)*(6+i*.73)):r*sin(u*.5);
      // Reuse six daytime residents and the same instanced animation
      // batches. The public interaction point follows each visible figure.
      const vendor=royal && !route && i>=10 && i%4===2 ? bazaar[(i-10)/4] : null;
      const [px,pz,py,yaw,step,stride]=route?route.pose(t):vendor?
        [vendor.x-1.17,vendor.z-vendor.side*.27,0,
          (vendor.side>0?pi:0)+.23*sin(t*.68+i),0,0]:
        kind===0 && i>=6 ? processionalWalk(i,t,royal) :
        [i===0?175:x,i===0?-8:z,paving(kind,i===0?175:x,i===0?-8:z)];
      const lift=vendor?vendor.bed+.12:royal?riseAt(px,pz):0;
      const line=route?(night>.6?route.nightLine:route.line):vendor?marketLines[(i-10)/4]:
        royal && i===0?'欢迎来到曙光王都。打开航图可以找到王宫和各处集市。':i%3===1?s.lore:lines[kind];
      people.push({x:px+s.x,z:pz+s.z,y:s.y+lift,line,vendor:!!vendor || route?.role==='vendor'});
      const walking=royal && i>=6 && !vendor && stride>0;
      const swing=walking?sin(step)*stride:vendor||route||i===0?0:sin(t*4.7+i);
      const reach=route?(low?11:Math.hypot(px-172,pz)<30?14:27):vendor?(low?12:22):low?23:41;
      const limit=route?(low?54:92):low?165:275;
      place(i,px,pz,lift,py,yaw??(i===0?0:i<6?Math.sign(cos(u))*pi/2:-u*.5),
        step,stride,walking,swing,reach,limit,vendor?'vendor':route?.role);
    }
    for(const v of visitors) {
      people.push(v);
      place(v.index,v.x-s.x,v.z-s.z,v.y-s.y,0,v.yaw,v.step,v.stride,v.stride>0,
        sin(v.step)*v.stride,low?11:25,v.pushing||v.escort?(low?117:221):low?66:124,v.role,v);
    }
    all.forEach(upload);
    hands?.upload();
    function place(i,px,pz,lift,py,yaw,step,stride,walking,swing,reach,limit,role,visitor) {
      // Keep all inhabitants interactive, independent of visual quality.
      const d=visible(root.position.x+px,root.position.y+lift+.9,root.position.z+pz,1.1,limit);
      if(d===Infinity) return;
      const working=hands && (visitor?.seat || visitor?.load || role==='farmer');
      const models=d<(working?(low?26:49):reach) ? detail : distant;
      const posed=working && models===detail;
      const apron=role==='vendor'||role==='porter';
      const torso=models===distant?models[0]:posed?models[visitor.shawl?8:visitor.seat?7:6]:
        visitor?.pushing?models[5]:apron?models[3]:role==='shopper'?models[4]:models[0];
      const upper=torso.count++;
      if(kind===0) {
        torso.setColorAt(upper,livery[visitor?.dye??(i*3)%livery.length]);
        const breadth=.92+.17*randomAt(i,88), stature=.955+.106*randomAt(i,18);
        if(visitor?.pushing) person.scale.set(1,1,1);
        else person.scale.set(breadth,stature,breadth);
      }
      person.position.set(px,py+lift,pz);
      person.rotation.y=yaw;
      person.updateMatrix();
      torso.setMatrixAt(upper,posed?hands.draw(visitor,person):person.matrix);
      if(posed && visitor.seat)return;
      const slot=models[1].count++;
      models[2].count++;
      if(visitor?.lantern) {
        tmp.position.set(-.236,.85,.071);
        tmp.rotation.set(0,0,.11*swing);
        tmp.updateMatrix();
        lamps.setMatrixAt(lamps.count++,tmp.matrix.premultiply(person.matrix));
      }
      if(models===detail || role && d<38) {
        tmp.position.set(0,.006/person.scale.y,0);
        tmp.rotation.set(0,0,0);tmp.updateMatrix();
        shadow.setMatrixAt(shadow.count++,tmp.matrix.premultiply(person.matrix));
      }
      for(let l=1;l<=2;l++){
        tmp.position.set(l===1?-.108:.108,.65,0);
        tmp.rotation.set(swing*(l===1?-.39:.39),0,0);
        if(walking) {
          // Follow the grade under each boot, including on the steepest
          // section. Lift the swinging foot and keep the support foot down.
          const advance=-.65*sin(tmp.rotation.x)*person.scale.y;
          const foot=visitor?(d<32 && !visitor.room?surface(visitor.x+advance*sin(yaw),visitor.z+advance*cos(yaw))-s.y:lift)
            :riseAt(px+advance*sin(yaw),pz+advance*cos(yaw));
          const liftFoot=.046*Math.max(0,cos(step)*(l===1?1:-1))*stride;
          tmp.position.y=.65*cos(tmp.rotation.x)+(foot-lift+liftFoot)/person.scale.y;
        }
        tmp.updateMatrix();
        models[l].setMatrixAt(slot,tmp.matrix.premultiply(person.matrix));
      }
    }
  }};
}
export function createLife(scene,network,adventure,rooms) {
  const floating=createIslands(scene), flora=createFlora();
  const avenue=new T.Group();
  let gardenSite, gardenLow;
  function clearGarden(){
    for(const tree of avenue.children) tree.dispose();
    avenue.clear();
  }
  const flock=[leviathan(0),leviathan(1),sunfalcon()];
  const traders=instances(merchant(false),18,'trader-near');
  const distantShips=instances(merchant(true),18,'trader-far');
  const frustum=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere();
  const eye=new T.Vector3();
  let cull=false;
  function visible(x,y,z,r,limit) {
    sphere.center.set(x,y,z);
    sphere.radius=r;
    const d=eye.distanceTo(sphere.center);
    // Keep nearby shadow casters even when just outside the screen.
    if(d>limit || (cull && d>24 && !frustum.intersectsSphere(sphere))) return Infinity;
    return d;
  }
  const position=new T.Object3D();
  let routes=[],origin='';
  function traffic(s,ox,oz,time,low){
    if(origin!==s.id) {
      origin=s.id;routes=[];
      // Both endpoints keep a route alive, including inbound traffic from
      // the western and northern kingdoms when the active capital changes.
      for(const [i,j] of [[1,0],[0,1]]) for(const a of [s,site(s.i-i,s.j-j)]) {
        const b=site(a.i+i,a.j+j);
        routes.push({a,b,phase:randomAt(a.i,a.j,87+i)*pi*2});
      }
    }
    traders.count=distantShips.count=0;
    for(const {a,b,phase} of routes) {
      const w=time*.019*(PROVINCE/SCALE)+phase,f=.5-.5*cos(w), bow=-43*sin(pi*f);
      // Keep the traffic lane clear of the ceremonial spire at both
      // ends. Move around the north side instead of crossing its crown.
      const px=a.x+(b.x-a.x)*f+bow, pz=a.z+(b.z-a.z)*f+bow-118;
      const py=Math.max(a.y,b.y)+159+69*sin(pi*f);
      const d=visible(px-ox,py,pz-oz,12,low?980:1450);
      if(d===Infinity) continue;
      const batch=d<(low?110:216) ? traders : distantShips;
      if(batch.count>=18) continue;
      position.rotation.y=(sin(w)<0?pi:0)-Math.atan2(b.z-a.z,b.x-a.x);
      position.position.set(px-ox,py,pz-oz);
      position.updateMatrix();
      batch.setMatrixAt(batch.count++,position.matrix);
    }
    upload(traders);upload(distantShips);
  }
  const towns=new Map();
  const root=new T.Group();scene.add(root);
  root.add(avenue,traders,distantShips,...flock.map(f=>f.root));
  const daily=network && createDailyLife(network,adventure);
  const freight=daily && createFreight(root,daily.relays.length,artist,instances,upload);
  let sheep;
  let crowd=[];
  let localHour=9,elapsed=0;
  let local={people:[],carts:[]};
  return {
    get local(){return local;},
    lightRoad(uniforms,ox,oz) {
      let i=0;
      for(const v of local.people) if(v.lantern && i<uniforms.length) {
        uniforms[i++].set(v.x-ox-.24*cos(v.yaw),v.y+.65,v.z-oz+.24*sin(v.yaw));
      }
      while(i<uniforms.length)uniforms[i++].set(0,-1000,0);
    },
    commerce:()=>daily?.overview(localHour,elapsed),
    sign(p) {
      if(!daily) return;
      for(const c of counters) {
        if(Math.hypot(p.x-c.front[0],p.z-c.front[1])>2.2 || marketOpen(c.owner,localHour)) continue;
        if(Math.abs(surface(c.x,c.z)-p.y)>3.3)continue;
        return marketSign(c.owner);
      }
    },
    near(p){
      const room=rooms?.inside(p);
      if(room) {
        if(rooms.action(p)==='talk')return room.host;
        let guest,range=2.25;
        for(const v of crowd)if(v.seat && v.room===room.key) {
          const d=Math.hypot(v.x-p.x,v.z-p.z);
          if(d<range) {guest=v;range=d;}
        }
        return guest;
      }
      // At a counter, keep the vendor selectable as passers-by walk past.
      let nearest,best=4.7**2;
      for(const person of crowd) {
        if(person.room)continue;
        if(Math.abs(p.y-person.y)>=4) continue;
        const d=(person.x-p.x)**2+(person.z-p.z)**2;
        if(person.vendor && d<(person.id?3.65:3.1)**2) return person;
        if(d<best) {nearest=person;best=d;}
      }
      return nearest;
    },
    update(x,z,ox,oz,time,night,low,s,camera,hour=9,freightTime=time,visitors=[],wild) {
      cull=!!camera;
      if(camera) {
        camera.updateMatrixWorld();
        eye.setFromMatrixPosition(camera.matrixWorld);
        clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(clip);
      } else eye.set(x-ox,s.y,z-oz);
      floating.update(x,z,ox,oz,time,night,low);
      const dx=s.x-ox,dz=s.z-oz;
      const len=Math.hypot(x-s.x,z-s.z);
      avenue.visible=s.kind===0 && len<775;
      if(avenue.visible) {
        const economical=low || len>(gardenLow?290:335);
        if(s.id!==gardenSite || gardenLow!==economical) {
          clearGarden();
          flora.avenue(avenue,royalTrees(s),economical,s.id==='0,0');
          gardenSite=s.id;
          gardenLow=economical;
        }
        avenue.position.set(dx,s.y,dz);
        flora.update(time,ox,oz);
      }
      const animalTime=wild?.animalTime??time;
      for(const [idx,f] of flock.entries()){
        const route=len<970 && skyAnimal(s,idx,animalTime);
        const animal=route && wild?.animal(route.id);
        f.root.visible=!!route && animal?.health!==0;
        if(!f.root.visible) continue;
        const q=animal?.pose||route.pose;
        f.root.position.set(q.x-ox,q.y,q.z-oz);
        f.root.rotation.set(0,q.yaw,-.09*cos(2*q.yaw)+recoil(animal,animalTime),'YXZ');
        f.animate(animalTime);
      }
      // Prepare the home crowd during the same load as the tree avenue.
      // The longer outer roads need the crowd beyond the old city limit.
      const populated=len<(s.id==='0,0'?402:330);
      if(daily) {
        localHour=hour;elapsed=freightTime;
        local=daily.sample(hour,time,x,z,230,freightTime);
        workday(local,hour,time,x,z,rooms?.room,animalTime);
        if(wild && local.sheep.length)local.sheep=local.sheep.flatMap(p=>{
          const animal=wild.animal('pasture/'+p.id);
          if(!animal)return p;
          if(!animal.health)return [];
          return {...p,...animal.pose,y:animal.pose.y-1.65,walk:0,graze:0,rest:0,recoil:recoil(animal,animalTime)};
        });
        if(s.id==='0,0')countryLife(local.people,x,z,hour,time);
        local.people.push(...visitors);
        if(!sheep && local.sheep.length)sheep=createFlock(root,artist,instances,upload,contactShadows);
        sheep?.(local.sheep,visible,ox,oz,low);
        freight(local.carts,visible,ox,oz,hour,low,scene.userData.terrain?.marches==='ready');
      }
      const occupied=populated || local.people.length>0;
      if((occupied || (s.id==='0,0' && avenue.visible)) && !towns.has(s.kind)){
        const town=residents(s.kind,s.kind===0 && daily?daily.capacity+1+additionalPeople+4+20+14:0);
        root.add(town.root);towns.set(s.kind,town);
      }
      for(const town of towns.values()) town.root.visible=false;
      crowd=[];
      if(occupied){
        const town=towns.get(s.kind);
        town.root.visible=true;town.root.position.set(dx,s.y,dz);
        town.update(s,time,night,low,visible,populated,local.people);crowd=town.people;
      }
      traffic(s,ox,oz,time,low);
    },
    dispose(){
      floating.dispose();clearGarden();flora.dispose();scene.remove(root);
      const list=new Set();
      root.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.isMesh){list.add(o.geometry);list.add(o.material);}});
      for(const item of list)item.dispose();
    }
  };
}
