import {surface} from '../airspace.js';
import {caves,SIZE,WATER} from '../land.js';
import {generate} from '../terrain-worker.js';
import {occupied} from '../adventure/ledger.js';
import {settlementsBlock,coachBlocks,vegetation} from './collision.js';
import {zone} from './zones.js';
import {reserved} from './grounds.js';
import {denClearing} from '../ecology/sites.js';

// Keep only collision circles, shared by all rooms. Never trust client chunk
// visibility or load order. Cover level 1 retains all collidable vegetation.
const tiles=new Map();
function forest(x,z) {
  if(reserved(x,z,-3)||denClearing(x,z,-3))return false;
  for(let i=Math.floor((x-3)/SIZE);i<=Math.floor((x+3)/SIZE);i++) {
    for(let j=Math.floor((z-3)/SIZE);j<=Math.floor((z+3)/SIZE);j++) {
      const key=i+','+j;
      if(!tiles.has(key)) {
        if(tiles.size>=64)tiles.delete(tiles.keys().next().value);
        tiles.set(key,vegetation(generate(i,j,0,0,1),i*SIZE,j*SIZE));
      }
      const a=tiles.get(key);
      for(let k=0;k<a.length;k+=4)if((x-a[k])**2+(z-a[k+1])**2<a[k+2]**2)return true;
    }
  }
  return false;
}

export function battlefield(room) {
  function blocked(x,z,y) {
    const t=room.flight;
    if(t && Math.abs(y-t.y)<4.5) {
      const dx=x-t.x,dz=z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
      if(coachBlocks(dx*c-dz*s,dx*s+dz*c))return true;
    }
    return settlementsBlock(x,z)||occupied(x,z)||caves.blocked(x,z,0)||forest(x,z);
  }
  function footing(p) {
    if(zone(p)==='safe')return false;
    const h=surface(p.x,p.z);
    return h>WATER && Math.abs(h+1.65-p.y)<.19 && !blocked(p.x,p.z,p.y);
  }
  function clear(a,b,walking=false) {
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.14));
    for(let i=1;i<=steps;i++) {
      const t=i/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t;
      if(blocked(x,z,y) || zone({x,z,mode:'field',grounded:true})==='safe')return false;
      const h=surface(x,z);
      if(walking ? h<=WATER || Math.abs(h+1.65-y)>.48 : h>=y-.6)return false;
    }
    return true;
  }
  return {footing,clear,height:(x,z)=>surface(x,z)+1.65};
}
