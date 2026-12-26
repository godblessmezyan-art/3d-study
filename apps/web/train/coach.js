import { doors,cabinObstacles } from './cabin.js';
import { flightEngine } from './flight-engine.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Metres in coach space. -Z is the windscreen. The gangway and stairwell
// are left clear all the way through from the cab to the sleeping compartment.
const pi = Math.PI, half = pi / 2;
const sides = [-1, 1];
const {cabDoor:cabZ,bedDoor:bedZ}=doors, rearCurtainOffset = 8.11;

function pattern(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function gaugeFace(ctx, cell, unit, step, start=0) {
  ctx.save();
  ctx.translate(256 + 512*cell, 256);
  const enamel=ctx.createRadialGradient(-40,-64,28,0,0,256);
  enamel.addColorStop(0,'#305558');
  enamel.addColorStop(.81,'#102a2d');
  enamel.addColorStop(1,'#040d12');
  ctx.fillStyle = enamel;
  ctx.fillRect(-256,-256,512,512);
  ctx.strokeStyle='#b78c51';
  for(const r of [135,201,245]){
    ctx.lineWidth=r===245?5:2;
    ctx.beginPath();
    ctx.arc(0,0,r,.75*pi,2.25*pi);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe3a9';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px serif';
  ctx.fillText(unit,0,85);
  ctx.fillText('✦',0,-75);
  ctx.font = 'bold 26px serif';
  for (let i = 0; i <= 40; i++) {
    const angle = (i / 40 - .5) * 1.5 * pi;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = i > 34 ? '#ff824f' : '#fff3c9';
    ctx.fillRect(-2,-238,4,i % 5 ? 17 : 36);
    ctx.translate(0,-171);
    ctx.rotate(-angle);
    if (!(i % 5)) ctx.fillText(String(Number((start+i*step).toFixed(1))),0,8);
    ctx.restore();
  }
  ctx.restore();
}

function instruments(ctx) {
  gaugeFace(ctx,0,'BAR',.2);
  gaugeFace(ctx,1,'A',10);
  gaugeFace(ctx,2,'KM/H',8);
  gaugeFace(ctx,3,'M/S',2.5,-50);
  gaugeFace(ctx,4,'M',15);
}

function paintRug(ctx) {
  ctx.fillStyle = '#63282b';
  ctx.fillRect(0,0,256,256);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = '#16403d';
    ctx.fillRect(10,0,23,256);
    ctx.fillStyle = '#dca961';
    for (const x of [4,10,32,39]) ctx.fillRect(x,0,2,256);
    for (let y = 0; y < 256; y += 32) {
      ctx.save();
      ctx.translate(22,y+16);
      ctx.rotate(pi/4);
      ctx.fillRect(-5,-5,10,10);
      ctx.restore();
    }
    ctx.transform(-1,0,0,1,256,0);
  }
  ctx.translate(128,128);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(pi/4);
    ctx.strokeStyle = '#c58353';
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D('M0 76Q8 52 24 39L0 9L-24 39Q-8 52 0 76Z'));
    ctx.fillStyle = '#a75e42';
    ctx.fill(new Path2D('M0 21L8 37L0 55L-8 37Z'));
  }
}

function makeMaterials(rand,daylight) {
  const timber = pattern(512,256,ctx => {
    ctx.fillStyle = '#efe3d7';
    ctx.fillRect(0,0,512,256);
    for (let i=0; i<1100; i++) {
      ctx.lineWidth = .1 + rand() * 1.7;
      ctx.strokeStyle = rand() > .23 ? '#5c291c30' : '#fff3d354';
      const y = rand()*280 - 12, start = rand()*800 - 400;
      ctx.beginPath();
      for (let x = start; x < start + 420; x+=7) {
        ctx.lineTo(x,y + 3*Math.sin(.02*x+.14*y) + 7*Math.sin(.008*x+.055*y));
      }
      ctx.stroke();
    }
  });
  const textile = pattern(128,128,ctx => {
    ctx.fillStyle = '#fffff9';
    ctx.fillRect(0,0,128,128);
    ctx.fillStyle = '#522d231b';
    for (let i=0; i<128; i+=4) {
      ctx.fillRect(0,i,128,1);
      ctx.fillRect(i,0,1,128);
    }
  });
  // A separate seed keeps the library and other decorations unchanged.
  const brushed=pattern(256,256,ctx=>{
    let seed=531;
    const sample=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    ctx.fillStyle='#aaa';
    ctx.fillRect(0,0,256,256);
    for(let i=0;i<1300;i++){
      ctx.fillStyle=sample()<.45?'#fff3':'#24150822';
      ctx.fillRect(sample()*330-90,sample()*256,sample()*93,.36+sample());
    }
  });
  brushed.colorSpace=T.NoColorSpace;
  const finish = props => new T.MeshStandardMaterial({ vertexColors:true, ...props });
  const materials={
    wood:finish({map:timber,roughnessMap:timber,roughness:.48,bumpMap:timber,bumpScale:.0016}),
    cloth:finish({map:textile,side:T.DoubleSide,roughness:.87}),
    carpet:finish({map:pattern(256,256,paintRug)}),
    paint:finish({roughness:.32, metalness:.1}),
    livery:finish({color:green,roughness:.32,metalness:.1}),
    metal:finish({roughnessMap:brushed,roughness:.45,metalness:.62}),
    bulb:finish({emissive:0xffbf66, emissiveIntensity:1.4}),
    dial:finish({map:pattern(2560,512,instruments),roughness:.36,emissive:0xffdb9f}),
    pane:new T.MeshStandardMaterial({color:0x9abecd,opacity:.046,transparent:true,depthWrite:false,
      metalness:.53,roughness:.13,side:T.DoubleSide,forceSinglePass:true}),
  };
  materials.dial.emissiveMap=materials.dial.map;
  for(const [kind,gain] of Object.entries({metal:.74,wood:.18,paint:.23,livery:.23,pane:.9,cloth:.26}))
    daylight?.bind(materials[kind],gain);
  return materials;
}

