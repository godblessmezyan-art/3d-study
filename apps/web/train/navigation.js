import { WATER } from './land.js';
import { clamp, distance, surface, clearance } from './airspace.js';
import { landingRange, landingSites, surveySite } from './landing.js';
import { createTraction, maxSpeed, stoppingDistance } from './traction.js';

export {clamp, distance, islands, islandHeight, surface} from './airspace.js';

const towards=(v,w,amount)=>v+clamp(w-v,-amount,amount);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const heading=yaw=>Math.round(360-yaw*180/Math.PI)%360;

export function createFlightControl(notify) {
  const t={x:0,y:80,z:0,yaw:0,speed:0,climb:0,roll:0,pitch:0,drift:0,landed:false,stowed:false,
    destination:null,landing:false,site:null,heading:0,altitude:0,odometer:0,steer:0,lift:0,stoppingDistance:0};
  const traction=createTraction(t);
  let yawRate=0,stage='',requested=t.y, survey=0,budget=0,slide=0;
  const keys=new Set();
  const stick={thrust:0,turn:0,lift:0};
  function clear() {
    keys.clear();
    stick.thrust=stick.turn=stick.lift=0;
  }
  function cancelGuidance() {
    requested=t.y;
    t.destination=null;
    t.landing=false;
    t.site=null;
    stage='';
    survey=slide=0;
  }
  function stop() {
    clear();
    cancelGuidance();
    t.target=0;
    t.governor=true;
  }
  function launch() {
    if(t.landed) {
      t.landed=false;
      requested=t.y+23;
    }
  }
  function speed(v) {
    if(t.destination || t.landing) stop();
    if(v) launch();
    t.governor=true;
    t.target=clamp(v,-15,maxSpeed);
  }
  function navigate(s) {
    stop();
    launch();
    t.destination=s;
    stage='rise';
  }
  function overlook({x,y,z,yaw}) {
    stop();
    traction.reset();
    Object.assign(t,{x,z,y:Math.max(y,clearance(x,z)+32),
      speed:0,climb:0,roll:0,pitch:0,drift:0,steer:0,lift:0,yaw,landed:false});
    yawRate=0;
    requested=t.y;
  }
  function approach(s) {
    overlook({x:s.x+395,z:s.z+48,y:s.y+(s.kind===2?91:s.kind===1?35:s.kind===6?39:66),yaw:0});
  }
  const checkSite=(x,z,yaw=t.yaw)=>surveySite(x,z,yaw,control.blocked);
  function selectSite(site) {
    t.site=site;
    const count=Math.ceil(distance(t,site)/4);
    for(let i=0;i<=count && count;i++) {
      const h=clearance(t.x+(site.x-t.x)*i/count,t.z+(site.z-t.z)*i/count);
      requested=Math.max(requested,h+24);
    }
  }
  function guideLanding(dt) {
    while(!t.site && budget>0 && survey<landingSites.length) {
      const offset=landingSites[survey++];
      budget--;
      const candidate=checkSite(t.x+offset.x,t.z+offset.z);
      if(!candidate.issue) selectSite(candidate);
    }
    if(!t.site) {
      if(survey===landingSites.length) {
        stop();
        notify('附近没有合适的空地，可用「选点」查看地形或飞往空港');
      }
      return false;
    }
    const site=t.site, remaining=distance(t,site);
    const delta=wrap(site.yaw-t.yaw);
    t.yaw=wrap(t.yaw+clamp(delta,-dt*.62,dt*.62));
    if(remaining>0) {
      if(t.y<requested-1) return false;
      slide=towards(slide,Math.min(10+Math.max(0,remaining-64)*.17,Math.sqrt(12*remaining)),dt*8);
      const step=Math.min(remaining,dt*slide);
      if(step<remaining) {
        t.x+=(site.x-t.x)*step/remaining;
        t.z+=(site.z-t.z)*step/remaining;
      } else {t.x=site.x;t.z=site.z;}
      t.odometer+=step;
      return false;
    }
    if(Math.abs(delta)>.001) return false;
    // A distant patch can gain rocks or trees as the fine tiles arrive.
    if(checkSite(site.x,site.z,site.yaw).issue) {
      stop();
      notify('落点有障碍，已中止降落并悬停');
      return false;
    }
    requested=site.y;
    return true;
  }
  function land(point) {
    if(point) {
      if(t.landed || t.speed || t.drift || yawRate || distance(t,point)>landingRange) return false;
      const site=checkSite(point.x,point.z,point.yaw);
      if(site.issue) return false;
      stop();
      t.landing=true;
      selectSite(site);
      return true;
    }
    if(t.landing) {stop();return;}
    stop();
    if(t.landed) return launch();
    t.landing=true;
  }
  const axis=(pos,neg,analog=0)=>clamp(Number(keys.has(pos))-Number(keys.has(neg))+analog,-1,1);
  function step(dt) {
    const turn=axis('KeyA','KeyD',stick.turn), lift=axis('KeyQ','KeyE',stick.lift);
    const strafe=axis('KeyX','KeyZ'), accel=axis('KeyW','KeyS',stick.thrust);
    // On the ground only lift, forward traction or lateral thrust starts a
    // takeoff. A brake pull cannot drag a landed carriage backwards.
    const wantsLaunch=lift>0 || accel>0 || strafe!==0;
    if(t.landed && !wantsLaunch) return;
    if(turn || lift || strafe || accel) {
      if(t.destination || t.landing) cancelGuidance();
      if(wantsLaunch) launch();
    }
    // Limit lateral acceleration at speed. A hovering car can still pivot
    // in place. The pneumatic steering mechanism needs time to re-centre.
    const limit=.73/Math.sqrt(1+(t.speed/23)**2);
    let yawGoal=turn*limit;
    const dest=t.destination;
    if(dest) {
      const {port}=dest, d=distance(t,port);
      const bearing=Math.atan2(t.x-port.x,t.z-port.z);
      const delta=wrap(bearing-t.yaw);
      yawGoal=clamp(delta*2.1,-1.16,1.16);
      if(stage==='rise') {
        requested=Math.max(requested,clearance(t.x,t.z)+28, d>400 ? 236 : dest.y+78);
        if(t.y>=requested-3 && Math.abs(delta)<.08) stage='travel';
      }
      if(stage==='travel') {
        t.target=Math.min(maxSpeed,Math.sqrt(17*d),d*1.35)*Math.max(0,Math.cos(delta));
        if(d<.75) { stage='dock';t.target=0; }
      }
      if(stage==='dock') {
        yawGoal=clamp(wrap(Math.PI/2-t.yaw)*2.1,-1.15,1.15);
        requested=port.y;
        t.x=towards(t.x,port.x,dt*12);t.z=towards(t.z,port.z,dt*12);
        t.speed=0;
      }
    }
    yawRate=towards(yawRate,yawGoal,dt*(dest?3.1:limit*2.25));
    t.steer=clamp(yawRate/limit,-1,1);
    t.yaw=wrap(t.yaw+yawRate*dt);
    traction.advance(dt,accel,!!dest || t.landing);
    const slip=dest || t.landing?0:yawRate*t.speed*.32;
    t.drift=towards(t.drift,strafe*14+slip,dt*16);
    const vx=-Math.sin(t.yaw)*t.speed+Math.cos(t.yaw)*t.drift;
    const vz=-Math.cos(t.yaw)*t.speed-Math.sin(t.yaw)*t.drift;
    t.x+=vx*dt;t.z+=vz*dt;
    t.odometer+=Math.hypot(vx,vz)*dt;
    const descending=(dest && stage==='dock') ||
      (t.landing && !t.speed && !t.drift && !yawRate && guideLanding(dt));
    const here=clearance(t.x,t.z);
    let floor=here;
    if(!descending) {
      for(const delay of [.45,1,1.65,2.4,3.25,4.1]) {
        floor=Math.max(floor,clearance(t.x+vx*delay,t.z+vz*delay)-delay*10);
      }
      floor+=Math.hypot(vx,vz)>1?19:4;
    }
    if(lift) requested=clamp(t.y+lift*18,-3,550);
    const goal=descending?requested:Math.max(floor,requested);
    // Flare close to touchdown. When the lift lever is released, arrest
    // vertical momentum before holding altitude, without bouncing back.
    const descent=descending?Math.min(27,.65+Math.max(0,t.y-requested)*.83):27;
    const climb=clamp((goal-t.y)*1.7,-descent,47);
    t.climb=towards(t.climb,climb,dt*(descending?52:41));
    if(lift) requested=clamp(t.y+t.climb*Math.abs(t.climb)/82,-3,550);
    t.y=Math.max(descending ? requested : here+1,t.y+t.climb*dt);
    t.lift=lift;
    const bank=clamp(yawRate*t.speed*.011-strafe*.065,-.19,.19);
    const pitch=clamp(t.climb*.0028+t.acceleration*.0026,-.105,.125);
    const align=descending?clamp(1-(t.y-requested)/9,0,1):0;
    t.roll=towards(t.roll,bank*(1-align)+(t.site?.roll||0)*align,dt*.32);
    t.pitch=towards(t.pitch,pitch*(1-align)+(t.site?.pitch||0)*align,dt*.23);
    if(descending && !t.speed && !t.drift && t.y<=requested+.12 &&
      (!dest || (distance(t,dest.port)<.01 && Math.abs(wrap(t.yaw-Math.PI/2))<.03))) {
      t.y=requested; t.landed=true; t.climb=0;t.speed=0;t.drift=0;
      t.pitch=t.site?.pitch||0;t.roll=t.site?.roll||0;
      yawRate=t.steer=t.lift=0;
      if(dest) {t.x=dest.port.x;t.z=dest.port.z;t.yaw=Math.PI/2;}
      stop();
      traction.reset();
      notify((dest ? '已停靠 · '+dest.capital : '已着陆')+'　可开门下车');
    }
  }
  function update(dt) {
    budget=20;
    const n=Math.max(1,Math.ceil(dt/.04));
    for(let i=0;i<n;i++) step(dt/n);
    t.altitude=Math.max(0,t.y-Math.max(WATER,surface(t.x,t.z)));
    t.heading=heading(t.yaw);
    t.stoppingDistance=stoppingDistance(t.speed);
  }
  // Reset the local integrator once when taking control from another pilot.
  function adopt(snapshot) {
    stop();
    traction.reset();
    yawRate=0;
    Object.assign(t,snapshot);
    requested=t.y;
    t.heading=heading(t.yaw);
  }
  const control={train:t,adopt,update,speed,land,navigate,approach,overlook,stop,clear,keys,stick,launch,checkSite,blocked:null,
    get steady(){return !t.speed && !t.drift && !yawRate;}};
  return control;
}
