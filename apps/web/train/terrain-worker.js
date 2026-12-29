import {reservedBell,within as bellTerrain} from './bell/grade.js';
import { caves, ground, hash, landformsAt, mix, noise, SIZE, smooth, region, reliefChange, WATER, woodland } from './land.js';
import { blended, influence } from './atlas.js';
import { farmVerge } from './geology/verges.js';
import { inside, survey, reserved as reservedMere, fade, garden, orchard, ecology, stream } from './mere/plan.js';
import { reserved as reservedFrost, insideFrost, survey as frostSurvey, standDensity } from './frost/plan.js';
import { plainEdge } from './heritage/bounds.js';
import {avenue,inRange,riverBank} from './heritage/highcity/terraces.js';
import {highBlocked,highDeck} from './heritage/highcity/plan.js';
import * as valley from './valley/plan.js';
import {reserved as sacred,pathEdge} from './saints/plan.js';
import * as marches from './marches/plan.js';
import * as country from './country/terrain.js';
import {plantBanks} from './country/planting.js';

import {onDeck} from './magic/campus.js';
import {reserved as arenaReserved} from './combat/grounds.js';
import {frontier,highlights} from './ecology/frontier.js';
import {denClearing} from './ecology/sites.js';
import {musterGround} from './war/outposts.js';
const reserved=(x,z,margin=0,grass=false)=>reservedBell(x,z,margin)||avenue(x,z)<margin||riverBank(x,z)<margin+2||highDeck(x,z)!==null||highBlocked(x,z,margin)||
  musterGround(x,z,margin)||onDeck(x,z,margin)||denClearing(x,z,margin)||arenaReserved(x,z,margin)||reservedMere(x,z,margin)||reservedFrost(x,z,margin)||
  valley.reserved(x,z,margin)||sacred(x,z,margin)||marches.reserved(x,z,margin)||country.reserved(x,z,margin,grass)||caves.reserved(x,z,margin);

// Linear albedos for uplands, lowlands and cliffs.
const palette=[
  [.105,.194,.045, .34,.255,.076, .183,.164,.148],
  [.071,.242,.138, .23,.35,.22, .215,.247,.29],
  [.034,.151,.061, .112,.254,.121, .09,.157,.112],
  [.39,.47,.57, .64,.78,.87, .165,.216,.304],
  [.56,.281,.081, .94,.57,.186, .381,.166,.056],
  [.058,.041,.043, .134,.052,.031, .046,.032,.047],
  [.045,.252,.113, .289,.417,.067, .357,.295,.201],
  [.18,.161,.15, .419,.277,.19, .21,.138,.109],
];

const snowlines=[172,98,152,33,338,399,116,98];
// Pick individual species from the blended population. Rebuilding a tile
// at a different LOD must keep each plant on the same side of the draw.
function seedKind(province,x,z){
  if(!province.weights)return province.kind;
  let t=hash(x,z,982);
  for(let i=0;i<8;i++)if((t-=province.weights[i])<0)return i;
  return province.kind;
}
function albedo({kind,weights}){
  if(!weights)return palette[kind];
  const colors=Array(9).fill(0);
  for(let k=0;k<8;k++)if(weights[k]){
    for(let c=0;c<9;c++)colors[c]+=palette[k][c]*weights[k];
  }
  return colors;
}

