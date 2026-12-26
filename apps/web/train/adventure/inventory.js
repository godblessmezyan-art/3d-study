import {createHonors} from '../combat/honors.js';
import {weapons,weaponFor} from '../combat/armory.js';
import {goods,carried} from './economy.js';

const descriptions={
  pear:'果肉清甜，适合长途跋涉。吃下后，普通步行速度提高 20%，持续 60 秒。',
  tea:'曦门城茶商压制的春茶。饮用后，奔跑速度提高 15%，持续 120 秒。按住 Shift 或拖出摇杆外圈奔跑。',
  wine:'河市酿酒人封存的果酒。可在市集出售，也能在西街的梨车奇遇中与车夫分享。',
  silk:'曦门城出产的细密彩绸。可在商会交货，或带往翡翠溪河市出售。',
};
const supply={key:'parcel',name:'启程补给',type:'物资',description:'车长留给你的旅行包，装有两枚河谷青梨和一份云港春茶。需要 3 格空位，每份存档仅可领取一次。'};
const tools=[
  {key:'book',name:'随身书',type:'装备',description:'翻到上次读过的那一页，也可以从书架换一本。合上书后，继续原地的旅程。'},
  {key:'lantern',name:'星火提灯',type:'装备',description:'用黄铜与琥珀玻璃制成。点亮后，暖光随你移动，照亮车厢和夜间的小径。'},
  {key:'glass',name:'远望镜',type:'装备',description:'拉近远处的山脊与城楼。使用后可拖动视角观察，再次点击镜筒或按 Esc 收起。'},
];
const cargo={honey:'南岭蜂蜜',pear:'带叶的梨篮',ruin:'碑文拓片'};
export function questItems(quests,steps) {
  return quests.filter(q=>steps[q.key]>0).map(q=>{
    const done=steps[q.key]===q.stages.length;
    return {key:'quest-'+q.key,quest:q.key,name:done?q.seal:cargo[q.key],type:done?'印记':'委托',
      description:done?q.ending:'「'+q.title+'」的封存物，随委托进度交付，不占货物容量。'};
  });
}
export function createInventory(saved,state,economy,quests,save,hunts) {
  const seconds=(value,max)=>Number.isFinite(value)&&value>0&&value<=max?value:0;
  const data={claimed:saved?.claimed===true,lantern:saved?.lantern===true,
    pear:seconds(saved?.pear,60),tea:seconds(saved?.tea,120)};
  const honors=createHonors(saved?.honors,save);
  const bindable=item=>item?.type==='装备'&&item.key!=='book'&&!weaponFor(item.key);
  const findTool=key=>[...tools,...(hunts?.list()||[])].find(i=>i.key===key&&bindable(i));
  if(saved?.shortcut&&findTool(saved.shortcut))data.shortcut=saved.shortcut;
  function assign(key){
    if(key!==null&&!findTool(key))return false;
    if(data.shortcut==='glass')zoom=false;
    if(key===null)delete data.shortcut;
    else data.shortcut=key;
    save();
    return true;
  }
  let zoom=false,weapon=saved?.weapon===null?null:weaponFor(saved?.weapon)?.key??'sword';
  function equip(key) {
    if(key!==null && !weaponFor(key))return false;
    if(key!==weapon){weapon=key;save();}
    return true;
  }
  function list() {
    const held=goods.filter(g=>state.bag[g.key]>0).map(g=>({
      ...g,type:'物资',description:descriptions[g.key],count:state.bag[g.key]
    }));
    return [...(data.claimed?[]:[supply]),...tools,...held,...questItems(quests,state.steps),...weapons,...(hunts?.list()||[])];
  }
  function use(key) {
    if(key==='book')return {ok:true,action:'read'};
    if(key==='parcel') {
      if(data.claimed)return;
      if(carried(state)+3>economy.rank().slots)return {error:'需要 3 格空位，可先去市集出售货物。'};
      state.bag.pear+=2;
      state.bag.tea++;
      data.claimed=true;
    } else if(key==='lantern')data.lantern=!data.lantern;
    else if(key==='glass')zoom=!zoom;
    else if(key==='pear'||key==='tea') {
      if(state.bag[key]<1 || data[key]>0)return;
      state.bag[key]--;
      data[key]=key==='pear'?60:120;
    } else return hunts?.use(key);
    save();
    return {ok:true};
  }
  function advance(dt) {
    data.pear=Math.max(0,data.pear-dt);
    data.tea=Math.max(0,data.tea-dt);
  }
  return {data,list,use,advance,equip,honors,assign,bindable,get shortcut(){return findTool(data.shortcut);},
    get crown(){return hunts?.data.crown;},get weapon(){return weapon;},get zoom(){return zoom;}};
}
