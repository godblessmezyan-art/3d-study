import {influence} from './atlas.js';
import {smooth} from './geology/noise.js';

// Weather fronts drift through provincial borders. The renderer and the
// standalone WebSocket relay sample the same field without importing Three.js.
export function climateAt(s,x,z,t) {
  const front=Math.sin(t*.023+x*.00052+z*.00039);
  const wet=influence(s,2)+influence(s,6);
  return {
    snow:influence(s,3),cloud:influence(s,1),sand:influence(s,4),
    rain:wet*smooth(.57,.78,front),
    storm:wet*smooth(.9,1,front)
  };
}
