import {east, south, SCALE, site, SEED, influence} from '../atlas.js';
import {countryRandom} from '../country/seed.js';
import {mix, noise, smooth} from './noise.js';

export const names={
  plain:'平原', hills:'丘陵', plateau:'高原', range:'山脉',
  basin:'盆地', marsh:'沼泽', steppe:'草原', wetland:'湿地',
  karst:'喀斯特', desert:'沙漠', fjord:'峡湾', sea:'海域',
};
export const types=Object.keys(names);
// Target area percentages, in atlas culture order. Caves are underground
// features within limestone country and don't consume a second land share.
export const shares=[
  // 平原 丘陵 高原 山脉 盆地 沼泽 草原 湿地 喀斯特 沙漠 峡湾 海域
  [  24,  17,  10,  13,   9,   5,  11,   6,   5,   0,   0,   0], // 圣辉王国
  [   7,  11,  30,  22,  11,   1,   5,   3,   6,   0,   0,   4], // 苍穹之境
  [  10,  17,   5,   8,  10,  16,   4,  16,  14,   0,   0,   0], // 永恒之森
  [   8,  12,  19,  36,   8,   0,   5,   2,   2,   0,   4,   4], // 凛冬王国
  [   7,   8,  11,   7,  12,   0,   6,   2,   2,  45,   0,   0], // 黄金帝国
  [   5,  13,  25,  34,  14,   0,   1,   0,   0,   8,   0,   0], // 熔火之域
  [   4,   6,   2,   3,   2,   4,   1,   6,   3,   0,  14,  55], // 蔚蓝海境
  [  10,  14,  15,  14,  14,   5,   6,   7,  12,   3,   0,   0], // 失落之地
];

// Shuffle a fixed quota of centres per kingdom. Odd dimensions put a centre
// at each capital before jitter, with the frontier halfway between centres.
const cols=15, rows=19, count=cols*rows;
// Keep the Silvermere catchment, the pilgrimage and the east road survey
// windows intact, including the upstream halo used by hydraulic erosion.
function wilderness(x,z,r) {
  if(!r.dawn)return 1-r.core;
  // The shorter eastern taper ends before the chart's warped frontier.
  const road=Math.max(-540-x,2*(x-3840),-485-z,z-545);
  const shrines=Math.max(-30-x,x-1370,-490-z,z-1080);
  const edge=Math.min(r.d-600,road,shrines);
  return smooth(0,260,edge);
}

export function createLandforms(seed) {
  const randomAt=countryRandom(seed),salt=seed^SEED;
  const layouts=new WeakMap();
  function layout(a) {
    if(layouts.has(a))return layouts.get(a);
    const cells=[];
    let total=0;
    for(const [i,percent] of shares[a.kind].entries()){
      total+=percent;
      const quota=types[i]==='fjord'?Math.floor(total*count/100):Math.round(total*count/100);
      while(cells.length<quota)cells.push(types[i]);
    }
    for(let i=count-1;i>0;i--){
      const j=Math.floor((i+1)*randomAt(a.i,a.j,8100+i));
      [cells[i],cells[j]]=[cells[j],cells[i]];
    }
    // Exchange slots to give each inlet a seaward end, without changing
    // the national quota. Use disjoint horizontal pairs for the fjords.
    if(cells.includes('fjord')){
      const bays=cells.filter(k=>k==='fjord').length;
      const pairs=[];
      for(let j=0;j<rows;j++)for(let i=j%2;i<cols-1;i+=2)pairs.push(j*cols+i);
      const rest=cells.filter(k=>k!=='fjord');
      for(let n=0;n<bays;n++)rest.splice(rest.indexOf('sea'),1);
      cells.fill(null);
      for(let n=0;n<bays;n++){
        const index=Math.floor(randomAt(a.i,a.j,8800+n)*pairs.length);
        const pair=pairs.splice(index,1)[0], side=randomAt(a.i,a.j,8900+n)<.5?0:1;
        cells[pair+side]='fjord';
        cells[pair+1-side]='sea';
      }
      for(let n=0;n<count;n++)cells[n]??=rest.pop();
    }
    layouts.set(a,cells);
    return cells;
  }

  // Cache only the immutable centres. The kernel vanishes at 1.18 cells,
  // before any point outside this 3x3 neighbourhood can contribute (>=1.28).
  const cache=new Array(32*32);
  function centre(i,j) {
    const key=(i&31)+32*(j&31), cached=cache[key];
    if(cached?.i===i && cached.j===j)return cached;
    const a=Math.round(i/cols),b=Math.round(j/rows);
    const index=i-a*cols+(cols-1)/2+(j-b*rows+(rows-1)/2)*cols;
    return cache[key]={i,j,type:layout(site(a,b))[index],
      x:i+.44*(randomAt(i,j,8011)-.5),z:j+.44*(randomAt(i,j,8012)-.5)};
  }

  return function landformsAt(x,z,r) {
    const amount=wilderness(x,z,r);
    if(!amount)return null;
    const e=east(x,z),s=south(e,z);
    // Warped atlas coordinates carry the same field across national borders.
    const u=(e+noise(x,z,403,8013^salt)*134+noise(x,z,117,8014^salt)*36)*cols/SCALE;
    const v=(s+noise(x,z,357,8015^salt)*112+noise(x,z,105,8016^salt)*32)*rows/SCALE;
    const i=Math.round(u),j=Math.round(v);
    const f={amount,plain:0,hills:0,plateau:0,range:0,basin:0,marsh:0,steppe:0,wetland:0,
      karst:0,desert:0,fjord:0,sea:0,rim:0,spine:0,inlet:0};
    let total=0;
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const p=centre(a,b),dx=u-p.x,dz=v-p.z,d2=dx*dx+dz*dz;
      const t=1-d2/1.38;
      if(t<=0)continue;
      const w=t*t*t*t*t;
      f[p.type]+=w;
      total+=w;
      if(p.type==='fjord')f.inlet+=w*smooth(.34,.075,Math.abs(dz+.05*Math.sin(dx*7)));
      if(p.type==='basin')f.rim+=w*smooth(.034,.29,d2);
      if(p.type==='range')f.spine+=w*smooth(.53,0,Math.abs(dz+.25*dx));
    }
    for(const key of types)f[key]/=total;
    f.inlet/=total;
    f.rim/=total;
    f.spine/=total;
    return f;
  };
}

