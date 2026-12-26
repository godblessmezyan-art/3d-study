import data from './survey.json' with {type:'json'};
import {SEED,WORLD_ID} from '../atlas.js';
import {countryRandom} from './seed.js';
import {stableEntityId,chunkOf} from '../world-config.js';
import {terraceFor,mapleRows,hillFields,rise,pier,drains} from './terraces.js';

export const current=data.world===WORLD_ID;
export const seed=data.seed??SEED;
export const randomAt=countryRandom(seed);
export const settlements=[],buildings=[],structures=[],fields=[],roads=[],bridges=[],mills=[];
const sides=[-1,1],turns=[[1,0],[0,1],[-1,0],[0,-1]];
const identify=(x,z,entityType,localOrdinal)=>stableEntityId({
  regionId:'0,0/country/'+seed,chunkId:chunkOf(x,z).id,entityType,localOrdinal,
});
const profiles={
  city:['城','地方城市','商旅在钟楼下交换货物，暮色里守夜人从市集出发巡街。'],
  town:['镇','集镇','路口的摊贩天亮就摆出果篮，傍晚来往的驮马在街尾歇脚。'],
  village:['村','村庄','房舍沿田埂排开，收割后村人沿驿道把谷物送到市集。'],
  farm:['农庄','农庄','谷仓边晒着新收的麦子，农人每天清晨沿着田边的小路巡视。'],
  house:['小屋','独栋民居','远离市镇的一处人家。白天屋主会在门外散步，天黑便回家了。'],
};
const names=new Set();
function placeName(p) {
  const pick=(text,k)=>text[Math.floor(randomAt(p.x,p.z,k)*text.length)];
  const last={forest:'桦松榆枫柏林杉',plain:'穗原铃野羽丘麦棠',mountain:'岚岭岩岗崖峰',river:'溪泉河湾泽渡'}[p.zone];
  for(let i=0;;i++){
    const name=pick('白碧赤暮银青金晴星月云石晨远明鹿风紫夏冬春雾霜鸢雪',803+i*2)+pick(last,804+i*2)+profiles[p.type][0];
    if(!names.has(name)){names.add(name);return name;}
  }
}

