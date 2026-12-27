import * as T from 'three';
import {nockPoint} from './bow.js';

// Palm position in the upper body's frame, followed by pitch, yaw and roll.
// Each row is ready, wind-up, contact (relay windup), then follow-through.
const sword=[
  [.34,1.05,-.33,-.58,.28,-.27],[.66,1.49,.04,.16,-1.03,-.71],
  [.19,1.30,-.53,-1.41,.03,-.08],[-.14,1.06,-.29,-1.89,.91,.34]
];
const overhead=[
  [.34,1.05,-.33,-.58,.28,-.27],[.40,1.79,-.08,.74,-.42,-.30],
  [.13,1.34,-.52,-1.34,.03,0],[.03,.99,-.33,-2.08,.26,.27]
];
const great=[
  [.04,1.19,-.35,-.55,.23,-.22],[.09,1.69,-.25,.63,-.53,-.51],
  [.015,1.31,-.47,-1.37,0,0],[-.08,1.05,-.31,-2.12,.54,.24]
];
const spear=[
  [.07,1.16,-.31,-1.12,.12,0],[.21,1.18,-.17,-1.48,-.2,0],
  [.025,1.32,-.48,-1.57,0,0],[.075,1.28,-.48,-1.62,0,0]
];
const shield=[
  [.29,1.13,-.35,0,3.45,0],[.43,1.18,-.18,-.14,3.78,.19],
  [.19,1.32,-.54,0,Math.PI,0],[.11,1.29,-.50,.08,2.91,.07]
];
const bow=[
  [.30,1.16,-.35,0,1.42,-.16],[.05,1.40,-.49,0,1.57,0],
  [.03,1.42,-.49,0,1.57,0],[.12,1.35,-.49,.1,1.58,-.07]
];
const string=[
  [.10,1.18,-.29],[.21,1.45,-.19],[.25,1.46,-.17],[.42,1.46,-.03]
];
const staff=[
  [.33,1.13,-.30,-.18,.12,-.10],[.49,1.62,-.07,.49,-.2,-.28],
  [.16,1.39,-.52,-1.23,.06,0],[.12,1.24,-.49,-1.48,.14,.26]
];
const balance=[
  [.33,.91,-.19],[.15,1.25,-.32],[.46,1.09,.12],[.51,1.11,.24]
];
const rifle=[
  [.29,1.08,-.29,-.32,.06,-.18],[.23,1.34,-.37,0,.06,0],
  [.18,1.36,-.56,0,.07,0],[.19,1.36,-.41,.09,.07,0]
];
const tracks={great,spear,bow,shield,staff,rifle};
const down=new T.Vector3(0,-1,0);
const smooth=t=>T.MathUtils.smoothstep(t,0,1);

// Solve the two fixed-length segments in shoulder space. The outward pole
// keeps the elbow clear of the chest, including at full extension.
function createArm({arm,elbow,wrist,side}) {
  const upper=elbow.position.length(),lower=wrist.position.length();
  const dir=new T.Vector3(),bend=new T.Vector3(),forearm=new T.Vector3();
  const rotation=new T.Quaternion();
  return (goal,orientation)=>{
    dir.subVectors(goal,arm.position);
    const reach=T.MathUtils.clamp(dir.length(),.06,upper+lower-.003);
    dir.normalize();
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
    bend.set(side*.78,-.95,.49);
    bend.addScaledVector(dir,-bend.dot(dir)).setLength(Math.sqrt(Math.max(0,upper*upper-along*along)));
    bend.addScaledVector(dir,along);
    forearm.copy(dir).multiplyScalar(reach).sub(bend);
    arm.quaternion.setFromUnitVectors(down,bend.normalize());
    rotation.setFromUnitVectors(down,forearm.normalize());
    elbow.quaternion.copy(arm.quaternion).invert().multiply(rotation);
    wrist.quaternion.copy(rotation).invert().multiply(orientation);
  };
}

