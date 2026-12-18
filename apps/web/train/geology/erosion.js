// A bounded, deterministic flow simulation for the infinite height field.
// A cell can receive water or scree from a neighbour, whose outgoing flux
// depends on its own neighbours. Two cells of halo per step make the cropped
// result identical between independent workers and direct navigation queries.
const STEP=12, CORE=24, PASSES=5, EDGE=PASSES*2, PITCH=CORE+2*EDGE, AREA=PITCH**2;
const neighbours=[-1,1,-PITCH,PITCH,-PITCH-1,-PITCH+1,PITCH-1,PITCH+1];
const index=(i,j)=>i+PITCH*j;

export function createErosion(bedrock) {
  // Scratch buffers are private to each thread, never retained per output tile.
  const field=()=>new Float32Array(AREA);
  const bed=field(), height=field(), delta=field();
  let water=field(), runoff=field(), load=field(), sediment=field();
  const cache=new Array(16*16);

  function simulate(bx,bz) {
    for(let z=0;z<PITCH;z++) for(let x=0;x<PITCH;x++){
      const k=index(x,z);
      bed[k]=bedrock((bx*CORE+x-EDGE)*STEP,(bz*CORE+z-EDGE)*STEP);
    }
    height.set(bed);
    water.fill(1);
    load.fill(0);
    for(let pass=0;pass<PASSES;pass++) {
      delta.fill(0);
      runoff.fill(.38);
      sediment.fill(0);
      const border=pass*2+1;
      for(let z=border;z<PITCH-border;z++) for(let x=border;x<PITCH-border;x++){
        const k=index(x,z), h=height[k];
        let slope=0, lower=k;
        for(let n=0;n<8;n++) {
          const j=k+neighbours[n];
          const drop=(h-height[j])*(n<4?1:Math.SQRT1_2);
          if(drop>slope) {lower=j; slope=drop;}
        }
        // Route rainfall along the steepest D8 path. Steep, converging
        // flows carry more sediment. Low-gradient fans shed the excess.
        const capacity=.18*slope*Math.sqrt(water[k]);
        const exchange=capacity>load[k]
          ? Math.min((capacity-load[k])*.41,slope*.17)
          : (capacity-load[k])*(lower===k?1:.62);
        const talus=.086*Math.max(0,slope-STEP*1.28);
        delta[k]-=exchange+talus;
        delta[lower]+=talus;
        runoff[lower]+=water[k]*.79;
        sediment[lower]+=load[k]+exchange;
      }
      for(let k=0;k<AREA;k++) height[k]+=delta[k];
      [water,runoff]=[runoff,water];
      [load,sediment]=[sediment,load];
    }
    // Settle the last suspended load before cropping the independent core.
    const result=new Float32Array(CORE**2);
    for(let z=0;z<CORE;z++) for(let x=0;x<CORE;x++){
      const k=index(x+EDGE,z+EDGE);
      result[x+z*CORE]=height[k]+load[k]-bed[k];
    }
    return {bx,bz,result};
  }
  function at(i,j) {
    const bx=Math.floor(i/CORE), bz=Math.floor(j/CORE), k=(bx&15)+16*(bz&15);
    let block=cache[k];
    if(!block || block.bx!==bx || block.bz!==bz) cache[k]=block=simulate(bx,bz);
    return block.result[(i-bx*CORE)+(j-bz*CORE)*CORE];
  }
  return function erosion(x,z) {
    const i=Math.floor(x/STEP), j=Math.floor(z/STEP);
    const u=x/STEP-i, v=z/STEP-j;
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  };
}
