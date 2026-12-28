import * as T from 'three';
import {instantiate,wardrobe} from './characters/actors.js';
import {selectedHero,followHero} from './characters/appearance.js';

function joint(parent,x=0,y=0,z=0){
  const node=new T.Group();
  node.position.set(x,y,z);
  parent.add(node);
  return node;
}

// Translate the game's grip targets into actual joint rotations. Preserve each
// artist's bone axes, rest lengths and wrist roll, even under a tilted parent.
const vector=()=>new T.Vector3();
const rotation=()=>new T.Quaternion();
function controller({body,bones}){
  const q=rotation(),basis=rotation(),inv=rotation(),turn=rotation();
  const a=vector(),b=vector(),c=vector(),delta=vector(),from=vector(),to=vector();
  const pole=vector(),goal=vector();
  const saved=new Map(),changed=new Set();
  function restore(){
    for(const bone of changed)bone.quaternion.copy(saved.get(bone));
    changed.clear();
  }
  function save(bone){
    if(changed.has(bone))return;
    changed.add(bone);
    if(!saved.has(bone))saved.set(bone,rotation());
    saved.get(bone).copy(bone.quaternion);
  }
  function rotate(bone,world){
    save(bone);
    bone.parent.getWorldQuaternion(basis);
    inv.copy(basis).invert();
    bone.quaternion.premultiply(inv.multiply(world).multiply(basis)).normalize();
  }
  const angle=new T.Euler(0,0,0,'YXZ');
  function tilt(bone,x,y=0,z=0){
    body.getWorldQuaternion(q);
    turn.copy(q).multiply(basis.setFromEuler(angle.set(x,y,z))).multiply(q.invert());
    rotate(bone,turn);
  }
  function point(bone,end,target){
    bone.getWorldPosition(a);
    end.getWorldPosition(from).sub(a).normalize();
    to.subVectors(target,a).normalize();
    rotate(bone,turn.setFromUnitVectors(from,to));
  }
  function reach({side,wrist,mount,prefix}){
    const upper=bones[prefix+'Arm'],lower=bones[prefix+'ForeArm'],hand=bones[prefix+'Hand'];
    upper.getWorldPosition(a);lower.getWorldPosition(b);hand.getWorldPosition(c);
    const length=a.distanceTo(b),fore=b.distanceTo(c)+.065;
    wrist.getWorldPosition(goal);
    delta.subVectors(goal,a);
    const d=T.MathUtils.clamp(delta.length(),.09,length+fore-.002);
    delta.normalize();
    const along=(length*length+d*d-fore*fore)/(2*d);
    pole.set(side*.76,-1,.52).transformDirection(body.matrixWorld);
    pole.addScaledVector(delta,-pole.dot(delta)).setLength(Math.sqrt(Math.max(0,length*length-along*along)));
    b.copy(a).addScaledVector(delta,along).add(pole);
    point(upper,lower,b);
    point(lower,hand,goal);
    // Out-of-reach goals still leave the hilt in the palm.
    hand.getWorldPosition(c);
    lower.getWorldPosition(b);
    c.addScaledVector(delta.subVectors(c,b).normalize(),.065);
    mount.position.copy(wrist.worldToLocal(c));
  }
  return {restore,reach,tilt};
}