// X and Z are exact for all four orientations, including graph junctions.
export function point(p,u,v){
  const [c,s]=turns[p.turn];
  return [p.x+c*u+s*v,p.z+c*v-s*u,p.terrace?p.y+rise(p.terrace,u,v):p.y];
}
function road(key,kind,points,width){
  const [x,z]=points[0];
  roads.push({key,kind,points,width,country:true,id:identify(x,z,kind,key)});
}
const size={
  croft:[6.2,5.6,13],stable:[7.4,4.8,11],guilder:[7,6,16],baker:[5.9,5.4,13],
  guild:[6.5,5.5,18],chalet:[7,5.8,17],chapel:[10.4,8.8,38],tower:[5.7,5.7,31],
  lamp:[.45,.45,5],stall:[2.5,1.8,4],post:[.35,.35,4],
};
const eastKit=new Set(['guild','chalet','chapel','tower','stall','lamp']);
function layout(site) {
  const {x,z,y,type,radius:r}=site,id=identify(x,z,'settlement',type);
  const q=site.turn*Math.PI/2,key='shire-'+id;
  const city=type==='city',town=type==='town',village=type==='village',farm=type==='farm';
  const urban=city||town,large=urban||village;
  const [sx,sz]=point(site,0,r-13);
  const p={...site,id,key,country:true,name:placeName(site),rarity:profiles[type][1],lore:profiles[type][2],
    height:city?38:town?22:15,entrance:[x,z,y],stop:{x:sx,z:sz,y,yaw:q},lots:[],walks:[]};
  const terrace=terraceFor(id),maple=terrace==='maple',hill=terrace==='hill';
  if(terrace)p.terrace=terrace;
  settlements.push(p);
  function lane(label,coords,width=1.6,walk=false){
    const points=coords.map(([u,v])=>point(p,u,v));
    road(key+'/'+label,'street',points,width);
    if(walk)p.walks.push(points);
  }
  function part(model,u,v,angle=0,scale=1,home=false){
    const [a,b,h]=point(p,u,v),[rx,rz,height]=size[model];
    const item={x:a,z:b,y:h,rx,rz,height,model,angle:q+angle,scale,east:eastKit.has(model),
      finish:randomAt(a,b,448)>.52,id:identify(a,b,model,key+'/'+u+'/'+v)};
    structures.push(item);
    if(home){p.lots.push(item);buildings.push(item);}
    return item;
  }
  function house(u,v,side,model,street=0,column=0){
    const [a,b]=point(p,u,v),n=randomAt(a,b,812);
    const kit=city?['guilder','guild','baker','croft','guild']:town?['baker','stable','guilder','croft']:
      ['croft','chalet','croft','baker'];
    const pick=model??kit[Math.floor(n*kit.length)];
    const scale=(large?.78:.92)+.13*randomAt(a,b,674);
    const h=part(pick,u,v,(side===1?0:Math.PI)+(n-.5)*.095,scale,true);
    // Retain the surveyed lot ID and kit choice. Move its doorstep together
    // with the house, directly onto the new street segment.
    if(maple&&street){
      const row=mapleRows[street<0?0:1];
      u=Math.sign(u)*(21+14*column);
      const i=row.findIndex(([end])=>end>=u);
      const [x0,z0]=row[i-1],[x1,z1]=row[i];
      const slope=(z1-z0)/(x1-x0);
      street=z0+(u-x0)*slope;
      v=street-side*(9.8+n*1.9);
      h.angle-=Math.atan(slope)*.6;
    }else if(hill){
      u=Math.sign(u)*(Math.abs(u)<24?18:32);
      v=-side*(9+.9*n);
    }
    if(terrace)[h.x,h.z,h.y]=point(p,u,v);
    lane('door'+p.lots.length,[[u,street],[u,v+side*(h.rz*scale+.48)]],1.14);
  }
  let bed=0;
  function field(u,v,w,d){
    const [a,b]=point(p,u,v);
    const plot={x:a,z:b,y,rx:w,rz:d,angle:q,crop:Math.floor(4*randomAt(a,b,381)),owner:id,id:identify(a,b,'grain',key+'/'+u+'/'+v)};
    if(hill){
      [u,v,plot.rx,plot.rz]=hillFields[bed++];
      [plot.x,plot.z,plot.y]=point(p,u,v);
    }
    fields.push(plot);
  }
  const reach=city?62:town?36:village?35:farm?22:14;
  lane('market',hill?[-r,-40,-10,-6,0,6,10,reach].map(u=>[u,0]):
    [[-r,0],[0,0],[reach,0]],urban?3.2:large?2.35:1.55,true);
  // The coach stays on its own apron, with a path along the door side.
  lane('stop',[[3.75,0],[3.75,r-10]],1.35);
  if(urban){
    const spacing=34+Math.floor(randomAt(x,z,751)*4);
    const rows=city?[-spacing,0,spacing]:[0,26];
    lane('spine',maple?[[0,-50],[0,-42],[0,-24],[0,-16],[0,0],[0,42]]:
      city?[[0,-50],[0,-spacing],[0,0],[0,spacing]]:[[0,-25],[0,0],[0,26]],2.4);
    if(city){
      part('chapel',0,-60,0,.93,true);
      for(const side of sides)part('tower',-65,side*10,0,.8);
    }
    if(maple){
      const landing=u=>[...point(p,u,pier.v).slice(0,2),pier.y];
      road(key+'/quay','street',[point(p,...mapleRows[1][0]),point(p,-70,pier.v),
        landing(pier.land),landing(pier.tip+2)],1.65);
      lane('garden',[[-34,-44],[-35,-40],[-35,-35.5]],1.25);
    }
    let gardens=0;
    for(const row of rows){
      if(row)lane('row'+row,maple?mapleRows[row<0?0:1]:[[-reach,row],[0,row],[reach,row]],2,true);
      for(const sign of sides)for(const side of sides){
        const columns=city?[16,31,46,60]:[16,32];
        for(const [column,col] of columns.entries()){
          if(city && !row && sign<0 && col===60)continue;
          if(row===26 && side===1)continue;
          const n=randomAt(x+sign*col,z+row,112+side);
          if(city && row && n<.15 && gardens<6){gardens++;continue;}
          const besideChapel=city&&row<0&&side===1;
          const u=besideChapel?sign*(18+column*14)+(n-.5)*.6:sign*col+(n-.5)*1.6;
          const v=row-side*(row===26?9:9+n*1.2);
          house(u,v,side,null,row,column);
        }
      }
    }
    if(town){
      lane('court',[[-36,-25],[0,-25],[36,-25]],1.9,true);
      for(const u of [-32,-16,16,32])house(u,-35,1,null,-25);
    }
    for(const s of sides)for(const t of sides){
      part('stall',s*7,t*7,t===1?Math.PI:0,.9);
      part('lamp',s*(city?38:24),t*4.3);
    }
  }else if(village){
    for(const s of sides){
      for(const u of [-32,-16,16,32]){
        const n=randomAt(x+u,z+s,409);
        if(n<.22 && Math.abs(u)===32)continue;
        house(u+(n-.5)*3,-s*(9+n*3),s,u===-16&&s===1?'stable':null);
      }
      lane('field'+s,[[0,0],[0,s*20],[s*35,s*20]],1.55,true);
      for(const u of [-31,-15,15,31]){
        const n=randomAt(x+u,z+s,961);
        if(u===-31 && s===-1 && n>.35){
          const [a,b]=point(p,u,-34);
          const mill={id:identify(a,b,'windmill',key),owner:id,model:'windmill',x:a,z:b,y,angle:q,rx:4,rz:4,height:22,scale:1};
          mills.push(mill);p.lots.push(mill);buildings.push(mill);
        }else if(n>.16)field(u,s*(32+n*2),6.4+n,7.5+n*2);
      }
    }
    if(hill){
      lane('well',[[31,0],[31,6],[32,8]],1.12);
      for(const {v,cross} of drains){
        const side=Math.sign(v),bank=[cross,side*20];
        lane('planks'+side,side<0?[[0,-20],bank,[cross,-24]]:[bank,[cross,24]],1.04);
      }
      lane('upper-field',[[0,-20],[-4,-24],[-4,-34],[-4,-41]],1.1);
      lane('orchard',[[-35,-20],[-40,-23],[-40,-31]],1.1);
      lane('lower-field',[[0,20],[-12,21],[-23,21],[-29,24]],1.2);
      lane('hayloft',[[35,20],[44,23],[45,36],[44,42]],1.1);
    }
    const post=part('post',-8,-3);
    if(hill)[post.x,post.z,post.y]=point(p,-5,-3.5);
  }else if(farm){
    house(-17,-10,1,'stable');house(16,-10,1,'croft');
    if(randomAt(x,z,778)>.46)house(-17,10,-1,'baker');
    for(const s of sides)field(s*16,-25,12,6);
    field(20,18,9,10);
    part('post',9,-3);
  }else{
    const side=randomAt(x,z,742)>.5?-1:1;
    house(12*side,-12,1,site.zone==='mountain'?'chalet':'croft');
    field(-side*13,-12,6,6);
    part('post',-8,3);
  }
}
if(current){
  data.sites.forEach(layout);
  for(const [i,{line,width}] of data.roads.entries())road('country/'+i,'road',line,width);
  for(const [i,[a,b]] of data.bridges.entries()){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const angle=-Math.atan2(dz,dx),n=length/12;
    const center=t=>[a[0]+dx*t/n,a[1]+dz*t/n,a[2]];
    road('country/bridge'+i,'bridge',Array.from({length:n+1},(_,j)=>center(j)),2.5);
    bridges.push({x:a[0],z:a[1],y:a[2],ux:dx/length,uz:dz/length,length});
    for(let j=0;j<n;j++){
      const [x,z,y]=center(j+.5);
      structures.push({x,z,y,model:'span',scale:1,angle,id:identify(x,z,'span',x+','+z)});
    }
  }
}
