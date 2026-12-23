// Cosmetic local progression. No title or saved victory count is sent to
// the relay or used as an input to combat calculations.
const ranks=[[0,'见习侍从'],[1,'授剑骑士'],[5,'银翼骑士'],[12,'日冕骑士']];

export function createHonors(saved,save) {
  const wins=Number.isSafeInteger(saved?.wins)&&saved.wins>0?saved.wins:0;
  const recent=Array.isArray(saved?.recent)?saved.recent.filter(id=>typeof id==='string'&&id.length<=64).slice(-16):[];
  const data={wins,recent};
  function record(result,id) {
    if(result.phase!=='result' || result.mode==='free' || !id || result.winner!==id)return;
    // A result remains in several snapshots and may be re-sent on resume.
    const key=id+'/'+result.match;
    if(recent.includes(key))return;
    recent.push(key);
    if(recent.length>16)recent.shift();
    data.wins++;
    save();
  }
  return {data,record,
    get title(){return ranks.findLast(([min])=>data.wins>=min)[1];},
    get caption(){
      const next=ranks.find(([min])=>data.wins<min);
      return this.title+' · '+data.wins+' 胜'+(next?' · 再胜 '+(next[0]-data.wins)+' 场晋升'+next[1]:'');
    }};
}
