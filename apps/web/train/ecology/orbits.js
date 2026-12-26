import {WATER} from '../land.js';
import {range} from './frontier.js';

const tau=2*Math.PI;

export function swimmer(home,i,t,night){
  const a=t*.41+home.seed*tau-i*.21;
  const r=2.34+.46*(i%4),b=a*2+home.seed;
  const x=home.x+r*Math.cos(a),z=home.z+1.7*Math.sin(a)+.36*Math.sin(b+i);
  const u=(t+home.seed*22-i*.12+22)%22;
  const jumping=i<3&&u<.88;
  const y=WATER-.48-.13*Math.sin(b+i)+(jumping?4.8*u*(.88-u):0);
  return {x,y,z,yaw:Math.atan2(-r*Math.sin(a),1.7*Math.cos(a)+.72*Math.cos(b+i)),
    pitch:jumping?(u-.44)*2.6:.06*Math.sin(b),jumping,ripple:i<3&&u>.75&&u<1.76?u-.75:0,
    species:night&&i===0?'moonfish':['carp','trout','bass','silver'][(home.variant+i%2)%4]};
}

// Resolve equidistant flocks in world order even when the room and the client
// visited neighbouring chunks in different orders.
export function nearestHomes(cells,p,key,d,n){
  return cells.flatMap(c=>c[key]).filter(s=>range(p,s)<d)
    .sort((a,b)=>range(a,p)-range(b,p)||a.x-b.x||a.z-b.z).slice(0,n);
}

// Survey points for a species are many metres apart. Keep identity tied to
// the point and slot, independent of orbit phase, distance and detail level.
function member(home,index,species,state,pose){
  const id='orbit/'+species+'/'+Math.round(home.x)+','+Math.round(home.z)+'/'+index;
  return {id,index,species,state,pose};
}

export function* orbiting(cells,p,t,night,low=false){
  for(const home of nearestHomes(cells,p,'water',low?32:52,low?4:8)){
    for(let i=0;i<(low?6:9);i++){
      const {species,jumping,...pose}=swimmer(home,i,t,night);
      yield member(home,i,species,jumping?'leap':'swim',pose);
    }
    if(home.seed<.58)for(let i=0;i<3;i++){
      const a=t*.25+home.seed*19+i*.55;
      yield member(home,i,'duck','swim',{
        x:home.x+3*Math.sin(a),z:home.z+2.46*Math.cos(a),y:WATER-.15+.017*Math.sin(t*3+i),
        yaw:a+Math.PI/2,pitch:.039*Math.cos(t*3+i)
      });
    }
  }
  for(const s of nearestHomes(cells,p,'insects',low?24:42,5)){
    const species=night?s.seed<.1?'wisp':'firefly':'butterfly';
    for(let i=0;i<(night?13:5);i++){
      const a=t*.71+s.seed*7+i*2.4;
      yield member(s,i,species,'swarm',{
        x:s.x+Math.cos(a)*2.4,z:s.z+Math.sin(a*.72+i)*2,y:s.y+1.1+.5*Math.sin(a*2),yaw:a
      });
    }
  }
  let griffin=false;
  for(const s of nearestHomes(cells,p,'air',176,12)){
    if(s.period&&s.period!==(night?'night':'day'))continue;
    const {species}=s,big=species==='griffin',hawk=species==='eagle',owl=species==='owl';
    if(big&&griffin)continue;
    if(big)griffin=true;
    for(let i=0;i<s.n;i++){
      const a=t*(big?.24:hawk?.33:.48)+s.seed*tau-i*.099;
      const r=(big?38:hawk?30:19)+i*1.93;
      yield member(s,i,species,'flight',{
        x:s.x+r*Math.cos(a),z:s.z+r*.74*Math.sin(a),yaw:Math.atan2(-Math.sin(a),.74*Math.cos(a)),
        y:s.y+(big?26:hawk?22:owl?10:14)+3*Math.sin(a*1.81)+i*.47,roll:big?.07*Math.sin(a):-.22
      });
    }
  }
}
