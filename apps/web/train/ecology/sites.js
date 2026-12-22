// Surveyed shelves on the existing mountain, taiga, forest and volcanic cone.
// Keep the neighbouring slopes intact, including the graded temple approach.
export const sites=[
  ['titan','圣辉王国 · 西陲石脊',-806,-344,125.16],
  ['wolf','凛冬王国 · 霜牙雪岭',-9087,-9495,191.39],
  ['elder','永恒之森 · 翠冠林',-9144,-250,51.67],
  ['guard','圣辉王国 · 失落圣殿',712,-207,22.86],
  ['dragon','熔火之域 · 赤焰火口',8548,9126,199.19],
  ['whale','苍穹之境 · 逐风云海',-1160,-9320,232]
].map(([species,name,x,z,y])=>({
  species,key:'den-'+species,name,x,z,y,height:24,
  stop:species==='guard'?{x:736,z:-147,yaw:Math.PI}:{x:x-24,z:z-3,yaw:0}
}));
const shelves=sites.filter(s=>!['guard','whale'].includes(s.species));
function edge(s,x,z) {
  const u=x-s.x,v=z-s.z;
  return Math.min(Math.hypot(u,v)-18,Math.max(Math.abs(u+20)-12,Math.abs(v+3)-15));
}
export function denGrade(x,z,h) {
  for(const s of shelves) {
    if(Math.abs(x-s.x)>50 || Math.abs(z-s.z)>36)continue;
    const k=Math.max(0,Math.min(1,edge(s,x,z)/15));
    return s.y+(h-s.y)*k*k*(3-2*k);
  }
  return h;
}
export function denClearing(x,z,margin=0) {
  return shelves.some(s=>Math.abs(x-s.x)<50 && Math.abs(z-s.z)<36 && edge(s,x,z)<1+margin);
}