// Bake rigid components directly into a single indexed draw per finish.
// Keep the window, carpet and instrument UVs. Millwork grain runs along
// the long axis of each cut, so the stiles and lintels read differently.
function batch(parent, materials) {
  const parts = new Map();
  const color = new T.Color();
  function add(kind, tint, geom, x,y,z, rx=0, ry=0, rz=0) {
    if (!parts.has(kind)) parts.set(kind,{position:[],normal:[],uv:[],color:[],index:[],targets:[]});
    const part = parts.get(kind);
    const pos = geom.attributes.position, uv = geom.attributes.uv;
    const nor = geom.attributes.normal;
    const base = part.position.length / 3;
    color.set(tint);
    if (kind === 'wood' || kind === 'cloth') {
      geom.computeBoundingBox();
      const size = geom.boundingBox.getSize(new T.Vector3());
      const vertical = size.y > Math.max(size.x,size.z);
      for (let i=0; i<pos.count; i++) {
        const u = pos.getX(i)+pos.getZ(i), v = pos.getY(i);
        const factor = kind === 'wood' ? 1.16 : 5;
        uv.setXY(i, factor*(vertical ? v : u), factor*2*(vertical ? u : v+pos.getZ(i)*.45));
      }
    }
    if (rx || ry || rz) geom.rotateX(rx).rotateY(ry).rotateZ(rz);
    for (let i=0; i<pos.count; i++) {
      part.position.push(x+pos.getX(i),y+pos.getY(i),z+pos.getZ(i));
      part.normal.push(nor.getX(i),nor.getY(i),nor.getZ(i));
      part.uv.push(uv.getX(i),uv.getY(i));
      const shade = geom.attributes.shade?.getX(i) ?? 1;
      part.color.push(color.r*shade,color.g*shade,color.b*shade);
    }
    const count = geom.index ? geom.index.count : pos.count;
    for (let i=0; i<count; i++) part.index.push(base+(geom.index ? geom.index.getX(i) : i));
    geom.dispose();
  }
  // Keep the furniture's triangle ranges when merging meshes by material.
  // A window above a seat can share its material and floor coordinates.
  function target(id,build) {
    const starts=new Map(Array.from(parts,([kind,part])=>[kind,part.index.length/3]));
    build();
    for(const [kind,part] of parts) {
      const start=starts.get(kind)??0,end=part.index.length/3;
      if(end>start)part.targets.push({start,end,id});
    }
  }
  function finish() {
    for (const [kind,data] of parts) {
      const geometry = new T.BufferGeometry();
      for (const key of ['position','normal','color','uv']) {
        geometry.setAttribute(key,new T.Float32BufferAttribute(data[key],key === 'uv' ? 2 : 3));
      }
      geometry.setIndex(data.index);
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry,materials[kind]);
      if(data.targets.length)mesh.userData.targets=data.targets;
      mesh.name = 'Coach / '+kind;
      mesh.castShadow = kind === 'paint' || kind === 'livery' || kind === 'wood' || kind === 'cloth';
      mesh.receiveShadow = kind !== 'pane' && kind !== 'bulb';
      parent.add(mesh);
    }
    parts.clear();
  }
  return {
    add, finish, target,
    box:(k,c,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0) =>
      add(k,c,r > .022 ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),x,y,z,rx,ry,rz),
    cylinder:(k,c,x,y,z,r,h,rx=0,rz=0,top=r,n=12) =>
      add(k,c,new T.CylinderGeometry(top,r,h,r < .043 ? 8 : n),x,y,z,rx,0,rz),
    orb:(k,c,x,y,z,w,h=w,d=w) =>
      add(k,c,new T.SphereGeometry(1,w < .057 ? 8 : 14,w < .057 ? 5 : 8).scale(w,h,d),x,y,z),
  };
}

const teal=0x11544e, green=0x0a3935, ivory=0xffe7b8, gold=0xf1b95c, bronze=0xb2793f;
const walnut=0x864328, ebony=0x45221a, cherry=0xb16836, iron=0x243031, black=0x13191b;
const white=0xffffff;

// Each half draws from its own jamb. Both hems meet at the same centre line.
function curtain({box,orb}, s, edge, dir, span, desk, rear=false) {
  const width = span*.19, folds = Math.max(5,Math.round(span*2.1));
  const fabric = new T.PlaneGeometry(1,1,folds*8,10), drawn = fabric.clone();
  const {position,uv} = fabric.attributes;
  const colors = new T.BufferAttribute(new Float32Array(position.count*3),3);
  const velvet = new T.Color(0x1e7067);
  const waist = desk ? (dir > 0 ? 1.07 : .798) : width*.3;
  const bottom = rear ? 2.04 : desk ? 1.997 : 1.85;
  const top = rear ? 3.48 : 3.66;
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const bow = (v-.375)**2;
    const spread = waist+width*bow*(desk ? 1.18 : 1.9);
    const pleat = Math.cos(2*pi*folds*u+v*.44+.28*Math.sin(5*pi*u));
    const out = .087 + pleat*(.022+.06*bow) + .06*bow;
    position.setXYZ(i,s*(1.58-out),bottom+v*(top-bottom)+.016*pleat*(1-v),edge+dir*(spread*u-.095));
    drawn.attributes.position.setXYZ(i,s*(1.59-.035*pleat),top-(1-v)*(rear?1.44:1.75),edge+dir*((span*.5+.095)*u-.095));
    const shade = (.95+.58*pleat)*(1-.28*bow);
    colors.setXYZ(i,velvet.r*shade,velvet.g*shade,velvet.b*shade);
    uv.setXY(i,u*span*2.5,v*16);
  }
  if (rear) {
    for (const sheet of [fabric,drawn]) sheet.rotateY(-half).translate(0,0,rearCurtainOffset);
  }
  fabric.computeVertexNormals();
  drawn.computeVertexNormals();
  fabric.setAttribute('color',colors);
  fabric.morphAttributes.position = [drawn.attributes.position];
  fabric.morphAttributes.normal = [drawn.attributes.normal];
  const z = edge+dir*(waist*(desk ? .86 : .5)-.095);
  for (const y of [2.515,2.555]) {
    box('metal',gold,s*1.49,y,edge+dir*(waist*.5-.095),.11,.024,waist+.021);
  }
  orb('metal',gold,s*1.415,2.53,z,.032);
  box('metal',gold,s*1.419,2.44,z,.012,.17,.012);
  orb('metal',bronze,s*1.419,2.33,z,.032,.062,.032);
  return fabric;
}

