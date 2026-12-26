import {yards} from './yards.js';
import {pier,drains,crossingHeight,plankHalf} from './terraces.js';

const oak=0x603d2a,pine=0xb17c48,brass=0xe0ad55,teal=0x226052;
const lime=0xe1ccaa,slate=0x8c8070,red=0xb54332;
const sides=[-1,1],turn=Math.PI/2;

// Each fixture has its own frame on the same footprint used for collision.
// These calls feed the existing instanced batches, including animated water.
function fixture({kind,w,d,h,v},put){
  if(kind==='bench'){
    for(const s of sides){
      put('limestone',slate,s*w*.35,.205,0,.26,.49,.64);
      put('rib',oak,s*w*.35,.65,-.28,.13,.75,.12);
    }
    for(let i=-1;i<=1;i++)put('board',pine,0,.48,i*.21,w,.1,.2);
    put('board',oak,0,.86,-.305,w,.23,.08);
  }else if(kind==='border'){
    put('ashlar',slate,0,.22,0,w,.58,d);
    put('limestone',lime,0,.55,0,w+.09,.13,d+.09);
    const n=Math.floor(w/1.48);
    for(let i=0;i<n;i++)
      put('flowerBox',i%3?0xff9e4a:0xe74546,(i-(n-1)/2)*1.48,.615,0,1.35,1.12,1,-turn);
  }else if(kind==='pillar'){
    put('ashlar',slate,0,.69,0,w*.78,1.55,d*.78);
    for(const y of [.12,1.42])put('limestone',lime,0,y,0,w,.22,d);
    put('rib',teal,0,1.58,0,.45,.12,.45);
    put('produce',0xffcd68,0,1.81,0,.21,.27,.21);
    for(const x of sides)for(const z of sides)put('rib',oak,x*.165,1.81,z*.165,.043,.42,.043);
    put('hip',teal,0,2.01,0,.55,.26,.55);
    put('gold',brass,0,2.27,0,.065,.16,.065);
  }else if(kind==='fountain'||kind==='well'){
    const well=kind==='well',r=well?1.14:2.12;
    put('drum',slate,0,.12,0,r,.32,r);
    put('drum',lime,0,.39,0,r-.13,.42,r-.13);
    put('drum',slate,0,.59,0,r-.06,.13,r-.06);
    put('fountain',0x35737b,0,.65,0,r-.23,.053,r-.23);
    const n=well?12:24;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      put('limestone',i%3?lime:0xd0b997,(r-.14)*Math.sin(a),.72,(r-.14)*Math.cos(a),
        2*(r-.13)*Math.tan(Math.PI/n),.18,.29,a);
    }
    if(!well){
      put('drum',lime,0,1.1,0,.36,1.07,.36);
      put('drum',slate,0,1.49,0,.56,.2,.56);
      put('drum',lime,0,1.66,0,.84,.18,.84);
      put('produce',brass,0,2,0,.27,.32,.27);
      for(let i=0;i<8;i++)put('jet',0x98e5ef,0,.24,0,.61,.59,.61,i*Math.PI/4);
    }else{
      for(const s of sides){
        put('rib',oak,s*1.16,1.34,0,.22,2.85,.24);
        put('rib',pine,s*.91,2.45,0,.15,.93,.17,0,0,-s*.75);
        put('board',oak,0,2.74,s*.87,3.24,.18,.14);
      }
      put('gold',pine,0,1.97,0,.103,2.89,.103,0,0,turn);
      put('rib',oak,1.43,1.79,0,.107,.43,.107);
      put('gold',pine,1.56,1.61,0,.058,.31,.058,0,0,turn);
      put('gold',oak,.38,1.52,0,.031,.89,.031);
      put('cask',pine,.38,1.1,0,.23,.43,.23);
      for(const y of [.94,1.28])put('gold',oak,.38,y,0,.236,.04,.236);
      put('rib',oak,0,2.68,0,2.78,.22,.24);
      put('hip',red,0,2.8,0,3.36,1.08,2.39);
      put('rib',oak,0,3.87,0,2.05,.11,.1);
    }
  }else if(kind==='logs'){
    for(let j=0;j<3;j++)for(let i=0;i<6-j;i++){
      const x=(i-(5-j)/2)*.39,y=.19+j*.322;
      put('gold',i%2?oak:0x79402b,x,y,0,.192,d,.192,0,turn);
      for(const s of sides)put('gold',pine,x,y,s*d*.5,.156,.016,.156,0,turn);
    }
    for(const s of sides)put('rib',oak,s*1.23,.47,0,.15,1.04,d);
  }else if(kind==='bed'){
    put('ridge',0x64412e,0,-.04,0,w,.27,d);
    for(const s of sides)put('board',oak,0,.12,s*d*.45,w,.26,.09);
    for(let i=0;i<12;i++){
      const a=(i-5.5)*.44,b=(i%2-.5)*.39+.054*Math.cos(i*3.7+v);
      const green=i%3?0x62882e:0x98ad42;
      const r=.21+.037*Math.sin(v+i*4.3);
      put('fruit',green,a,.31,b,r+.06,r,.245,i);
      if(v<9)put('produce',i%2?0xca4a21:0xeb9022,a,.28+r,b,.135,.11,.13);
      else put('fruit',0xaabb4b,a,.44,b,.17,.14,.17);
    }
  }else if(kind==='trough'){
    put('board',oak,0,.24,0,w,.48,d);
    put('watercourse',0x438480,0,.485,0,w-.11,.025,d-.11);
    for(const s of sides){
      put('board',pine,0,.535,s*(d-.1)/2,w,.18,.11);
      put('board',pine,s*(w-.1)/2,.535,0,.11,.18,d);
    }
  }else if(kind==='fence'||kind==='rail'||kind==='footrail'){
    const rail=kind==='rail',n=Math.ceil(w/2.8);
    for(let i=0;i<=n;i++){
      const a=w*(i/n-.5),below=rail?1.82:.17;
      put('rib',oak,a,(h-below)/2,0,d,h+below,d);
      put('rib',rail?teal:pine,a,h,0,d+.046,.09,d+.046);
      if(rail)put('rib',brass,a,h-.14,0,d+.018,.052,d+.018);
    }
    for(const y of [.39,.82])put('rib',pine,0,y*h,0,w,.123,.1);
  }
}

