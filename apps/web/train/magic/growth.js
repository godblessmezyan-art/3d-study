import {spellFor} from './spells.js';

export const paths={
  knight:['圣殿骑士','盾牌 · 减伤 12%','shield'],
  mage:['元素法师','法杖 · 魔法增伤 12%','staff'],
  ranger:['精灵游侠','长弓 · 弹道射程 +6 米','bow'],
  rogue:['暗影刺客','双刃 · 吸血 +18%','dual'],
  priest:['神圣祭司','长枪 · 治疗 +30%','spear'],
  blade:['魔剑士','长剑或巨剑 · 施法加快 25%','sword']
};
export const attributes={focus:'专注 · 伤害 +2%',spirit:'精神 · 治疗 +3%',will:'意志 · 回魔 +0.4/s'};
export const talents={echo:'共鸣 · 反应 +6',well:'泉涌 · 耗魔 −10%',bark:'坚韧 · 减伤 6%'};
export const specializations={swift:'迅咏 · 前摇缩短 20%',flow:'流转 · 冷却缩短 18%'};
export const newProgress=()=>({branches:{},xp:0,path:'mage',attributes:{focus:0,spirit:0,will:0},talents:[],
  mastery:{},affinity:{},skills:[],visited:[],trials:0});
export const level=p=>1+Math.min(30,Math.floor(Math.sqrt(p.xp/40)));
export const points=p=>level(p)-1-Object.values(p.attributes).reduce((a,b)=>a+b,0);
export const rank=(p,id)=>1+Math.min(4,Math.floor((p.mastery[id]||0)/5));
export const has=(p,s)=>!!s&&(s.tier!==3||p.skills.includes(s.id));
export const equipped=(f,path)=>f.learn.path===path&&(f.weapon===paths[path][2]||path==='blade'&&f.weapon==='great');
export function gain(f,xp,spell) {
  const p=f.learn;
  p.xp+=xp;
  if(spell){
    p.mastery[spell.id]=(p.mastery[spell.id]||0)+1;
    p.affinity[spell.element]=(p.affinity[spell.element]||0)+1;
  }
  f.peer.save?.();
}
export function study(f,action,key,station) {
  const p=f.learn,s=spellFor(key);
  if(typeof key!=='string')return '请选择项目';
  if(action==='path'&&Object.hasOwn(paths,key))p.path=key;
  else if(action==='attribute'&&Object.hasOwn(attributes,key)&&points(p)>0)p.attributes[key]++;
  else if(action==='talent'&&Object.hasOwn(talents,key)&&level(p)>p.talents.length+2&&!p.talents.includes(key))p.talents.push(key);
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
export function resolve(f,s,now) {
  const p=f.learn,skill=rank(p,s.id)-1,affinity=Math.min(10,p.affinity[s.element]||0);
  const power=(1+.02*p.attributes.focus+.05*skill+.008*affinity)*(equipped(f,'mage')?1.12:1)
    *(f.buff?.end>now&&f.buff.boost||1);
  const branch=p.branches?.[s.element];
  const windup=Math.round(s.windup*(equipped(f,'blade')?.75:1)*(branch==='swift'?.8:1));
  const cooldown=Math.round(s.cooldown*(branch==='flow'?.82:1));
  return {...s,spell:s.id,cost:0,cos:.91,windup,cooldown,period:windup+320,push:s.push||0,
    damage:Math.round((s.damage||0)*power),range:s.range+(s.velocity&&equipped(f,'ranger')?6:0),
    leech:(s.leech||0)+(equipped(f,'rogue')?.18:0),
    mana:Math.ceil(s.mana*(p.talents.includes('well')?.9:1)),
    heal:Math.round((s.heal||0)*(1+p.attributes.spirit*.03+skill*.05)*(equipped(f,'priest')?1.3:1))};
}
