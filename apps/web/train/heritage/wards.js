// One frame per neighbourhood. Positive x runs away from the cathedral,
// z follows the cross streets. Planning, shopkeepers and walkers share it.
const {sin,cos,PI,hypot,abs}=Math;
export function localPoint({x,z,a},u,v) {
  return {x:x+u*cos(a)+v*sin(a),z:z-u*sin(a)+v*cos(a)};
}
const axis=b=>({x:0,z:0,a:-b});
const edge=a=>Math.min(299+7*sin(5*a+.7)+4*cos(9*a),220/Math.max(.01,cos(a)));
const names=['','织锦街','丰收市','金穹宫','铜匠坊','学士街','花市'];
const goods=[null,['靛蓝布','绯红绸','亚麻布','金线织锦'],['麦面包','青苹果','红葡萄','熟梨'],
  null,['茶壶','铜盏','花瓶','陶罐'],['地图','诗集','游记','星图'],['金盏花','蔷薇','雏菊','风信子']];

function moveFarms(plan,farmsites,spokes,tree) {
  const {trees,roads,lanes,lots}=plan;
  // Two hamlets that used to flank the port now face farm tracks between
  // the vineyards and the north/south highways, clear of the shoreline.
  const tracks={1:1.394,7:4.94};
  const hedges=new Set();
  for(const [site,b,sector] of farmsites) {
    const angle=tracks[sector]??(b>spokes[1] && b<spokes[2]?b+.046:b);
    const shift=angle-b;
    const dx=160*cos(angle), dz=160*sin(angle);
    if(Array.isArray(site)) {
      const [x,,z]=site;
      site[0]=x*cos(shift)-z*sin(shift)+dx;
      site[2]=x*sin(shift)+z*cos(shift)+dz;
      hedges.add(site);
    } else {
      const {x,z}=site;
      site.x=x*cos(shift)-z*sin(shift)+dx;
      site.z=x*sin(shift)+z*cos(shift)+dz;
      site.a-=shift;
    }
  }
  for(let i=trees.length-1;i>=0;i--) {
    const [x,,z]=trees[i];
    if(hypot(x,z)<144 || x>140 && abs(z)<41 || hedges.has(trees[i])) continue;
    trees.splice(i,1);
  }
  for(const lot of lots) if(lot.type==='garden' && hypot(lot.x,lot.z)>144) tree(lot.x,lot.z,9);
  for(const b of Object.values(tracks)){
    lanes.push({...localPoint(axis(b),343,0),a:-b,d:78,w:4});
  }
  for(let i=1;i<spokes.length;i++){
    const road=roads[i];
    road.width=i===4?12:9;
    road.finish=i===1||i===7?edge(road.a)+9:382;
  }
}