export function createTraveler(role='companion',store=wardrobe()){
  const root=new T.Group(),model=joint(root);
  root.name='旅伴';
  root.rotation.order='YXZ';
  // These empty controls retain the weapon tracks' metre-space coordinate
  // system. All visible anatomy comes from the reviewed skinned GLBs.
  const chest=joint(model,0,.91,0),torso=joint(chest,0,-.91,0);
  const limbs=[-1,1].map(side=>{
    const arm=joint(torso,side*.244,1.326,0),elbow=joint(arm,0,-.268,0),wrist=joint(elbow,0,-.282,0);
    return {arm,elbow,wrist,mount:joint(wrist),side,prefix:side<0?'Left':'Right'};
  });
  const player=role==='player',bike=role==='bike';
  let choice=player||bike?selectedHero():'female-knight';
  const stop=player||bike?followHero(id=>{choice=id;}):null;
  let skin,rig,state={},headYaw=0,dt=0,emote,cup;
  function trigger(action){emote=action?{action,start:performance.now()}:null;}
  function update(step,pose={},look=0){
    dt=step;state=pose;headYaw=look;
    const id=pose.vocation==='mage'?'druid':pose.vocation==='warrior'?'barbarian':choice;
    if(skin?.id!==id){
      const asset=store.get(id);
      if(asset){
        cup?.removeFromParent();
        skin?.dispose();
        skin=instantiate(asset,id);
        model.add(skin.body);
        rig=controller(skin);
      }
    }
    if(!actor.controlled)animate();
  }
  function animate({kind,wield,down=0,dodge=0,guard=0}={}){
    if(!skin)return;
    const {bones,body}=skin;
    rig.restore();
    const riding=state.mode==='bike',lying=state.mode==='bed'||state.place==='innBed';
    const seated=riding||['seat','look','cab','lounge'].includes(state.mode);
    const jump=state.grounded===false||state.hop>0,crouch=!!state.crouched;
    const moving=!seated&&!lying&&state.speed>.08;
    const run=state.running||state.speed>4.8;
    const fallen=kind==='down'||kind==='revive';
    const clip=fallen?'Fall':kind==='hit'?'Hit':guard?'Threat':moving?(run?'Run':'Stride'):'Idle';
    const speed=moving&&['Run','Stride'].includes(clip)?T.MathUtils.clamp(state.speed/(run?5:2.2),.7,1.65):1;
    skin.play(clip,dt,speed,fallen?down:undefined);
    body.position.y=fallen?0:seated?-.14:lying?-.06:crouch?-.39:-.15*dodge-.055*guard;
    if(cup)cup.visible=false;
    if(fallen)return;
    const {reach,tilt}=rig;
    tilt(bones.Head,T.MathUtils.clamp(state.pitch||0,-.4,.35)*.55,T.MathUtils.clamp(headYaw,-.6,.6));
    const t=emote?(performance.now()-emote.start)/1000:0;
    if(t>2.1)emote=null;
    if(wield||riding)tilt(bones.Spine02,chest.rotation.x,chest.rotation.y,chest.rotation.z);
    for(const limb of limbs){
      const {prefix,side,arm,elbow}=limb;
      if(seated||jump||crouch||dodge){
        const thigh=riding?1.27:seated?1.54:crouch?1.02:jump?.62:.36*dodge;
        const shin=riding?-1.69:seated?-1.6:crouch?-2.04:jump?-.85:-.44*dodge;
        tilt(bones[prefix+'UpLeg'],thigh,0,riding?.42*side:0);
        tilt(bones[prefix+'Leg'],shin);
        tilt(bones[prefix+'Foot'],-.65*(thigh+shin));
      }
      if(wield||riding)reach(limb);
      else if(!lying&&(seated||emote&&side>0)){
        const gesture=side>0&&emote?.action;
        const wave=gesture==='wave',high=gesture==='highfive',cheer=gesture==='cheer';
        arm.rotation.set(high?1.88:wave?.28:cheer?1.07+.2*Math.sin(t*2.6):.26,0,
          wave?1.99+.32*Math.sin(t*11):side*.11);
        elbow.rotation.set(wave||high?.45:cheer?1.35:1.15,0,0);
        reach(limb);
        if(cheer){
          cup??=new T.Mesh(new T.CylinderGeometry(.071,.052,.102,20),
            new T.MeshStandardMaterial({color:0xffedd0,metalness:.24}));
          if(cup.parent!==limb.mount)limb.mount.add(cup);
          cup.visible=true;
          cup.rotation.x=-arm.rotation.x-elbow.rotation.x;
        }
      }
    }
  }
  function dispose(){
    stop?.();skin?.dispose();store.dispose();
    cup?.geometry.dispose();cup?.material.dispose();
  }
  const actor={root,model,chest,limbs,update,animate,trigger,dispose,
    get appearance(){return skin?.id;},get clip(){return skin?.clip;}};
  return actor;
}
