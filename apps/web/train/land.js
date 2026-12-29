// Seeded landscape field shared by the worker and pedestrian controller.
import {bellGround} from './bell/grade.js';
import { territory, PROVINCE } from './atlas.js';
import {denGrade} from './ecology/sites.js';
import {gradeArena} from './combat/grounds.js';
import { inside, shape } from './mere/plan.js';
import { insideFrost, shape as frostShape } from './frost/plan.js';
import { mix, noise, smooth } from './geology/noise.js';
import { seed } from './country/plan.js';
import { createCaves } from './geology/caves.js';
import { createLandforms, relief } from './geology/landforms.js';
import { createErosion } from './geology/erosion.js';
import { hill } from './heritage/hill.js';
import { mountain } from './heritage/highcity/terraces.js';
import { estateGround } from './heritage/highcity/marches.js';
import { plainEdge } from './heritage/bounds.js';
import { WORLD_CONFIG } from './world-config.js';
import {shape as valleyShape} from './valley/plan.js';
import {gradeLand} from './saints/plan.js';
import {shape as eastRoad} from './marches/plan.js';
import {shape as country,settleTrees} from './country/terrain.js';

export { hash, mix, noise, smooth } from './geology/noise.js';
export const WATER = -1.55;
export const SIZE = WORLD_CONFIG.chunk.size;

// Capital earthworks are local. The climate continues across the entire
// kingdom. Border weights apply to terrain, shoreline, foliage and sky.
export function region(x,z) {
  const {capital:a,weights}=territory(x,z);
  const u=x-a.x,v=z-a.z;
  const d=Math.sqrt(u*u+v*v);
  return {kind:a.kind,d,u,v,level:a.y,core:smooth(a.id==='0,0'?710:825,525,d),weights,dawn:a.id==='0,0'};
}

