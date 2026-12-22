import {SEED} from '../atlas.js';

export function hash(x, z, seed = 0) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ seed ^ SEED;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export const mix = (a,b,u) => a + (b - a) * u;
export function smooth(a,b,x) {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// Smooth value noise in [-1,1]. Hashing integer grid coordinates avoids a
// finite permutation table and keeps generation independent of chunk order.
export function noise(x,z,scale,seed) {
  const i = Math.floor(x /= scale), j = Math.floor(z /= scale);
  const u = smooth(0,1,x-i), v = smooth(0,1,z-j);
  return 2 * mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
                 mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v) - 1;
}
