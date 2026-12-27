// Remote players are displayed 105 ms behind the incoming snapshot stream.
// Only relay measurements contribute to the extra round trip. Never use
// client timestamps, claimed victims or client-provided hit locations.
export const interpolationMs=105;
export function rewindMs(peer){
  return Number.isFinite(peer.rtt)?interpolationMs+Math.min(75,Math.max(0,peer.rtt)):0;
}

export function recordPose(f,match,now){
  const list=f.history,p=f.peer.state,prev=list.at(-1);
  if(prev&&(prev.match!==match||prev.revision!==f.revision||prev.p.mode!==p.mode||now-prev.at>250))list.length=0;
  else if(prev&&now-prev.at<10)return;
  list.push({match,revision:f.revision,at:now,p:{...p}});
  if(list.length>24)list.shift();
}

export function pastPose(f,match,at){
  const current=f.peer.state,list=f.history;
  if(!list?.length||at<list[0].at)return current;
  for(let i=list.length-1;i>=0;i--){
    const a=list[i];
    if(a.at>at)continue;
    if(a.match!==match||a.revision!==f.revision||a.p.mode!==current.mode)return current;
    const b=list[i+1];
    if(!b)return a.p;
    const u=(at-a.at)/(b.at-a.at);
    const result={...(u<.5?a:b).p};
    for(const axis of ['x','y','z'])result[axis]=a.p[axis]+(b.p[axis]-a.p[axis])*u;
    return result;
  }
  return current;
}
