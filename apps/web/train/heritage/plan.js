import { randomAt } from '../atlas.js';
import { riseAt } from './hill.js';
import { lowerCity } from './wards.js';

// Stall decks are level on the sloping road. Use the same datum for
// the vendor's soles and for the physical platform under the counter.
export const bazaar=Array.from({length:6},(_,n)=>{
  const side=n<3?-1:1,x=76+n%3*20,z=side*9;
  return {x,z,side,bed:riseAt(x-2,z)+.1};
});

// Local coordinates in metres. Pilgrims keep to the cloister and the east road.
export function processionalWalk(i,t,royal=false) {
  const phase=t*.014+i*5.18;
  if(i%2) {
    const a=phase*1.9, side=i%4===1?1:-1;
    const x=98+37*sin(a),lane=side*(1.2+i%3);
    if(!royal) return [x,lane,.235];
    // Round the two ends of the walk. The hips face the tangent and
    // the step cycle follows distance travelled, slowing at each turn.
    const dx=37*cos(a),dz=-.56*sin(a);
    const leg=Math.floor((a+PI/2)/PI);
    const distance=37*(2*leg+1+(leg%2?-1:1)*sin(a));
    return [x,lane+.56*cos(a),.143,Math.atan2(dx,dz),distance*5.93+i,Math.min(1,hypot(dx,dz)*.072)];
  }
  const a=phase*(i%4?1:-1);
  const r=63+1.2*Math.sin(i*3.7);
  const x=r*Math.cos(a), z=r*Math.sin(a);
  if(royal) return [x,z,.143,-a+(i%4?0:PI),r*phase*5.93,1];
  return [x,z,x>0&&Math.abs(z)<6?.235:.152];
}

const {PI,cos,sin,hypot}=Math;
export const spokes=[0,.58,PI/2,2.24,PI,3.82,PI*1.5,5.68];
const hamlets = new Set([1,3,4,6,7]);
const names=['house','shop','manor','garden','belfry','forge'];
// Every domain admits a courtyard house as a buffer. Bell towers need
// breathing room, forges stay away from gardens and the royal precinct.
const adjacent=[63,31,11,23,11,1];
export function compatible(a,b) {
  return !!(adjacent[names.indexOf(a)] & (1<<names.indexOf(b)));
}
const weights=[
  [5,3,6,2,2,0],  // upper ward
  [3,9,2,1,1,0],  // exchange
  [7,3,0,1,1,4],  // foundries
  [8,1,0,2,1,1],  // satellite towns
];

function collapse(lots,rand) {
  const domains=lots.map(({zone})=>weights[zone].reduce((m,w,i)=>w?m|1<<i:m,0));
  let removed=0;
  // Weighted Shannon entropy, indexed by the six-bit mask.
  const entropy=weights.map(row=>Array.from({length:64},(_,mask)=>{
    let sum=0,moment=0;
    row.forEach((w,i)=>{if(w && (mask>>i&1)){sum+=w;moment+=w*Math.log(w);}});
    return sum?Math.log(sum)-moment/sum:0;
  }));
  const jitter=lots.map(()=>rand()*1e-6);
  for(;;) {
    let best=Infinity,chosen=-1;
    domains.forEach((mask,i)=>{
      if((mask&(mask-1))===0) return;
      const h=entropy[lots[i].zone][mask]+jitter[i];
      if(h<best) {best=h;chosen=i;}
    });
    if(chosen===-1) break;
    const row=weights[lots[chosen].zone];
    let pick=rand()*row.reduce((s,w,i)=>s+((domains[chosen]>>i&1)?w:0),0);
    for(let i=0;i<names.length;i++) if((domains[chosen]>>i&1) && (pick-=row[i])<0) {
      domains[chosen]=1<<i; break;
    }
    const queue=[chosen];
    while(queue.length) {
      const i=queue.pop();
      let allowed=0;
      for(let n=0;n<names.length;n++) if(domains[i]>>n&1) allowed|=adjacent[n];
      for(const j of lots[i].links) if((domains[j]&allowed)!==domains[j]) {
        domains[j]&=allowed;
        if(!domains[j]) throw Error('Unsatisfiable street frontage');
        queue.push(j);removed++;
      }
    }
  }
  lots.forEach((lot,i)=>lot.type=names[31-Math.clz32(domains[i])]);
  return removed;
}

