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

register({id:'stag',name:'金枝原鹿',rank:'动物',animal:true,hp:30,speed:5.6,temper:'timid',
  habitat:p=>p.altitude<155&&p.temperature>1&&p.cover>-.55&&p.kind!==5&&!p.storm});
register({id:'whale',name:'苍穹云鲸',rank:'中立',animal:true,hp:1200,speed:6,radius:6,temper:'migrate',flying:true,hover:3,marker:7,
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
  respawn:600000,habitat:p=>p.rockShelf || p.altitude>92&&p.mountain&&p.kind!==5,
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

// The survey, shoal and pasture routines own placement. Rendering a creature
// as part of a batch does not change its identity or combat rules.
function animals(render,rows,extra={}){
  for(const [id,name,hp,radius,marker,speed,hover] of rows){
    const fights=id==='bear'||id==='boar';
    register({id,name,hp,radius,marker,speed:speed??0,hover,render,animal:true,rank:fights?'中立':'动物',
      temper:fights?'defend':'timid',
      skills:fights?[skill(id==='bear'?'挥爪':'冲撞','arc',2.6,3,id==='bear'?18:10,760,1460,{cos:.05})]:[],
      model:render==='rig'?(id==='spirit'?'stag':id):undefined,
      habitat:p=>p.dawn,...extra});
  }
}
animals('rig',[
  ['deer','林鹿',30,.55,2,4.8],['spirit','灵鹿',65,.65,2.7,5.6],
  ['fox','赤狐',24,.42,1.1,4.2],['frog','青蛙',6,.22,.58,1.35],
  ['cow','奶牛',75,.85,2.1,2.6],['horse','马',80,.82,2.35,5.6],
  ['donkey','驴',55,.68,1.95,3.9],['cat','猫',16,.33,.94,3.9],['shibainu','柴犬',25,.4,1.1,4]
]);
animals('batch',[
  ['chicken','鸡',12,.32,.86,3],['rabbit','野兔',10,.31,.8,4.1],
  ['squirrel','松鼠',8,.27,.7,3.6],['boar','野猪',52,.58,1.4,3.7],
  ['hedgehog','刺猬',14,.26,.6,1.4],['bear','棕熊',108,.83,2.1,3.8],
  ['turtle','龟',32,.35,.65,.92],['otter','水獭',22,.42,.9,3.3],['goat','山羊',38,.5,1.5,3.6]
]);
animals('batch',[
  ['carp','锦鲤',10,.35,2.3],['trout','鳟鱼',8,.3,2.3],['bass','鲈鱼',10,.3,2.3],
  ['silver','银鱼',6,.28,2.3],['moonfish','月光银鳞鱼',15,.4,2.4],['duck','野鸭',14,.4,2.5]
],{aquatic:true});
animals('batch',[
  ['wisp','幽火',5,.24,2.1],['firefly','萤火虫',1,.18,2.1],['butterfly','蝴蝶',1,.2,2.1],
  ['griffin','金羽狮鹫',165,1.65,4,0,2.2],['eagle','山鹰',26,.65,2.8,0,1.2],
  ['owl','猫头鹰',16,.43,2.45,0,1],['crow','乌鸦',12,.36,2.35,0,1],
  ['swallow','燕子',6,.29,2.3,0,1],['dove','白鸽',10,.33,2.35,0,1]
],{flying:true});
animals('pasture',[['sheep','金穗绵羊',35,.54,1.6]]);
animals('pasture',[
  ['leviathan','巡天巨鲸',1200,6,9,0,5.5],['wyvern','赤翼飞龙',420,3.5,6,0,3],
  ['sunfalcon','日隼',120,1.6,4,0,1.6]
],{flying:true});

// Residents keep the same IDs as their daily routes. Hurting one has
// consequences, but never grants money or a hunting commission.
for(const [id,name,hp,model] of [
  ['resident','居民',42],['merchant','商人',48],['worker','农夫与工人',46],
  ['guest','酒馆客人',38],['traveler','旅人',44],['hunter','猎人',64],
  ['watch','城镇卫兵',115],['patrol','巡逻骑士',125,'knight'],
  ['swordsman','流浪剑士',88,'rogue_hooded']
]){
  const guard=id==='watch'||id==='patrol',armed=guard||id==='hunter'||id==='swordsman';
  register({id,name,hp,model,npc:true,guard,radius:.52,marker:2.15,speed:guard?5.2:3.6,
    rank:guard?'卫兵':'中立',temper:armed?'defend':'timid',render:model?'rig':'resident',
    respawn:90000,habitat:()=>false,
    skills:armed?[skill(guard?'缉捕':'还击','arc',3,3.4,guard?15:10,720,1350,{cos:.1})]:[]});
}
