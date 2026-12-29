import * as T from 'three';
import {surface} from '../navigation.js';
import {WATER} from '../land.js';
import {coachBlocks} from '../combat/collision.js';
import {groundModel} from './ground-models.js';

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

function createMount(scene,peer=false) {
  const models=new Map();
  let active;
  function show(id) {
    if(active?.root.name===id)return;
    if(active)active.root.visible=false;
    active=null;
    if(!id)return;
    if(!models.has(id)) {
      const model=groundModel(id,peer);
      scene.add(model.root);
      models.set(id,model);
    }
    active=models.get(id);
    active.root.visible=true;
    active.new=true;
  }
  function draw(dt,state,point,yaw,ox,oz,reduced) {
    show(state?.mount);
    if(!active)return;
    const {root}=active;
    const {x,y,z}=point;
    // Keep the network pose at the normal swimming height, even when
    // the wheels or soles ride a magical platform on the water.
    const floor=state.grounded?y-1.65:surface(x,z);
    const lift=Math.max(0,WATER+.06-Math.max(floor,WATER-1.22));
    root.position.set(x-ox,y-1.65+lift,z-oz);
    active.platform.visible=lift>0 && state.grounded;
    root.rotation.order='YXZ';
    const turn=active.new?0:wrap(yaw-root.rotation.y);
    root.rotation.y=wrap(yaw-turn*(reduced?0:Math.exp(-dt*15)));
    const s=Math.sin(root.rotation.y),c=Math.cos(root.rotation.y);
    const ground=Math.max(WATER+.06,floor);
    const sample=(dx,dz)=>{
      const level=surface(x+dx*c+dz*s,z+dz*c-dx*s);
      return T.MathUtils.clamp(Math.max(WATER+.06,level)-ground,-.9,.9);
    };
    if(state.mount==='bike') {
      const front=sample(0,-.91),rear=sample(0,.91);
      const angle=state.grounded?Math.atan2(front-rear,1.82):0;
      root.rotation.x=active.new||reduced?angle:T.MathUtils.damp(root.rotation.x,angle,26,dt);
      if(state.grounded)root.position.y+=Math.max(0,(front+rear)*.5)+.44*(1-Math.cos(angle));
    }
    active.new=false;
    active.update(dt,state.speed,!state.grounded,T.MathUtils.clamp(turn*2,-1,1),reduced,sample);
  }
  return {draw,dispose(){for(const m of models.values())m.dispose();},
    get id(){return active?.root.name;}};
}

export function createGroundView(scene,train,blocked,options) {
  const local=createMount(scene),peer=createMount(scene,true);
  let visible=false;
  function camera(p,motion) {
    const b=motion.body;
    visible=false;
    if(!b.mount)return;
    p.y+=Math.max(0,WATER+.06-(train.y+b.floorY-1.65));
    const bike=b.mount==='bike',portrait=innerHeight>innerWidth;
    const distance=(bike?4.15:7.05)*(portrait?1.24:1);
    const tilt=T.MathUtils.clamp(.29-p.pitch,.07,1.12);
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
    const focus=p.y+(bike?-.47:.78);
    const length=distance*Math.cos(tilt);
    // Shorten the boom near buildings. The train uses its own local
    // collision shape and can also be hovering far above the traveller.
    let reach=0;
    for(let i=1;i<=16;i++) {
      const d=length*i/16,x=p.x+d*s,z=p.z+d*c,y=focus+d*Math.tan(tilt);
      if(blocked(x,z,.08,y) || (!train.stowed && y<train.y+4.25 && y>train.y-.3 &&
        coachBlocks(b.x+d*Math.sin(motion.eye.yaw),b.z+d*Math.cos(motion.eye.yaw))))break;
      reach=d;
    }
    if(reach<(bike?1.25:1.4)) {
      // No room behind the rider. Keep a clear forward view.
      if(!bike)p.y+=2.12;
      return;
    }
    visible=true;
    p.x+=s*reach;
    p.z+=c*reach;
    p.y=Math.max(focus+reach*Math.tan(tilt),surface(p.x,p.z)+.58,
      focus+Math.max(0,distance-reach)*.79);
    p.pitch=.135-Math.atan2(p.y-focus,reach);
    p.fov=72+(options.reduced?0:Math.min(7,b.speed*.2));
  }
  function draw(dt,motion,remote,ox,oz) {
    const b=motion.body;
    local.draw(dt,visible?b:null,visible?motion.location():null,b.mountYaw+train.yaw,ox,oz,options.reduced);
    peer.draw(dt,remote,remote,remote?.mountYaw,ox,oz,options.reduced);
  }
  return {camera,draw,dispose(){local.dispose();peer.dispose();},
    stats:()=>({local:local.id,peer:peer.id})};
}
