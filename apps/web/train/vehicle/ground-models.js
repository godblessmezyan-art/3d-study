import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createTraveler} from '../traveler.js';

const pi=Math.PI,half=pi/2;
const iron=0x243347,rubber=0x111827,gold=0xe8ac53,ivory=0xffebc5,steel=0x8095a3;
const jade=0x087b75,deep=0x07454e,ruby=0xa63236,scarlet=0xd85338;
const glow=0x70fff2,amber=0xffac41,red=0xff543a;
const joint=(parent,x=0,y=0,z=0)=>{
  const part=new T.Group();
  parent.add(part);
  part.position.set(x,y,z);
  return part;
};

// Bake enamel, brass and steel into one draw per joint. Only light strips
// need a separate unlit pass. All dimensions in metres, forward is -Z.
function workshop() {
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.32});
  const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const pieces=new Map();
  function put(parent,g,color,x,y,z,rx=0,ry=0,rz=0) {
    if(g.index)g=g.toNonIndexed();
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const tint=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(!pieces.has(parent))pieces.set(parent,[[],[]]);
    pieces.get(parent)[Number([glow,amber,red].includes(color))].push(g);
  }
  function plate(parent,color,x,y,z,w,h,d,...angles) {
    const radius=Math.min(.105,Math.min(w,h,d)*.26);
    put(parent,radius<.018?new T.BoxGeometry(w,h,d):new RoundedBoxGeometry(w,h,d,1,radius),
      color,x,y,z,...angles);
  }
  function barrel(parent,color,x,y,z,r,h,rx=0,rz=0,top=r) {
    put(parent,new T.CylinderGeometry(top,r,h,16),color,x,y,z,rx,0,rz);
  }
  function ring(parent,color,x,y,z,r,t,ry=0,rx=0) {
    put(parent,new T.TorusGeometry(r,t,8,32),color,x,y,z,rx,ry);
  }
  function finish() {
    for(const [part,batches] of pieces)for(const [i,batch] of batches.entries()) {
      if(!batch.length)continue;
      const mesh=new T.Mesh(mergeGeometries(batch),i?light:metal);
      mesh.castShadow=mesh.receiveShadow=!i;
      part.add(mesh);
      for(const g of batch)g.dispose();
    }
    pieces.clear();
  }
  return {put,plate,barrel,ring,finish,metal,light};
}

function motorcycle(root,{put,plate,barrel,ring},peer) {
  const wheels=[],jets=[];
  for(const z of [-.91,.91]) {
    const wheel=joint(root,0,.44,z);
    wheels.push(wheel);
    ring(wheel,rubber,0,0,0,.334,.112,half);
    barrel(wheel,deep,0,0,0,.295,.126,0,half);
    barrel(wheel,gold,0,0,0,.119,.33,0,half);
    for(const s of [-1,1]) {
      ring(wheel,gold,s*.094,0,0,.302,.019,half);
      ring(wheel,glow,s*.09,0,0,.246,.015,half);
      for(let i=0;i<8;i++) {
        const a=i*pi/4;
        plate(wheel,gold,s*.078,.179*Math.cos(a),.179*Math.sin(a),.02,.148,.028,a+.26);
      }
      plate(root,iron,s*.149,.52,z*.7,.088,.13,.64,z*.33);
      barrel(root,glow,s*.196,.44,z,.061,.02,0,half);
    }
  }
  // Swept fairing, leather saddle, tank and lamp.
  plate(root,iron,0,.52,0,.38,.41,1.24);
  plate(root,gold,0,.407,0,.414,.055,1.19);
  plate(root,jade,0,.824,-.34,.455,.348,.65,.24);
  plate(root,0x4d2930,0,.826,.198,.36,.13,.58);
  plate(root,deep,0,.894,.65,.405,.18,.59,-.23);
  plate(root,ruby,0,.963,.895,.32,.12,.105);
  plate(root,red,0,.977,.951,.24,.052,.022);
  plate(root,jade,0,1,-.783,.4,.37,.493,-.36);
  plate(root,steel,0,1.235,-.667,.326,.29,.072,.57);
  barrel(root,gold,0,1.002,-1.024,.134,.125,half);
  barrel(root,glow,0,1.002,-1.093,.098,.02,half);
  for(const s of [-1,1]) {
    barrel(root,gold,s*.15,.764,-.755,.042,.71,.43);
    barrel(root,iron,s*.247,1.193,-.392,.036,.235,0,half);
    barrel(root,gold,s*.14,1.135,-.488,.029,.26,.86,s*.32);
    plate(root,jade,s*.217,.655,-.31,.096,.246,.82,.23);
    plate(root,gold,s*.268,.727,-.384,.018,.025,.74,.23);
    ring(root,gold,s*.239,.573,.013,.147,.028,half);
    barrel(root,glow,s*.247,.573,.013,.096,.03,0,half);
    plate(root,gold,s*.29,.422,-.083,.185,.04,.067);
    // Paired winglets and arc thrusters flank the rear wheel.
    for(let i=0;i<3;i++) {
      const x=s*(.281+i*.052),z=.591-i*.038,y=.87-i*.068;
      plate(root,i===0?gold:jade,x,y,z,.066,.093,.94-i*.12,-.31,s*.31);
      plate(root,glow,x+s*.028,y+.018,z,.015,.016,.83-i*.12,-.31,s*.31);
    }
    barrel(root,deep,s*.307,.64,.726,.115,.665,half);
    for(const z of [.53,.93,1.047])barrel(root,gold,s*.307,.64,z,.123,.043,half);
    barrel(root,glow,s*.307,.64,1.074,.087,.025,half);
    const jet=joint(root,s*.307,.64,1.087);
    put(jet,new T.ConeGeometry(.077,1,12),glow,0,0,.5,half);
    jets.push(jet);
  }
  const rider=createTraveler(peer?'companion':'bike');
  root.add(rider.root);
  rider.root.position.set(0,.161,.168);
  rider.chest.rotation.x=-.315;
  for(const {arm,elbow,side} of rider.limbs) {
    arm.rotation.set(1.015,0,.08*side);
    elbow.rotation.x=.68;
  }
  return {
    update(dt,speed,air,turn,reduced) {
      for(const wheel of wheels)wheel.rotation.x-=dt*speed/.44;
      for(const jet of jets)jet.scale.z=.024+speed**2*.00076;
      root.rotation.z=T.MathUtils.damp(root.rotation.z,reduced?0:turn*Math.min(.32,speed*.018),10,dt);
      rider.chest.rotation.x=-.315-speed*.002;
      rider.update(dt,{mode:'bike'});
    },
    dispose:rider.dispose
  };
}