// Pre-filter the broad ridges on a 16m lattice before adding fine relief.
const side=128, cells=new Float64Array(side*side);
const tx=new Float64Array(cells.length).fill(NaN),tz=tx.slice();
function stone(i,j) {
  const n=(i&127)+(j&127)*side;
  if(tx[n]===i && tz[n]===j) return cells[n];
  const x=i*16, z=j*16;
  const wx=x+noise(x,z,125,671)*38, wz=z+noise(x,z,167,375)*42;
  const ridge=(s,k)=>1-Math.abs(noise(wx,wz,s,k));
  const r=ridge(211,77)*.55+ridge(92,34)*.29+ridge(49,875)*.16;
  tx[n]=i;tz[n]=j;
  return cells[n]=r*r*(.67+.44*noise(x,z,297,139))+.12*ridge(37,123);
}
function talus(i,j) {
  const h=stone(i,j);
  const flux=delta=>Math.sign(delta)*Math.max(0,Math.abs(delta)-.045);
  const excess=flux(stone(i-1,j)-h)+flux(stone(i+1,j)-h)
    +flux(stone(i,j+1)-h)+flux(stone(i,j-1)-h);
  return h+.122*excess;
}
function elevation(x,z) {
  const i=Math.floor(x/16),j=Math.floor(z/16),u=x/16-i,v=z/16-j;
  return mix(mix(talus(i,j),talus(i+1,j),u),mix(talus(i,j+1),talus(i+1,j+1),u),v);
}
// The original survey extends to the transition with the Golden Empire.
function royalRoad(x,z,r,ridge,hills,ripple,ravine) {
  const folds=noise(x+395,z+48,PROVINCE,573);
  const range=ridge*(.94+folds*.32+.21*noise(x,z,735,137));
  const channel=smooth(.025,.265,ravine);
  const royal=mix(-7,5+hills+range*135+ripple*1.8,channel);
  if(!r.weights)return royal;
  const dune=Math.sin(.059*x+.027*z+noise(x,z,117,33)*3.2);
  const desert=17+range*45+hills*.31+11*dune+ripple*.34+folds*16;
  return r.weights[0]*royal+r.weights[4]*desert;
}
function bedrock(x,z,r,landformsAt) {
  const {kind,d,u,v,core,level,dawn}=r;
  const edge=plainEdge(r);
  if(kind!==1 && edge<=0) return dawn ? level+hill(d) : level;
  const ridge=elevation(x,z), hills=noise(x,z,94,133)*13+noise(x,z,39,18)*6;
  const ripple=noise(x,z,17,27)*2+noise(x,z,7,63)*.87+noise(x,z,3,46)*.31;
  const ravine=Math.abs(noise(x+27*noise(x,z,63,924),z,345,17));
  let base=0;
  if(core<1) {
    const f=landformsAt(x,z,r);
    if(f)base=relief(x,z,r,f,ridge,hills,ripple,ravine,WATER);
    if(dawn && (!f || f.amount<1)) {
      const watershed=mix(-7,3+hills+ridge*124+ripple*2,smooth(.025,.32,ravine));
      const road=royalRoad(x,z,r,ridge,hills,ripple,ravine);
      base=mix(mix(watershed,road,smooth(840,1190,d)),base,f?.amount??0);
    }
  }
  if(core===0) return base;
  let h;
  switch(kind) {
    case 0: {
      const lake=Math.hypot((u-371)*1.38,v*.62)+hills+noise(x,z,36,528)*9;
      const peaks=smooth(290,561,d-hills*3)*smooth(296,-206,u);
      const cut=x+noise(x,z,51,57)*12+noise(x,z,21,74)*5;
      const pass=smooth(9,186,Math.abs(v+u*.48+noise(x,z,125,391)*68));
      const spurs=1-Math.abs(noise(cut,z,58,84));
      const cracks=1-Math.abs(noise(cut*.76+z*.41,z*.63,22,719));
      // Distinct buttresses around a glacial pass, with lower benches where
      // the crags meet the tree line. A broad beach interrupts the cliff rim.
      const cliffs=(.37+.63*pass)*(12+ridge*362+ripple*3.2+64*spurs**3+18*cracks**3);
      const beach=smooth(130,188,lake);
      h=mix(-11,-.3+ripple*.56,beach);
      h=mix(h,8+hills*.61+ridge*21+ripple+peaks*cliffs,smooth(172,219,lake));
      if(dawn && lake>210) {
        // Keep the north-west massif, but open the southern side of the
        // basin into rolling folds. The long axes dip towards the lake.
        const south=smooth(-94,205,v);
        const apron=smooth(395,302,d);
        const amount=Math.max(apron,south*.79)*smooth(210,278,lake);
        if(amount>0) {
          const bend=34*noise(x,z,133,532)+9*noise(x,z,56,431);
          const axis=v+u*.52+bend;
          const folds=11*Math.sin(axis*.037)+6*Math.sin(axis*.076+u*.013);
          const limestone=smooth(.48,.95,Math.cos(.115*axis+noise(x,z,37,113)));
          const escarpment=(4+spurs*5)*limestone;
          const bench=20+ridge*26+hills*.84+folds+ripple*.68+escarpment;
          h=mix(h,bench+peaks*cliffs*.24,amount);
        }
      }
      break;
    }
    case 1: h=-18+ridge*118+hills*.68+ripple;break;
    case 2: h=11+ridge*86+hills+ripple-48*smooth(.22,.025,ravine);break;
    case 3: h=45+hills+ridge*335+ripple*3-67*smooth(.2,.015,ravine);break;
    case 4: {
      const dune=Math.cos(.062*u+.021*v+noise(x,z,116,33)*3.6);
      h=22+ridge*30+hills*.45+10*Math.sign(dune)*Math.pow(Math.abs(dune),.65)+ripple*.23;
      h=mix(-9,h,smooth(62,128,Math.hypot(u-342,v*.79)+hills*.55));
      break;
    }
    case 5: {
      const radius=Math.min(Math.hypot(u+393,v+97),Math.hypot(u+90,v-440)*1.29,Math.hypot(u-108,v+472)*1.48)+hills*.6;
      const cone=Math.max(0,254-radius*1.04)-90*smooth(49,7,radius);
      h=mix(-8,17+ridge*64+ripple*1.6+hills*.35,smooth(.047,.195,ravine))+cone;
      break;
    }
    case 6: h=-20+smooth(.47,.81,ridge)*(66+hills)+hills*.39+ripple*.48;break;
    default:h=mix(-9,hills+ridge*119+ripple*2,smooth(.062,.26,ravine));
  }
  // Cut the river and the pass together so the port and its skyline
  // are visible between the valley walls on the eastern approach.
  if (u>100 && (kind===2 || kind===3 || kind===5 || kind===7)) {
    const bank=Math.abs(v-.106*u-29*noise(x,z,188,119)-7*noise(x,z,44,911));
    const pass=smooth(100,244,u)*smooth(188,75,bank)*smooth(600,449,u);
    const valley=level-6+hills*.51+ridge*23+ripple;
    const river=mix(-7,valley,smooth(13,kind===3?86:55,bank));
    h=mix(h,Math.min(river,h),pass);
  }
  // Keep the apron, plots and harbour level. Vary the length of each
  // foothill spur to avoid a circular crease around the outer tree line.
  const blend=dawn && u<230 && edge<106?smooth(230,172,u)*(26*noise(x,z,99,43)+12):0;
  const inland=kind===1?h:mix(level,h,smooth(0,kind===6?37:67+blend,edge));
  return core===1?inland:mix(base,inland,core);
}

