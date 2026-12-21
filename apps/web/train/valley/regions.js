import {SCALE, MARCH} from '../atlas.js';
import {noise, smooth, woodland} from '../land.js';

// Relative priorities: buildable land, water, access, resources, views, history.
// These describe the hinterland of Dawn only. Other kingdoms keep their climate.
export const zones = {
  crown:    {name:'王都核心区', density:1,   weights:[28,10,24,10, 8,20]},
  plain:    {name:'圣辉平原',   density:.88, weights:[38,18,14,21, 3, 6]},
  river:    {name:'翡翠河谷',   density:.96, weights:[24,28,24,10, 5, 9]},
  mountain: {name:'圣光山脉',   density:.32, weights:[32, 8,14,12,24,10]},
  forest:   {name:'苍翠森林',   density:.38, weights:[25,16,13,28,10, 8]},
  frontier: {name:'边境荒野',   density:.18, weights:[22,12,16,10,26,14]},
};
const profiles = {
  village:{name:'农业村庄',zones:['plain','river'],slope:15,weights:[39,14,12,25,3,7]},
  town:{name:'河畔城镇',zones:['river'],slope:12,weights:[24,29,27,8,4,8]},
  post:{name:'驿站',zones:['plain','river','forest','mountain','frontier'],slope:19,weights:[24,8,35,9,14,10]},
};
const clamp=x=>Math.min(1,Math.max(0,x));
export function zoneAt(x,z,r,height,waterDistance) {
  if(!r.dawn) return null;
  if(r.d<410) return 'crown';
  if(r.weights || r.d>SCALE/2-MARCH*.45) return 'frontier';
  if(height>52+noise(x,z,312,732)*13) return 'mountain';
  if(waterDistance!=null && waterDistance<=56 && height<19) return 'river';
  return woodland(x,z)>.35 ? 'forest':'plain';
}

export function suitability(sample,type,roadAccess=sample.accessibility) {
  const zone=zones[sample.zone], profile=profiles[type];
  if(!zone || sample.water || sample.slope>(profile?.slope??26)) return 0;
  if(profile && !profile.zones.includes(sample.zone)) return 0;
  const visibility=smooth(0,60,sample.height);
  const factors=[sample.terrainSuitability,sample.waterAccess,roadAccess,
    sample.resourceValue,visibility,sample.historicalValue];
  const weighted=weights=>weights.reduce((sum,w,i)=>sum+w*factors[i],0)/100;
  const score=weighted(zone.weights);
  return clamp(profile?.weights ? .35*score+.65*weighted(profile.weights) : score);
}