export function createArmMotion({chest,limbs}) {
  const arms=limbs.map(createArm);
  const palm=new T.Vector3(),angle=new T.Euler(0,0,0,'YXZ'),orientation=new T.Quaternion();
  let posed=false;
  function rest() {
    if(!posed)return;
    posed=false;
    chest.rotation.set(0,0,0);
    for(const {arm,elbow,wrist,side} of limbs) {
      arm.rotation.set(.14,0,side*.09);
      elbow.rotation.set(.24,0,0);
      wrist.quaternion.identity();
    }
  }
  function pose(key,t,impact,attacking,heavy,guard,draw,archery,aim=0) {
    posed=true;
    if(archery){
      const {raise,hand,kick}=archery;
      chest.rotation.set(0,.55*raise,0,'YXZ');
      palm.set(.30-.165*raise,1.16+.22*raise+.025*kick,-.35-.18*raise+.045*kick);
      orientation.setFromEuler(angle.set(0,1.42-.40*raise,-.16+.16*raise+.08*kick));
      arms[1](palm,orientation);
      palm.add(nockPoint(dirFromGrip,hand).applyQuaternion(orientation));
      palm.x-=.04+.08*kick;
      palm.y-=.03+.08*kick;
      palm.lerp(dirFromGrip.set(-.10,1.18,-.29),1-smooth(raise*2+kick));
      arms[0](palm,orientation.identity());
      return;
    }
    const load=attacking?smooth(t/(impact*.56)):0;
    const strike=attacking?smooth((t-impact*.56)/(impact*.44)):0;
    const follow=attacking?smooth((t-impact)/((1-impact)*.39)):0;
    const settle=attacking?smooth((t-impact-(1-impact)*.39)/((1-impact)*.61)):0;
    const wind=load-strike,hit=strike-follow,finish=follow-settle,idle=1-load+settle;
    const slash=key==='sword'||key==='dual'||key==='great';
    const lead=key==='shield'?0:1;
    const turn=lead===1?1:-1;
    chest.rotation.set(-.1*wind-.19*hit-.11*finish,
      turn*((slash?-.48:-.24)*wind+.065*hit+(slash?.62:.25)*finish-.23*guard),
      turn*(.08*wind-.09*finish),'YXZ');
    function sample(track,j) {
      return track[0][j]*idle+track[1][j]*wind+track[2][j]*hit+track[3][j]*finish;
    }
    function place(i,track,weapon) {
      const side=limbs[i].side;
      let x=sample(track,0),y=sample(track,1),z=sample(track,2);
      if(weapon) {
        x+=guard*(.095-x);
        y+=guard*(1.34-y)+.08*wind*(heavy&&key==='great'?1:0);
        z+=guard*(-.42-z);
        if(key==='dual') {
          // Cross at different heights and keep the tips apart.
          y+=side*(.13*hit+.12*finish);
          x+=.08*hit;
        }
        angle.set(sample(track,3)-1.65*(1-draw)+.31*guard,
          sample(track,4)*(key==='shield'?1:side),side*(sample(track,5)+.92*guard),'YXZ');
        if(key==='rifle'&&aim){
          x+=(.16-x)*aim;y+=(1.39-y)*aim;
          angle.x*=1-aim;angle.z*=1-aim;
        }
        orientation.setFromEuler(angle);
      } else orientation.identity();
      palm.set(side*x,y,z);
      arms[i](palm,orientation);
    }
    place(lead,tracks[key]||(heavy?overhead:sword),true);
    if(key==='rifle'){
      palm.add(dirFromGrip.set(-.044,.045,-.32).applyQuaternion(orientation));
      arms[0](palm,orientation);
    }else if(key==='great'||key==='spear') {
      // The support hand shares the same physical handle as the leading hand.
      const offset=key==='great'?-.135:-.185;
      palm.addScaledVector(dirFromGrip.set(0,1,0).applyQuaternion(orientation),offset);
      arms[0](palm,orientation);
    } else if(key==='dual')place(0,heavy?overhead:sword,true);
    else place(1-lead,key==='bow'?string:balance,false);
  }
  const dirFromGrip=new T.Vector3();
  return {rest,pose};
}
