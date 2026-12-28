// A browser-local cosmetic preference. Never transmit an arbitrary model URL.
export const heroes=['armored-knight','female-knight','druid','barbarian','hooded-rogue','leather-armor-warrior'];
const storageKey='skybound.character.v1';
export function selectedHero(){
  try{
    const id=localStorage.getItem(storageKey);
    if(heroes.includes(id))return id;
  }catch{}
  return heroes[0];
}
export function wear(id){
  if(!heroes.includes(id))return false;
  try{localStorage.setItem(storageKey,id);return true;}catch{return false;}
}
export function followHero(change){
  const listener=e=>{if(e.key===storageKey||!e.key)change(selectedHero());};
  globalThis.addEventListener?.('storage',listener);
  return ()=>globalThis.removeEventListener?.('storage',listener);
}