export function lowerCity(plan,farmsites,spokes,rand,tree,link,compatible) {
  moveFarms(plan,farmsites,spokes,tree);
  const {lots,lanes}=plan;
  const wards=plan.wards=[], walls=plan.walls=[],booths=plan.booths=[],lines=plan.lines=[];
  // Short straight curtain segments meet at watchtowers. Leave real
  // openings on the seven highways and an open harbour on the lake.
  for(let i=0;i<8;i++) {
    const a=spokes[i],b=spokes[i+1]??2*PI;
    const start=a+(i===0?.176:10/edge(a)), end=b-(i===7?.176:10/edge(b));
    const count=Math.ceil((end-start)*302/41);
    let last;
    for(let j=0;j<=count;j++){
      const t=start+(end-start)*j/count;
      const point=localPoint(axis(t),edge(t),0);
      walls.push({...point,gate:j===0||j===count,last});
      last=point;
    }
  }
  for(let sector=1;sector<=6;sector++){
    const start=spokes[sector], end=spokes[sector+1], b=(start+end)/2;
    const frame=axis(b), at=(u,v)=>localPoint(frame,u,v);
    const plaza=[0,204,216,206,198,212,202][sector];
    const ward={...at(plaza,0),a:-b,sector,name:names[sector],plaza};
    wards.push(ward);
    if(goods[sector]) for(const [j,ware] of goods[sector].entries()){
      const side=j%2?1:-1;
      booths.push({...at(plaza+side*10,j<2?-12:12),a:-b+(side===1?PI:0),ware,j,sector});
    }
    const palace=sector===3, hall=sector===2||sector===5;
    const half=(end-start)/2;
    const width=u=>u*Math.tan(half);
    const endOfBlock=(u,side)=>{
      const p=at(u,side);
      return hypot(p.x,p.z)<edge(Math.atan2(p.z,p.x))-10;
    };
    // Market blocks are deeper than the housing beyond them. A broad
    // processional axis stops at the palace forecourt or the guild hall.
    const stop=palace||hall?plaza+19:edge(b)-9;
    lanes.push({...at((stop+146)/2,0),a:-b,w:palace?13:9,d:stop-146,urban:true});
    lanes.push({...at(plaza+(palace?5:0),0),a:-b,w:palace?84:50,d:palace?53:42,urban:true,court:true});
    const gap=sector%2?34:36;
    const streets=[plaza-gap,plaza,plaza+gap,plaza+2*gap];
    for(const u of streets){
      if(u<156 || u>281) continue;
      for(const side of [-1,1]){
        let limit=width(u);
        while(limit>0 && !endOfBlock(u,side*limit)) limit-=1;
        const skip=palace && u>plaza?54:hall && u===plaza+gap?26:0;
        if(limit<=skip+4) continue;
        const residential=u!==plaza && limit-skip>33;
        lanes.push({...at(u,side*(skip+limit)/2),a:PI/2-b,w:u===plaza?9:8.55,d:limit-skip+.3,urban:true,residential});
        const frontages=[];
        for(const face of [-1,1]){
          const depth=9.1+rand()*2;
          const r=u+face*(depth/2+(u===plaza?5.1:4.25));
          let v=Math.max(skip,u===plaza?(palace?46:25):palace?8:6,
            Math.sqrt(Math.max(0,152**2-(r-depth/2)**2)));
          let last;
          const max=width(r-depth/2)-8/cos(half);
          while(v<max-6.9){
            let span=Math.min(max-v,7.65+rand()*3.1);
            // Keep a second cross passage through long blocks.
            if(v<59 && v+span>52) {
              if(52-v<6.9) {v=59;last=undefined;continue;}
              span=52-v;
            }
            const w=span-.99,center=side*(v+span/2);
            if(!endOfBlock(r+depth/2,side*(v+span))) break;
            const p=at(r,center);
            const seed=rand(),pick=rand();
            let type=pick<.077?'garden':pick<.22+Number(u===plaza)*.37?'shop':
              sector===4 && pick>.61?'forge':(sector===3||sector===5) && pick>.74?'manor':'house';
            if(last!==undefined && !compatible(lots[last].type,type)) type='house';
            lots.push({...p,a:-b+(face>0?PI:0),w,d:depth,zone:2,sector,seed,type,links:[],ward:true});
            if(last!==undefined) link(last,lots.length-1);
            last=lots.length-1;
            if(u!==plaza && type==='house'){
              // Tie lines to two opposite house fronts. Leave shops,
              // window bays and alleys clear of unsupported endpoints.
              if(face===-1) frontages.push([v+1.4,v+span-1.4]);
              else if(seed<.55) {
                const match=frontages.find(([lo,hi])=>lo<v+span-1.4 && hi>v+1.4);
                if(match) {
                  const center=(Math.max(v+1.4,match[0])+Math.min(v+span-1.4,match[1]))/2;
                  lines.push({...at(u,side*center),a:-b,seed});
                }
              }
            }
            if(type==='garden') tree(p.x,p.z,7+rand()*6);
            v+=span;
          }
        }
      }
    }
    for(const side of [-1,1]){
      const from=Math.max(151,55.5/Math.tan(half)),to=Math.sqrt((edge(b)-11)**2-55.5**2);
      lanes.push({...at((from+to)/2,55.5*side),a:-b,w:5.6,d:to-from,urban:true});
      for(const u of [-15,15]) {
        const p=at(plaza+u,side*(palace?32:21));
        tree(p.x,p.z,9);
      }
    }
  }
  // Line the gate approaches with trees. Keep the exposed ends of the
  // cross streets, road centre lines and the farm entrances walkable.
  for(const road of plan.roads.slice(1)) for(const side of [-1,1]) {
    for(let r=157;r<road.finish-5;r+=9+rand()*5){
      const p=localPoint(axis(road.a),r,side*(road.width/2+2));
      if(abs(r-edge(road.a))<10 || p.x>222) continue;
      if(lots.some(l=>hypot(l.x-p.x,l.z-p.z)<7.7)) continue;
      if(lanes.some(l=>{
        const dx=p.x-l.x,dz=p.z-l.z;
        return abs(dx*cos(l.a)-dz*sin(l.a))<l.d/2+1 && abs(dx*sin(l.a)+dz*cos(l.a))<l.w/2+1;
      })) continue;
      tree(p.x,p.z,8+rand()*8);
    }
  }
}
