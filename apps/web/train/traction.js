// Speeds in m/s. The sprung master controller applies effort, while the
// speed governor and the safety brake can also take over the same motors.
export const maxSpeed=80;
export const brakeRate=14;
export const serviceBrake=11.5;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const towards=(x,y,step)=>x+clamp(y-x,-step,step);
const dragAt=speed=>.32+.00045*speed*speed;

// Distance needed by a full service brake, including the drag already
// slowing the car at that speed.
export function stoppingDistance(speed=0) {
  const v=Math.abs(speed);
  return v*.2+v*v/(2*(serviceBrake+dragAt(v)));
}

export function createTraction(t) {
  let direction=0, drive=0;
  function reset() {
    direction=0;
    drive=0;
    Object.assign(t,{target:0,governor:false,acceleration:0,power:0,brake:0,handle:0});
  }
  reset();

  function advance(dt,lever,automatic) {
    const v=t.speed, speed=Math.abs(v);
    const drag=dragAt(speed);
    const force=9.5-.042*speed;
    const input=Math.sign(lever);
    // Enter reverse only on a fresh pull from rest. Holding the brake at a
    // standstill must never start the train in the opposite direction.
    if(!input || input!==Math.sign(t.handle)) direction=speed<.05 ? input : Math.sign(v);
    t.handle=lever;
    if(input) { t.governor=false; t.target=0; }
    const braking=input && direction!==input;
    const holding=automatic || t.governor;
    let next;
    if(holding) {
      drive=0;
      const accelerating=v*t.target>=0 && Math.abs(t.target)>speed;
      next=towards(v,t.target,dt*(accelerating ? force : brakeRate));
    } else {
      const demand=braking ? -direction*serviceBrake*Math.abs(lever) : force*lever;
      drive=towards(drive,demand,dt*(braking?28:input?18:36));
      next=towards(v+drive*dt,0,drag*dt);
      if((braking || !input) && next*v<=0) next=0;
      next=clamp(next,-15,maxSpeed);
    }
    // Report drive/brake effort independently of the natural coasting loss.
    t.acceleration=dt>0 ? (next-v)/dt : 0;
    const heading=Math.sign(v)||Math.sign(next)||0;
    const effort=t.acceleration*heading+(speed?drag:0);
    t.power=clamp(effort/force,0,1);
    t.brake=clamp(-effort/serviceBrake,0,1);
    t.speed=next;
  }
  return {reset,advance};
}
