import {closest} from '../atlas.js';
import {surface} from '../airspace.js';
import {caravan} from '../adventure/encounters.js';
import {grazing} from '../valley/workday.js';

// The capital's original orbits are sampled by the renderer and the room.
// Include the capital in the ID so a kill never hides a different flock.
const flocks=[[0,2],[0,2],[2],[0,2],[2],[1,2],[0,2],[1]];
const flights=[
  ['leviathan',251,86,.026,.33],
  ['wyvern',224,129,.104,1.47],
  ['sunfalcon',168,78,.181,-1.08]
];
export function skyAnimal(s,i,t){
  if(!flocks[s.kind].includes(i))return;
  const [species,r,height,speed,phase]=flights[i],a=t*speed+phase;
  return {id:'pasture/'+s.id+'/'+species,species,state:'migrate',
    pose:{x:s.x+r*Math.cos(a),y:s.y+height+11*Math.sin(2*a),z:s.z+r*Math.sin(a),yaw:-a-Math.PI/2}};
}

export function* pasture(p,t,hour){
  for(const q of grazing(hour,t,p.x,p.z)){
    yield {id:'pasture/'+q.id,species:'sheep',state:q.walk?'patrol':q.rest?'rest':'forage',
      pose:{x:q.x,y:q.y+1.65,z:q.z,yaw:q.yaw}};
  }
  if(Math.hypot(p.x-54,p.z-326)<145){
    const q=caravan(t,1.6);
    if(Math.hypot(p.x-q.x,p.z-q.z)<83){
      yield {id:'pasture/caravan',species:'donkey',state:q.stride?'patrol':'rest',
        pose:{x:q.x,y:surface(q.x,q.z)+1.65,z:q.z,yaw:q.yaw+Math.PI}};
    }
  }
  const s=closest(p.x,p.z);
  if(Math.hypot(p.x-s.x,p.z-s.z)<970){
    for(const i of flocks[s.kind])yield skyAnimal(s,i,t);
  }
}
