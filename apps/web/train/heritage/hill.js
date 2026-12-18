// Local metres above the landing field. The abbey, its arcades and the
// gate sit on level ground. The market climbs the shoulder between them.
export function hill(r) {
  const t=Math.max(0,Math.min(1,(132-r)/71));
  return 10.6*t*t*(3-2*t);
}
export const riseAt=(x,z)=>hill(Math.hypot(x,z));
