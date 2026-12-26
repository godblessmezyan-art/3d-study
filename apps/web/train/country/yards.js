import {pier,drains,plankHalf} from './terraces.js';

// Local footprints shared by the scenery, vegetation and collision indices.
// Leave the centre of each gate, path and bridge open for pedestrians.
function yard(){
  const items=[];
  function add(kind,u,v,w,d,h,angle=0){
    items.push({kind,u,v,w,d,h,angle});
  }
  return {items,add};
}
const maple=yard(),hill=yard();
const turn=Math.PI/2;
const sides=[-1,1];

// The two vacant plots on the chapel street share an axis across the road.
maple.add('fountain',-35,-32,4.3,4.3,2.2);
maple.add('bench',-35,-25.9,3.1,.74,.98,Math.PI);
maple.add('bench',-29.8,-32,2.8,.74,.98,-turn);
maple.add('bench',-40.4,-33,2.8,.74,.98,turn);
for(const s of sides){
  maple.add('border',-35+s*4.8,-38.6,5.3,.64,1.1);
  maple.add('border',-35+s*6.9,-29.7,6.6,.64,1.1,turn);
  maple.add('pillar',-35+s*2.1,-38.6,.71,.71,2.2);
  maple.add('border',-35+s*4.8,-49,5.6,.64,1.1,Math.PI);
  maple.add('bench',-35+s*4.4,-50.3,3.1,.74,.98,Math.PI);
  // Chapel forecourt and corners at the far end of the north street.
  maple.add('border',s*7.3,-32.2,8,.69,1.1,turn);
  maple.add('pillar',s*7.3,-37,.76,.76,2.2);
  maple.add('border',-71,pier.v+s*5.8,5.6,.65,1.1,turn);
  maple.add('pillar',-71,pier.v+s*2.87,.73,.73,2.2);
  maple.add('rail',(pier.land+pier.tip)/2,pier.v+s*(pier.half-.14),
    pier.land-pier.tip-.32,.23,1.12);
  for(const u of [-23,23,53]){
    maple.add('border',u,4.65*s,3.75,.56,.96,s<0?0:Math.PI);
  }
}
maple.add('rail',pier.tip+.16,pier.v,2*pier.half-.26,.23,1.12,turn);
maple.add('bench',-35,-58,3.1,.74,.98);
maple.add('bench',16.2,-48,3.1,.74,.98);

// A smallholding beside the eastern chalet, with a clear way to the well.
hill.add('well',32,11,2.78,2.5,3.8);
hill.add('logs',25.6,9,2.61,1.23,1.05,turn);
for(const v of [6,8.15,10.3,12.45])hill.add('bed',37,v,5.6,1.25,.58);
hill.add('fence',40.8,9.6,11.4,.18,1.05,turn);
hill.add('fence',36.8,4,8,.18,1.05);
hill.add('fence',28,4,3.1,.18,1.05);
hill.add('fence',36,15.25,9.6,.18,1.05);
hill.add('fence',26.9,15.25,4.6,.18,1.05);
hill.add('bench',27,6.35,2.6,.74,.98,turn);
hill.add('trough',-25.7,-7.4,3.64,1,.78,turn);
hill.add('logs',-25.2,9,2.61,1.16,1.05,turn);
for(const u of [-36.2,-12,12,38]){
  hill.add('fence',u,-3.68,3.36,.18,1.05);
}
for(const d of drains)for(const s of sides){
  hill.add('footrail',d.cross+s*(plankHalf-.12),d.v+Math.sign(d.v)*.48,2.24,.14,.96,turn);
}

export const yards={maple:maple.items,hill:hill.items};
