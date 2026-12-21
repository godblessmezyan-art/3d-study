// West to east: river market, grain village, windmills, abbey, east market.
// One consignment contains two of each speciality from the sending market.
const legs=['cart/grain','cart/sails','cart/bells','cart/garden'];
const items={town:['pear','wine'],city:['tea','silk']};
const origin=dir=>dir===1?'town':'city';
const first=i=>i===0?-1:1;
const units=2;
export function createRelay(saved,stock,limit) {
  // The first morning has caravans already in motion. Their cargo counts
  // as opening inventory, not a new shipment at every load.
  const data={
    carts:legs.map((_,i)=>saved?([-1,1].includes(saved.carts?.[i])?saved.carts[i]:0):first(i)),
    town:[0,1,2].map(i=>saved?.town?.[i]===1?1:0),
    city:[0,1,2].map(i=>saved?.city?.[i]===1?1:0),
    last:['town','city'].includes(saved?.last)?saved.last:null,
  };
  function cargo(key) {
    const dir=data.carts[legs.indexOf(key)];
    return !dir?'':dir===1?'青梨和果酒':'春茶和彩绸';
  }
  function schedules(jobs) {
    const events=[];
    for(const [i,key] of legs.entries()) {
      const job=jobs.find(j=>j.key===key);
      for(const dir of [-1,1]) {
        const back=dir!==first(i);
        for(const pickup of [true,false])events.push({job,back,pickup,i,dir});
      }
    }
    return events;
  }
  function move({i,dir,pickup}) {
    const owner=origin(dir),keys=items[owner];
    const node=i+Number(pickup?dir===-1:dir===1);
    if(pickup?data.carts[i]!==0:data.carts[i]!==dir)return false;
    if(node===0 || node===legs.length) {
      const market=node===0?'town':'city',bins=stock[market];
      // Reserve six items for local shoppers. A full destination holds
      // the consignment on the cart until a subsequent visit.
      if(keys.some(k=>pickup?bins[k]<6+units:bins[k]+units>limit))return false;
      for(const k of keys)bins[k]+=pickup?-units:units;
      if(!pickup)data.last=market;
    } else {
      const depot=data[owner],slot=node-1;
      if(depot[slot]!==Number(pickup))return false;
      depot[slot]=Number(!pickup);
    }
    data.carts[i]=pickup?dir:0;
    return true;
  }
  function totals() {
    const transit=data.carts.filter(Boolean).length;
    const stored=[...data.town,...data.city].filter(Boolean).length;
    return {transit:transit*units*2,stored:stored*units*2};
  }
  return {data,schedules,move,cargo,totals};
}