// Roads delimit curvilinear blocks. Subdivide the frontages on each side
// of a service lane independently, then link touching rear boundaries.
export function cityPlan(s) {
  const lots=[],roads=[],trees=[],fields=[],mills=[],lanes=[];
  const farmsites=[];
  const royal=s.i===0 && s.j===0;
  let n=0;
  const rand=()=>randomAt(++n,s.i,s.j+557);
  const link=(i,j)=>{lots[i].links.push(j);lots[j].links.push(i);};
  const tree=(x,z,h)=>trees.push([x,0,z,h,rand()*PI*2,rand()]);
  for(const [sector,a] of spokes.entries()) {
    const end=spokes[sector+1]??2*PI;
    const finish=sector===0?153:hamlets.has(sector)?220:174;
    roads.push({a,start:52,finish,width:sector===0?12:sector%2?6:8});
    let previous=[];
    for(const [row,r] of [74,88,107,121].entries()) {
      const start=a+Math.asin((sector===0?14:5)/(r-6));
      const stop=end-Math.asin((sector===7?14:5)/(r-6));
      const span=stop-start, edge=r-6;
      const frontage=royal ? (row===0?10.3:7.85+sin(4*sector+row)*.48) : (row===0?11:9);
      const count=Math.max(1,Math.floor(span*edge/frontage));
      const zone=sector===0||sector===7?1:row===0||sector===3?0:2;
      const ids=[];
      let left=start;
      for(let j=0;j<count;j++){
        const right=j===count-1?stop:start+span*(j+1+(rand()-.5)*.23)/count;
        const b=(left+right)/2;
        const i=lots.length;
        const radius=royal?r+.65*sin(5*b+row)+.43*cos(9*b):r;
        lots.push({x:radius*cos(b),z:radius*sin(b),a:-b+(row%2?0:PI),w:2*edge*Math.tan((right-left)*.5)-(royal?.87:1.2),
          d:royal?9.5+1.85*rand():8+3*rand(),left,right,zone,sector,links:[],seed:rand()});
        if(j) link(i-1,i);
        if(row%2) for(const k of previous) if(lots[k].right>left&&lots[k].left<right) link(i,k);
        ids.push(i);left=right;
      }
      previous=ids;
    }
    if(hamlets.has(sector)) for(const side of [-1,1]) for(let j=0;j<5;j++) {
      const r=156+12.8*j+rand()*1.1,u=side*(9+rand()*5);
      const x=r*cos(a)-u*sin(a), z=r*sin(a)+u*cos(a);
      const i=lots.length;
      lots.push({x,z,a:-a+side*PI/2+(rand()-.5)*.23,w:8+rand()*2,d:8,zone:3,sector,links:[],seed:rand()});
      if(royal) farmsites.push([lots[i],a,sector]);
      if(j) link(i-1,i);
    }
    // Crop strips follow the bisector between two radial roads. Leave
    // 20 m along each street for cottages and keep the airfield clear.
    if(sector>0 && sector<7) {
      const b=(a+end)/2, half=Math.min(55,153*Math.tan((end-a)/2)-24);
      const plot=(r,u)=>({x:r*cos(b)-u*sin(b),z:r*sin(b)+u*cos(b),a:-b});
      const n=half>39?3:2;
      const strip=half*2/n;
      for(let col=0;col<n;col++) {
        const u=-half+strip*(col+.5), start=150+rand()*13;
        const mill=col===0&&sector%2===1;
        const finish=mill?191:211+rand()*6;
        const cut=start+(finish-start)*(.34+rand()*.31);
        for(const [left,right] of [[start,cut],[cut,finish]]) {
          fields.push({...plot((left+right)*.5,u),w:strip-2.3,d:right-left-2.75,
            crop:Math.floor(5*rand()),along:rand()<.5});
          if(royal) farmsites.push([fields.at(-1),b]);
        }
        // Face the sails across the field edge towards the outer farm lane.
        if(mill) {
          mills.push({...plot(204,u),a:-b-.61});
          if(royal) farmsites.push([mills.at(-1),b]);
        }
        for(const sign of [-1,1]) {
          const left=plot(cut,u+sign*strip*.46);
          tree(left.x,left.z,7+rand()*6);
          if(royal) farmsites.push([trees.at(-1),b]);
        }
      }
      // A farm lane forks away from the main road and follows the field edge.
      const sign=hamlets.has(sector)?-1:1;
      const boundary=185*Math.tan((end-a)*.5), u=sign*(half+3);
      lanes.push({...plot(180,u),d:76,w:2.8});
      if(royal) farmsites.push([lanes.at(-1),b]);
      if(boundary-half>27) for(let j=0;j<3;j++) {
        const point=plot(187+j*11.1,sign*(half+8.7+rand()*.9));
        lots.push({...point,a:-b-sign*PI/2,w:8.4,d:7.6,zone:3,sector,links:[],seed:rand()});
        if(royal) farmsites.push([lots.at(-1),b]);
        if(j) link(lots.length-2,lots.length-1);
      }
    }
    // Windbreaks edging each green between adjoining suburbs.
    for(let j=0;j<16;j++) {
      const b=a+.19+rand()*(end-a-.38),r=152+rand()*62;
      const x=r*cos(b),z=r*sin(b);
      if(x>116&&Math.abs(z)<41) continue;
      if(fields.some(f=>Math.abs((x-f.x)*cos(f.a)-(z-f.z)*sin(f.a))<f.d/2+2.1&&
        Math.abs((x-f.x)*sin(f.a)+(z-f.z)*cos(f.a))<f.w/2+2.1)) continue;
      if(mills.some(m=>hypot(m.x-x,m.z-z)<12)||lots.some(l=>hypot(l.x-x,l.z-z)<9)) continue;
      if(trees.every(([u,,v])=>hypot(u-x,v-z)>6)) tree(x,z,8+rand()*11);
    }
  }
  // The lower wards turn off the processional axis on either side of the
  // port. Leave the approach, curtain wall and original farm roads intact.
  if(royal) for(const side of [-1,1]) {
    const sector=side===1?0:7;
    for(let row=0;row<3;row++) {
      const z=side*(50+row*17);
      const start=151+row*14;
      const finish=[213,206,193][row];
      const n=Math.floor((finish-start)/10);
      const width=(finish-start)/n;
      const streetZ=z+side*(row===1?-8:8);
      if(row!==1) lanes.push({x:(start+finish)/2,z:streetZ,a:0,w:5.7,d:finish-start+5});
      for(let j=0;j<n;j++) {
        const x=start+width*(j+.5);
        if(x>194 && row===0 && side<0) continue; // belvedere
        const i=lots.length;
        lots.push({x,z:z+rand()*1.2,a:side*(row===1?1:-1)*PI/2,
          w:width-1.3,d:8.8+1.6*rand(),zone:row===1?1:2,sector,seed:rand(),links:[]});
        if(j) link(i-1,i);
      }
    }
    lanes.push({x:148,z:side*50,a:side*PI/2,w:4,d:25});
  }
  const removed=collapse(lots,rand);
  for(const lot of lots) if(lot.type==='garden') tree(lot.x,lot.z,8+rand()*6);
  for(const sign of [-1,1]) {
    for(let j=0;j<6;j++) tree(143+j*13,sign*(38+rand()*2),10+rand()*5);
    for(let j=0;j<4;j++) tree(67+j*16,sign*12.5,9+rand()*4);
    for(let j=-4;j<=4;j++) {
      const a=j*.22+sign*PI*.5;
      if(spokes.some(b=>Math.abs(sin(a-b))<.12)) continue;
      tree(55*cos(a),55*sin(a),8+rand()*6);
    }
  }
  // The drovers' track links all the gates outside the curtain wall.
  // Its slight meander stays between the tower footings and the first fields.
  let previous;
  for(let i=0;i<=64;i++) {
    const a=.25+(2*PI-.5)*i/64;
    const r=147.7+1.14*sin(11*a+.7)+.93*sin(5*a);
    const x=r*cos(a),z=r*sin(a);
    if(previous) {
      const [u,v]=previous;
      lanes.push({x:(u+x)/2,z:(v+z)/2,a:-Math.atan2(z-v,x-u),w:3.46,d:hypot(u-x,v-z)+.81});
    }
    previous=[x,z];
  }
  // Windbreaks shelter the outer fields, broken at each village road.
  for(let i=0;i<119;i++) {
    const a=i*2.39996, r=217+rand()*9;
    const x=r*cos(a),z=r*sin(a);
    if(x>0&&Math.abs(z)<42) continue;
    if(spokes.some(b=>Math.abs(sin(a-b))*r<8)) continue;
    if(trees.some(([u,,v])=>hypot(u-x,v-z)<5.5)||lots.some(l=>hypot(l.x-x,l.z-z)<9)) continue;
    if(fields.some(f=>Math.abs((x-f.x)*cos(f.a)-(z-f.z)*sin(f.a))<f.d/2+1.2&&
      Math.abs((x-f.x)*sin(f.a)+(z-f.z)*cos(f.a))<f.w/2+1.2)) continue;
    if(lanes.some(l=>hypot(l.x-x,l.z-z)<l.d/2+1)) continue;
    tree(x,z,6+rand()*10);
  }
  if(royal) {
    for(let i=trees.length-1;i>=0;i--){
      const [x,,z]=trees[i];
      if(x>140 && Math.abs(z)>41 && Math.abs(z)<95 &&
        lots.some(l=>l.type!=='garden' && hypot(l.x-x,l.z-z)<8)) trees.splice(i,1);
      else trees[i][1]=riseAt(x,z);
    }
  }
  const plan={lots,roads,trees,fields,mills,lanes,removed};
  // Expand after collapse so the old town, orchard varieties and shop
  // colours retain their original seeds. Other kingdoms share no new lots.
  if(royal) lowerCity(plan,farmsites,spokes,rand,tree,link,compatible);
  return plan;
}

const cache=new Map();
export function planFor(s) {
  if(!cache.has(s.id)) {
    if(cache.size>=10) cache.delete(cache.keys().next().value);
    cache.set(s.id,cityPlan(s));
  }
  return cache.get(s.id);
}
export const royalTrees=s=>planFor(s).trees;
