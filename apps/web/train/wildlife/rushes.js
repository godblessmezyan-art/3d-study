import * as T from 'three';
import { hash } from '../land.js';

// Curved blades share a rooted fan. Longer stems carry golden seed heads
// over the water. Each whole bank uses a single instanced draw per tile.
export function rushes(lod,variant) {
  const positions=[], colors=[], indices=[];
  let seed=0;
  const rand=()=>hash(seed++,317,variant*437);
  function ribbon(x,z,a,w,knots,base,tip) {
    const c=Math.cos(a),s=Math.sin(a);
    let last;
    for(const [h,bend,width,mix] of knots) {
      const tint=base.clone().lerp(tip,mix);
      const j=positions.length/3;
      for(const side of [-1,1]) {
        positions.push(x+c*bend-s*w*width*side,h,z+s*bend+c*w*width*side);
        colors.push(tint.r,tint.g,tint.b);
      }
      if(last!==undefined) indices.push(last,last+1,j,j,last+1,j+1);
      last=j;
    }
  }
  const root=new T.Color(0x3c4a21),leaf=new T.Color(0xb0be53),dry=new T.Color(0xd9aa55);
  const blades=[24,12,6][lod],seedHeads=[5,2,1][lod];
  for(let i=0;i<blades;i++) {
    const a=i*2.4+rand()*.55, span=rand()*.32;
    const x=Math.cos(a)*span,z=Math.sin(a)*span,h=.47+rand()*.47-span*.54;
    const curl=.07+span*.78;
    ribbon(x,z,a,(.015+rand()*.027)*(1+.34*lod),[[-.19,0,.8,0],[h*.67,curl*.21,1,.59],[h,curl,.014,1]],root,rand()>.79?dry:leaf);
  }
  for(let i=0;i<seedHeads;i++) {
    const a=i*2.4+rand(), x=Math.cos(a)*.14,z=Math.sin(a)*.14,h=.8+rand()*.34;
    const lean=.02+rand()*.13;
    ribbon(x,z,a,.012,[[-.15,0,1,0],[h,lean,.77,.94]],root,dry);
    ribbon(x,z,a,.042,[[h-.06,lean,.6,.53],[h,lean,1,.78],[h+.13,lean*1.23,.07,1]],dry,new T.Color(0xffe4a0));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