function colossus(root,{put,plate,barrel,ring}) {
  const torso=joint(root,0,2.08),limbs=[];
  barrel(torso,iron,0,.4,0,.456,.82,0,0,.59);
  for(const y of [.19,.35,.5])barrel(torso,gold,0,y,0,.489+y*.17,.054);
  plate(torso,ruby,0,.923,0,1.591,.976,1.092);
  plate(torso,ivory,0,1.241,0,1.74,.37,1.03);
  plate(torso,iron,0,.961,.511,1.163,.829,.398);
  // Reactor and inset chest medallion.
  for(const s of [-1,1]) {
    const z=s>0?.718:-.56;
    barrel(torso,iron,0,.93,z,.399,.15,half);
    ring(torso,gold,0,.93,z+.085*s,.349,.044);
    ring(torso,amber,0,.93,z+.089*s,.249,.022);
    put(torso,new T.OctahedronGeometry(.181).scale(.67,1,.6),amber,0,.93,z+.09*s);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      plate(torso,gold,.301*Math.sin(a),.93+.301*Math.cos(a),z+.111*s,.047,.085,.024,0,0,-a);
    }
  }
  barrel(torso,iron,0,1.46,0,.33,.26);
  plate(torso,ivory,0,1.78,-.066,.68,.656,.625);
  plate(torso,iron,0,1.778,-.382,.651,.213,.093);
  plate(torso,amber,0,1.799,-.432,.52,.067,.023);
  plate(torso,ruby,0,2.062,0,.19,.235,.79,-.15);
  for(const s of [-1,1]) {
    barrel(torso,gold,s*.37,1.818,-.024,.165,.114,0,half);
    barrel(torso,gold,s*.486,2.061,0,.107,.629,.24,-s*.47,.01);
    // Vertical boiler stacks with cooling slots.
    barrel(torso,iron,s*.643,1.005,.55,.184,1.274,-.155);
    for(const y of [.45,1.28,1.54])barrel(torso,gold,s*.643,y,.55-(y-1)*.155,.205,.071,-.155);
    for(let i=0;i<3;i++)plate(torso,amber,s*.645,1.19-i*.121,.709+i*.021,.183,.045,.037);
    const arm=joint(torso,s*1.092,1.116,0);
    plate(arm,iron,0,-.49,0,.457,.982,.47);
    plate(arm,ruby,s*.063,.061,0,.886,.679,.974,.04,0,-s*.19);
    plate(arm,ivory,s*.063,.214,0,.921,.437,1.015,.04,0,-s*.19);
    plate(arm,gold,s*.063,.048,0,.938,.068,1.035,.04,0,-s*.19);
    for(const z of [-.526,.526]) {
      barrel(arm,gold,0,.149,z,.154,.054,half);
      barrel(arm,ruby,0,.149,z*1.053,.097,.049,half);
    }
    const elbow=joint(arm,0,-.797,0);
    elbow.rotation.x=.34;
    barrel(elbow,gold,0,0,0,.286,.559,0,half);
    plate(elbow,scarlet,0,-.423,0,.607,.758,.689);
    plate(elbow,ivory,s*.233,-.354,0,.243,.81,.72);
    plate(elbow,gold,0,-.736,0,.659,.107,.733);
    plate(elbow,iron,0,-.977,0,.489,.411,.492);
    for(let i=0;i<4;i++)plate(elbow,steel,-s*.145,-1.046,(i-1.5)*.121,.279,.259,.104);
    const hip=joint(root,s*.469,2.08,0),knee=joint(hip,0,-.888,0),ankle=joint(knee,0,-.912,0);
    barrel(hip,iron,0,-.429,0,.265,.966);
    plate(hip,ruby,0,-.294,0,.614,.563,.678);
    plate(hip,gold,0,-.524,0,.635,.071,.698);
    barrel(knee,steel,0,0,0,.296,.677,0,half);
    barrel(knee,gold,s*.353,0,0,.195,.073,0,half);
    plate(knee,ivory,0,-.358,0,.687,.838,.751);
    plate(knee,ruby,0,-.064,-.339,.584,.544,.303,.2);
    plate(knee,iron,0,-.329,.39,.477,.539,.1);
    for(let i=0;i<3;i++)plate(knee,amber,0,-.187-i*.134,.446,.341,.043,.04);
    plate(knee,gold,0,-.705,0,.714,.091,.798);
    plate(ankle,iron,0,-.17,-.136,.786,.212,1.134);
    plate(ankle,ruby,0,-.027,-.198,.767,.271,1.004,-.09);
    limbs.push({s,arm,hip,knee,ankle});
  }
  let phase=0;
  return {
    update(dt,speed,air,turn,reduced,sample) {
      phase+=Math.min(speed*.58,12)*dt;
      const stride=Math.min(1,speed/13);
      // Solve the two links to a planted ankle. Lower the hips enough
      // for the downhill leg to reach without stretching its joints.
      let pelvis=2.06;
      for(const leg of limbs) {
        const swing=leg.s*Math.sin(phase)*stride;
        leg.z=-.73*swing;
        leg.y=.277+(air?0:T.MathUtils.clamp(sample(leg.hip.position.x,leg.z),-.35,.35))+
          .32*Math.max(0,leg.s*Math.cos(phase))*stride;
        pelvis=Math.min(pelvis,leg.y+Math.sqrt(1.79**2-leg.z**2));
      }
      torso.position.y=air?2.08:pelvis;
      torso.rotation.y=.11*Math.sin(phase)*stride;
      torso.rotation.x=-.085*stride;
      for(const {s,hip,knee,ankle,arm,y,z} of limbs) {
        const swing=s*Math.sin(phase)*stride;
        hip.position.y=torso.position.y;
        const dy=pelvis-y;
        const bend=air?.83:Math.acos(T.MathUtils.clamp((dy*dy+z*z-.888**2-.912**2)/(2*.888*.912),-1,1));
        hip.rotation.x=air?.49+s*.215:Math.atan2(-z,dy)+Math.atan2(.912*Math.sin(bend),.888+.912*Math.cos(bend));
        knee.rotation.x=-bend;
        ankle.rotation.x=bend-hip.rotation.x;
        arm.rotation.x=-.09-.48*swing;
        arm.rotation.z=s*(air?.5:.13);
      }
    }
  };
}

export function groundModel(id,peer=false) {
  const root=new T.Group(),kit=workshop();
  const rig=id==='bike'?motorcycle(root,kit,peer):colossus(root,kit);
  const platform=joint(root);
  for(const r of [1.2,1.32])kit.ring(platform,glow,0,.008,0,r,.015,0,half);
  for(let i=0;i<12;i++) {
    const a=i*pi/6;
    kit.plate(platform,glow,1.26*Math.sin(a),.008,1.26*Math.cos(a),.065,.014,.065,0,a+pi/4);
  }
  kit.finish();
  root.name=id;
  return {root,platform,update:rig.update,dispose(){
    root.removeFromParent();
    rig.dispose?.();
    root.traverse(obj=>{
      if(obj.material===kit.metal||obj.material===kit.light)obj.geometry.dispose();
    });
    kit.metal.dispose();
    kit.light.dispose();
  }};
}