function body(parts, ties, rearTies) {
  const {box,cylinder,add,orb} = parts;
  const panels = [];
  box('livery',white,0,1.01,0,3.58,.19,19.92,.08);
  for (let i=0; i<20; i++) {
    box('wood',i%3 ? cherry : walnut,(i-9.5)*.174,1.11,0,.172,.02,19.72);
  }
  const runner = new T.PlaneGeometry(1.05,15.8);
  runner.attributes.uv.array.set([0,15,1,15,0,0,1,0]);
  add('carpet',white,runner,0,1.122,.95,-half);
  // Continuous clerestory roof with a coved inner ceiling.
  box('livery',white,0,3.965,0,3.65,.55,20.1,.27);
  box('paint',ivory,0,3.694,0,3.28,.045,19.66);
  for (const s of sides) {
    box('wood',walnut,s*1.44,3.61,0,.56,.13,19.72,.05,0,0,-s*.34);
    for (const x of [.66,1.13,1.21]) box('metal',gold,x*s,3.662,0,.025,.028,19.7);
    box('metal',gold,1.812*s,3.884,0,.04,.047,19.57);
    const runs = s < 0 ? [[-9.87,9.87]] : [[-9.87,2.38],[3.62,9.87]];
    for (const [a,b] of runs) {
      const length=b-a, z=(a+b)/2;
      box('livery',white,s*1.742,1.49,z,.118,.94,length);
      box('wood',walnut,s*1.681,1.54,z,.049,.82,length);
      for (const [y,h] of [[1.22,.09],[1.78,.017],[1.82,.036],[1.91,.028]]) {
        box('metal',gold,s*1.806,y,z,.022,h,length);
      }
      box('wood',ebony,s*1.624,1.19,z,.08,.134,length);
      for (let u=a+.06; u<b-.01; u+=.69) box('wood',cherry,s*1.65,1.54,u,.035,.76,.049);
      box('wood',cherry,s*1.66,1.94,z,.25,.095,length,.025);
      box('metal',gold,s*1.534,1.936,z,.009,.02,length);
    }
    box('paint',ivory,s*1.74,3.65,0,.12,.16,19.74);
    box('wood',walnut,s*1.655,3.63,0,.083,.125,19.74);
    const spans = s < 0
      ? [[-9.84,-6.21],[-5.94,-2.64],[-2.47,1.75],[1.95,3.91],[4.18,6.37],[6.59,9.84]]
      : [[-9.84,-6.21],[-5.94,-2.64],[-2.47,2.20],[3.80,6.37],[6.59,9.84]];
    let end = -9.93;
    for (const [a,b] of [...spans,[9.93,9.93]]) {
      const length = a-end, center = (a+end)/2;
      if (s > 0 && a === 3.8) {
        for (const p of [-1,1]) {
          box('wood',walnut,1.712,2.76,center+.71*p,.137,1.606,.18);
          box('metal',gold,1.67,2.34,center+.625*p,.106,2.4,.028);
        }
      } else {
        box('paint',ivory,s*1.728,2.76,center,.143,1.622,length);
        box('wood',walnut,s*1.62,2.76,center,.113,1.65,length,.02);
        box('metal',gold,s*1.565,2.76,center,.019,1.59,.019);
      }
      end = b;
      if (a === b) break;
      const z=(a+b)/2, d=b-a;
      add('pane',white,new T.PlaneGeometry(d,1.58),s*1.75,2.77,z,0,half);
      for (const y of [1.99,3.548]) {
        box('metal',bronze,s*1.715,y,z,.16,.041,d);
        box('metal',gold,s*1.797,y,z,.026,.052,d);
      }
      for (const edge of [a,b]) {
        box('metal',gold,s*1.737,2.77,edge,.134,1.58,.037);
        if (a > -6) panels.push(curtain(ties,s,edge,edge === a ? 1 : -1,d,s<0 && a<0 && b>0));
      }
      if (a > -6) {
        cylinder('metal',gold,s*1.49,3.59,z,.022,d+.18,half);
        for (const edge of [a,b]) orb('metal',gold,s*1.49,3.59,edge,.046);
      }
    }
  }
  // Windshield and rear observation window.
  for (const s of sides) {
    box('livery',white,0,1.54,s*9.913,3.6,1.18,.174,.08);
    box('wood',walnut,0,1.59,s*9.814,3.4,.93,.042);
    box('paint',ivory,0,3.56,s*9.91,3.6,.29,.172,.065);
    box('wood',walnut,0,3.56,s*9.799,3.4,.28,.08);
    add('pane',white,new T.PlaneGeometry(3.41,1.3),0,2.77,s*9.934);
    for (const x of [-1.72,-1.13,1.13,1.72]) {
      box('paint',ivory,x,2.77,s*9.92,.105,1.32,.15,.027);
      box('metal',bronze,x,2.77,s*9.837,.061,1.34,.04);
    }
    for (const y of [2.13,3.414]) box('metal',gold,0,y,s*9.904,3.52,.04,.21);
  }
  // Overlap the side curtains at the two rear corners without covering the windshield.
  cylinder('metal',gold,0,3.47,9.60,.022,3.21,0,half);
  for (const s of sides) {
    orb('metal',gold,s*1.605,3.47,9.60,.046);
    panels.push(curtain(rearTies,1,s*1.55,-s,3.1,false,true));
  }
  for (const z of [-8,-4.4,-1.6,1.7,4.95,8.04]) {
    box('wood',ebony,0,3.636,z,2.6,.093,.14,.031);
    for (const [y,r,h] of [[3.555,.25,.068],[3.511,.214,.026],[3.42,.11,.03]]) {
      cylinder('metal',gold,0,y,z,r,h,0,0,r,28);
    }
    orb('bulb',ivory,0,3.494,z,.202,.086,.202);
    orb('metal',bronze,0,3.39,z,.033);
  }
  return mergeGeometries(panels);
}

