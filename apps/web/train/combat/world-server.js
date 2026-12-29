import {storyBlocked} from '../ecology/frontier.js';
import {bridgeFloor} from '../magic/entities.js';
import {surface} from '../airspace.js';
import {caves,SIZE,WATER} from '../land.js';
import {generate} from '../terrain-worker.js';
import {occupied} from '../adventure/ledger.js';
import {aboveCounter,settlementsBlock,coachBlocks,vegetation,vegetationBlocks} from './collision.js';
import {zone} from './zones.js';
import {reserved} from './grounds.js';
import {denClearing} from '../ecology/sites.js';
import {cabinClear} from '../cabin.js';
import {venues,createEntrance} from '../rooms/plan.js';
import {closest} from '../atlas.js';
import {layoutCity,cityBlocked} from '../city-plan.js';

// Use the same padded, rotated walls as the walking collision test. The
// capitals are several kilometres apart, so only the nearest can overlap.
const districts=new Map();
function urbanObstacle(x,z,overCounter) {
  const s=closest(x,z),dx=x-s.x,dz=z-s.z;
  if(Math.abs(dx)>600||Math.abs(dz)>600)return false;
  if(!districts.has(s.id)) {
    if(districts.size>=8)districts.delete(districts.keys().next().value);
    districts.set(s.id,layoutCity(s));
  }
  return cityBlocked(districts.get(s.id),dx,dz,0,overCounter);
}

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
      if(vegetationBlocks(tiles.get(key),x,z))return true;
    }
  }
  return false;
}

export function battlefield(room,sceneBlocked) {
  const gates=venues.map(createEntrance);
  function height(x,z,space) {
    if(space==='walk')return 2.73;
    if(space==='field') {
      for(const gate of gates) {
        const floor=gate.floor(x,z);
        if(floor!=null)return floor+1.65;
      }
      return Math.max(surface(x,z)+1.65,WATER+.43,bridgeFloor(room.magic||[],x,z)+1.65);
    }
    return Math.max(surface(x,z),bridgeFloor(room.magic||[],x,z))+1.65;
  }
  function blocked(x,z,y,space,ray=false) {
    if(sceneBlocked)return sceneBlocked(x,z,ray?y:undefined);
    const t=room.flight;
    if(t && !t.stowed && Math.abs(y-t.y)<4.5) {
      const dx=x-t.x,dz=z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
      if(coachBlocks(dx*c-dz*s,dx*s+dz*c))return true;
    }
    const overCounter=ray&&aboveCounter(x,z,y);
    if(space==='field') {
      for(const gate of gates) {
        const {lot}=gate.room;
        if(Math.abs(x-lot.x)>24||Math.abs(z-lot.z)>24)continue;
        gate.open=!!room.cabin?.entrances?.[gate.room.key];
        gate.step(0,true);
        const wall=gate.blocked(x,z,ray?y:undefined,room.combat?.atWork?.(gate.room.host.id));
        if(wall!==undefined)return wall;
      }
      if(urbanObstacle(x,z,overCounter))return true;
    }
    return storyBlocked(x,z)||settlementsBlock(x,z,0,overCounter)||occupied(x,z)||caves.blocked(x,z,0)||forest(x,z);
  }
  function footing(p,space) {
    if(space) {
      if(!p||p.mode!==space||!p.grounded||p.passing||p.dropping||p.place||p.rest)return false;
      if(Math.abs(height(p.x,p.z,space)-p.y)>.19)return false;
      return space==='walk'?cabinClear(p.x,p.z,room.cabin?.fixtures):!blocked(p.x,p.z,p.y,space);
    }
    if(zone(p)==='safe')return false;
    const h=height(p.x,p.z)-1.65;
    return h>WATER && Math.abs(h+1.65-p.y)<.19 && !blocked(p.x,p.z,p.y);
  }
  function clear(a,b,walking=false,space) {
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.14));
    let prior=walking&&space==='field'?height(a.x,a.z,space):0;
    for(let i=1;i<=steps;i++) {
      const t=i/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t;
      if(space==='walk') {
        if(!cabinClear(x,z,room.cabin?.fixtures,walking))return false;
        continue;
      }
      if(blocked(x,z,y,space,!walking) || (!space&&zone({x,z,mode:'field',grounded:true})==='safe'))return false;
      if(space==='field') {
        const floor=height(x,z,space);
        // Walk the actual floor, not the chord between two network samples.
        // A shore, staircase or crest can differ substantially from the chord.
        if(walking){
          const rise=floor-prior;
          if(rise>.38||rise< -1.34)return false;
          prior=floor;
        }else if(floor>=y+1.62 && (floor>WATER+.44||surface(x,z)>=y))return false;
        continue;
      }
      const h=height(x,z)-1.65;
      if(walking ? h<=WATER || Math.abs(h+1.65-y)>.48 : h>=y-.6)return false;
    }
    return true;
  }
  return {footing,clear,height};
}