// Pedestrians follow the same two triangles as the high-resolution grid.
// Worker vertices are all even lattice coordinates and take the fast path.
function interpolate(x,z,height) {
  const i=Math.floor(x/2)*2, j=Math.floor(z/2)*2;
  if (i===x && j===z) return height(x,z);
  const a=(x-i)/2, b=(z-j)/2;
  return (a+b<=1)
    ? height(i,j)*(1-a-b)+height(i+2,j)*a+height(i,j+2)*b
    : height(i+2,j+2)*(a+b-1)+height(i+2,j)*(1-b)+height(i,j+2)*(1-a);
}

// A survey of a different seed must have its own erosion and feature caches.
// Never grade its roads against the seed currently installed in survey.json.
export function createLandscape(seed) {
  const landformsAt=createLandforms(seed);
  const caves=createCaves(seed,landformsAt,region);
  const erosion=createErosion((x,z)=>bedrock(x,z,region(x,z),landformsAt));
  // The same signed displacement drives terrain, footing and deposition masks.
  // Leave the port slab undisturbed, even if a neighbouring cliff sheds scree.
  function reliefChange(x,z,r=region(x,z)) {
    const edge=plainEdge(r);
    if (r.kind!==1 && edge<=0) return 0;
    const amount=r.kind===1?1:smooth(0,56,edge);
    return Math.tanh(erosion(x,z)/16)*13*amount;
  }
  function naturalHeight(x,z) {
    const r=region(x,z);
    const h=bedrock(x,z,r,landformsAt)+reliefChange(x,z,r);
    const rough=noise(x,z,9,316)+.48*noise(x,z,4,92);
    if(inside(x,z)) return shape(x,z,h,rough);
    return insideFrost(x,z)?frostShape(x,z,h,rough):caves.floor(x,z,h,rough);
  }
  const settledHeight=(x,z)=>eastRoad(x,z,gradeLand(x,z,valleyShape(x,z,naturalHeight(x,z))));
  return {landformsAt,caves,reliefChange,settledHeight,
    naturalGround:(x,z)=>interpolate(x,z,naturalHeight),
    surveyGround:(x,z)=>interpolate(x,z,settledHeight)};
}

const landscape=createLandscape(seed);
export const {landformsAt,caves,reliefChange,naturalGround,surveyGround}=landscape;
const countryHeight=(x,z)=>{
  const terrain=mountain(x,z,landscape.settledHeight(x,z));
  return bellGround(x,z,denGrade(x,z,gradeArena(x,z,country(x,z,estateGround(x,z,terrain)))));
};
export const ground=(x,z)=>interpolate(x,z,countryHeight);
settleTrees(ground);
export function woodland(x,z) {
  return noise(x,z,59,82)*.48+noise(x,z,129,6)*.55;
}