function outside({box,orb,cylinder,add}) {
  box('metal',black,0,.75,0,3.27,.39,19.18,.085);
  box('metal',iron,0,.48,0,2.46,.43,10.54,.069);
  for (const s of sides) {
    // The long boiler prow attaches directly below the windscreen.
    box('livery',white,0,1.59,9.986*s,3.52,.985,.58,.267);
    box('metal',gold,0,1.651,10.273*s,3.07,.038,.04,.018);
    box('paint',0x8b3024,0,.95,s*10.044,3.57,.246,.412,.096);
    box('metal',iron,0,.616,s*9.97,3.13,.476,.226,.067);
    for (let u=-7; u<=7; u++) box('metal',black,u*.19,.612,10.096*s,.069,.412,.031,0,0,0,u*.02);
    for (const p of sides) {
      for (const [x,y,r] of [[1.12,1.66,.214],[1.48,1.357,.081]]) {
        cylinder('metal',gold,p*x,y,s*10.29,r,.117,half,0,r,24);
        cylinder('metal',iron,p*x,y,s*10.341,r*.87,.056,half,0,r*.87,24);
        orb(s < 0 ? 'bulb' : 'paint',s < 0 ? ivory : 0xd52a16,p*x,y,s*10.36,r*.76,r*.76,r*.34);
      }
      for (let j=0; j<3; j++) {
        box('metal',gold,p*(.52-.055*j),1.58-j*.085,10.292*s,.68-.11*j,.027,.021,0,0,0,p*.09);
      }
      if (s < 0) {
        box('metal',black,p*.87,2.262,10.018*s,.027,.816,.026,0,0,0,-p*1.36);
        box('metal',iron,p*.702,2.173,10.042*s,.019,.541,.034,0,0,0,p*1.17);
      }
    }
    cylinder('metal',gold,0,1.58,s*10.318,.242,.06,half,0,.242,32);
    cylinder('paint',teal,0,1.58,s*10.352,.207,.019,half,0,.207,32);
    for (const rot of [0,pi/4]) box('metal',gold,0,1.58,s*10.369,.221,.221,.014,0,0,0,rot);
    cylinder('metal',bronze,0,3.784,s*10.069,.245,.244,half);
    orb('bulb',ivory,0,3.784,s*10.19,.176,.176,.094);

    box('metal',iron,0,4.25,s*6.31,2.01,.18,3.3,.079);
    for (let i=0; i<17; i++) box('metal',black,0,4.345,s*6.31-1.36+i*.17,1.82,.039,.074);
    for (const p of sides) {
      box('metal',bronze,p*1.208,4.268,s*5.23,.065,.057,8.41);
    }
    for (let i=0; i<18; i++) box('metal',iron,s*1.706,.822,-4.3+i*.245,.031,.133,.119);
    for (let i=0; i<9; i++) {
      const badge = i === 4;
      box('metal',gold,s*1.816,1.485,-4.29+(i-4)*.067,.015,.036,badge ? .153 : .036,0,pi/4,0);
    }
    add('badge',white,new T.PlaneGeometry(2.17,.344),s*1.812,1.49,0,0,s*half);
  }
}

function entrance(still, sliding, stairs) {
  for (const s of sides) {
    still.cylinder('metal',gold,1.956,1.96,3+s*.717,.028,1.67);
    for (const y of [1.142,2.752]) still.cylinder('metal',bronze,1.87,y,3+s*.717,.031,.193,0,half);
    sliding.box('livery',white,1.748,2.34,3+s*.517,.086,2.46,.163);
    sliding.box('metal',gold,1.692,2.332,3+s*.503,.032,2.362,.031);
    sliding.box('metal',gold,1.802,2.332,3+s*.503,.032,2.362,.031);
  }
  sliding.box('livery',white,1.744,1.653,3,.087,1.11,1.066);
  sliding.box('wood',walnut,1.685,1.664,3,.04,.908,.839);
  sliding.box('livery',white,1.744,3.389,3,.087,.411,1.053);
  sliding.add('pane',white,new T.PlaneGeometry(.89,1.01),1.742,2.692,3,0,half);
  for (const y of [2.206,3.197]) sliding.box('metal',gold,1.74,y,3,.12,.05,.934);
  for (const x of [1.614,1.862]) {
    sliding.cylinder('metal',gold,x,2.13,2.585,.022,.464);
    for (const y of [1.917,2.349]) sliding.cylinder('metal',bronze,(x+1.738)/2,y,2.585,.027,.137,0,half);
  }
  for (let i=0; i<4; i++) {
    const x=1.89+i*.218, y=.83-i*.281;
    stairs.box('metal',iron,x,y-.04,3,.273,.08,1.252);
    stairs.box('metal',gold,x+.129,y-.014,3,.025,.027,1.244);
    for (const s of sides) stairs.box('metal',black,x-.05,y+.06,3+.6*s,.051,.406,.064,0,0,0,.66);
  }
}

function partitions({box,cylinder,orb}) {
  for (const z of [cabZ,bedZ]) {
    box('wood',walnut,0,3.461,z,3.278,.395,.169);
    box('metal',gold,0,3.274,z,1.5,.016,.185);
    for (const s of sides) {
      const x = s*1.142;
      box('wood',walnut,x,2.225,z,.864,2.21,.17);
      box('metal',gold,s*.71,2.2,z,.029,2.18,.197);
      box('wood',walnut,.718*s,3.226,z,.187,.421,.15,.027,0,0,-s*pi/4);
      for (const p of sides) {
        box('wood',ebony,x,1.666,z+p*.094,.665,.846,.048,.015);
        box('wood',cherry,x,1.666,z+p*.122,.593,.771,.035,.011);
        box('paint',green,x,2.84,z+p*.089,.649,1.23,.044,.016);
        for (const y of [2.233,3.447]) box('metal',gold,x,y,z+p*.122,.662,.023,.027);
        for (const u of sides) box('metal',gold,x+u*.321,2.84,z+p*.122,.021,1.23,.027);
        box('metal',bronze,x,2.786,z+p*.135,.15,.15,.057,0,0,0,pi/4);
        cylinder('metal',gold,x,2.784,z+p*.223,.029,.201,half);
        cylinder('metal',gold,x,2.888,z+p*.306,.024,.282);
        cylinder('bulb',ivory,x,3.039,z+p*.306,.172,.221,0,0,.095,20);
        for (const [y,r] of [[2.93,.175],[3.148,.102]]) cylinder('metal',gold,x,y,z+p*.306,r,.021);
        orb('metal',bronze,x,3.172,z+p*.306,.043);
      }
    }
  }
}

