import {spellFor} from './spells.js';
import {baseCaps,setCaps} from '../vitals.js';

// The profile stores a choice, never a title or a bonus. A delayed oath
// (including an existing save) immediately uses all the experience earned.
export const vocations={warrior:'战士侧',mage:'法师侧'};
// Cumulative growth. Ascension grants more than the previous nine tiers
// combined. Keep damage reduction on a separate, bounded progression.
export const ranks=[
  {tier:'一阶',xp:0,    growth:0,  guard:0, title:'魔法师'},
  {tier:'二阶',xp:40,   growth:1,  guard:4, warrior:'战士',mage:'大魔法师'},
  {tier:'三阶',xp:160,  growth:3,  guard:8, warrior:'高阶战士',mage:'魔导士'},
  {tier:'四阶',xp:360,  growth:6,  guard:12,warrior:'大战士',mage:'大魔导士'},
  {tier:'五阶',xp:1000, growth:10, guard:16,warrior:'剑师',mage:'魔导师'},
  {tier:'六阶',xp:2560, growth:16, guard:20,warrior:'大剑师',mage:'大魔导师'},
  {tier:'七阶',xp:5760, growth:25, guard:25,warrior:'剑圣',mage:'圣魔导师'},
  {tier:'八阶',xp:11560,growth:40, guard:30,warrior:'传奇剑圣',mage:'传奇法师'},
  {tier:'九阶',xp:21160,growth:64, guard:36,warrior:'半神剑圣',mage:'半神法师'},
  {tier:'十阶',xp:36000,growth:160,guard:45,warrior:'战神',mage:'法神'}
].map((r,i)=>({...r,level:i+1,multiplier:1+r.growth*.25}));
export const level=p=>ranks.findLastIndex(r=>p.xp>=r.xp)+1;
export function career(p) {
  const index=level(p)-1,rank=ranks[index];
  const side=index>0&&Object.hasOwn(vocations,p.vocation)?p.vocation:null;
  return {...rank,side,index,title:rank.title||rank[side]||'待立誓',next:ranks[index+1]};
}
export function bonuses(side,index) {
  const {growth,guard,multiplier}=ranks[index],power=(multiplier-1)*100;
  return {weapon:side==='warrior'?power:0,guard:side==='warrior'?guard:0,
    magic:side==='mage'?power:0,regen:growth*(side==='mage'?2:.5)};
}
export function capsFor(side,index) {
  const warrior=side==='warrior',{growth}=ranks[index];
  return {
    health:baseCaps.health+growth*(warrior?40:20),
    mana:baseCaps.mana+growth*(side==='mage'?50:12),
    stamina:baseCaps.stamina+growth*(warrior?24:10)
  };
}
export const vitalCaps=p=>capsFor(p.vocation,level(p)-1);
export const careerBonus=p=>bonuses(p.vocation,level(p)-1);
export function vocationIssue(p,key,station) {
  if(!Object.hasOwn(vocations,key))return '请选择战士侧或法师侧';
  const {side,index}=career(p);
  if(!index)return '达到二阶后才能选择职业';
  if(side===key)return '已选择此职业';
  if(side&&station!=='mentor')return '请找学院导师塞蕾娜改誓';
}

export const paths={
  knight:['圣殿骑士','盾牌 · 减伤 12%','shield'],
  mage:['元素法师','法杖 · 魔法增伤 12%','staff'],
  ranger:['精灵游侠','长弓 · 弹道射程 +6 米','bow'],
  rogue:['暗影刺客','双刃 · 吸血 +18%','dual'],
  priest:['神圣祭司','长枪 · 治疗 +30%','spear'],
  blade:['魔剑士','长剑或巨剑 · 施法加快 25%','sword']
};
export const attributes={strength:'力量 · 武器伤害 +2%',focus:'专注 · 法术伤害 +2%',spirit:'精神 · 治疗 +3%',will:'意志 · 回魔 +0.4/s'};
export const talents={echo:'共鸣 · 反应 +6',well:'泉涌 · 耗魔 −10%',bark:'坚韧 · 减伤 6%'};
export const specializations={swift:'迅咏 · 前摇缩短 20%',flow:'流转 · 冷却缩短 18%'};
const freshAttributes=()=>({strength:0,focus:0,spirit:0,will:0});
export const newProgress=()=>({branches:{},xp:0,vocation:null,path:'mage',attributes:freshAttributes(),talents:[],
  mastery:{},affinity:{},skills:[],visited:[],trials:0});
