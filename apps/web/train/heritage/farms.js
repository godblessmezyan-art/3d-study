function vineyard(at,block,{x,z,a,w,d},far) {
  const count=Math.floor((w-2)/3.2);
  const spans=Math.max(1,Math.round((d-2.4)/4.25));
  for(let row=0;row<count;row++) {
    const side=(row-(count-1)/2)*3.2;
    const length=d-2.47+.52*Math.sin(x+row*1.7);
    const step=length/spans;
    const height=1+.064*Math.sin(z+row*2.41);
    block(x+side*Math.sin(a),z+side*Math.cos(a),length/2,.34,a);
    at('ridge',0x725238,0,-.04,side,length+.6,.39,1.52);
    if(far) {
      at('ridge',0x607734,0,.26,side,length,1.15*height+.43,1.43);
      continue;
    }
    for(const y of [.88,1.44]) at('rib',0x604127,0,y*height,side,length+.16,.053,.06);
    for(let k=0;k<=spans;k++) {
      const u=k*step-length/2;
      at('rib',k%2?0x896441:0x704f34,u,height*.98,side,.13,height*2.08,.13);
      if(k===spans) break;
      const tint=[0xfff5c1,0xeef4cf,0xd9e9b7,0xffda88][(row+k*3)%4];
      at('cordon',tint,u+step/2,0,side,step,height+.09*Math.sin(x+row+4*k),1,(row+k)%2*Math.PI);
    }
  }
}

export function farms(plan,part,block,frame,far,royal=false) {
  const harvest=[0xcfa555,0x92833a,0xb77d46,0x88974c,0xdbb864];
  for(const field of plan.fields) {
    const {x,z,a,w,d,crop,along}=field;
    const h=crop===2?.23:.59;
    const at=frame(x,z,a);
    if(royal && crop===2) {
      at('grain',0xb78c5a,0,0,0,d,h,w);
      vineyard(at,block,field,far);
      continue;
    }
    at('grain',harvest[crop],0,0,0,along?d:w,h,along?w:d,along?0:Math.PI/2);
    if(far) continue;
    // A broken fence and a dry verge. Keep collision height below a step.
    if(crop===0||crop===3) {
      const u=crop===0?1:-1;
      for(let k=0;k<d-7;k+=3.45) {
        at('rib',0x5e412a,k-d*.5,.52,u*w*.5,.17,1.04,.13);
        at('rib',0x7c5b37,k+1.62-d*.5,.81,u*w*.5,3.47,.12,.1);
      }
    }
  }
  plan.lanes.forEach(({x,z,a,w,d,urban,court},i)=>part(court?'court':'street',urban?0xe1ceb4:0xc39569,x,
    court?.091:urban?.063+(i%7)*.003:.021+(i%3)*.005,z,d,.07,w,a));
  for(const {x,z,a,d,zone} of plan.lots) if(zone===3) {
    const at=frame(x,z,a);
    at('street',0xc69d71,d*.5+3.31,.022,0,7.1,.042,2.12);
    if(!far) for(const side of [-1,1]) {
      at('rib',0x815c3e,d*.5+.86,.61,3.5*side,.18,1.21,.17);
      at('rib',0x815c3e,d*.5+.86,.86,2.6*side,.18,.17,2.41);
    }
  }
  for(const {x,z,a} of plan.mills) {
    const at=frame(x,z,a);
    const timber=0x573d2b;
    at('drum',0xf4dfb3,0,6,0,3.34,12,3.34);
    at('drum',timber,0,1,0,3.46,2,3.46);
    at('gold',timber,0,12,0,3.79,.58,3.79);
    at('steeple',0x643c31,0,12,0,4,6.36,4);
    at('rib',timber,3.27,1.67,0,.43,3.34,1.71);
    at('rib',timber,3.72,10.4,0,2.31,.89,.89);
    at('rotor',0xf0d3a0,4.51,10.4,0,8.98,8.98,8.98);
    at('gold',timber,4.78,10.4,0,.68,.78,.68,0,0,Math.PI/2);
    if(!far) for(let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      const face=frame(x,z,a+angle);
      face('rib',timber,3.34,6,0,.24,12,.24);
      if(i%2) face('lancet',0x203147,3.46,6,0,1.46,2.74,1,Math.PI/2);
    }
    block(x,z,3.5);
  }
}
