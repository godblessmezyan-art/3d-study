// Speeds in metres per second, shared with the room's movement limits.
export const sprintSpeed=12, cabinSprintSpeed=5, teaMultiplier=1.15;

export const baseCaps=Object.freeze({health:100,mana:100,stamina:100});
export const healthRatio=body=>body.health/body.caps.health;
export function refill(body,caps=body.caps) {
  Object.assign(body,{caps,...caps,exhausted:false});
}
// Preserve resource fractions through promotions and changes of vocation.
// A downed character must still be rescued even when awarded experience.
export function setCaps(body,caps=baseCaps) {
  const previous=body.caps;
  if(previous.health===caps.health&&previous.mana===caps.mana&&previous.stamina===caps.stamina)return;
  if(body.health>0)body.health=Math.max(1,Math.round(healthRatio(body)*caps.health));
  body.stamina=body.stamina/previous.stamina*caps.stamina;
  body.mana=body.mana/previous.mana*caps.mana;
  body.caps=caps;
}

export function createVitals(body,caps=baseCaps) {
  refill(body,caps);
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
    if(heal)body.health=Math.min(body.caps.health,body.health+body.caps.health*.02*Math.max(0,dt-healDelay));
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
      body.stamina=Math.min(body.caps.stamina,body.stamina+body.caps.stamina*.2*Math.max(0,dt-breathDelay));
      breathDelay=Math.max(0,breathDelay-dt);
      // A held key or stick must not alternate between walk and run every frame.
      if(body.stamina>=25)body.exhausted=false;
    }
  }
  return {impact,update};
}
