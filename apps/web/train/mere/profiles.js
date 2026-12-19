// Weights are budgets for a landscape plan, never percentages of covered terrain.
// Heights are metres above sea datum. Slope is rise / run at the buildable apron.
export class BiomeProfile {
  constructor(nature,landmarks,style,materials,height,slope,plants,distribution,roads,water,
              palette,settlement,ruins,atmosphere,sound) {
    Object.assign(this,{nature,civilization:100-nature,landmarks,style,materials,height,slope,
      plants,distribution,roads,water,palette,settlement,ruins,atmosphere,sound});
    Object.freeze(this);
  }
}
export const biomes={
  forest:new BiomeProfile(95,.12,'canopy',['cedar','moss'],[8,160],.24,['fir','oak'],'groves','trails','brooks',['#274839','#93ac54'],[0,2],.09,'haze','leaves'),
  alpine:new BiomeProfile(92,.17,'shelter',['granite','pine'],[72,410],.35,['spruce'],'treeline','passes','glacier',['#95b0cb','#f0f7ff'],[0,3],.07,'snow','gusts'),
  vale:new BiomeProfile(90,.19,'cloister',['marble','copper'],[12,140],.22,['maple','wisteria'],'streamside','stairs','falls',['#67417d','#f4bdde'],[1,3],.12,'mist','bells'),
  hills:new BiomeProfile(85,.24,'lodge',['timber','slate'],[15,120],.28,['fir','beech'],'ridges','switchbacks','springs',['#47653b','#ddac61'],[1,4],.08,'wind','pines'),
  lake:new BiomeProfile(80,.32,'arcade',['limestone','verdigris'],[-12,34],.18,['willow','alder'],'banks','causeway','inlets',['#236365','#e5cc89'],[4,8],.04,'spray','cascade'),
  ruins:new BiomeProfile(75,.55,'sanctum',['basalt','crystal'],[18,172],.42,['ivy'],'crevices','fragments','sinkholes',['#5b5272','#c098f6'],[0,2],.75,'dust','drones'),
  rural:new BiomeProfile(70,.29,'gable',['oak','clay'],[0,65],.15,['apple','wheat'],'plots','lanes','canals',['#af8239','#72a048'],[5,14],.03,'clear','larks'),
  trade:new BiomeProfile(45,.48,'quay',['brick','tile'],[0,32],.1,['poplar'],'avenues','spokes','harbour',['#c76534','#29858b'],[22,90],.02,'smoke','market'),
  royal:new BiomeProfile(25,.8,'gothic',['travertine','gold'],[4,90],.09,['cypress'],'parterre','rings','moats',['#d6a952','#366b91'],[90,900],.01,'sun','choir')
};
