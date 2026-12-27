export const magazine=12, reloadTime=1460;
export const fireModes=['自动','单发','三连发'];
// Half-angle in radians. Shot density and ADS settling use the simulation
// clock. Walking, a crouched stance and a jump all change the same cone.
export function rifleSpread(p,settled,heat){
  const motion=Math.min(1,(p.speed||0)/4);
  return (.009+.013*motion+.014*heat)*(p.crouched?.66:1)*(1-.83*settled)
    +(p.leap||p.grounded===false?.027:0)+(p.running?.012:0);
}
export function rifleDirection(p,cone,random=Math.random){
  const radius=cone*Math.sqrt(random()),angle=random()*2*Math.PI;
  return {yaw:p.yaw+radius*Math.cos(angle)/Math.max(.15,Math.cos(p.pitch||0)),
    pitch:Math.max(-1.5,Math.min(1.5,(p.pitch||0)+radius*Math.sin(angle)))};
}
// All techniques share a cooldown, including across equipment changes.
const styles={
  rifle:['射击','重弹','星贯弹','消耗一发，短暂定身',{damage:23,cost:16,velocity:62,root:480,windup:220}],
  sword:['横斩','劈斩','突进斩','前冲 1.8 米后斩击',{damage:29,cost:23,windup:260,lunge:1.8,cos:.68}],
  great:['挥砍','重劈','回旋斩','横扫周身 3.6 米',{damage:39,cost:32,windup:500,range:3.6,radius:3.6,push:1.1}],
  shield:['盾击','猛撞','震退','正面震退近敌',{damage:21,cost:17,range:3.1,push:3.2,cleave:true}],
  spear:['突刺','贯刺','钩月','钩回前方 5 米内的对手',{damage:24,cost:20,range:5,cos:.89,pull:2.3}],
  bow:['拉弓','强射','缚足箭','命中定身 1 秒',{damage:22,cost:20,velocity:32,root:1000}],
  staff:['星火','星爆','引力场','牵引 6 米内的敌人',{damage:26,cost:8,mana:28,range:6,radius:6,pull:3,windup:420}],
  dual:['快斩','交叉斩','汲血斩','回复实际伤害的 65%',{damage:28,cost:20,windup:160,leech:.65}],
};

// Metres, milliseconds, points. Equipment is issued to every rider.
export const weapons=[
  ['sword','曦光长剑','长剑',2.85,23,15,640,210,'均衡的横斩，适合贴身周旋。'],
  ['great','誓约巨剑','巨剑',3.25,34,26,1120,450,'宽刃重击，出招较慢，击退更远。'],
  ['shield','狮心盾牌','盾牌',2.25,17,12,710,190,'以盾缘撞击。正面格挡完全吸收伤害。'],
  ['spear','破晓长枪','长枪',3.95,26,19,850,300,'直线突刺，攻击角度较窄。'],
  ['bow','月桂长弓','长弓',24,20,18,960,370,'长按拉弓，松开发射。拉得越满，箭越快、伤害越高。',21],
  ['staff','星潮法杖','法杖',18,27,10,850,235,'星火消耗 20 魔力。星爆消耗 34 魔力，命中后溅射 3 米。',17],
  ['dual','流萤双刃','双刃',2.36,16,12,440,145,'交替斩击，攻击迅捷，距离较短。'],
  ['rifle','星铸魔导步枪','步枪',30,9,2,195,24,'按住连射，晶匣 12 发。按 R 换弹，右键开镜，滚轮切换倍率，中键武技。',58],
].map(([key,name,short,range,damage,cost,period,windup,lore,velocity])=>({
  key,name,short,range,damage,cost,period,windup,velocity,type:'装备',
  light:styles[key][0],heavy:styles[key][1],tech:styles[key][2],effect:styles[key][3],
  description:lore+' 攻击 '+damage+' · 射程 '+range+' 米 · 精力 '+cost+'。'+styles[key][2]+'（E）'+styles[key][3]+'。装备后按 2 拔出，'+(key==='bow'?'左键拉弓、右键强射。':key==='rifle'?'左键射击。':'左键轻击、右键重击。')+'按 1 收起。',
}));
export const weaponFor=key=>weapons.find(w=>w.key===key);

export const bowCharge=(kind,elapsed)=>Math.min(1,Math.max(0,elapsed/(kind==='heavy'?1100:750)));

// Drawing already paid the wind-up time. Keep the original recovery floor
// and the quick shot's base damage, even for a tap between two frames.
export function looseArrow(ability,kind,elapsed) {
  const bow=weaponFor('bow');
  const charge=bowCharge(kind,elapsed),drawn=Math.min(elapsed,ability.windup);
  const maxDamage=kind==='heavy'?ability.damage:bow.damage*1.3;
  ability.damage=bow.damage+Math.round((maxDamage-bow.damage)*charge);
  ability.velocity=bow.velocity+(kind==='heavy'?19:11)*charge;
  ability.period-=drawn;
  ability.cooldown-=drawn;
  ability.windup=0;
  return charge;
}

export function skill(weapon,action) {
  if(action==='dodge')return {cost:24,period:520,cooldown:1650};
  if(action==='block')return {cost:9,period:960,cooldown:1240};
  if(action==='tech')return {
    range:weapon.range,cos:.38,windup:310,period:940,cooldown:6000,push:.38,
    ...styles[weapon.key][4]
  };
  if(action!=='attack' && action!=='heavy')return;
  const heavy=action==='heavy',magic=weapon.key==='staff';
  return {
    cost:weapon.cost+(heavy?14:0),mana:magic?(heavy?34:20):0,
    period:weapon.period+(heavy?620:0),windup:weapon.windup+(heavy?560:0),
    cooldown:heavy?3100:weapon.period,damage:Math.round(weapon.damage*(heavy?1.72:1)),
    range:weapon.range+(heavy&&!weapon.velocity ? .32 : 0),
    velocity:weapon.velocity&&weapon.velocity*(heavy?1.45:1),
    splash:magic&&heavy?3:0,cleave:heavy&&weapon.key==='great',
    cos:weapon.key==='spear'?.8:heavy?.69:.46,
    push:(heavy?.68:.21)*(weapon.key==='great'?1.4:1)
  };
}