// Two opaque pocket doors. The pulls stay outside the pockets on both faces.
function createPartitionDoor(parent,materials,z,name) {
  const group = new T.Group();
  group.name=name;
  group.position.z=z;
  parent.add(group);
  for (const s of sides) {
    const leaf=new T.Group();
    group.add(leaf);
    const {box,cylinder,orb,finish}=batch(leaf,materials);
    const x=s*.36;
    box('wood',walnut,x,2.2,0,.72,2.16,.072);
    for (const face of sides) {
      box('wood',cherry,x,2.2,face*.037,.64,2.08,.012);
      box('metal',gold,s*.012,2.2,face*.045,.024,2.15,.012);
      for (const [y,h] of [[1.59,.70],[2.64,1.11]]) {
        box('metal',bronze,x,y,face*.045,.505,h,.014);
        box('paint',green,x,y,face*.054,.482,h-.025,.014);
        for (const p of sides) {
          box('metal',gold,x+p*.20,y,face*.063,.007,h-.116,.006);
          box('metal',gold,x,y+p*(h-.116)/2,face*.063,.406,.007,.006);
        }
      }
      // A brass lozenge and stepped rays echo the mouldings on the bulkhead.
      for (const p of sides) for (let i=-1;i<=1;i++) {
        box('metal',gold,x+i*.038,2.64+p*.237,face*.064,.009,i?.18:.32,.008);
      }
      box('metal',gold,x,2.64,face*.068,.172,.172,.012,0,0,0,pi/4);
      box('paint',teal,x,2.64,face*.074,.126,.126,.009,0,0,0,pi/4);
      orb('metal',gold,x,2.64,face*.081,.032);
      cylinder('metal',gold,s*.063,2.22,face*.107,.019,.40);
      for (const y of [2.04,2.40]) {
        cylinder('metal',bronze,s*.063,y,face*.076,.027,.065,half);
        orb('metal',gold,s*.063,y,face*.108,.025);
      }
    }
    finish();
  }
  let progress=0;
  return {
    group, z, open:false, gap:0,
    update(dt,reduced,passing) {
      const open=this.open || passing;
      progress=reduced ? +open : T.MathUtils.clamp(progress+(open?1:-1)*dt*2,0,1);
      this.gap=.625*T.MathUtils.smoothstep(progress,0,1);
      group.children[0].position.x=-this.gap;
      group.children[1].position.x=this.gap;
    },
  };
}

function library({box,cylinder,orb,target},rand) {
  const bindings = [0xa44937,0x2f5553,0xd3a161,0x374660,0x352e38,0x5d3525,0xa57c52,0x6c3735];
  const cz = -.415;
  box('wood',walnut,1.422,1.472,cz,.55,.68,3.214,.042);
  box('wood',ebony,1.482,2.58,cz,.074,1.844,3.222);
  for (let i=0; i<4; i++) {
    const z=cz+(i-1.5)*.786;
    box('wood',cherry,1.13,1.474,z,.073,.534,.737,.027);
    box('wood',walnut,1.084,1.474,z,.027,.44,.631,.012);
    orb('metal',gold,1.035,1.479,z,.039);
  }
  for (let i=0; i<4; i++) {
    const z=cz+(i-1.5)*1.056;
    box('wood',walnut,1.286,2.65,z,.44,1.757,.058);
    box('metal',gold,1.054,2.664,z,.018,1.702,.017);
  }
  for (let i=0; i<5; i++) {
    const y=1.821+.41*i;
    box('wood',cherry,1.285,y,cz,.516,.058,3.229);
    box('metal',gold,1.026,y,cz,.017,.017,3.228);
    if (i === 4) break;
    for (let j=-1; j<=1; j++) {
      const center=cz+j*1.056;
      let z=center-.484;
      while (z < center+.411) {
        const w=.049+.049*rand(), h=.219+.112*rand();
        const x=1.224+.052*rand(), tint=bindings[Math.floor(rand()*bindings.length)];
        box('paint',tint,x,y+.03+.5*h,z+w*.5,.243,h,w-.003);
        for (const k of [.18,.81]) box('metal',rand()>.22 ? gold : bronze,x-.124,y+.03+k*h,z+w*.5,.008,.01,.89*w);
        if (rand() < .6) box('paint',ebony,x-.123,y+.03+.59*h,z+w*.5,.006,.063,.81*w);
        z+=w;
      }
      cylinder('metal',bronze,1.071,y+.112,center,.009,1.016,half);
    }
  }
  // Turned desk feet with collars and a matching leather swivel stool.
  for (const x of [-1.474,-.802]) for (const z of [-.928,.928]) {
    cylinder('wood',walnut,x,1.523,z,.042,.737,0,0,.076);
    for (const y of [1.194,1.673,1.796]) cylinder('metal',gold,x,y,z,.083,.022);
    orb('wood',ebony,x,1.749,z,.082);
  }
  function stool(x,y,z) {
    cylinder('metal',bronze,x,1.156,z,.246,.058,0,0,.169);
    cylinder('metal',iron,x,(1.12+y)/2,z,.061,y-1.12);
    cylinder('metal',gold,x,y-.078,z,.253,.039);
    orb('cloth',teal,x,y,z,.271,.097,.271);
  }
  target('desk',()=>stool(-.292,1.553,.113));
  target('helm',()=>stool(0,1.647,-8.04));
}

