import {fade} from '../survey.js';

// Surveyed in the local street frame. Stable settlement IDs include the seed,
// so a new survey cannot inherit earthworks from an unrelated site.
const sites=new Map([
  ['sb-e21754d54922e7df','maple'], // 星枫城: +u west, +v north
  ['sb-e8557f7183dc1af7','hill'],  // 明丘村: +u east, +v south
]);
export const terraceFor=id=>sites.get(id);

// Street centre lines, also used for house setbacks and the pedestrian graph.
// Keep the station approach on the centre datum, and lift the chapel court.
export const mapleRows=[
  [[-65,-47],[-49,-47],[-34,-44],[-20,-42],[-14,-42],[-6,-42],[0,-42],[20,-42],[34,-43],[48,-48],[64,-48]],
  [[-65,46],[-48,46],[-34,43],[-20,42],[-14,42],[-6,42],[0,42],[6,42],[14,42],[20,42],[34,44],[49,44],[64,42]],
];

// Centres and half-extents. The three northern beds climb towards the ridge.
// The two-metre lattice needs a clear riser between neighbouring flat beds.
export const hillFields=[
  [-23,-30,15,4],[21,-30,20,4],[18,-45,24,3],
  [-29,34,12,8],[21,29,10,4],[27,43,16,4],
];

// Dimensions in the street frame. The pier starts where the shore crosses
// the board level. Keep both ditches on even rows of the terrain lattice.
export const pier={land:-82,tip:-96,v:46,half:2.15,y:-.48};
export const drains=[
  {a:8,b:38,v:-22,cross:18},
  {a:8,b:34,v:22,cross:24},
];
export const plankHalf=1.24;

function trench(u,v){
  const {a,b,v:row}=drains[v<0?0:1],offset=Math.abs(v-row);
  if(u<=a-2||u>=b+2||offset>=2)return 0;
  const depth=.32+.16*fade(b,a,u);
  return depth*fade(a-2,a,u)*fade(b+2,b,u)*fade(2,0,offset);
}

export function rise(site,u,v){
  if(site==='maple'){
    const chapel=2.65-1.55*fade(-10,-14,u);
    const north=2.05*fade(6,14,u)-2.15*fade(-6,-14,u);
    return chapel*fade(-16,-24,v)+north*fade(16,24,v);
  }
  // Keep the western road tie-in, the central footpath and the entire
  // landing rectangle level. Each pair of houses shares its own bench.
  const west=fade(-6,-10,u),east=fade(6,10,u);
  const street=1.35*east-1.35*west*fade(-48,-40,u);
  // Hold a four-metre landing across the field steps. A continuous
  // cross-slope here would bury the east ends of the timber risers.
  const terrace=1.05+.525*(fade(-8,-6,u)+fade(-2,0,u));
  const north=terrace+(4.15-terrace)*fade(-34,-42,v)*fade(-24,-6,u);
  const south=-3.35*fade(-8,-16,u)+east*(1.35-1.05*fade(34,38,v));
  return street+(north-street)*fade(-16,-26,v)+(south-street)*fade(16,26,v)-trench(u,v);
}

// Walking and drawing use the identical tilted plane between the two banks.
export function crossingHeight(p,d,v){
  const low=rise(p.terrace,d.cross,d.v-2),high=rise(p.terrace,d.cross,d.v+2);
  return p.y+.055+low+(high-low)*(v-d.v+2)/4;
}

export function terraceDeck(p,x,z){
  if(p.terrace==='maple'){
    const u=p.x-x;
    if(u>=pier.tip&&u<=pier.land&&Math.abs(p.z-z-pier.v)<=pier.half)return pier.y;
  }else{
    const u=x-p.x,v=z-p.z;
    for(const d of drains)if(Math.abs(u-d.cross)<=plankHalf&&Math.abs(v-d.v)<=2)
      return crossingHeight(p,d,v);
  }
  return null;
}

// Return the outer belt to the surveyed hillside. Never bleed noise onto
// building pads, the plaza, the cropland or the coach's walking clearance.
export function grade(p,x,z,h){
  const maple=p.terrace==='maple',sign=p.turn===2?-1:1;
  const u=(x-p.x)*sign,v=(z-p.z)*sign;
  const y=p.y+rise(p.terrace,u,v);
  const ax=Math.abs(u);
  const side=maple?70:44;
  // Above the short western field, blend early into the bank below the
  // through road. Round the outer corners so the two slopes join smoothly.
  const back=maple?66+4*fade(26,10,ax):48-10*fade(-6,-20,u);
  const front=maple?63+9*fade(18,8,ax):48;
  const rim=Math.hypot(Math.max(0,ax-side),Math.max(0,-v-back,v-front));
  return y+(h-y)*fade(0,maple?16:11,rim);
}
