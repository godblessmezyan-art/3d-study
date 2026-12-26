import './journal.css';
import {sites as dens} from './sites.js';
import {highlights} from './frontier.js';
const sites=[...dens,...highlights];
import {creature} from './registry.js';
import {habitat} from './habitat.js';

export function renderHunts(el,{hunts},player,hour,visit) {
  el.innerHTML='<p>按 G 创建或加入房间，降落后在目标附近按 V 拔出武器。旅伴可随时加入。每种猎物首次击败及累计击败两次，自动领取额外辉币。</p>'+
    sites.map(site=>{
      const f=creature(site.species),kills=hunts.data.kills[f.id],d=habitat(site.x,site.z,hour,performance.now()/1000);
      const dx=site.x-player.x,dz=site.z-player.z;
      const dir=['北','东北','东','东南','南','西南','西','西北'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
      const distance=dir+' · '+Math.round(Math.hypot(dx,dz))+' m';
      const info=f.loot?'危 '+d.danger+'　'+f.rank+'　·　'+(kills>=2?'已完成':kills+' / 2'):f.rank+'　·　生命 '+f.hp;
      const prize=f.loot?f.loot.item+(f.loot.relic?' / '+f.loot.relic:''):'途经上空时可狩猎，推荐弓箭';
      return '<article class="den-'+f.id+'"><small>'+info+'</small><h3>'+f.name+'</h3><span>'+site.name+(site.hint?'<br>'+site.hint:'')+
        '</span><footer><span>'+prize+'</span>'+(player.walking?distance:'<button id="visit-'+f.id+'">前往 ›</button>')+'</footer></article>';
    }).join('');
  if(!player.walking)for(const site of sites)el.querySelector('#visit-'+site.species).onclick=()=>visit(site);
}
