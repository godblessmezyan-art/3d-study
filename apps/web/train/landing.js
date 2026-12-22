import {closest} from './atlas.js';
import {surface,rooftop} from './airspace.js';
import {WATER,caves} from './land.js';
import {plainEdge} from './heritage/bounds.js';
import {deck as lakeDeck} from './mere/plan.js';
import {deck as snowDeck} from './frost/plan.js';
import {deck as valleyDeck,rooftop as valleyRoof} from './valley/plan.js';
import {roof} from './saints/plan.js';
import {rooftop as eastRoof} from './marches/plan.js';
import {rooftop as countryRoof} from './country/terrain.js';

export const landingRange=200;
// A fine search close to the train, then a wider sweep towards the shore.
// Offset zero is always first, so the player can park on the spot.
export const landingSites=[];
for(const [inner,outer,step] of [[-1,64,5],[64,landingRange,14]]) {
  for(let x=0;x<=outer;x+=step) for(let z=0;z<=outer;z+=step) {
    const r=Math.hypot(x,z);
    if(r<=inner || r>outer) continue;
    for(const u of x?[x,-x]:[0]) for(const v of z?[z,-z]:[0]) landingSites.push({x:u,z:v,r});
  }
}
landingSites.sort((a,b)=>a.r-b.r);

// Coach space, in metres. Check the stair and its walk-off, the two engine
// nacelles, the pilot and both sides of the hull between the four skids.
const footprint=[[0,-13],[0,10],[3.75,3],[2.65,3],[4.8,3],[4,8],[-4,8],
  [5.7,9],[-5.7,9],[0,-3],[0,4]];
for(let z=-10;z<=10;z+=2) for(const x of [-1.4,1.4]) footprint.push([x,z]);

export function surveySite(x,z,yaw,blocked) {
  const s=closest(x,z), h=surface(x,z,s);
  if(h<WATER+.15) return {issue:'水面'};
  const u=x-s.x, v=z-s.z, d=Math.hypot(u,v);
  // The airfield is open all the way out to the bank. Keep clear of the
  // inner city and the overhead arcades, even before their meshes load.
  if(plainEdge({d,u,dawn:s.id==='0,0'})<0 &&
    !(u>151 && Math.abs(v)<15) && (s.id==='0,0' || d<188)) return {issue:'城区建筑'};
  if(Number.isFinite(rooftop(x,z)) || blocked?.(x,z,1.4,h)) return {issue:'地面有障碍'};
  const c=Math.cos(yaw), a=Math.sin(yaw);
  const sample=(l,f)=>surface(x+c*l+a*f,z+c*f-a*l,s);
  // Fit the supports to a gentle grade, without averaging away a cliff or
  // a twisted landing surface. Positive pitch raises the nose (-Z).
  const fl=sample(-1.14,-7), fr=sample(1.14,-7), rl=sample(-1.14,7), rr=sample(1.14,7);
  if(Math.min(fl,fr,rl,rr)<WATER+.08) return {issue:'岸边太窄'};
  const rise=(fl+fr-rl-rr)/28, bank=(fr+rr-fl-rl)/4.56;
  if(Math.abs(rise)>.135 || Math.abs(bank)>.115) return {issue:'坡度过大'};
  if(Math.abs(fl+rr-fr-rl)>1.5 || Math.abs((fl+fr+rl+rr)/4-h)>.48) return {issue:'地面起伏'};
  for(const [l,f] of footprint) {
    const px=x+c*l+a*f, pz=z+c*f-a*l, y=surface(px,pz,s);
    if(y<WATER+.08) return {issue:'岸边太窄'};
    const stair=f===3;
    if(Math.abs(y-(h-rise*f+bank*l))>(stair?.55:1.05)) return {issue:stair?'车门外不平':'地面起伏'};
    if(Number.isFinite(caves.roof(px,pz)) || lakeDeck(px,pz)!==null || snowDeck(px,pz)!==null || valleyDeck(px,pz)!==null || Number.isFinite(valleyRoof(px,pz)) ||
      Number.isFinite(roof(px,pz)) || Number.isFinite(eastRoof(px,pz)) || Number.isFinite(countryRoof(px,pz)) ||
      blocked?.(px,pz,Math.abs(l)>3 || f>=6?1.45:1.18,y))
      return {issue:stair?'车门外有障碍':'地面有障碍'};
  }
  return {x,z,y:h,yaw,pitch:Math.atan(rise),roll:Math.atan(bank)};
}
