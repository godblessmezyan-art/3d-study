// All distances are in metres, durations in milliseconds. Skill centres are
// fixed at windup start so the telegraph and the server test use the same aim.
const skill=(name,shape,range,radius,damage,windup,recovery,extra={})=>
  ({name,shape,range,radius,damage,windup,recovery,...extra});
const species=new Map();
export function register(def) {
  if(!/^[a-z]+$/.test(def.id)||species.has(def.id)||!(def.hp>0)||!def.habitat)
    throw new Error('Invalid species '+def.id);
  species.set(def.id,Object.freeze({speed:1.4,radius:.65,skills:[],pack:1,respawn:180000,...def}));
}
export const creature=id=>species.get(id);
export const bestiary=()=>[...species.values()];

register({id:'stag',name:'金枝原鹿',rank:'动物',hp:30,speed:5.6,temper:'timid',
  habitat:p=>p.altitude<155&&p.temperature>1&&p.cover>-.55&&p.kind!==5&&!p.storm});
register({id:'whale',name:'苍穹云鲸',rank:'中立',hp:1200,speed:6,radius:6,temper:'migrate',flying:true,
  habitat:p=>p.kind===1&&p.cloud>.45});
register({id:'wolf',name:'霜原巨狼',rank:'敌对',hp:64,speed:4.8,pack:3,temper:'flank',radius:.76,marker:2.31,
  habitat:p=>p.snow>.46&&p.temperature<2&&p.altitude>66,
  loot:{item:'霜牙',coins:9,shards:0},skills:[skill('扑咬','leap',5,1.8,14,820,1650)]});
register({id:'elder',name:'远古树灵',rank:'精英',hp:178,speed:1.35,radius:1.1,temper:'root',marker:4.37,
  habitat:p=>p.kind===2&&p.cover>.13&&p.altitude>0&&p.temperature>0,
  loot:{item:'千年树心',coins:19,shards:1},skills:[
    skill('缠根','snare',11,2.25,13,1350,1400,{root:1550}),
    skill('荆棘绽放','burst',5.2,5.4,25,1410,1940)]});
register({id:'guard',name:'遗迹禁卫',rank:'精英',hp:148,speed:2.4,temper:'counter',marker:2.96,
  habitat:p=>p.ruin,loot:{item:'古王徽印',coins:18,shards:1},
  skills:[skill('盾锋反击','arc',3.5,3.85,21,870,1520,{cos:.22})]});
register({id:'titan',name:'泰坦岩魔',rank:'区域首领',hp:340,speed:2.8,radius:1.55,temper:'siege',marker:4.86,
  respawn:600000,habitat:p=>p.altitude>92&&p.mountain&&p.kind!==5,
  loot:{item:'泰坦岩芯',coins:45,shards:2,relic:'山岳之冠'},
  skills:[skill('裂地重锤','arc',4.8,5.2,27,1400,1800,{cos:.23,heavy:true}),
    skill('震地波','burst',10,10,24,1700,2100,{heavy:true})]});
register({id:'dragon',name:'熔焰古龙',rank:'世界首领',hp:620,speed:3.7,radius:2,temper:'soar',flying:true,marker:4.5,
  respawn:1200000,habitat:p=>p.volcano&&p.temperature>28&&p.altitude>100,
  loot:{item:'熔金龙鳞',coins:92,shards:4,relic:'烬翼之冠'},
  skills:[skill('焚天龙息','cone',15,16,28,1600,1800,{cos:.78}),
    skill('陨火','burst',6,6.4,36,1650,1750,{heavy:true})]});

// The birthplace controls biome and time. A single coat/rig can serve several
// ranks, while IDs, attacks, receipts and commissions stay species-specific.
const frontier=[
  ['wildwolf','林地野狼','wolf','flank',48,4.6,2,'狼牙',skill('夹击','leap',4.6,1.7,12,840,1700)],
  ['bandit','拦路强盗','rogue_hooded','raid',57,3.4,2,'盗匪腰牌',skill('劫道斩','arc',3,3.35,14,840,1540,{cos:.22})],
  ['goblin','荆棘哥布林','goblin','flank',36,3.4,2,'荆棘铜扣',skill('伏击','leap',4,1.7,10,780,1560)],
  ['spider','巨型蜘蛛','spider','root',83,2.9,1,'蛛丝腺',skill('缚足蛛网','snare',8,2.25,13,1180,2050,{root:1200})],
  ['skeleton','骷髅战士','warrior','counter',65,2.5,1,'古兵骨片',skill('断刃劈斩','arc',3.25,3.6,16,890,1600,{cos:.16})],
  ['bowman','骷髅弓箭手','warrior','range',49,2.3,1,'苍白箭镞',skill('穿骨箭','snare',14,1.45,17,1400,1900)],
  ['revenant','亡灵骑士','warrior','siege',126,3.2,1,'夜巡徽记',skill('碎魂斩','arc',4,4.2,22,1210,1800,{cos:-.1,heavy:true})],
  ['ghost','幽灵','ghost','root',54,2.6,1,'幽蓝磷光',skill('怨灵恸哭','burst',5,5.3,15,1350,1830)],
  ['sentinel','圣石守卫','titan','siege',146,1.8,1,'圣石残块',skill('碎石震击','burst',6,6.35,20,1460,2050)],
  ['fallen','堕落圣骑士','knight','counter',164,3,1,'蒙尘日轮',skill('蚀日剑','arc',4.2,4.6,23,1180,1810,{cos:.02,heavy:true})],
];
for(const [id,name,model,temper,hp,speed,pack,item,attack] of frontier){
  const elite=hp>100;
  register({id,name,model,temper,hp,speed,pack,rank:elite?'精英':'敌对',marker:id==='sentinel'?3.7:2.4,
    radius:id==='spider'||id==='sentinel'?1.12:.61,
    habitat:p=>p.dawn&&p.altitude>-1&&(!['ghost','revenant'].includes(id)||p.night),
    loot:{item,coins:elite?17:8,shards:elite?1:0},skills:[attack]});
}
