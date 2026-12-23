// Surveyed on the original terrain. The buildings stand behind the rally point.
const borders=[
  [0,1,-774,-4414,'长风皇家空港','port'],
  [0,2,-4542,-2433,'森语补给营','camp'],
  [0,6,2502,4194,'南潮军事驻地','barracks'],
  [1,3,-5164,-10759,'寒云哨塔','tower'],
  [2,3,-6995,-4630,'冰枝要塞','fort'],
  [2,7,-6654,4466,'暮林哨塔','tower'],
  [4,5,10374,4490,'赤砂要塞','fort'],
  [5,6,4436,7376,'熔潮皇家空港','port'],
  [6,7,-4815,11294,'远帆补给营','camp'],
  [3,1,-5553,-9430,'霜风军事驻地','barracks'],
  [7,2,-9829,4287,'星暮要塞','fort']
];
const types={port:'皇家空港',camp:'补给营',tower:'哨塔',barracks:'驻地',fort:'要塞'};
export const forts=borders.map(([home,rival,x,z,name,model])=>({
  id:'gate'+home+rival,home,rival,x,z,name,model,kind:types[model]
}));
export const gates=[[-988,218],[129,-9483],[-10409,48],[-10150,-8858],[9495,199],[9446,8943],[270,9484],[-10070,9041]];
const near=(x,z)=>forts.find(p=>Math.abs(p.x-x)<4&&Math.abs(p.z-13-z)<4);
export const outpostWall=(x,z,m=0)=>{
  const p=near(x,z);
  return !!p&&Math.hypot(p.x-x,p.z-13-z)<2.12+m;
};
export const outpostRoof=(x,z)=>near(x,z)?13:0;
export const musterGround=(x,z,m=0)=>forts.some(p=>Math.abs(x-p.x)<15+m&&Math.abs(z-p.z+2)<15+m);