function sofa({box,orb,cylinder},x,z,dir) {
  const face = x+dir*.08;
  for (const dx of sides) for (const dz of sides) {
    cylinder('wood',ebony,x+dx*.265,1.243,z+dz*1.081,.041,.24,0,0,.062);
    cylinder('metal',gold,x+dx*.265,1.163,z+dz*1.081,.05,.063);
  }
  box('wood',walnut,x,1.392,z,.773,.241,2.476,.046);
  box('metal',bronze,x,1.474,z,.79,.022,2.488);
  box('cloth',green,x-dir*.291,1.862,z,.226,1.011,2.47,.089,0,0,.094*dir);
  for (const p of sides) {
    box('cloth',teal,face,1.546,z+.539*p,.699,.196,1.072,.079);
    box('cloth',green,face,1.699,z+1.153*p,.734,.527,.184,.081);
    cylinder('metal',gold,face,1.897,z+1.153*p,.019,.751,0,half);
    box('cloth',p>0 ? 0xad633f : 0xcf9b56,face,1.869,z+p*.876,.257,.485,.45,.118,.201*p,.194*p,-.214*dir);
  }
  for (let i=-4; i<=4; i++) for (const y of [1.836,2.12]) {
    orb('metal',bronze,x-dir*(y>2 ? .204 : .177),y,z+i*.231,.012,.018,.018);
  }
}

function sleeper({box,cylinder,orb}) {
  // A single 1.6 m wide berth leaves the aisle clear while sleeping two.
  const x=-.82, bedWidth=1.6, halfBed=bedWidth/2;
  box('wood',ebony,x,1.348,7.3,bedWidth,.412,2.693,.071);
  box('wood',cherry,x,1.50,7.3,bedWidth+.034,.188,2.736,.056);
  box('metal',gold,x,1.547,7.3,bedWidth+.048,.019,2.743,.008);
  box('cloth',ivory,x,1.706,7.3,bedWidth-.02,.302,2.619,.106);
  box('wood',walnut,x,1.919,8.659,bedWidth,1.56,.128,.054);
  box('cloth',green,x,2.258,8.551,bedWidth-.14,.765,.158,.069);
  for (const p of sides) {
    const u=x+p*(halfBed-.06);
    cylinder('wood',cherry,u,1.92,8.601,.061,1.599);
    orb('metal',gold,u,2.747,8.601,.083);
    box('cloth',0xfff5df,x+.39*p,1.959,8.19,.68,.256,.487,.117,-.153,p*.064);
    for (const dy of [2.13,2.379]) for (const dx of [.16,.53]) {
      orb('metal',gold,x+p*dx,dy,8.47,.019);
    }
  }
  // A duvet falls over the side, with two bands of woven trim.
  box('cloth',0xede0c0,x,1.821,6.96,bedWidth-.02,.259,1.96,.124);
  box('cloth',ivory,x,1.957,7.772,bedWidth-.04,.099,.322,.046);
  box('cloth',teal,x,1.762,6.494,bedWidth+.02,.443,.716,.079);
  for (const p of sides) {
    for (const dz of [.243,.284]) {
      box('cloth',gold,x,1.763,6.494+p*dz,bedWidth+.028,.451,.019,.008);
    }
  }
}

function nightstands({box,cylinder,orb,target},rand) {
  function lamp(z) {
    cylinder('metal',bronze,-1.183,1.924,z,.154,.056,0,0,.087);
    cylinder('metal',gold,-1.183,2.084,z,.023,.329);
    orb('paint',teal,-1.183,2.054,z,.099,.14,.099);
    cylinder('bedside',ivory,-1.183,2.363,z,.197,.262,0,0,.107,24);
    cylinder('metal',gold,-1.183,2.239,z,.199,.019);
    orb('metal',gold,-1.183,2.509,z,.032);
  }
  for (const z of [5.302,9.27]) {
    box('wood',walnut,-1.189,1.487,z,.736,.736,.728,.035);
    box('wood',cherry,-1.16,1.86,z,.856,.071,.773,.032);
    for (const y of [1.319,1.668]) {
      box('wood',cherry,-.81,y,z,.091,.316,.68,.025);
      orb('metal',gold,-.734,y,z,.038);
    }
    target('lamp',()=>lamp(z));
    for (let i=0; i<3; i++) {
      box('paint',i%2 ? green : ebony,-.892,1.917+.042*i,z+.14,.187,.041,.258,0,0,.19*rand());
    }
  }
}

// Mount the radio below the brass wall sconce. Leave the gangway clear.
function loungeRadio(parent,materials) {
  const radio=new T.Group();
  radio.name='观景厅 · 旅途唱片';
  radio.position.set(-1.126,2.31,-5.724);
  radio.rotation.y=.24;
  parent.add(radio);
  const {box,add,cylinder,finish}=batch(radio,materials);
  box('wood',cherry,0,-.295,0,.816,.063,.45,.026);
  box('metal',gold,0,-.29,.224,.772,.012,.006);
  for(const side of sides) {
    box('metal',bronze,.254*side,-.387,-.025,.034,.034,.358,0,-.48);
    cylinder('metal',gold,side*.25,-.242,0,.041,.049);
  }
  box('wood',walnut,0,0,0,.72,.45,.297,.055);
  box('metal',gold,0,0,.129,.696,.426,.057,.028);
  box('paint',green,0,0,.145,.674,.407,.043,.026);
  for(const s of sides) {
    const x=.21*s;
    cylinder('metal',bronze,x,0,.168,.118,.012,half,0,.118,40);
    cylinder('cloth',black,x,0,.176,.11,.008,half,0,.11,40);
    add('metal',gold,new T.TorusGeometry(.111,.005,6,40),x,0,.183);
    for(let i=-4;i<=4;i++) {
      const dx=i*.021;
      box('metal',bronze,x+dx,0,.182,.005,2*Math.sqrt(.109**2-dx**2),.006);
    }
    for(const y of [-.171,.171]) box('metal',gold,x,y,.167,.182,.005,.004);
    cylinder('metal',gold,s*.049,-.123,.181,.036,.037,half,0,.036,24);
    cylinder('paint',ebony,s*.049,-.123,.201,.029,.009,half,0,.029,24);
    box('metal',ivory,s*.049,-.104,.207,.004,.017,.002);
  }
  cylinder('metal',gold,0,.052,.166,.079,.022,half,0,.079,36);
  cylinder('paint',black,0,.052,.18,.071,.008,half,0,.071,36);
  for(let i=-5;i<=5;i++) {
    const a=i*.24;
    box('metal',ivory,.057*Math.sin(a),.052+.057*Math.cos(a),.186,.003,i%2?.009:.015,.003,0,0,-a);
  }
  finish();
  const needle=new T.Mesh(new T.BoxGeometry(.005,.052,.004),
    new T.MeshBasicMaterial({color:0xffbc69}));
  needle.geometry.translate(0,.026,0);
  needle.position.set(0,.05,.19);
  const lamp=new T.Mesh(new T.SphereGeometry(.014,12,8),
    new T.MeshStandardMaterial({color:0xc8934d,emissive:0xff9b26}));
  lamp.position.set(0,-.048,.18);
  radio.add(needle,lamp);
  return {group:radio,update(level){
    needle.rotation.z=1.12-2.24*level;
    lamp.material.emissiveIntensity=level>0?1.5+level*3:.07;
  }};
}

