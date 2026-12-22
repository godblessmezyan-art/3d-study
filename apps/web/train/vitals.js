// Speeds in metres per second, shared with the room's movement limits.
export const sprintSpeed=12, cabinSprintSpeed=5, teaMultiplier=1.15;

export function createVitals(body) {
  Object.assign(body,{health:100,stamina:100,exhausted:false});
  let healDelay=0, breathDelay=0;

  function impact(speed) {
    // Leave ordinary jumps and slow descents unharmed. A hard landing
    // cannot strand a traveller outside the train.
    const damage=Math.max(0,Math.round((speed-10)*3));
    if(!damage)return;
    body.health=Math.max(1,body.health-damage);
    healDelay=3;
  }

  function update(dt,heal=true) {
    if(heal)body.health=Math.min(100,body.health+2*Math.max(0,dt-healDelay));
    healDelay=Math.max(0,healDelay-dt);
    if(body.running) {
      body.stamina=Math.max(0,body.stamina-12.5*dt);
      breathDelay=.6;
      if(body.stamina<1e-6) {
        body.stamina=0;
        body.running=false;
        body.exhausted=true;
      }
    } else {
      body.stamina=Math.min(100,body.stamina+20*Math.max(0,dt-breathDelay));
      breathDelay=Math.max(0,breathDelay-dt);
      // A held key or stick must not alternate between walk and run every frame.
      if(body.stamina>=25)body.exhausted=false;
    }
  }
  return {impact,update};
}
