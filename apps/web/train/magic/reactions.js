// One attachment per target. Resolve in relay hit order, never on a DOT,
// secondary reaction or client event. A consumed pair cannot be reused.
export const pairs=[
  ['fire','ice','融解',28,0],['fire','storm','超载',21,300],
  ['fire','wind','烈焰风暴',19,0,4],['ice','storm','霜雷',17,1150],
  ['ice','wind','暴风雪',14,850,5],['storm','wind','雷暴',22,300,5],
  ['light','fire','圣焰',18,0,0,16],['dark','wind','暗影旋涡',18,650,4]
].map(([a,b,name,bonus,root,radius,heal])=>({a,b,name,bonus,root,radius,heal}));
export function attach(state,element,owner,now) {
  const mark=state.mark;
  if(mark?.end>now && mark.element!==element && !(state.nextReaction>now)){
    const reaction=pairs.find(r=>r.a===mark.element&&r.b===element||r.b===mark.element&&r.a===element);
    if(reaction) {
      state.mark=null;
      state.nextReaction=now+1500;
      return {...reaction,owners:[...new Set([mark.owner,owner])]};
    }
  }
  state.mark={element,owner,end:now+4800};
}
export function control(state,now,ms,boss=false) {
  if(!ms||now<state.immunity)return 0;
  const duration=Math.min(boss?450:1450,ms);
  state.immunity=now+duration+2400;
  return duration;
}
