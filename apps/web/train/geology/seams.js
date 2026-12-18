// Two bits per clockwise edge, starting at north. Store only positive
// differences so a change on the fine side never invalidates a coarse tile.
export function seamMask({cx,cz,lod},wanted) {
  if(lod===3) return 0;
  const delta=(x,z)=>Math.max(0,(wanted.get(x+','+z)?.lod??lod)-lod);
  return delta(cx,cz-1) | delta(cx+1,cz)<<2 | delta(cx,cz+1)<<4 | delta(cx-1,cz)<<6;
}
