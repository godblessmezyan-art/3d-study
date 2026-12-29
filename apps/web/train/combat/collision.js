import {blocked as mere} from '../mere/plan.js';
import {blocked as east} from '../marches/plan.js';
import {blocked as country} from '../country/terrain.js';
import {obstructed} from '../saints/plan.js';
import {blocked as frost} from '../frost/plan.js';
import {blocked as valley,deck} from '../valley/plan.js';
import {campusWall} from '../magic/campus.js';
import {arenaBlocked} from './grounds.js';
import {surface} from '../airspace.js';

import {highBlocked} from '../heritage/highcity/plan.js';
import {outpostWall} from '../war/outposts.js';
// Only the open band between the counter and its awning admits a ray.
// Footsteps, projectiles below the board and solid buildings stay blocked.
export function aboveCounter(x,z,rayY){
  if(rayY==null)return false;
  const height=rayY-surface(x,z);
  return height>1.03&&height<2.75;
}

export function settlementsBlock(x,z,margin=0,overCounter=false) {
  return highBlocked(x,z,margin)||outpostWall(x,z,margin)||campusWall(x,z,margin)||arenaBlocked(x,z,margin)||country(x,z,margin)||east(x,z,margin,overCounter)||obstructed(x,z,margin)||
    valley(x,z,margin,overCounter)||(deck(x,z)===null && mere(x,z))||frost(x,z);
}

export function coachBlocks(x,z) {
  const side=Math.abs(x);
  return (side<2.08 && z>-13.89 && z<10.52) ||
    (side<5.06 && z>5.24 && z<10.19) ||
    (side<7.25 && z>6.27 && z<11 && side<4.3+.76*(z-6.27));
}

export function vegetation(tile,ox,oz) {
  const obstacles=[];
  for(const plants of [tile.trees,tile.broad,tile.palms,tile.firs,tile.canopy,tile.stonepine,tile.willow,tile.rocks]) {
    for(let i=0;i<plants.length;i+=6) {
      const size=plants[i+3],rock=plants===tile.rocks;
      if(rock && size<1.2)continue;
      obstacles.push(ox+plants[i],oz+plants[i+2],.19+size*(rock?.42:.015),plants[i+1]+size);
    }
  }
  return obstacles;
}

// Each circle stores its world-space top. A river rock can overlap the
// walkway in plan view while sitting entirely below the bridge deck.
export function vegetationBlocks(obstacles,x,z,margin=0,minY) {
  for(let k=0;k<obstacles.length;k+=4) {
    if((x-obstacles[k])**2+(z-obstacles[k+1])**2>=(obstacles[k+2]+margin)**2)continue;
    // Sample the walking surface only when a circle actually overlaps.
    minY??=surface(x,z);
    if(obstacles[k+3]>=minY)return true;
  }
  return false;
}
