// Distances in metres, durations in relay milliseconds. No numeric fields
// from a cast request are used to construct an ability.
export const elements={
  fire:['火','#ff9060','焰矢','燃心','流火','天陨'],
  ice:['冰','#8edfff','冰棱','冰甲','霜环','永冬'],
  storm:['雷','#c2adff','星电','充能','连雷','天罚'],
  wind:['风','#68efcc','风刃','风障','风压','龙卷'],
  light:['光','#ffda80','晨星','祈愈','圣域','复苏'],
  dark:['暗','#ed91e4','蚀魂','夜幕','暗潮','噬星']
};
export const tiers=['基础','辅助','范围','高阶'];
const slots=[
  {mana:12,windup:260,cooldown:1050,damage:17,range:22,velocity:23},
  {mana:21,windup:360,cooldown:6500,duration:4800,range:0},
  {mana:28,windup:540,cooldown:4200,damage:23,range:9,radius:9},
  {mana:42,windup:920,cooldown:10000,damage:42,range:24,velocity:19}
];
const variations={
  fire:[{burn:3},{boost:1.28},{burn:4},{burn:5,splash:4}],
  ice:[{root:360},{shield:32},{root:840},{root:1450,splash:3}],
  storm:[{velocity:48},{charge:38,mana:5},{chain:5,range:16,radius:0,velocity:48},{velocity:60,damage:52}],
  wind:[{push:1.9},{shield:18,cleanse:true},{push:3.6},{push:4.5,splash:5}],
  light:[{leech:.27},{heal:34,range:14},{heal:24,damage:15},{revive:55,heal:52,damage:0,range:16,velocity:0}],
  dark:[{leech:.42},{veil:.55},{pull:2.4},{leech:.7,damage:39}]
};
const effects={
  fire:['灼烧 3 秒','强化魔法伤害 28%','群体灼烧','爆裂与灼烧'],
  ice:['短暂冻结','吸收 32 点伤害','冻结近敌','碎裂并群体冻结'],
  storm:['高速穿空','恢复 38 魔力','跳向附近敌人','超高速重击'],
  wind:['击退','解控并吸收 18 伤害','吹离近敌','强力群体击退'],
  light:['汲取生命','治疗伤势最重的友方','伤敌并治疗近处全队','唤醒倒地旅伴或强效治疗'],
  dark:['汲取生命','减伤 45%','牵引近敌','高额汲取生命']
};
export const spells=Object.entries(elements).flatMap(([element,[,color,...names]])=>
  names.map((name,tier)=>({id:element+tier,element,color,name,tier,description:effects[element][tier],
    ...slots[tier],...variations[element][tier]})));
for(const [id,element,name,mana,cooldown,duration,description] of [
  ['bridge','ice','寒冰桥',22,6000,28000,'向前铺设 15 米冰面'],
  ['soar','wind','御风',28,12500,6500,'随风升空，方向键或摇杆飞行'],
  ['lamp','light','星灯',10,3000,60000,'留下照亮周围的星灯'],
  ['anchor','dark','刻锚',18,5000,180000,'记下脚下位置'],
  ['recall','dark','归锚',24,4500,0,'回到自己的锚点'],
  ['ward','light','守护阵',25,14500,12000,'半径 6 米，讨伐减伤 35%']
])spells.push({id,element,name,mana,cooldown,duration,description,color:elements[element][1],
  tier:4,world:true,windup:450,range:0});
const byId=new Map(spells.map(s=>[s.id,s]));
export const spellFor=id=>byId.get(id);
