import * as T from 'three';
import { hill, riseAt } from './hill.js';
import { spokes } from './plan.js';

// A continuous sloping pavement. Deterministic radial strips meet without
// the overlapping, coplanar road boxes of the level city.
export function promenade() {
  const g=new T.BufferGeometry(), positions=[], uv=[], colors=[], indices=[];
  const steps=144, rings=[0,12,25,35,42,46,51,56,59];
  for(let r=61;r<133;r+=2) rings.push(r);
  rings.push(134);
  for(const [j,r] of rings.entries()) for(let i=0;i<=steps;i++){
    const a=2*Math.PI*i/steps, x=r*Math.cos(a), z=r*Math.sin(a);
    const lane=spokes.some(b=>Math.abs(Math.sin(a-b))*r<4);
    const major=x>0 && Math.abs(z)<6;
    const court=r<66 || Math.abs(r-97)<4 || r>128;
    const v=major?1:court?.89:lane?.78:.55;
    positions.push(x,hill(r)+.139,z);
    colors.push(v,v*(court?.945:.88),v*(court?.84:.74));
    uv.push(x/3.3,z/3.3);
    if(i && j) {
      const k=j*(steps+1)+i;
      if(j>1) indices.push(k-steps-2,k-steps-1,k-1);
      indices.push(k-steps-1,k,k-1);
    }
  }
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

export function piazza(part,block,far) {
  part('promenade',0xffffff,0,0,0,1,1,1);
  const level=hill(0)+.135;
  for(const side of [-1,1]){
    const x=51.2,z=side*16.45,yaw=side*Math.PI/2;
    if(far) part('limestone',0xe3bc97,x,level+8.96,z,13.5,6.88,7);
    else part('loggia',0xffffff,x,level,z,1,1,1,yaw);
    part('clay',0xf3cdb0,x,level+12.4,z,14.35,2.62,7.85);
    for(const col of [-6.3,-2.1,2.1,6.3]) for(const u of [-3.05,3.05]) {
      if(far) part('limestone',0xd4c6ac,x+col,level+2.85,z+u,.8,5.7,.8);
      block(x+col,z+u,.49);
    }
  }
  // Cut-stone kerbs running down the actual grade. Each course is a
  // separate solid and the central aisle remains unobstructed.
  if(!far) for(const sign of [-1,1]) for(let x=44;x<144;x+=2){
    const z=5.49*sign, y0=riseAt(x,z), y1=riseAt(x+2,z);
    const lean=Math.atan2(y1-y0,2), len=Math.hypot(2,y1-y0);
    part('limestone',x%6?0xf5ddba:0xcbad87,x+1,.139+(y0+y1)/2,z,len-.018,.159,.45,0,0,lean);
    part('rib',0x685343,x+1,.148+(y0+y1)/2,z-sign*.36,len+.012,.043,.19,0,0,lean);
  }
}

// House fronts are expressed in their own street frame. The model's
// plinth extends into the hill on its uphill side and meets the road at
// the door. Window hardware is drawn only within its local detail band.
export function townhouse(lot,frame,block,far,belfry){
  const {x,z,a,d,w,type,seed,zone,sector}=lot;
  const ground=riseAt(x,z);
  const frontage=riseAt(x+.5*d*Math.cos(a),z-.5*d*Math.sin(a));
  const floor=frontage+.14;
  const at=frame(x,z,a,floor);
  if(type==='garden'){
    if(!far) for(const side of [-1,1]){
      const u=x+Math.sin(a)*side*1.6, v=z+Math.cos(a)*side*1.6;
      const pad=frame(u,v,a,riseAt(u,v));
      pad('limestone',0xc4a485,0,.13,0,2.7,1.25,.39);
      pad('rib',0x70422a,0,.79,0,2.79,.16,.55);
      block(u,v,2.79/2,.55/2,a);
    }
    return;
  }
  const country=zone===3, palazzo=type==='manor', shop=type==='shop';
  const bell=type==='belfry', smith=type==='forge';
  const floors=country?1+(seed>.33):lot.ward?(palazzo?5:shop?3:2)+Math.floor(2.85*seed):palazzo?5+(seed>.55):
    (zone===0?4:zone===1?3:2)+Math.floor(2.96*seed);
  const width=Math.min(w,13.8), h=floors*3.55, f=d*.5;
  const depth=ground>0?Math.max(.12,floor-ground+1.94):.17;
  const plaster=[0xf9e2b6,0xd28c64,0xeac291,0xf9dfbc,0xe2b191,0xe7c46e,0xc58068,0xf5e8d5];
  const pigment=plaster[Math.floor((seed*41+sector)%plaster.length)];
  const tile=[0xffe5b2,0xe1ba98,0xe39c7f,0xffd7ae,0xd59e81][Math.floor(seed*5)];
  const roof=width*(country?.35:.235+seed*.1);
  const cream=0xf3dfb8, wood=0x583629;
  at('render',palazzo?0xffebd2:pigment,0,h/2,0,d,h,width);
  at('limestone',0xc6a887,0,(.87-depth)*.5,0,d+.18,.87+depth,width+.18);
  const cross=width>d || shop;
  const pitch=cross?roof*d/width:roof;
  const slate=lot.ward && (sector===5 || sector===3 && seed>.38 || seed<.15);
  at(slate?'hip':'clay',slate?(sector===5?0x3b666d:0x3d5065):tile,0,h,0,(cross?width:d)+.65,pitch,(cross?d:width)+.65,cross?Math.PI/2:0);
  block(x,z,f,width/2,a);
  if(bell) belfry(x,z,2.58,h*.41+4,h+floor+.8,country?6.3:9.8);
  if(far) return;
  at('rib',wood,0,h-.075,0,d+.56,.22,width+.59);
  at('limestone',cream,0,h-.35,0,d+.34,.29,width+.36);
  if(!bell) {
    const cap=h+pitch*.74+(smith?3.6:1.21);
    at('limestone',0xd4b596,-d*.235,(h+cap)/2,width*.195,.74,cap-h,.76);
    at('rib',0x763e26,-d*.235,cap,width*.195,1.01,.18,1.04);
    at('rib',0x512e20,0,h+pitch-.025,0,(cross?width:d)*.6,.15,.23,cross?Math.PI/2:0);
    if(!slate && (palazzo || seed>.69) && pitch>1.76){
      const l=-width*.15;
      at('limestone',cream,d*.259,h+.67,l,1.65,1.72,1.77);
      at('rib',wood,d*.259+.842,h+.84,l,.104,1.04,1.07);
      at('rib',cream,d*.259+.91,h+.84,l,.09,1.04,.089);
      at('clay',tile,d*.259,h+1.49,l,2.02,.82,2.08);
    }
  }
  const n=Math.max(2,Math.floor(width/2.8)), bay=width/n;
  const door=(Math.floor(n/2)+.5-n/2)*bay;
  at('rib',wood,f+.098,1.44,door,.25,2.87,1.55);
  at('rib',0xa6784a,f+.23,1.44,door,.08,2.76,.058);
  for(const dy of [.3,2.48]) at('rib',0x322724,f+.24,dy,door,.065,.111,1.52);
  for(const side of [-1,1]){
    at('limestone',cream,f+.17,1.36,door+side*.85,.28,2.9,.22);
    if(!country) at('limestone',0xdab993,f-.087,h*.5,side*(width*.5-.12),.37,h,.37);
  }
  at('limestone',cream,f+.165,2.89,door,.33,.27,2.13);
  if(lot.ward && !shop && (seed>.57 || smith)) {
    const u=door-1.29;
    at('rib',wood,f+.39,2.78,u,.88,.09,.1);
    at('rib',wood,f+.63,2.64,u,.07,.35,.07);
    at('lantern',0xffd390,f+.63,2.34,u,.37,.46,.37);
    at('roof',0x895431,f+.63,2.56,u,.23,.21,.23);
  }
  if(palazzo || shop){
    at('limestone',cream,0,3.47,0,d+.46,.32,width+.49);
    if(shop) {
      const paint=[0xa04425,0x235b62,0x4e6b45,0xb6824f][Math.floor(seed*4)];
      at('awning',paint,f+.8,3.08,0,width-.16,.24,1.86,Math.PI/2);
      at('rib',wood,f+.73,4.69,-width*.37,1.66,.11,.12);
      at('rib',paint,f+1.24,4.15,-width*.37,1.02,1.02,.14);
      at('gem',0xd99c47,f+1.24,4.15,-width*.37,.28,.32,.19);
    }
  }
  const paint=[0x336459,0x6a3628,0x294d5b,0x5b6841][Math.floor((seed*23)%4)];
  const blooms=[0xff4557,0xffb831,0xfff4d6,0xd75392];
  function bays(face,count,spacing,offset,front){
    for(let i=0;i<floors;i++) for(let j=0;j<count;j++){
      const u=(j+.5-count/2)*spacing, y=3.55*(i+.565);
      if(front && i===0 && u===door) continue;
      face('casement',paint,offset,y,u,1,1,spacing);
      if(i===1 && (palazzo || j===0 && seed>.35)) {
        face('balcony',cream,offset,y-1.23,u,1,1,spacing*.86);
      }
      // Group the flowers along individual windowsills instead of
      // repeating a row on every floor. Keep shop awnings clear.
      const busy=x>60 && Math.abs(z)<36;
      const occupied=(seed*73+j*.618+i*.39)%1;
      if(i>0 && i<4 && !bell && occupied<(busy?.39:country?.12:.15)){
        const dye=blooms[(Math.floor(seed*41)+i)%4];
        face('flowerBox',dye,offset+.133,y-.926,u,1,1,Math.min(1.2,spacing*.377));
      }
    }
  }
  bays(at,n,bay,f,true);
  // The end lots also face a radial street. Give the exposed return
  // the same depth as the shopfront, leaving blind party walls cheap.
  if(lot.left!==undefined) for(const side of [-1,1]){
    const px=x+Math.sin(a)*side*width/2, pz=z+Math.cos(a)*side*width/2;
    if(!spokes.some(b=>Math.abs(px*Math.sin(b)-pz*Math.cos(b))<(b===0 && px>0?16.6:7.8))) continue;
    const count=Math.max(2,Math.floor(d/2.8));
    bays(frame(x,z,a-side*Math.PI/2,floor),count,d/count,width/2,false);
  }
}
