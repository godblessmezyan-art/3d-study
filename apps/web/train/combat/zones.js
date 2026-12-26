import {onDeck} from '../magic/campus.js';
import {closest} from '../atlas.js';
import {venues} from '../rooms/plan.js';
import {arena,arenaDistance} from './grounds.js';

// Invitation duels and hunts respect travel zones. Free damage is per attacker.
export function zone(p) {
  if(!p || p.mode!=='field' || p.dropping || p.rest || p.place || !p.grounded)return 'safe';
  const {x,z}=p,city=closest(x,z);
  if(onDeck(x,z)||Math.hypot(x-city.x,z-city.z)<(city.id==='0,0'?424:city.kind===1?520:265) ||
    venues.some(({lot})=>Math.hypot(lot.x-x,lot.z-z)<16))return 'safe';
  return arenaDistance(x,z)<=arena.radius?'arena':'field';
}

export function inBounds(p,mode,center) {
  if(mode==='free')return true;
  if(mode==='hunt'&&center.animal)return Math.hypot(p.x-center.x,p.z-center.z)<=modes.hunt.leash;
  return mode==='arena'?arenaDistance(p.x,p.z)<=arena.radius:
    Math.hypot(p.x-center.x,p.z-center.z)<=(modes[mode]||modes.field).leash && zone(p)==='field';
}

// Continuous swept distance keeps a slow frame from crossing another fighter.
export function crossesFighter(a,b,foe) {
  const x=b.x-a.x,z=b.z-a.z;
  const t=Math.min(1,Math.max(0,((foe.x-a.x)*x+(foe.z-a.z)*z)/(x*x+z*z||1)));
  // Players can enter a hunt on the same train step. If this segment's
  // closest point is the start, its distance can only grow.
  if(t===0&&(x||z))return false;
  return Math.hypot(a.x+x*t-foe.x,a.z+z*t-foe.z)<.84;
}

export const modes={
  free:{label:'自由对战'},
  hunt:{label:'协力讨伐',invite:30,leash:36,duration:240000},
  field:{label:'野外决斗',invite:12,leash:32,duration:180000},
  arena:{label:'骑士竞技',invite:arena.radius*2,leash:arena.radius,duration:90000}
};
