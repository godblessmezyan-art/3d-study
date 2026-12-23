import {chunkOf} from '../world-config.js';
export function bridgeFloor(items,x,z) {
  let floor=-Infinity;
  let cell;
  for(const e of items)if(e.kind==='bridge'){
    cell??=chunkOf(x,z).id;
    if(!e.cells.includes(cell))continue;
    const dx=x-e.x,dz=z-e.z,s=Math.sin(e.yaw),c=Math.cos(e.yaw);
    if(Math.abs(dx*c-dz*s)<=1.48&&Math.abs(dx*s+dz*c)<=7.5)floor=Math.max(floor,e.y);
  }
  return floor;
}
export function lift(items,owner,now){
  const e=items.find(e=>e.kind==='soar'&&e.owner===owner);
  return e?7*Math.max(0,Math.min(1,(now-e.start)/1200,(e.end-now)/1300)):0;
}
export function manifest(f,s,now) {
  const a=f.peer.state,d=s.id==='bridge'?7:0;
  const x=a.x-d*Math.sin(a.yaw),z=a.z-d*Math.cos(a.yaw),y=a.y-1.65+(d?.13:0);
  const cells=new Set();
  for(const i of [-1,1])for(const j of [-1,1])cells.add(chunkOf(x+8*i,z+8*j).id);
  return {kind:s.id,owner:f.id,x,y,z,yaw:a.yaw,start:now,end:now+s.duration,cells:[...cells]};
}