// Keep all 30 original attribute milestones, including those between ranks.
export const pointBudget=p=>Math.min(30,Math.floor(Math.sqrt(p.xp/40)));
export const nextPoint=p=>pointBudget(p)<30?40*(pointBudget(p)+1)**2:null;
export const points=p=>pointBudget(p)-Object.values(p.attributes).reduce((a,b)=>a+b,0);
export const talentPoints=p=>Math.max(0,Math.min(level(p)-2,Object.keys(talents).length)-p.talents.length);
export const rank=(p,id)=>1+Math.min(4,Math.floor((p.mastery[id]||0)/5));
export const has=(p,s)=>!!s&&(s.tier!==3||p.skills.includes(s.id));
export const equipped=(f,path)=>f.learn.path===path&&(f.weapon===paths[path][2]||path==='blade'&&f.weapon==='great');
export function gain(f,xp,spell) {
  const p=f.learn;
  p.xp+=xp;
  if(xp&&f.caps)setCaps(f,vitalCaps(p));
  if(spell){
    p.mastery[spell.id]=(p.mastery[spell.id]||0)+1;
    p.affinity[spell.element]=(p.affinity[spell.element]||0)+1;
  }
  f.peer.save?.();
}
export function study(f,action,key,station) {
  const p=f.learn,s=spellFor(key);
  if(typeof key!=='string')return '请选择项目';
  if(action==='vocation'){
    const issue=vocationIssue(p,key,station);
    if(issue)return issue;
    p.vocation=key;
    if(f.caps)setCaps(f,vitalCaps(p));
  } else if(action==='retrain'){
    if(station!=='mentor')return '请找学院导师塞蕾娜重分属性';
    p.attributes=freshAttributes();
  } else if(action==='path'&&Object.hasOwn(paths,key))p.path=key;
  else if(action==='attribute'&&Object.hasOwn(attributes,key)&&points(p)>0)p.attributes[key]++;
  else if(action==='talent'&&Object.hasOwn(talents,key)&&talentPoints(p)&&!p.talents.includes(key))p.talents.push(key);
  else if(action==='learn'&&s?.tier===3&&!has(p,s)){
    if(station!=='library'&&station!=='mentor')return '请到学院图书馆或导师身旁';
    if((p.affinity[s.element]||0)<3||level(p)<2)return '需要角色 2 级和对应元素亲和 3';
    p.skills.push(key);
  } else if(action==='specialize'){
    const [id,branch]=key.split('.');
    const advanced=spellFor(id+'3');
    if(station!=='lab'||!advanced||!has(p,advanced)||!Object.hasOwn(specializations,branch))return '先习得高阶法术，再到研究室选择分支';
    (p.branches??={})[id]=branch;
  } else return '条件未满足';
  f.peer.save?.();
}
export function weaponDamage(p,damage) {
  return Math.round(damage*(1+.02*(p.attributes.strength??0))*(1+careerBonus(p).weapon/100));
}
export function resolve(f,s,now) {
  const p=f.learn,skill=rank(p,s.id)-1,affinity=Math.min(10,p.affinity[s.element]||0);
  const magic=1+careerBonus(p).magic/100;
  const power=(1+.02*p.attributes.focus+.05*skill+.008*affinity)*(equipped(f,'mage')?1.12:1)
    *(f.buff?.end>now&&f.buff.boost||1)*magic;
  const branch=p.branches?.[s.element];
  const windup=Math.round(s.windup*(equipped(f,'blade')?.75:1)*(branch==='swift'?.8:1));
  const cooldown=Math.round(s.cooldown*(branch==='flow'?.82:1));
  return {...s,spell:s.id,cost:0,cos:.91,windup,cooldown,period:windup+320,push:s.push||0,
    damage:Math.round((s.damage||0)*power),range:s.range+(s.velocity&&equipped(f,'ranger')?6:0),
    burnDamage:s.burn&&Math.round(3*magic),
    shield:s.shield&&Math.round(s.shield*magic),charge:s.charge&&Math.round(s.charge*magic),
    leech:(s.leech||0)+(equipped(f,'rogue')?.18:0),
    mana:Math.ceil(s.mana*(p.talents.includes('well')?.9:1)),
    heal:Math.round((s.heal||0)*(1+p.attributes.spirit*.03+skill*.05)*(equipped(f,'priest')?1.3:1)*magic)};
}