function waterside(site,at,floor){
  const {land,tip,half,v,y}=pier,level=y-site.y;
  at('street',0xd7c5a9,-67.5,floor(-68,v)+.016,v,5.12,.07,3.8);
  // Shallow steps down to the end grain of the jetty. Sample the actual
  // triangles so that the slope meets the first and last step exactly.
  for(let i=0;i<30;i++){
    const u=-70-i*.4;
    at('limestone',lime,u-.2,floor(u,v)-.126,v,.412,.32,3.8);
    if(i%2===0)for(const s of sides)
      at('ashlar',slate,u-.4,floor(u,v)-.23,v+s*2.09,.813,.86,.42);
  }
  const count=36,step=(land-tip)/count;
  for(let i=0;i<count;i++)
    at('board',i%3?pine:0x956439,land-step*(i+.5),level-.083,v,step-.008,.166,half*2);
  for(const s of sides)at('rib',oak,(land+tip)/2,level-.24,v+s*1.8,land-tip,.27,.23);
}

function fieldWater(site,at,floor){
  for(const drain of drains){
    const {a,b,v,cross}=drain;
    for(let u=a;u<b;u+=2){
      const y=floor(u,v),end=floor(u+2,v),lean=Math.atan2(end-y,2);
      const h=(y+end)/2,w=Math.hypot(2,end-y);
      at('ridge',0x493423,u+1,h-.14,v,w+.026,.155,1.95,0,0,lean);
      at('watercourse',0x284f4d,u+1,h+.032,v,w+.01,.025,.63,0,0,lean);
    }
    const y0=crossingHeight(site,drain,v-2)-site.y,y1=crossingHeight(site,drain,v+2)-site.y;
    const tilt=Math.atan2(y0-y1,4);
    for(let i=0;i<12;i++){
      const t=(i+.5)/12;
      at('board',i%3?pine:oak,cross,y0+(y1-y0)*t-.062,v-2+t*4,2*plankHalf,.124,.33,0,tilt);
    }
    for(const s of sides)
      at('rib',oak,cross+s*.9,(y0+y1)/2-.18,v,.16,.24,4.06,0,tilt);
  }
}

export function dressYards(site,at,floor){
  if(site.terrace==='maple'){
    waterside(site,at,floor);
    at('court',0xdac6a1,-35,floor(-35,-32)+.013,-32,13.9,.09,13.65);
    at('street',0xdac6a1,-35,floor(-35,-40)+.014,-40.9,3.35,.062,5.2);
  }else fieldWater(site,at,floor);
  for(const item of yards[site.terrace]){
    const {u,v,angle,kind}=item,c=Math.cos(angle),s=Math.sin(angle);
    const bridge=kind==='footrail'?drains.find(d=>Math.abs(d.v-v)<1):null;
    const base=kind==='rail'?pier.y-site.y:bridge?crossingHeight(site,bridge,v)-site.y:floor(u,v);
    const slope=bridge?crossingHeight(site,bridge,v+1)-crossingHeight(site,bridge,v):0;
    const put=(key,color,x,y,z,w,h,d,yaw=0,tilt=0,lean=0)=>{
      const dz=z*c-x*s;
      const beam=bridge&&w>1;
      at(key,color,u+x*c+z*s,base+y+dz*slope,v+dz,beam?w*Math.hypot(1,slope):w,
        h,d,angle+yaw,tilt,beam?-Math.atan(slope):lean);
    };
    fixture(item,put);
  }
}
