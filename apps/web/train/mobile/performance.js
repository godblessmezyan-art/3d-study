// Resolution steps are cheaper than rebuilding the streamed terrain.
const budgets={
  low:[620000,1.1],balanced:[1050000,1.45],high:[1680000,1.85],ultra:[2800000,2.4]
};
export function mobileProfile(q,limited,scale,memory,cores){
  const weak=memory<=4||cores<=4;
  const tier=limited?'low':q==='auto'?(weak?'low':'balanced'):budgets[q]?q:'balanced';
  const [pixels,dpr]=budgets[tier];
  return {tier,pixels,dpr,scale,low:tier==='low'||tier==='balanced'};
}
export function createFrameBudget(){
  let scale=1,seconds=0,count=0,over=0,spare=0,limited=false,next=0,fps=0;
  function reset(){
    scale=1;seconds=count=over=spare=next=fps=0;limited=false;
  }
  // Carry fractional time across refreshes. A fixed 14 ms gate on a 90 Hz
  // display only submits 45 frames/s. Never catch up after a stalled tab.
  function due(now){
    const frame=1000/60;
    if(now+1<next)return false;
    if(now-next>=frame)next=now;
    next+=frame;
    return true;
  }
  function sample(dt){
    if(!(dt>0))return;
    seconds+=dt;count++;
    if(seconds<1.6)return;
    const mean=seconds/count;
    fps=Math.round(1/mean);
    seconds=count=0;
    over=mean>.021?over+1:0;
    spare=mean<.018?spare+1:0;
    if(over>=2){
      over=0;
      if(scale>.64)scale=Math.max(.64,scale-.12);
      else if(!limited)limited=true;
      else return;
    }else if(spare>=4&&scale<1){
      spare=0;scale=Math.min(1,scale+.06);
    }else return;
    return {scale,limited};
  }
  return {sample,reset,due,get fps(){return fps;},get limited(){return limited;}};
}
