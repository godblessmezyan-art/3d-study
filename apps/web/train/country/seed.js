import {randomAt,SEED} from '../atlas.js';

// Substitute the settlement seed for the atlas salt without moving terrain,
// authored quest anchors, or the player's world-scoped adventure save.
export function countryRandom(seed){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('外郡种子须为 0 到 4294967295 之间的整数');
  return (x,z,channel=0)=>randomAt(x,z,channel^seed^SEED);
}