function controls({box,cylinder,add,orb},group,materials) {
  const levers=[], needles=[];
  box('wood',walnut,0,1.592,-9.321,3.085,.93,.805,.079);
  box('wood',cherry,0,2.036,-9.288,3.17,.157,1.207,.053);
  for(const z of [-8.75,-8.781,-9.077]) box('metal',gold,0,2.115,z,2.38,.003,.006);
  box('metal',gold,0,2.034,-8.679,3.048,.021,.033);
  box('paint',green,0,2.145,-9.449,2.822,.512,.519,.086);
  box('metal',bronze,0,2.356,-9.168,2.639,.019,.045);
  for (const p of sides) {
    cylinder('metal',gold,p*1.383,2.236,-9.059,.022,.698,half);
    for (const z of [-9.333,-8.788]) cylinder('metal',gold,p*1.383,2.17,z,.022,.144);
    for (let i=0; i<4; i++) {
      const x=p*(.314+i*.109);
      cylinder('metal',bronze,x,2.135,-8.878,.036,.03);
      cylinder('metal',iron,x,2.182,-8.877,.011,.089,p*.29);
      orb('paint',i%2 ? 0xbc4737 : ivory,x,2.221,-8.877+p*.013,.022);
    }
    for (let i=0; i<3; i++) {
      const x=p*(1.053+i*.091);
      cylinder('metal',bronze,x,2.246,-9.158,.031,.079,half);
      orb(i === 0 ? 'bulb' : 'paint',i%2 ? 0xdc3925 : 0x68ba87,x,2.246,-9.109,.023);
    }
    box('metal',iron,p*.932,2.131,-8.913,.286,.05,.413,.021);
    for (let i=0; i<6; i++) box('metal',gold,p*1.032,2.16,-9.066+.056*i,.052,.012,.012);
    box('metal',black,p*.932,2.155,-8.917,.042,.027,.324);
    const lever=new T.Group();
    lever.position.set(p*.932,2.155,-8.917);
    const handle=batch(lever,materials);
    handle.cylinder('metal',gold,0,.157,0,.019,.314);
    handle.cylinder('metal',bronze,0,.267,0,.035,.03);
    handle.orb('wood',p<0 ? cherry : ebony,0,.314,0,.099,.062,.063);
    handle.finish();
    group.add(lever);
    levers.push(lever);
  }
  const gauges = [[-.724,.104],[-.408,.141],[0,.191],[.408,.141],[.724,.104]];
  for (const [index,[x,r]] of gauges.entries()) {
    cylinder('metal',bronze,x,2.243,-9.156,r+.029,.117,half,0,r+.029,36);
    cylinder('metal',gold,x,2.243,-9.094,r+.011,.028,half,0,r+.011,36);
    add('metal',gold,new T.TorusGeometry(r+.006,.007,6,40),x,2.243,-9.077);
    for(const side of sides) {
      const u=x+side*(r+.019);
      cylinder('metal',gold,u,2.243,-9.093,.006,.012,half);
      box('metal',iron,u,2.243,-9.086,.009,.0016,.001,0,0,0,.64*side);
    }
    const dial = new T.CircleGeometry(r,40);
    const uv = dial.attributes.uv;
    for (let j=0; j<uv.count; j++) uv.setX(j,(index+uv.getX(j))/gauges.length);
    add('dial',white,dial,x,2.243,-9.077);
    const needle = new T.Group();
    needle.position.set(x,2.243,-9.071);
    const hand = batch(needle,materials);
    hand.box('paint',0xff763e,0,.35*r,0,.007,1.02*r,.005);
    hand.finish();
    group.add(needle);
    needles.push(needle);
    orb('metal',gold,x,2.243,-9.065,.018);
  }
  return {levers,update(t,dt) {
    const values=[t.brake,t.power,Math.abs(t.speed)*3.6/320,.5+t.climb/100,t.altitude/600];
    for(const [i,hand] of needles.entries()) {
      hand.rotation.z=(.5-T.MathUtils.clamp(values[i],0,1))*1.5*pi;
    }
    const [master,helm]=levers;
    let thrust=t.handle;
    if(!thrust) {
      const dir=Math.sign(t.target)||Math.sign(t.speed)||1;
      thrust=(t.power-t.brake)*dir;
    }
    master.rotation.x=T.MathUtils.damp(master.rotation.x,-.44*thrust,12,dt);
    helm.rotation.x=T.MathUtils.damp(helm.rotation.x,-.42*(t.lift || t.climb/47),12,dt);
    helm.rotation.z=T.MathUtils.damp(helm.rotation.z,.23*t.steer,12,dt);
  }};
}

function nameplate(ctx) {
  ctx.fillStyle = '#0d3433';
  ctx.fillRect(0,0,1024,160);
  ctx.strokeStyle = ctx.fillStyle = '#f7cf85';
  ctx.lineWidth = 4;
  for (const d of [6,16]) ctx.strokeRect(d,d,1024-2*d,160-2*d);
  ctx.font = 'bold 60px serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦   无  尽  旅  途     ·     0 2   ✦',512,101);
}

