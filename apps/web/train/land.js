// Seeded landscape field shared by the worker and pedestrian controller.
import { closest, SEED } from './atlas.js';
import { inside, shape } from './mere/plan.js';
import { createErosion } from './geology/erosion.js';
import { hill } from './heritage/hill.js';
import { plainEdge } from './heritage/bounds.js';

export const WATER = -1.55;
export const SIZE = 128;

export function hash(x, z, seed = 0) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ seed ^ SEED;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export const mix = (a,b,u) => a + (b - a) * u;
export function smooth(a,b,x) {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// Smooth value noise in [-1,1]. Hashing integer grid coordinates avoids a
// finite permutation table and keeps generation independent of chunk order.
export function noise(x,z,scale,seed) {
  const i = Math.floor(x /= scale), j = Math.floor(z /= scale);
  const u = smooth(0,1,x-i), v = smooth(0,1,z-j);
  return 2 * mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
                 mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v) - 1;
}

// Each province is blended back into the common watershed before any
// Voronoi boundary (minimum centre spacing is 1430 metres).
export function region(x,z) {
  const a=closest(x,z);
  const u=x-a.x,v=z-a.z;
  const d=Math.sqrt(u*u+v*v);
  return {kind:a.kind,d,u,v,level:a.y,w:smooth(710,525,d),dawn:a.id==='0,0'};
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
function bedrock(x,z,r=region(x,z)) {
  const {kind,d,u,v,w,level,dawn}=r;
  const edge=plainEdge(r);
  if(kind!==1 && edge<=0) return dawn ? level+hill(d) : level;
  const ridge=elevation(x,z), hills=noise(x,z,94,133)*13+noise(x,z,39,18)*6;
  const ripple=noise(x,z,17,27)*2+noise(x,z,7,63)*.87+noise(x,z,3,46)*.31;
  const ravine=Math.abs(noise(x+27*noise(x,z,63,924),z,345,17));
  const base=mix(-7,3+hills+ridge*124+ripple*2,smooth(.025,.32,ravine));
  if(w===0) return base;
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
  return mix(base,inland,w);
}

const erosion=createErosion(bedrock);
// The same signed displacement drives terrain, footing and deposition masks.
// Leave the port slab undisturbed, even if a neighbouring cliff sheds scree.
export function reliefChange(x,z,r=region(x,z)) {
  const edge=plainEdge(r);
  if (r.kind!==1 && edge<=0) return 0;
  const amount=r.kind===1?1:smooth(0,56,edge);
  return Math.tanh(erosion(x,z)/16)*13*amount;
}
function height(x,z) {
  const r=region(x,z);
  const h=bedrock(x,z,r)+reliefChange(x,z,r);
  return inside(x,z)?shape(x,z,h,noise(x,z,9,316)+.48*noise(x,z,4,92)):h;
}

// Pedestrians follow the same two triangles as the high-resolution grid.
// Worker vertices are all even lattice coordinates and take the fast path.
export function ground(x,z) {
  const i=Math.floor(x/2)*2, j=Math.floor(z/2)*2;
  if (i===x && j===z) return height(x,z);
  const a=(x-i)/2, b=(z-j)/2;
  return (a+b<=1)
    ? height(i,j)*(1-a-b)+height(i+2,j)*a+height(i,j+2)*b
    : height(i+2,j+2)*(a+b-1)+height(i+2,j)*(1-b)+height(i,j+2)*(1-a);
}
