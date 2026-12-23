// Metres, milliseconds, points. All seven training sets are issued to every rider.
export const weapons=[
  ['sword','曦光长剑','长剑',2.85,23,15,640,210,'均衡的横斩，适合贴身周旋。'],
  ['great','誓约巨剑','巨剑',3.25,34,26,1120,450,'宽刃重击，出招较慢，击退更远。'],
  ['shield','狮心盾牌','盾牌',2.25,17,12,710,190,'以盾缘撞击。正面格挡完全吸收伤害。'],
  ['spear','破晓长枪','长枪',3.95,26,19,850,300,'直线突刺，攻击角度较窄。'],
  ['bow','月桂长弓','长弓',24,20,18,960,370,'向前射箭。锁定后自动瞄准对手。',21],
  ['staff','星潮法杖','法杖',18,27,10,1080,420,'消耗 20 点魔力发射星火。蓄力消耗 34 点。',13],
  ['dual','流萤双刃','双刃',2.36,16,12,440,145,'交替斩击，攻击迅捷，距离较短。'],
].map(([key,name,short,range,damage,cost,period,windup,lore,velocity])=>({
  key,name,short,range,damage,cost,period,windup,velocity,type:'装备',
  description:lore+' 攻击 '+damage+' · 射程 '+range+' 米 · 精力 '+cost+'。步行时按 V 拔出，按 P 切换对玩家的伤害。',
}));
export const weaponFor=key=>weapons.find(w=>w.key===key);

export function skill(weapon,action) {
  if(action==='dodge')return {cost:24,period:520,cooldown:1650};
  if(action==='block')return {cost:9,period:960,cooldown:1240};
  if(action!=='attack' && action!=='heavy')return;
  const heavy=action==='heavy',magic=weapon.key==='staff';
  return {
    cost:weapon.cost+(heavy?14:0),mana:magic?(heavy?34:20):0,
    period:weapon.period+(heavy?620:0),windup:weapon.windup+(heavy?560:0),
    cooldown:heavy?3100:weapon.period,damage:Math.round(weapon.damage*(heavy?1.72:1)),
    range:weapon.range,velocity:weapon.velocity,cos:weapon.key==='spear'?.8:.46,
    push:(heavy?.68:.21)*(weapon.key==='great'?1.4:1)
  };
}
