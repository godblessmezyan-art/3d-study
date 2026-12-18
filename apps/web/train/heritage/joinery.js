import * as T from 'three';

// Reusable solid joinery in local metres. Z is in fractions of a window
// bay. The white boards take the house's instance colour in the shader.
function assembly(build) {
  const cube=new T.BoxGeometry(), tint=new T.Color();
  const vertices=[], colors=[], normals=[], indices=[];
  build((color,x,y,z,w,h,d,angle=0)=>{
    const base=vertices.length/3;
    tint.setHex(color);
    const g=cube.clone().scale(w,h,d).rotateY(angle).translate(x,y,z);
    vertices.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    indices.push(...g.index.array.map(i=>base+i));
    for(let i=0;i<g.attributes.position.count;i++) colors.push(tint.r,tint.g,tint.b);
    g.dispose();
  });
  cube.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  return g;
}
const iron=0x362e2c, chalk=0xe5cda8;
export function casement(compact=false){
  return assembly(box=>{
    box(chalk,.103,-1.01,0,.34,.16,.59);
    box(chalk,.071,1.004,0,.23,.16,.526);
    for(const side of [-1,1]) {
      box(chalk,.05,0,side*.218,.17,1.89,.043);
      box(0xffffff,.128,0,side*.32,.095,1.83,.157,side*.61);
      if(!compact) for(const y of [-.58,.58]) box(iron,.179,y,side*.318,.032,.058,.157,side*.61);
    }
  });
}
export function balcony(compact=false){
  return assembly(box=>{
    box(chalk,.37,0,0,.97,.19,1);
    for(const side of [-1,1]){
      box(iron,.39,.96,.46*side,.86,.08,.021);
      box(chalk,.22,-.25,.33*side,.43,.32,.1);
    }
    const bars=compact?3:5;
    for(let i=-bars;i<=bars;i++) box(iron,.792,.51,i*.46/bars,.043,.93,.016);
    for(const y of [.23,.75,.96]) box(iron,.792,y,0,.062,.071,.94);
  });
}