// Once on foot at a distance, preserve the silhouette, window bays and
// pinstripes without submitting individual books, fittings and upholstery.
function distantCoach(materials) {
  const shell = new T.Group();
  const proxy = batch(shell,materials);
  const {box} = proxy;
  box('paint',black,0,.685,0,3.18,.596,19.2);
  box('livery',white,0,1.457,0,3.6,1.03,20.33);
  box('paint',0x362b22,0,2.766,0,3.38,1.66,19.69);
  box('paint',ivory,0,3.573,0,3.6,.201,19.99);
  box('livery',white,0,3.945,0,3.66,.571,20.02,.256);
  for (const s of sides) {
    box('paint',black,0,.41,s*7.315,2.72,.27,3.516);
    box('paint',iron,0,4.254,s*6.312,2.01,.202,3.31);
    box('paint',0x8b3024,0,.95,s*10.044,3.57,.246,.412);
    for (const x of [-1.72,-1.13,1.13,1.72]) {
      box('paint',ivory,x,2.77,s*9.92,.105,1.318,.15);
    }
    for (const y of [1.22,1.82,1.94,3.52]) {
      box('paint',gold,s*1.8,y,0,.026,.058,19.84);
    }
    const bays = s < 0 ? [-6.07,-2.55,1.85,4.04,6.48] : [-6.07,-2.55,2.29,3.71,6.48];
    for (const z of bays) {
      box('paint',teal,s*1.714,2.76,z,.135,1.6,.583);
      box('paint',ivory,s*1.788,2.76,z,.046,1.6,.183);
    }
    for (const p of sides) box('bulb',ivory,p*1.12,1.66,s*10.24,.348,.348,.185);
    box('paint',bronze,0,1.58,s*10.23,.48,.48,.19);
  }
  proxy.finish();
  shell.visible = false;
  return shell;
}

export function createCoach(daylight) {
  let seed=43254;
  const rand=() => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const group = new T.Group();
  group.name = '无尽旅途 · 02';
  const materials = makeMaterials(rand,daylight);
  materials.badge = new T.MeshStandardMaterial({map:pattern(1024,160,nameplate)});
  const interior = new T.Group(), distant = distantCoach(materials);
  group.add(interior,distant);
  const door = new T.Group(), steps = new T.Group();
  interior.add(door,steps);
  const still = batch(interior,materials), sliding = batch(door,materials), stairs = batch(steps,materials);
  const ties = new T.Group(), tieParts = batch(ties,materials);
  const rearTies = new T.Group(), rearTieParts = batch(rearTies,materials);
  rearTies.rotation.y=-half;
  rearTies.position.z=rearCurtainOffset;
  ties.add(rearTies);
  const curtains = new T.Mesh(body(still,tieParts,rearTieParts),materials.cloth);
  tieParts.finish();
  rearTieParts.finish();
  curtains.name = 'Coach / curtains';
  curtains.castShadow = curtains.receiveShadow = true;
  interior.add(curtains,ties);
  outside(still);
  const engines = flightEngine(group,materials,batch,still);
  entrance(still,sliding,stairs);
  partitions(still);
  const cabDoor=createPartitionDoor(interior,materials,cabZ,'驾驶舱隔门');
  const bedDoor=createPartitionDoor(interior,materials,bedZ,'卧室隔门');
  library(still,rand);
  still.target('port',()=>sofa(still,-1.121,-4.244,1));
  still.target('starboard',()=>sofa(still,1.121,-4.244,-1));
  still.target('sofa',()=>sofa(still,1.128,7.019,-1));
  const radio = loungeRadio(interior,materials);
  materials.bedside=materials.bulb.clone();
  still.target('bed',()=>sleeper(still));
  nightstands(still,rand);
  const instruments = controls(still,interior,materials);
  still.finish();
  sliding.finish();
  stairs.finish();

  const obstacles=cabinObstacles;

  let lamp=true,glow=1;
  let open = 0, previous, curtainsClosed = false, draw = 0;
  function toggleCurtains(value) {
    curtainsClosed = value === undefined ? !curtainsClosed : Boolean(value);
    return curtainsClosed;
  }
  function update(time,train,doorOpen,night,distance=0,airborne=false,reduced=false) {
    distant.visible = distance > (distant.visible ? 64 : 70);
    interior.visible = !distant.visible;
    const dt = previous === undefined ? 0 : T.MathUtils.clamp(time-previous,0,.12);
    previous = time;
    engines(time,dt,train.speed,airborne,distance,night);
    draw = reduced ? +curtainsClosed : T.MathUtils.clamp(draw+(curtainsClosed ? 1 : -1)*dt*1.25,0,1);
    curtains.morphTargetInfluences[0] = T.MathUtils.smoothstep(draw,0,1);
    ties.visible = draw < .08;
    open = reduced ? +doorOpen : T.MathUtils.clamp(open+(doorOpen ? 1 : -1)*dt*1.74,0,1);
    door.position.x = .129*T.MathUtils.smoothstep(open,0,.21);
    door.position.z = 1.29*T.MathUtils.smoothstep(open,.14,1);
    steps.visible = open > 0;
    steps.position.x = -.99*(1-T.MathUtils.smoothstep(open,0,.72));
    instruments.update(train,dt);
    materials.bulb.emissiveIntensity = 1.16 + 1.92*night;
    glow=reduced?+lamp:T.MathUtils.damp(glow,+lamp,9,dt);
    materials.bedside.emissiveIntensity=glow*materials.bulb.emissiveIntensity;
    materials.dial.emissiveIntensity = .21+.6*night;
  }
  // Upload the cabin atlases while the terrain workers are busy, even if
  // the first camera only sees the distant shell. Compiling the materials
  // alone doesn't allocate the canvas textures or their mip chains.
  function prepare(renderer) {
    for(const {map} of Object.values(materials)) if(map?.isCanvasTexture) renderer.initTexture(map);
    renderer.initTexture(materials.metal.roughnessMap);
  }
  return {group,interior,door,radio,cabDoor,bedDoor,
    get entranceOpen(){return open>.9;},
    set paint(color){materials.livery.color.setHex(color);},
    get paint(){return materials.livery.color.getHex();},
    set lamp(v){lamp=v;},get lamp(){return lamp;},get glow(){return glow;},
    levers:instruments.levers,update,obstacles,prepare,curtains,toggleCurtains,
    get curtainsClosed(){return curtainsClosed;},
    get curtainShade(){return curtains.morphTargetInfluences[0];},
  };
}
