import {randomAt,capitals} from '../atlas.js';
import {woodland,landformsAt,region,SIZE} from '../land.js';
import {surface} from '../airspace.js';
import {dominant} from '../geology/landforms.js';
import {chunkOf,stableEntityId} from '../world-config.js';
import {climateAt} from '../climate.js';
import {settlements as country} from '../country/plan.js';
import {settlements as east} from '../marches/plan.js';
import {settlements as valley} from '../valley/plan.js';
import {insideFrost} from '../frost/plan.js';
import {inside as lake} from '../mere/plan.js';
import {zone} from '../combat/zones.js';
import {arenaDistance} from '../combat/grounds.js';
import {sites} from './sites.js';
import {creature} from './registry.js';

const towns=[...country,...east,...valley];
const volcano=capitals[5],temple=sites.find(s=>s.species==='guard');
export function sanctuary(x,z) {
  return zone({mode:'field',x,z,grounded:true})!=='field' || arenaDistance(x,z)<74 ||
    lake(x,z) || insideFrost(x,z) || towns.some(t=>Math.abs(x-t.x)<(t.radius||80)+22 &&
      Math.abs(z-t.z)<(t.radius||80)+22);
}
export function habitat(x,z,hour,seconds) {
  const r=region(x,z),altitude=surface(x,z),cover=woodland(x,z);
  const {rain,cloud,snow,storm}=climateAt(r,x,z,seconds);
  const night=hour<6||hour>=19,form=dominant(landformsAt(x,z,r));
  const temperature=[19,9,21,-4,34,48,24,15][r.kind]-.055*altitude-(night?4:0)-3*rain;
  const mountain=form==='range'||(!form && altitude>105);
  const danger=Math.min(5,1+Number(mountain)+Number(night||storm>.4)+Number(altitude>150)+
    Math.min(2,Math.floor(Math.hypot(x,z)/6000)));
  return {altitude,cover,night,form,kind:r.kind,temperature,rain,cloud,snow,storm:storm>.38,danger,mountain,
    ruin:Math.hypot(x-temple.x,z-temple.z)<34,
    volcano:r.kind===5&&Math.hypot(x-volcano.x+393,z-volcano.z+97)<200};
}

// Identity belongs to the birth chunk. Neither the current position, visiting
// player, time nor the order in which neighbouring chunks load changes it.
export function births(cx,cz,hour,seconds) {
  const result=[],chunkId=cx+','+cz;
  function spawn(id,x,z,key,fixed) {
    const def=creature(id),p=habitat(x,z,hour,seconds);
    if(!def.habitat(p) || (def.loot&&sanctuary(x,z)))return;
    const pack=stableEntityId({chunkId,entityType:id,localOrdinal:key});
    for(let i=0;i<def.pack;i++) {
      const dx=i?(i===1?2:-2):0;
      result.push({id:pack+'-'+i,pack,homeChunk:chunkId,species:id,x:x+dx,z:z+i*1.24,
        danger:p.danger,fixed,seed:randomAt(cx,cz,8172+i)});
    }
  }
  for(const s of sites)if(chunkOf(s.x,s.z).id===chunkId)spawn(s.species,s.x,s.z,s.key,true);
  for(let k=0;k<2;k++) {
    const x=cx*SIZE+12+randomAt(cx,cz,681+k)*104,z=cz*SIZE+12+randomAt(cx,cz,707+k)*104;
    if(sites.some(s=>Math.hypot(s.x-x,s.z-z)<90))continue;
    const p=habitat(x,z,hour,seconds),roll=randomAt(cx,cz,905+k);
    // Weather and time affect recruitment only. Existing animals live out their current cycle.
    if(k===0) {
      if(p.kind===1 && roll<.13)spawn('whale',x,z,k);
      else if(roll<(p.night?.26:.71)-.2*p.rain)spawn('stag',x,z,k);
    } else if(p.snow>.46 && roll<(p.night?.73:.39))spawn('wolf',x,z,k);
    else if(p.kind===2 && roll<.38+p.rain*.32)spawn('elder',x,z,k);
    else if(p.mountain && p.danger>=3 && roll<.055)spawn('titan',x,z,k);
  }
  return result;
}
