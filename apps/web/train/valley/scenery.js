import * as T from 'three';
import {farms} from '../heritage/farms.js';
import {ground} from '../land.js';
import {crops} from './wheat.js';
import {countryInstances} from '../country/instances.js';
import {settlements,fields as plots,mills} from '../country/plan.js';
import {dressTerraces} from '../country/terrace-details.js';
import {buildings,fields,ferry,stalls,town,village,pasture,penPoint} from './plan.js';

const oak=0x69452f, pine=0xae7d4f, brass=0xdaaa54, teal=0x22736c;
const sides=[-1,1];
const colors=[0xf1bd53,0x96a942,0xe49a39,0xc6b04e];

// Reuse the kingdom's grain, canvas, joinery and rotating sail shaders.
// Each cluster owns only its instance buffers, never the shared kit.
function batch(shapes,materials,build) {
  const rows=new Map(), stamp=new T.Object3D(), group=new T.Group();
  function part(key,color,x,y,z,w,h,d,yaw=0,tilt=0,lean=0) {
    stamp.position.set(x,y,z);
    stamp.rotation.set(tilt,yaw,lean,'YXZ');
    stamp.scale.set(w,h,d);
    stamp.updateMatrix();
    if(!rows.has(key)) rows.set(key,[]);
    rows.get(key).push([stamp.matrix.clone(),new T.Color(color)]);
  }
  build(part);
  for(const [key,list] of rows) {
    const mesh=new T.InstancedMesh(shapes[key],materials[key]??materials.rib,list.length);
    mesh.name=key;
    list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  return group;
}

function paddock(part) {
  const yaw=pasture.angle;
  function place(key,color,u,v,h,w,y,d,angle=0,lean=0) {
    const {x,z}=penPoint(u,v);
    part(key,color,x,ground(x,z)+h,z,w,y,d,yaw+angle,0,lean);
  }
  function rail(u,v,angle,d) {
    for(const h of [.42,.86])place('rib',pine,u,v,h,d+.08,.128,.085,angle);
  }
  function post(u,v,gate=false) {
    const h=gate?1.56:1.17;
    place('rib',oak,u,v,h*.45,.164,h*1.1,.164);
    place('rib',pine,u,v,h,.215,.078,.215);
    if(gate) {
      place('gold',brass,u,v,h+.055,.18,.056,.18);
      place('rib',teal,u,v,h+.194,.19,.24,.19);
      place('gold',brass,u,v,h+.327,.235,.055,.235);
    }
  }
  for(const s of sides) {
    for(let i=-3;i<=3;i++) {
      post(i*3,s*11);
      if(i<3)rail(i*3+1.5,s*11,0,3);
    }
    for(let i=0;i<3;i++) {
      const z=s*(1.55+i*3.15);
      for(const u of [-9,9]) {
        post(u,z,u>0 && i===0);
        rail(u,z+s*1.575,Math.PI/2,3.15);
      }
    }
  }
  rail(-9,0,Math.PI/2,3.1);
  // Long timber manger with brass bands, cross braces and cut hay.
  for(const s of sides) {
    place('board',pine,-7.85+s*.4,0,.59,.09,.41,3.6,0,-s*.24);
    place('board',oak,-7.85,s*1.77,.61,.91,.49,.1);
    for(const z of [-1.36,1.36])place('rib',oak,-7.85+s*.14,z,.37,.14,.99,.15,0,-s*.65);
    place('gold',brass,-7.85+s*.465,0,.816,.086,.046,3.66);
  }
  for(let i=0;i<8;i++)place('produce',0xd9ae55,-7.85,-1.44+.411*i,.667,.418,.235,.31);
}

function harvest(part) {
  const mill=buildings.find(p=>p.model==='windmill');
  const frame=(x,z,a)=>(key,color,u,y,v,w,h,d,yaw=0,tilt=0,lean=0)=>
    part(key,color,x+u*Math.cos(a)+v*Math.sin(a),mill.y+y,z-u*Math.sin(a)+v*Math.cos(a),
      w,h,d,a+yaw,tilt,lean);
  farms({fields:[],lots:[],lanes:[],mills:[{...mill,a:-2.18}]},part,()=>{},frame,false);
  for(const p of fields) {
    if(p===pasture){paddock(part);continue;}
    part('grain',colors[p.crop],p.x,p.y+.05,p.z,p.rx*2,.74,p.rz*2,p.angle);
    const a=p.angle, s=Math.sign(p.z-village.z);
    for(let i=-2;i<=2;i++) {
      const x=p.x+4.6*i*Math.cos(a)+s*p.rz*Math.sin(a);
      const z=p.z-4.6*i*Math.sin(a)+s*p.rz*Math.cos(a);
      part('rib',oak,x,p.y+.48,z,.15,1.15,.16,a);
      if(i<2) part('rib',pine,x+2.3*Math.cos(a),p.y+.79,z-2.3*Math.sin(a),4.65,.16,.11,a);
    }
  }
}

function market(part) {
  for(const [i,{x,z}] of stalls.entries()) {
    const y=ground(x,z),s=Math.sign(town.z-z);
    for(const u of sides) for(const v of sides) {
      part('rib',oak,x+1.73*u,y+1.25,z+.92*v,.12,2.68,.12);
      part('gold',brass,x+1.73*u,y+2.62,z+.92*v,.12,.18,.12);
    }
    part('awning',[teal,0xa34232,0x384f79,0xce8136][i],x,y+2.58,z,4.25,.94,2.77);
    part('board',oak,x,y+.46,z+.59*s,3.62,.92,.69);
    part('board',pine,x,y+.94,z+.59*s,3.78,.11,.82);
    for(const u of [-1,0,1]) {
      part('board',0xd4955d,x+u,y+1.07,z+.59*s,.94,.17,.61);
      for(let j=0;j<8;j++) part('produce',[0x9db637,0xe4a535,0xce4534][(u+1+i)%3],
        x+u+(j%4-1.5)*.21,y+1.19,z+.59*s+(j%2-.5)*.25,.121,.132,.12);
    }
    for(const u of sides) part('cask',pine,x+u*1.18,y+.51,z-.48*s,.38,1,.38);
  }
}

function countryDetails(site,part){
  const {id,y,type}=site;
  const frame=(x,z,a,base=y)=>(key,color,u,h,v,w,d,l,yaw=0,tilt=0,lean=0)=>
    part(key,color,x+u*Math.cos(a)+v*Math.sin(a),base+h,z-u*Math.sin(a)+v*Math.cos(a),
      w,d,l,a+yaw,tilt,lean);
  const at=frame(site.x,site.z,site.stop.yaw);
  if(site.terrace)dressTerraces(site,part,at);
  if(type==='city'||type==='town'){
    at('court',0xe1cfb2,0,.033,0,20,.09,20);
    for(const line of site.walks){
      if(site.terrace&&line!==site.walks[0])continue;
      const [x,z]=line[0],[u,v]=line.at(-1);
      part('street',0xdecbb0,(x+u)/2,y+.018,(z+v)/2,Math.hypot(x-u,z-v),.064,4.6,site.stop.yaw);
    }
    for(const s of sides)for(const t of sides){
      at('cask',oak,s*9.3,.56,t*5.3,.43,1.12,.43);
      at('cask',pine,s*9.4,.41,t*6.1,.31,.82,.31);
    }
    return;
  }
  for(const f of plots)if(f.owner===id){
    const s=f.angle===0&&!site.terrace?1:-1,post=frame(f.x,f.z,f.angle,f.y);
    const n=Math.ceil((2*f.rx-2)/3),step=(2*f.rx-2)/n;
    for(let j=0;j<=n;j++){
      const u=-f.rx+1+j*step,v=s*(f.rz-.6);
      post('rib',oak,u,.47,v,.13,1,.13);
      if(j<n)post('rib',pine,u+step/2,.74,v,step+.04,.108,.095);
    }
  }
  const mill=mills.find(m=>m.owner===id);
  if(mill)farms({fields:[],lots:[],lanes:[],mills:[{x:mill.x,z:mill.z,a:mill.angle-.85}]},
    part,()=>{},frame,false);
}

function skiff(part) {
  // Clinker-built sides taper at both landings. The ends meet the piers flush.
  for(let i=0;i<10;i++) {
    const length=9-i*.21, width=3.66-i*.17;
    part('board',i===1?teal:i%2?oak:0x865538,0,-.12-i*.218,0,length,.25,width);
    for(const s of sides)
      part('board',oak,s*(length*.5-.12),-.12-i*.218,0,.29,.27,width+.04);
  }
  for(let i=-9;i<=9;i++) part('board',i%2?pine:0xb18860,i*.466,0,0,.455,.09,3.54);
  for(const s of sides) {
    for(const x of [-3.9,-2.1,0,2.1,3.9]) {
      const h=Math.abs(x)===2.1?2.74:.97;
      part('rib',oak,x,h/2,1.58*s,.16,h,.16);
      part('gold',brass,x,h,1.58*s,.12,.16,.12);
    }
    part('rib',teal,0,.49,1.58*s,7.86,.35,.1);
    part('rib',pine,0,.91,1.58*s,8.06,.13,.21);
    part('rib',brass,0,-.19,1.83*s,8.85,.09,.08);
    part('rib',oak,2.1*s,2.66,0,.16,.16,3.55);
  }
  part('awning',teal,0,2.68,0,5.18,1.14,3.98);
  part('rib',brass,0,3.79,0,5.36,.11,.14);
}

export function createValley(scene,shapes,materials) {
  const root=new T.Group();
  const country=countryInstances(root,2);
  country.install('grain',[{geometry:shapes.grain,material:materials.grain}]);
  const details=new Map();
  const localShapes={...shapes,watercourse:shapes.board,pane:shapes.board};
  // Drainage water catches the same glints as the fountains, with less
  // emission in the shaded soil. Leave the shared city material untouched.
  const watercourse=materials.fountain.clone();
  watercourse.onBeforeCompile=materials.fountain.onBeforeCompile;
  watercourse.emissive.multiplyScalar(.14);
  const localMaterials={...materials,watercourse,pane:materials.lancet,lantern:materials.lancet};
  const fine=new Set(['flowerBox','produce','fruit','jet','gold','cask']);
  // Match the capital's window boxes. Tiny petals and glowing glass need
  // neither a second pass in the lake nor silhouettes in the shadow map.
  const mainOnly=new Set(['flowerBox','lantern','pane']);
  const boat=batch(shapes,materials,skiff);
  const clusters=[[batch(shapes,materials,harvest),village,770],
    [batch(shapes,materials,market),town,310],[boat,boat.position,420]];
  let grain;
  for(const [group] of clusters) root.add(group);
  scene.add(root);
  return {
    update(p,ox,oz,low,boatX,time=0) {
      root.position.set(-ox,0,-oz);
      country.update(p,low);
      for(const s of settlements){
        const d=Math.hypot(s.x-p.x,s.z-p.z,s.y-p.y);
        const limit=(s.type==='village'?635:255)*(low?.74:1);
        let group=details.get(s);
        if(!group&&d<limit){
          group=batch(localShapes,localMaterials,part=>countryDetails(s,part));
          if(s.terrace)for(const mesh of group.children)if(mainOnly.has(mesh.name))mesh.layers.set(1);
          details.set(s,group);
          root.add(group);
        }
        if(!group)continue;
        if(d>limit+150){
          for(const mesh of group.children)mesh.dispose();
          group.removeFromParent();
          details.delete(s);
        }else{
          group.visible=d<limit;
          for(const mesh of group.children){
            if(s.terrace&&fine.has(mesh.name))mesh.visible=d<(low?130:205);
            mesh.castShadow=!low&&d<148&&!(s.terrace&&mainOnly.has(mesh.name));
          }
        }
      }
      boat.position.set(boatX,ferry.y,ferry.z);
      for(const [group,center,radius] of clusters) {
        const d=Math.hypot(p.x-center.x,p.z-center.z,p.y-center.y);
        group.visible=d<radius*(low?.74:1);
        if(center===village) {
          if(!grain && d<118)grain=crops(group,colors);
          grain?.update(p,low,time);
        }
        if(group.visible) for(const mesh of group.children)
          mesh.castShadow=!low && d<150 && !mesh.name.startsWith('wheat-');
      }
    },
    dispose() {
      country.release();
      watercourse.dispose();
      details.clear();
      grain?.dispose();
      root.removeFromParent();
      root.traverse(mesh=>mesh.isInstancedMesh && mesh.dispose());
    },
  };
}