// A fine edge follows the adjacent coarse triangles. Retain skirts while
// the previous and new neighbourhoods coexist during asynchronous swaps.
export function generate(cx,cz,lod,seams=0,coverLod=lod) {
  const ox=cx*SIZE, oz=cz*SIZE, stride=2<<lod, n=SIZE/stride, pitch=n+3;
  const plots=frontier(cx,cz);
  const stops=highlights.filter(({stop})=>Math.abs(stop.x-ox-SIZE/2)<SIZE/2+16&&Math.abs(stop.z-oz-SIZE/2)<SIZE/2+16);
  const preserve=(x,z)=>plots.some(p=>(x-p.x)**2+(z-p.z)**2<36)||
    stops.some(({stop})=>(x-stop.x)**2+(z-stop.z)**2<225);
  const ratios=[0,2,4,6].map(shift=>1<<((seams>>shift)&3));
  const grid = new Float32Array(pitch*pitch);
  const marshes = new Float32Array(pitch*pitch);
  const grasslands = new Float32Array(pitch*pitch);
  let wet = false;
  for (let j=-1; j<=n+1; ++j) {
    for (let i=-1; i<=n+1; ++i) {
      const y = ground(ox+i*stride,oz+j*stride);
      grid[(j+1)*pitch+i+1] = y;
      if (y<=WATER+.1) wet=true;
    }
  }

  const count = (n+1)**2 + n*4;
  const positions = new Float32Array(3*count);
  const normals = new Float32Array(3*count);
  const colors = new Uint8Array(3*count);
  const deposits = new Uint8Array(2*count);
  const tracks = new Uint8Array(count);
  const cave=caves.at(ox+SIZE/2,oz+SIZE/2);
  const indices = new Uint16Array(n*n*6 + n*24);
  const border = new Int32Array(n*4);
  let k=0;
  function quad(a,b,c,d) {
    indices[k++]=a; indices[k++]=b; indices[k++]=c;
    indices[k++]=b; indices[k++]=d; indices[k++]=c;
  }
  for (let j=0; j<=n; ++j) {
    for (let i=0; i<=n; ++i) {
      const g = (j+1)*pitch+i+1, h=grid[g], v=j*(n+1)+i, p=v*3;
      const x=ox+i*stride, z=oz+j*stride;
      // At coarse anchors use the very same gradient and concavity stencil
      // as the opposite mesh. Four-way corners share a fixed 4 m stencil.
      let west=grid[g-1],east=grid[g+1],north=grid[g-pitch],south=grid[g+pitch],step=stride;
      const endX=i===0 || i===n, endZ=j===0 || j===n;
      if(endX && endZ) step=4;
      else if(seams && (endX || endZ)) {
        const ratio=ratios[j===0?0:i===n?1:j===n?2:3];
        if((i+j)%ratio===0) step*=ratio;
      }
      if(step!==stride) {
        west=Math.fround(ground(x-step,z)); east=Math.fround(ground(x+step,z));
        north=Math.fround(ground(x,z-step)); south=Math.fround(ground(x,z+step));
      }
      const nx=west-east, nz=north-south;
      const len = 1/Math.sqrt(nx*nx+nz*nz+4*step*step), ny=2*step*len;
      positions[p]=i*stride; positions[p+1]=h; positions[p+2]=j*stride;
      normals[p]=nx*len; normals[p+1]=ny; normals[p+2]=nz*len;
      const variation=noise(x,z,17,32)*.16 + noise(x,z,4,209)*.08;
      const dry=smooth(-.5,.55,noise(x,z,182,511)+variation);
      const province=region(x,z), type=albedo(province);
      const f=landformsAt(x,z,province);
      const marsh=marshes[g]=f ? (f.marsh+.8*f.wetland)*f.amount : 0;
      const steppe=f ? f.steppe*f.amount : 0;
      grasslands[g]=f ? (f.plateau*.6+f.steppe-f.desert)*f.amount : 0;
      const peat=smooth(.38,.82,marsh)*smooth(WATER+4,WATER+.8,h);
      const pasture=f ? f.amount*(f.plain+.72*f.plateau)*influence(province,0) : 0;
      const transport=reliefChange(x,z,province);
      const cut=smooth(0,4,-transport), gravel=smooth(0,3,transport);
      const stone=smooth(.92,.58,ny+variation*.5-.17*cut) * smooth(0,10,h+4);
      const shore=1-smooth(WATER+.12,WATER+1.75,h+variation);
      const snowline=bellTerrain(x,z)?330:province.dawn&&inRange(province.u,province.v)?272:blended(province,snowlines);
      const ice=smooth(snowline-13,snowline+31,h+variation*67+noise(x,z,58,77)*22)*smooth(.24,.76,ny);
      const concavity=(west+east+north+south-4*h)/step;
      // Match the larger masses of foliage even beyond individual tree
      // shadow distance. Small dry glades break up the broad lawn colour.
      const summer=province.dawn ? province.core*smooth(113,147,province.d) : 0;
      const timber=summer || (province.dawn && province.d>550) ? woodland(x,z):0;
      const cover=summer ? summer*smooth(210,265,province.d)*smooth(132,54,h)
        *smooth(.59,.92,ny)*smooth(-.21,.34,timber) : 0;
      const light=(.93+variation*1.29)*(.72+.28*ny)*(1-.34*smooth(.08,1.35,concavity))*(1-.38*cover);
      const hay=summer ? summer*smooth(80,23,h)*smooth(.58,.97,ny)*smooth(-.6,.56,noise(x,z,26,152)+variation) : 0;
      const shelter=cave?smooth(32,16,Math.abs(z-cave.z))*smooth(26,12,Math.abs(x-cave.x)):0;
      deposits[2*v]=255*Math.max(gravel,shelter);
      deposits[2*v+1]=255*ice;
      const local=inside(x,z), lot=local?survey(x,z):null;
      const oldLane=local?lot.verge:insideFrost(x,z)?frostSurvey(x,z).verge:100;
      const lane=Math.min(avenue(x,z),oldLane,pathEdge(x,z),marches.verge(x,z),country.verge(x,z),valley.inside(x,z)?valley.survey(x,z).verge:100);
      // Keep the dark green masses of distant woods visible as individual
      // crowns disappear. The same world-space field drives tree placement.
      const grove=province.dawn && province.d>550 && h>WATER && h<144 && lane>0 ?
        smooth(550,740,province.d)*smooth(0,9,lane)*smooth(.59,.91,ny)*smooth(1,6,h)*
        smooth(144,80,h)*smooth(-.26,.36,timber)*(1-.75*pasture-.97*steppe):0;
      tracks[v]=255*Math.max(0,Math.min(1,.5-lane*.19));
      const humid=local?fade(78,110,x)*fade(310,210,x)*fade(-270,-170,z)*fade(38,-28,z):0;
      const blossoms=local && h>0 && lot.edge>.12 && lane>.22 ? garden(x,z)*fade(.66,.94,ny):0;
      for(let c=0;c<3;c++) {
        const sand=[.48,.4,.265][c],glacier=[.79,.892,1][c];
        const meadow=mix(type[c],type[c+3],dry)
          +pasture*[.061,.044,.009][c]
          +hay*[.064,.022,-.009][c];
        const rock=f ? mix(type[c+6],[.45,.432,.357][c],f.amount*f.karst*.64) : type[c+6];
        const prairie=mix([.22,.317,.077][c],[.52,.397,.106][c],dry);
        const scree=mix(mix(meadow,prairie,.72*steppe),rock,stone+.58*gravel*(1-stone));
        let color=mix(scree,glacier,ice);
        if(h<8)color=mix(color,[.135,.322,.077][c],smooth(8,1,h)*influence(province,4));
        const beach=mix(sand,rock,influence(province,5));
        color=mix(color,[.066,.158,.049][c],humid*.76*(1-stone));
        color=mix(color,[.35,.118,.295][c],.58*blossoms);
        color=mix(color,[.042,.108,.038][c],.52*grove);
        const soil=mix(color,beach,shore);
        const moss=mix([.071,.062,.031][c],[.124,.213,.052][c],smooth(WATER-.2,WATER+1.1,h+variation));
        const floor=mix(soil,moss,peat);
        colors[p+c]=255*Math.min(1,light*mix(floor,[.082,.094,.088][c],shelter));
      }
      if (i<n && j<n) quad(v,v+n+1,v+1,v+n+2);
      if (j===0 && i<n) border[i]=v;
      if (i===n && j<n) border[n+j]=v;
      if (j===n && i>0) border[3*n-i]=v;
      if (i===0 && j>0) border[4*n-j]=v;
    }
  }
  const skirt = (n+1)**2;
  for (let b=0; b<n*4; b++) {
    const next=(b+1)%(n*4), v=border[b], to=skirt+b;
    // Fine ridges may stick out farther than a fixed-depth skirt can hide.
    // Match *every* coarser outline, including temporary jumps of two or
    // three levels while a replacement tile is on its way from a worker.
    let bottom=positions[v*3+1]-stride*3.5;
    for (let step=2; step*stride<=16; step*=2) {
      const a=b-b%step, c=(a+step)%(n*4);
      const y=mix(positions[3*border[a]+1],positions[3*border[c]+1],(b-a)/step);
      bottom=Math.min(bottom,y-1);
    }
    for (let c=0; c<3; c++) {
      positions[to*3+c]=c===1 ? bottom : positions[v*3+c];
      normals[to*3+c]=normals[v*3+c];
      colors[to*3+c]=colors[v*3+c];
    }
    deposits[to*2]=deposits[v*2];
    deposits[to*2+1]=deposits[v*2+1];
    tracks[to]=tracks[v];
    quad(v,border[next],to,skirt+next);
  }
  // Preserve the original skirt clearance above. Snap intermediate points
  // and all interpolants to the coarse segment before placing vegetation.
  // Water consumes this same position buffer, including the shoreline.
  for(let side=0;side<4;side++) {
    const ratio=ratios[side];
    if(ratio===1) continue;
    for(let b=side*n+1;b<(side+1)*n;b++) {
      const offset=b%ratio;
      if(!offset) continue;
      const start=b-offset, a=border[start], c=border[(start+ratio)%(4*n)];
      const v=border[b], to=skirt+b, f=offset/ratio;
      const i=positions[3*v]/stride, j=positions[3*v+2]/stride;
      grid[(j+1)*pitch+i+1]=positions[3*v+1]=mix(positions[3*a+1],positions[3*c+1],f);
      tracks[to]=tracks[v]=Math.round(mix(tracks[a],tracks[c],f));
      for(let k=0;k<3;k++) {
        normals[3*to+k]=normals[3*v+k]=mix(normals[3*a+k],normals[3*c+k],f);
        colors[3*to+k]=colors[3*v+k]=Math.round(mix(colors[3*a+k],colors[3*c+k],f));
      }
      for(let k=0;k<2;k++) {
        deposits[2*to+k]=deposits[2*v+k]=Math.round(mix(deposits[2*a+k],deposits[2*c+k],f));
      }
    }
  }
  const trees=[], broad=[], palms=[], firs=[], canopy=[], stonepine=[], rocks=[], grass=[], shrubs=[], reeds=[], shingle=[];
  const blossom=[],willow=[];
  // Interpolate on the very triangles used above so roots never hover, even
  // where a far tile samples the same slope at a coarser resolution.
  function elevation(u,v) {
    const i=Math.floor(u/=stride), j=Math.floor(v/=stride);
    const g=(j+1)*pitch+i+1, a=u-i, b=v-j;
    return a+b<=1
      ? grid[g]*(1-a-b)+grid[g+1]*a+grid[g+pitch]*b
      : grid[g+pitch+1]*(a+b-1)+grid[g+1]*(1-b)+grid[g+pitch]*(1-a);
  }
  function scatter(bucket,u,y,v,size,rx,rz) {
    bucket.push(u,y,v,size,hash(rx,rz,638)*6.283,hash(rx,rz,179));
  }
  if (coverLod<=2) {
    for(const tree of country.treesForTile(cx,cz)){
      const {x,z,height}=tree,u=x-ox,v=z-oz,y=elevation(u,v);
      scatter(tree.willow?willow:broad,u,y,v,height,x,z);
      if(coverLod<2){
        scatter(shrubs,u+.65,tree.terraced?elevation(u+.65,v+.52):y,v+.52,1.1,x+4,z);
        scatter(shrubs,u-.54,tree.terraced?elevation(u-.54,v-.62):y,v-.62,1.28,x,z+5);
      }
    }
    const m=20, step=SIZE/m;
    for (let i=0;i<m;i++) for (let j=0;j<m;j++) {
      const rx=cx*m+i, rz=cz*m+j;
      const u=(i+hash(rx,rz,16))*step, v=(j+hash(rx,rz,567))*step;
      const x=u+ox, z=v+oz, y=elevation(u,v);
      const province=region(x,z);
      const {d,dawn}=province,kind=seedKind(province,rx,rz);
      if (y<WATER-.08 || (kind!==1 && plainEdge(province)<0)) continue;
      if (preserve(x,z)||reserved(x,z,3.5)) continue;
      const forest=woodland(x,z);
      const size=hash(rx,rz,389);
      const g=(Math.floor(v/stride)+1)*pitch+Math.floor(u/stride)+1;
      const slope=Math.hypot(grid[g]-grid[g+1],grid[g]-grid[g+pitch])/stride;
      const f=landformsAt(x,z,province);
      const open=f ? f.amount*((f.plain+.72*f.plateau)*(kind===2?.32:.75)+.97*f.steppe+f.desert) : 0;
      if(f && (f.marsh+.8*f.wetland)*f.amount>.48 && y<WATER+2.7){
        if(y>WATER+.51 && slope<.48 && hash(rx,rz,286)<.095*smooth(-.34,.48,forest))
          scatter(willow,u,y,v,5+size*5,rx,rz);
        continue;
      }
      if (coverLod<=1 && slope<1.24 && hash(rx,rz,579)<(y<0?.29:y>28?.18:.058)) {
        scatter(rocks,u,y,v,.4+size*size*(y>12?4:1.5),rx,rz);
      }
      const winter=insideFrost(x,z);
      const forestLine=kind===3?169:kind===2?150:dawn&&inRange(province.u,province.v)?278:kind===0?136:101;
      if (kind!==3 && coverLod<2 && y>WATER+.47 && y<forestLine && slope<1.24 &&
          kind!==5 && (kind!==4 || y<8)) {
        const thicket=noise(x,z,19,306)*.83+forest*.39;
        if (hash(rx,rz,333)<.64*smooth(-.29,.42,thicket)*(1-open)) {
          scatter(shrubs,u,y,v,.75+hash(rx,rz,431)*1.85,rx,rz);
        }
      }
      const probability=winter?standDensity(x,z,y):kind===4?smooth(13,2,y)*.95:[.8,.42,1.52,.37,.32,0,.94,.31][kind];
      // Concentrate trees in connected copses and leave larger clearings.
      const local=ecology(x,z,y);
      const banks=local?fade(80,123,x)*fade(353,254,x)*fade(-283,-212,z)*fade(40,6,z):0;
      const density=Math.max(banks*((local?local.nature/160:.5)+.42*noise(x,z,24,159)),
        dawn && d<620?smooth(-.38,.19,forest)*1.055:smooth(-.59,.32,forest))
        *probability*(1-open)*smooth(forestLine,forestLine-46,y)*smooth(1.28,.51,slope);
      if (y<WATER+.75 || hash(rx,rz,286)>density || local && (x<44 ||
          (x>107 && x<170 && z>-44 && z<-30) ||
          orchard.some(([a,b])=>(x-a)**2+(z-b)**2<23))) continue;
      // Bake a soft contact shadow into the grass. Only interior samples are
      // changed, so separate tiles do not leave dark lines at their edges.
      if (coverLod<2) {
        const radius=2+size*2.4;
        const imin=Math.max(1,Math.floor((u-radius)/stride)), jmin=Math.max(1,Math.floor((v-radius)/stride));
        for (let a=imin; a<n && a*stride<u+radius; a++) for (let b=jmin; b<n && b*stride<v+radius; b++) {
          const p=(a+b*(n+1))*3;
          const ao=.51+.49*smooth(.1,radius,Math.hypot(u-a*stride,v-b*stride));
          for (let c=0;c<3;c++) colors[p+c]*=ao;
        }
      }
      const species=hash(rx,rz,32);
      if(local?.distribution==='plots' && species<.42) {
        scatter(broad,u,y,v,4+size*4.3,rx,rz);
        continue;
      }
      if(dawn && d<550 && y<67 && species<.28+.56*noise(x,z,49,941)) {
        scatter(stonepine,u,y,v,8+size*9.4,rx,rz);
        continue;
      }
      const deciduous=kind!==3 && (kind===2 || kind===4 || kind===6 || y<42 && (noise(x,z,119,633)+species*.73>.41 || species>.827));
      const sizeScale=winter ? .67+.51*species : kind===2?1.9:kind===4?1.25:dawn && d<620?1.3:kind===0?1.14:1;
      const bucket=deciduous?(kind===4 || kind===6?palms:kind===2?canopy:broad):
        kind===3 && province.weights?firs:trees;
      scatter(bucket,u,y,v,((deciduous?5:6)+size*(deciduous?6:10))*sizeScale,rx,rz);
    }
  }
  if(coverLod<=2) for(const [x,z,height] of orchard) {
    const u=x-ox,v=z-oz;
    if(u<0 || v<0 || u>=SIZE || v>=SIZE || preserve(x,z)||reserved(x,z,.45)) continue;
    const y=elevation(u,v);
    if(y>WATER+.5) scatter(ecology(x,z,y).plants.includes('willow')?willow:broad,u,y,v,height,x,z);
  }
  if(coverLod<2&&country.terraceTile(cx,cz)){
    const cover={shrubs,blossom,rocks,shingle,reeds,grass};
    plantBanks(ox,oz,SIZE,coverLod,(kind,u,v,size)=>{
      scatter(cover[kind],u,elevation(u,v),v,size,Math.round(u*19),Math.round(v*19));
    });
  }
  // Exposed schist breaks up the spillway at the head and tail of each fall.
  if(coverLod<2 && cz===-1 && cx>=0 && cx<=2) {
    for(let x=102;x<275;x+=2) for(const side of [-1,1]){
      const h=hash(x,side,301);
      if(h<.28 || x>122 && x<155 && side<0) continue;
      const r=stream(x),u=x-ox,v=r.z+(r.width-.76+2.6*hash(x,side,143))*side-oz;
      if(u<0 || u>=SIZE || v<0 || v>=SIZE) continue;
      const y=elevation(u,v);
      if(Math.abs(y-r.y)>3) continue;
      scatter(rocks,u,y,v,(x>167?2.8:1.23)*(.71+h),x,side);
    }
  }
  if(coverLod<2 && cx>=-1 && cx<=1 && cz>=-2 && cz<=0) {
    const step=coverLod?1.55:.82;
    for(let i=0;i<SIZE/step;i++) for(let j=0;j<SIZE/step;j++) {
      const u=(i+hash(i,j,643))*step,v=(j+hash(j,i,115))*step;
      if(u>=SIZE || v>=SIZE) continue;
      const x=ox+u,z=oz+v;
      const bloom=garden(x,z);
      if(!bloom || hash(i,j,59)>bloom*.78 || reserved(x,z,.29)) continue;
      const y=elevation(u,v), k=(1+Math.floor(v/stride))*pitch+Math.floor(u/stride)+1;
      const slope=Math.hypot(grid[k]-grid[k+pitch],grid[k]-grid[k+1])/stride;
      if(y<.12 || slope>.72) continue;
      const hue=.5+.42*noise(x,z,5,122)+.14*noise(x,z,1.9,77);
      blossom.push(u,y,v,(coverLod?1.48:1)*(.65+.48*hash(i,j,299)),hash(i,j,99)*6.28,hue);
    }
  }
  // Sample the same triangles as the lake. Shelter alternates between
  // reed beds, stones and bare inlets, independent of tile loading order.
  if (wet && coverLod<2) {
    const m=104, step=SIZE/m;
    for(let i=0;i<m;i++) for(let j=0;j<m;j++) {
      const rx=cx*m+i, rz=cz*m+j;
      const u=(i+hash(rx,rz,495))*step,v=(j+hash(rx,rz,44))*step;
      const y=elevation(u,v), bank=y-WATER;
      if(bank<-.52 || bank>2.4) continue;
      const x=ox+u,z=oz+v, local=region(x,z);
      if(preserve(x,z)||reserved(x,z,.55)) continue;
      const marsh=marshes[(1+Math.round(v/stride))*pitch+1+Math.round(u/stride)];
      if(marsh<.38 && influence(local,0)<.6) continue;
      const shelter=noise(x,z,21,959)*.75+noise(x,z,6,217)*.48;
      const vigor=hash(rx,rz,423);
      if(marsh>=.38){
        // Clumps on shallow peat shelves, with open water between them.
        if(bank<1.34 && bank>-.42 && shelter>.05 && vigor<.36*marsh)
          scatter(reeds,u,y,v,1.12+hash(rx,rz,627)*.92,rx,rz);
        continue;
      }
      // Fan gravel out from the exposed side of the bank. Follow the
      // stitched triangles even where a shingle bed crosses the waterline.
      if(!coverLod && local.dawn && bank<1.34 && shelter<.16 && vigor>.48){
        for(let j=0;j<5;j++){
          const a=u+hash(rx,rz,555+j)-.5, b=v+hash(rx,rz,565+j)-.5;
          if(a<0 || a>=SIZE || b<0 || b>=SIZE) continue;
          const base=elevation(a,b);
          if(base>WATER-.12 && base<WATER+1.44)
            scatter(shingle,a,base,b,.08+.36*hash(rx,rz,575+j)**2,rx+j,rz);
        }
      }
      if(bank<1.18 && bank>-.37 && shelter+.44*vigor>.24) {
        scatter(reeds,u,y,v,.67+vigor*.75,rx,rz);
      } else if(shelter<-.075 && vigor>.56) {
        scatter(rocks,u,y,v,.32+1.18*hash(rx,rz,387)**2,rx,rz);
      }
    }
  }
  if (!coverLod) {
    const m=78, step=SIZE/m;
    for (let i=0;i<m;i++) for (let j=0;j<m;j++) {
      const rx=cx*m+i, rz=cz*m+j;
      const u=(i+hash(rx,rz,82))*step, v=(j+hash(rx,rz,12))*step;
      const x=u+ox, z=v+oz, y=elevation(u,v);
      if (y<WATER+.33 || y>144) continue;
      if (reserved(x,z,.38,true)) continue;
      const k=(1+Math.floor(v/stride))*pitch+Math.floor(u/stride)+1;
      if(inside(x,z) && Math.hypot(grid[k]-grid[k+pitch],grid[k]-grid[k+1])>stride*.9) continue;
      const province=region(x,z), {d}=province,kind=seedKind(province,rx,rz);
      if(kind!==1 && plainEdge(province)<0) {
        if(!province.dawn || !farmVerge(province)) continue;
        const patch=noise(x,z,9,174);
        if(patch>-.42) scatter(grass,u,y,v,.21+.22*hash(rx,rz,44)+.17*patch,rx,rz);
        if(patch>.31 && hash(rx,rz,192)<.19) scatter(shrubs,u,y,v,.39+patch*.72,rx,rz);
        continue;
      }
      if (kind===3 || kind===5 || (kind===4 && y>7)) continue;
      const field=grasslands[k];
      if(field<-.42 || y>60 && field<.33)continue;
      const meadow=noise(x,z,7,97);
      if (meadow<-.62) continue;
      scatter(grass,u,y,v,.23+hash(rx,rz,44)*.41+.13*meadow+.38*Math.max(0,field),rx,rz);
      if(province.dawn && d>232 && d<540 && meadow>.08) {
        const a=u+hash(rx,rz,732)*1.68-.84, b=v+hash(rx,rz,765)*1.68-.84;
        if(a>=0 && a<SIZE && b>=0 && b<SIZE) {
          const base=elevation(a,b);
          if(base>WATER+.27 && !reserved(ox+a,oz+b,.36)) scatter(grass,a,base,b,.25+.31*meadow,rx+831,rz);
        }
      }
    }
  }
  const center=region(ox+64,oz+64);
  return {kind:center.kind, mixed:!!center.weights, palms:new Float32Array(palms),firs:new Float32Array(firs),canopy:new Float32Array(canopy), dawn:center.dawn && center.d<620, stonepine:new Float32Array(stonepine),
    shingle:new Float32Array(shingle),willow:new Float32Array(willow),blossom:new Float32Array(blossom),tracks,
    positions, normals, colors, deposits, indices, trees:new Float32Array(trees), shrubs:new Float32Array(shrubs), reeds:new Float32Array(reeds),
    broad:new Float32Array(broad), rocks:new Float32Array(rocks), grass:new Float32Array(grass), wet};
}

// The offline sparring match also imports generate() on the main thread.
if (typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope) self.onmessage = ({data})=>{
  const tile = generate(data.cx,data.cz,data.lod,data.seams,data.coverLod);
  self.postMessage({...data,...tile}, Object.values(tile).filter(ArrayBuffer.isView).map(a=>a.buffer));
};
