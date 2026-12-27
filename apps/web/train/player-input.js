// All player controls feed the same movement body and combat intent sender.
// Touch tuning is in CSS pixels and degrees/second, independent of render DPR.
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const defaults={look:100,hip:90,ads:80,x2:64,x4:42,smooth:14,assist:22,gyro:65,
  hold:false,haptics:true,layout:{}};
export function preferences(raw){
  let data;
  try{data=JSON.parse(raw);}catch{}
  const result={...defaults,layout:{}};
  for(const [name,value] of Object.entries(defaults)){
    const v=data?.[name];
    if(typeof value==='boolean'&&typeof v==='boolean')result[name]=v;
    if(typeof value==='number'&&Number.isFinite(v))result[name]=
      name==='assist'||name==='smooth'?clamp(v,0,40):clamp(v,10,200);
  }
  for(const [name,p] of Object.entries(data?.layout||{})){
    if(!p||![p.x,p.y,p.size,p.opacity].every(Number.isFinite))continue;
    result.layout[name]={x:clamp(p.x,0,1),y:clamp(p.y,0,1),size:clamp(p.size,.72,1.5),opacity:clamp(p.opacity,.25,1)};
  }
  return result;
}
export function stickVector(dx,dy,width,running=false,deadZone=.055){
  const d=Math.hypot(dx,dy),r=Math.max(width,1);
  const gain=clamp((d/r-deadZone)/.31,0,1)/Math.max(.001,d);
  return {x:dx*gain,y:dy*gain,running:d>r*(running?.44:.52)};
}
export function createPlayerInput({motion,battle,config,desktop,jump,interact,reduced}){
  let residualX=0,residualY=0,zoom=1,kick=0,ads=false,heldAim=false;
  const touchMode=()=>battle().touch;
  function aim(value){
    if(ads===value)return;
    ads=value;
    motion().body.aiming=value;
    if(value)battle().unlock();
  }
  function command(name,value){
    const m=motion(),c=battle();
    if(!m)return;
    const b=m.body;
    switch(name){
      case 'key':return m.keys.add(value);
      case 'up':return m.keys.delete(value);
      case 'move':return Object.assign(m.stick,value);
      case 'jump':return jump();
      case 'interact':return interact();
      case 'holdCrouch':
        if(!value)b.crouched=false;
        else if(!m.transitioning&&!m.crossing&&!b.mount&&b.grounded&&!b.immobilized&&['field','walk'].includes(b.mode))b.crouched=true;
        return;
      case 'crouch':
        if(!m.transitioning&&!m.crossing&&!b.mount&&b.grounded&&!b.immobilized&&['field','walk'].includes(b.mode))
          b.crouched=!b.crouched;
        return;
      // A held control can outlive a reload. A toggle closes on reload.
      case 'holdAim':
        heldAim=!!value&&c.aimReady;
        return aim(heldAim&&c.canAim);
      case 'aim':
        heldAim=false;
        return aim(!!value&&c.canAim);
      case 'lower':return aim(false);
      case 'zoom':
        zoom=value<0?(zoom===1?4:zoom/2):(zoom===4?1:zoom*2);
        return;
      case 'fire':return c.trigger(value);
      case 'release':return c.endTrigger(value);
      case 'equip':return c.equip(value);
      default:return c.command(name);
    }
  }
  function turn(dx,dy){
    const c=battle();
    if(c.visible)c.look(dx,dy);
    else motion()?.drag(dx,dy);
  }
  function look(dx,dy,source){
    if(!Number.isFinite(dx+dy))return;
    if(source==='mouse'){
      // Raw deltas are distance, not speed. Do not smooth, scale by dt, or
      // apply touch friction. Zoom and the ADS multiplier are independent.
      const gain=(desktop?.sensitivity??100)/100*(ads?(desktop?.ads??80)/100/zoom:1);
      return turn(dx*gain,dy*gain*(desktop?.vertical??100)/100);
    }
    const c=battle();
    const field=ads?(zoom===1?'ads':'x'+zoom):c.firing?'hip':'look';
    const scale=(source==='gyro'?config.gyro/100:3.1/clamp(innerWidth,500,920))*config[field]/100;
    const brake=c.visible&&config.assist?1-config.assist*.01*c.friction():1;
    const factor=scale*brake;
    // Apply the main displacement on the input event. Only the tail waits
    // for the next simulation frame. Splitting one swipe into N events is neutral.
    const tail=source==='gyro'?0:config.smooth*.01;
    dx*=factor;dy*=factor*(source==='gyro'?1:.87);
    turn(dx*(1-tail),dy*(1-tail));
    residualX+=dx*tail;residualY+=dy*tail;
  }
  function pulse(duration){
    if(config.haptics&&touchMode()&&!document.hidden){
      try{navigator.vibrate?.(duration);}catch{}
    }
  }
  function shot(){
    const b=motion().body;
    if(!reduced()){
      // Only recover the pitch actually applied at the upper look limit.
      const rise=Math.max(0,Math.min(1.4-b.pitch,.047-kick,(ads?.009:.016)*(b.crouched?.70:1)));
      kick+=rise;
      b.pitch=Math.min(1.4,b.pitch+rise);
    }
    pulse(9);
  }
  function step(dt){
    const b=motion().body,c=battle();
    if(heldAim&&!c.aimReady)heldAim=false;
    if(ads||heldAim)aim((ads||heldAim)&&c.canAim);
    const k=reduced()?1:1-Math.exp(-dt*19);
    b.scopeBlend=(b.scopeBlend||0)+((ads?1:0)-(b.scopeBlend||0))*k;
    b.zoomPower=(b.zoomPower||1)+((ads?(zoom===1?1.32:zoom):1)-(b.zoomPower||1))*k;
    if(kick>0){
      const delta=kick<.0001?kick:kick*(1-Math.exp(-dt*9));
      b.pitch=Math.max(-1.48,b.pitch-delta);
      kick-=delta;
    }
    if(residualX||residualY){
      const part=Math.abs(residualX)+Math.abs(residualY)<.00005?1:1-Math.exp(-dt*125);
      turn(residualX*part,residualY*part);
      residualX*=1-part;residualY*=1-part;
    }
  }
  function reset(){
    const b=motion()?.body;
    if(b){
      b.pitch=Math.max(-1.48,b.pitch-kick);
      b.aiming=false;
      b.scopeBlend=0;b.zoomPower=1;
    }
    ads=heldAim=false;kick=residualX=residualY=0;
  }
  return {command,look,step,shot,pulse,reset,get aiming(){return ads;},get zoom(){return zoom;}};
}
