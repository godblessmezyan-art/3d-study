import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bowPose,nockPoint,rigBow} from './bow.js';
import {riflePose} from './rifle.js';

const smooth=x=>T.MathUtils.smoothstep(x,0,1);
const lengths={sword:1.18,great:1.60,spear:1.69,dual:.74,staff:1.08,bow:.04,shield:.28};
const scales={sword:.77,great:.6,spear:.68,dual:.81,staff:.58,bow:.56,shield:.59};

// Keep hands on the main camera layer, in a small near-depth interval.
// This retains self-occlusion without a second scene render or shadow pass.
export function foreground(material){
  material.fog=false;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z = mix(-gl_Position.w, gl_Position.z, .025);');
  };
  return material;
}

// Bake the knuckles, glove and striped bracer once, one draw per moving part.
export function gauntlet(sleeve){
  const parts=[];
  function part(g,color,x,y,z,tilt=0){
    g.rotateZ(tilt).translate(x,y,z);
    const rgb=new T.Color(color),tint=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<tint.length;i+=3)rgb.toArray(tint,i);
    g.setAttribute('color',new T.BufferAttribute(tint,3));
    parts.push(g);
  }
  if(sleeve){
    const band=(color,y,r,h)=>part(new T.CylinderGeometry(r,r*1.06,h,16),color,0,y,0);
    band(0x1b4949,-.205,.077,.32);
    band(0x7c4433,-.105,.078,.145);
    for(const y of [-.046,-.154,-.184])band(0xedbb68,y,.082,.013);
    band(0x331f25,-.021,.061,.055);
  } else {
    part(new T.SphereGeometry(1,16,10).scale(.066,.082,.068),0x482939,.015,0,.014);
    for(let i=0;i<4;i++){
      const y=.049-i*.033;
      part(new T.CapsuleGeometry(.019,.053,4,8),i%2?0x713b30:0x824832,-.006,y,-.036,1.49);
      part(new T.SphereGeometry(.021,8,6),0x37212a,.043,y,-.029);
    }
    part(new T.CapsuleGeometry(.026,.058,4,8),0x975436,-.034,.029,.026,-.76);
    part(new T.SphereGeometry(.024,6,4),0xffc268,.012,.009,.08);
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  return geometry;
}

