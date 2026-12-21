// Signed distance to the edge of the cultivated plain. Clip it at the
// original east bank so the lake, runway and approach stay intact.
export const plainRadius=396;
export function plainEdge({d,u,dawn}) {
  if(!dawn) return d-230;
  // Return to the original lakeshore beyond the harbour's retaining bank.
  const t=Math.max(0,Math.min(1,(u-230)/32));
  return Math.max(d-plainRadius,u-230+(d-u)*t*t*(3-2*t));
}
