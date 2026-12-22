import {bestiary,creature} from './registry.js';

const items=new Map([['神器碎片','古代神器散落的星辉。收集 6 片，可在背包合成星冕。']]);
const relics=new Set(['群星之冕']);
for(const f of bestiary())if(f.loot){
  items.set(f.loot.item,'讨伐'+f.name+'所得的珍贵材料。独立存放，不占行商货位。');
  if(f.loot.relic)relics.add(f.loot.relic);
}
for(const key of relics)items.set(key,'稀有头饰。佩戴后，出战时会在头顶显现金色星环。');

export function createHunts(saved,bag,state,save) {
  const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
  const data={kills:{},sources:{},crown:null};
  for(const key of items.keys())if(count(bag?.[key]))state.bag[key]=bag[key];
  for(const {id} of bestiary())data.kills[id]=count(saved?.kills?.[id]);
  for(const [id,until] of Object.entries(saved?.sources||{}))
    if(until>Date.now()-3600000)data.sources[id]=until;
  if(relics.has(saved?.crown)&&state.bag[saved.crown])data.crown=saved.crown;
  function grant(hero,r) {
    const def=creature(r.species);
    if(!def?.loot||r.owner!==hero||!(r.at>=(data.sources[r.source]||0)))return;
    // Reconnect can replay the complete result. Remember each birthplace across rooms.
    data.sources[r.source]=r.at+def.respawn;
    const k=++data.kills[r.species];
    const bonus=k===1?r.first:k===2?r.bounty:0;
    state.coins+=r.coins+bonus;
    for(const [id,n] of [[r.item,1],['神器碎片',r.shards],[r.relic,1]]) {
      if(n&&items.has(id))state.bag[id]=relics.has(id)?1:(state.bag[id]||0)+n;
    }
    save();
    return (k===1?'首杀 · ':k===2?'委托达成 · ':'')+r.item+'  +'+(r.coins+bonus)+' 辉币';
  }
  function list() {
    return [...items].filter(([key])=>state.bag[key]).map(([key,description])=>({
      key,name:key,description,type:relics.has(key)?'装备':'物资',trophy:true,
      relic:relics.has(key),count:relics.has(key)?undefined:state.bag[key]
    }));
  }
  function use(key) {
    if(key==='神器碎片'){
      if(!(state.bag[key]>=6)||state.bag['群星之冕'])return {error:'集齐 6 片可合成一次星冕'};
      state.bag[key]-=6;state.bag['群星之冕']=1;data.crown='群星之冕';
    } else if(relics.has(key)&&state.bag[key])data.crown=data.crown===key?null:key;
    else return;
    save();return {ok:true};
  }
  return {grant,data,list,use};
}