export function dominant(f) {
  if(!f || f.amount<.5)return null;
  return types.reduce((best,key)=>f[key]>f[best]?key:best);
}

export function relief(x,z,r,f,ridge,hills,ripple,ravine,water) {
  const fold=noise(x,z,684,137), drift=noise(x,z,246,831);
  const frost=influence(r,3), ash=influence(r,5), arid=influence(r,4);
  const ocean=influence(r,6), forest=influence(r,2);
  const uplift=1+.32*frost+.15*ash-.4*ocean-.22*forest;
  const channel=smooth(.018,.235,ravine);
  const dry=Math.max(channel,arid);
  const plain=15+6*fold+5*drift+hills*.19+ripple*.15;
  const rolls=24+12*fold+13*drift+ridge*43+hills*.78+ripple*.69;
  let h=f.plain*mix(water-3,plain,dry)+f.hills*mix(water-5,rolls,dry);
  // Broad table tops, a lower rock bench and occasional incised valleys.
  if(f.plateau){
    const top=96+21*fold+9*drift+hills*.19+ripple*.24;
    const ledge=smooth(.28,.68,f.plateau+.09*drift);
    h+=f.plateau*uplift*(top+24*ledge-28*(1-dry));
  }
  if(f.range){
    const crags=35+ridge*(178+52*fold)+hills+ripple*2.3;
    h+=uplift*(f.range*crags+f.spine*(64+ridge*117))*(.61+.39*channel);
  }
  if(f.basin){
    const floor=6+6*drift+hills*.17+ripple*.23;
    h+=f.basin*mix(water-2,floor,dry)+f.rim*(47+ridge*41+11*fold+hills*.47);
  }
  if(f.steppe)h+=f.steppe*(29+15*fold+10*drift+hills*.29+ridge*8+ripple*.25);
  if(f.wetland){
    const creek=Math.abs(noise(x+18*drift,z,88,874));
    h+=f.wetland*(water-1.45+smooth(.06,.36,creek)*3.96+ripple*.39+drift*.93);
  }
  if(f.karst){
    const tower=noise(x+11*drift,z,51,313)+.28*noise(x,z,23,279);
    const limestone=smooth(.035,.57,tower)*(55+ridge*72);
    h+=f.karst*(16+5*fold+hills*.45+limestone+ripple*(.36+Math.abs(tower)));
  }
  if(f.fjord){
    const wall=71+ridge*128+hills+ripple*1.7;
    h+=f.fjord*wall-f.inlet*(wall+29);
  }
  if(f.desert){
    const crest=Math.sin(.059*x+.027*z+noise(x,z,117,33)*3.2);
    h+=f.desert*(24+fold*13+hills*.29+12*crest+ripple*.27);
  }
  h+=f.sea*(-29+ridge*24+hills*.46+ripple*.32);
  if(f.marsh){
    // Flatten the wetland interior at the actual water plane. Broken levees
    // and peat hummocks leave both shallow pools and traversable banks.
    const peat=water+.36+noise(x,z,43,822)*1.42+ripple*.34-.68*(1-channel);
    h=mix(h+f.marsh*peat,peat,smooth(.48,.83,f.marsh));
  }
  return h;
}