export function createFirstPerson(scene,asset,ribbon) {
  const root=new T.Group(),materials=new Map(),parts=[gauntlet(false),gauntlet(true)];
  const cloth=foreground(new T.MeshStandardMaterial({vertexColors:true,roughness:.68,emissive:0x190f10}));
  const gem=new T.OctahedronGeometry(1,1);
  const glow=foreground(new T.MeshBasicMaterial({color:0x8bffff}));
  const axis=new T.Vector3(0,1,0),offset=new T.Vector3(),elbow=new T.Vector3();
  const arms=[-1,1].map(side=>{
    const grip=new T.Group(),hand=new T.Mesh(parts[0],cloth),sleeve=new T.Mesh(parts[1],cloth);
    const holder=new T.Group(),charge=new T.Mesh(gem,glow),trail=ribbon(root,true);
    root.add(grip,sleeve);
    grip.add(holder,hand,charge);
    hand.scale.x=side;
    for(const m of [hand,sleeve,charge,trail.mesh])m.layers.set(1);
    foreground(trail.mesh.material);
    return {grip,holder,sleeve,charge,trail,side,models:new Map()};
  });
  scene.add(root);
  root.visible=false;
  let equipped,step=0,lastSwing,leadHand=1,bowRig,sprint=0,air=0;
  function equip(key){
    equipped=key;
    for(const {models,holder,side} of arms){
      holder.clear();
      if(key!=='dual'&&side!==(key==='shield'?-1:1))continue;
      if(!models.has(key)){
        const model=asset().getObjectByName('GEO-'+key).clone();
        model.traverse(m=>{
          if(!m.isMesh)return;
          m.layers.set(1);
          m.castShadow=m.receiveShadow=false;
          if(!materials.has(m.material)){
            const mat=foreground(m.material.clone());
            mat.emissive?.add(new T.Color(.046,.029,.018));
            materials.set(m.material,mat);
          }
          m.material=materials.get(m.material);
        });
        if(key==='bow')bowRig=rigBow(model,foreground);
        models.set(key,model);
      }
      holder.add(models.get(key));
    }
  }
  function pose(camera,f,now,dt,b,reduced,visible){
    root.visible=!!(visible&&f?.weapon&&asset());
    if(!root.visible){
      for(const arm of arms)arm.trail.paint(arm.holder,0,0);
      return;
    }
    root.position.copy(camera.position);
    root.quaternion.copy(camera.quaternion);
    const key=f.weapon,a=f.action,kind=a?.kind;
    if(equipped!==key)equip(key);
    const t=a?T.MathUtils.clamp((now-a.start)/(a.end-a.start),0,1):0;
    const tech=kind==='tech',cast=kind==='cast',heavy=kind==='heavy'||cast||tech;
    const archery=key==='bow'&&bowPose(f,now);
    if(key==='bow')bowRig.pose(archery);
    const strike=(key!=='bow'||cast)&&(heavy||kind==='attack');
    const impact=strike?(a.windup||220)/(a.end-a.start):.4;
    const load=strike?smooth(t/(impact*.56)):0;
    const reach=strike?smooth((t/impact-.56)/.44):0;
    const finish=strike?smooth((t-impact)/((1-impact)*.37)):0;
    const recover=strike?smooth(((t-impact)/(1-impact)-.37)/.63):0;
    const wind=load-reach,hit=reach-finish,follow=finish-recover;
    const guard=kind==='block'?smooth(t*8)*smooth((1-t)*8):0;
    const drop=kind==='draw'?1-smooth(t):kind==='sheathe'?smooth(t):kind==='dodge'?.46*Math.sin(t*Math.PI):0;
    const recoil=kind==='hit'?.07*Math.sin(t*Math.PI):0;
    const portrait=Math.min(1,camera.aspect/1.16);
    const width=.335*portrait,scale=(scales[key]??.76)*(.69+.31*portrait);
    const predicted=b.shotAt!=null&&(!a||kind==='attack')?performance.now()-b.shotAt:undefined;
    const gun=key==='rifle'&&riflePose(arms[1].holder.children[0],a,now,reduced,predicted);
    const shield=key==='shield',bow=key==='bow',staff=key==='staff',dual=key==='dual';
    const thrust=key==='spear'||tech&&key==='sword';
    const slash=!thrust&&!shield&&!staff&&!bow&&!gun;
    const chop=heavy&&!(tech&&key==='great');
    step+=dt*(b.running?11:7);
    sprint=T.MathUtils.damp(sprint,b.running&&!b.aiming&&!a&&!reduced?1:0,12,dt);
    air=T.MathUtils.damp(air,b.grounded||reduced?0:T.MathUtils.clamp(b.verticalVelocity/5,-1,1),16,dt);
    const sway=reduced?0:(b.walking?.015*Math.sin(step):.003*Math.sin(now*.0025))*(b.aiming?.12:1);
    const lead=shield?0:1;
    if(dual&&kind==='attack'&&a.serial!==lastSwing){
      lastSwing=a.serial;
      leadHand=1-leadHand;
    }
    function place(i){
      const {grip,sleeve,holder,side,trail,charge}=arms[i];
      const main=i===lead||dual;
      const offhand=dual&&kind==='attack'&&i!==leadHand;
      const support=!main&&(key==='great'||key==='spear'||gun);
      grip.visible=sleeve.visible=main||support||bow||cast;
      if(!grip.visible){trail.paint(holder,0,0);return;}
      let x=width,y=-.245,z=-.54,rx=-.69,ry=.31,rz=-.38;
      if(gun&&main){
        const ads=b.scopeBlend||0;
        x=width*(.78-.78*ads);
        y=-.25-.018*ads-.085*gun.tilt;
        z=-.48-.09*ads+.054*gun.kick;
        rx=.045*(1-ads)+gun.kick*.076-.11*gun.tilt;
        ry=.16*(1-ads)+.28*gun.tilt;
        rz=-.06*(1-ads)+.72*gun.tilt;
      }else if(gun){
        const anchor=arms[1].grip;
        offset.set(-.032,.039-(gun.reload*.30),-.37+.19*gun.tilt).multiplyScalar(scale);
        grip.position.copy(anchor.position).add(offset.applyQuaternion(anchor.quaternion));
        grip.quaternion.copy(anchor.quaternion);
      }else if(archery&&main){
        const {raise,hand,kick}=archery;
        x=width*(.79-.54*raise);
        y+=.086*raise+.027*kick;
        z-=.18*raise+.055*hand-.046*kick;
        rx=-.38+.64*raise;
        ry=1.23-.16*raise;
        rz=-.18+.26*raise+.11*kick;
      }else if(archery){
        const anchor=arms[lead].grip;
        nockPoint(offset,archery.hand).multiplyScalar(scale).applyQuaternion(anchor.quaternion);
        grip.position.copy(anchor.position).add(offset);
        grip.position.x-=.045+.13*archery.kick;
        grip.position.y-=.043+.12*archery.kick;
        grip.position.z+=.045*archery.kick;
        grip.position.lerp(offset.set(-width*.5,-.245+sway,-.54),1-smooth(archery.raise*2+archery.kick));
        grip.rotation.set(-.27,-.49,.34,'YXZ');
      }else if(!main){
        if(support){
          const anchor=arms[lead].grip;
          grip.position.copy(anchor.position).addScaledVector(offset.copy(axis).applyQuaternion(anchor.quaternion),-.128);
          grip.quaternion.copy(anchor.quaternion);
        } else {
          x*=.50;y+=.12*(wind+hit);z+=.19*wind;
        }
      } else if(offhand){
        x*=1+.18*hit;
        y-=.06*(wind+hit);
        rx+=.21*hit;
      } else if(shield){
        ry=Math.PI-.3;rx=.1;rz=.1;
        x=width*(1.15-.54*hit);y+=.08*wind+.12*hit;z+=(heavy?.15:.09)*wind-(heavy?.39:.27)*hit-.12*follow;
      } else if(bow){
        rx=-.38;ry=1.23;rz=-.18;
        x*=.79;
      } else if(staff){
        rx=-.64+(heavy?.68:.25)*wind-.69*hit-.98*follow;
        rz=-.33-.23*wind+.3*hit;
        x*=1-.68*hit-.48*follow;y+=.14*wind+.08*hit;z-=.21*hit;
      } else if(thrust){
        rx=-1.24-.26*(wind+hit);rz=-.06;ry=.27+.01*wind-.18*hit;
        x*=.91-.58*hit;y+=.095*wind+.15*hit;z+=.16*wind-(heavy?.51:.34)*hit-.12*follow;
      } else if(chop){
        x*=1-.33*wind-.72*hit-1.25*follow;
        y+=.41*wind+.195*hit-.12*follow;
        z+=.08*wind-.23*hit;
        rx+=1.14*wind-.61*hit-1.29*follow;
        rz+=.14*wind+.58*hit+.91*follow;
        if(dual){
          x-=width*.46*hit;
          y+=side*.084*(hit+follow);
          rz+=.55*hit;
        }
      } else {
        x*=1+.35*wind-.85*hit-1.8*follow;
        y+=.105*wind+.165*hit-.026*follow;z+=.07*wind-.33*hit;
        rx+=.35*wind-.68*hit-.86*follow;
        rz+=-.78*wind+.56*hit+1.72*follow;
        ry+=-.6*wind+.35*hit;
      }
      if(!support&&(!archery||main)){
        x*=1-(shield?.75:.52)*guard;
        y+=.14*guard-.47*drop+recoil+sway-.073*sprint-.037*air;
        rx-=.28*sprint+.085*air;ry+=.32*sprint;
        if(!shield)rz+=1.33*guard;
        grip.position.set(side*x+sway,y,z+.08*drop+recoil);
        grip.rotation.set(rx-drop,side*ry,side*rz,'YXZ');
      }
      // Extend the bracer from the wrist towards the elbow, below the frame.
      sleeve.position.copy(grip.position);
      elbow.set(side*width*1.54,-.53,-.14).sub(grip.position);
      sleeve.scale.y=elbow.length()/.35;
      sleeve.quaternion.setFromUnitVectors(axis,elbow.normalize().negate());
      holder.scale.setScalar(scale);
      const energy=!gun&&(heavy||staff)&&main?wind+hit:0;
      charge.visible=energy>.01;
      if(charge.visible){
        charge.position.set(0,lengths[key]*scale,0);
        charge.scale.setScalar(energy*(staff?.102:.058)*(heavy?1:.54));
        charge.rotation.set(now*.003,now*.006,0);
        glow.color.setHex(tech?0x74ffdb:staff||cast?0x7eefff:0xffb843);
      }
      trail.mesh.material.color.setHex(tech?0x64ffda:heavy?0xff9b36:0xffeca9);
      trail.paint(holder,lengths[key],main&&!offhand&&slash&&!reduced?(hit+follow+wind*.3)*(heavy?1.65:1):0);
    }
    place(lead);place(1-lead);
  }
  return {root,pose,arms,dispose(){
    root.removeFromParent();
    bowRig?.dispose();
    for(const g of [...parts,gem])g.dispose();
    for(const m of [cloth,glow,...materials.values()])m.dispose();
    for(const {trail} of arms){trail.mesh.geometry.dispose();trail.mesh.material.dispose();}
  }};
}
