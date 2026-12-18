import * as T from 'three';

const TAU=Math.PI*2;
const {sin,cos,PI}=Math;

// Horizontal cross sections. Each row controls width, depth and the lean
// of the centreline. Folds run the full length of the fabric.
function mantle(rows,folds,amplitude) {
  const points=[], indices=[], n=96;
  for(let j=0;j<rows.length;j++){
    const [y,depth,width,offset=0]=rows[j];
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      const fold=cos(a*folds+y*.025)+.33*sin(a*(folds+2)-y*.07);
      const r=1+amplitude*fold;
      points.push(offset+r*depth*cos(a),y,r*width*sin(a));
      const k=j*n+i,l=j*n+(i+1)%n;
      if(j) indices.push(k-n,k,l,l,l-n,k-n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function patch(n,m,at) {
  const g=new T.PlaneGeometry(1,1,n,m);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++) p.setXYZ(i,...at(p.getX(i)*2,p.getY(i)*2));
  g.computeVertexNormals();
  return g;
}

export function landmarkGeometry() {
  const keel=patch(32,14,(u,v)=>{
    const w=Math.pow(Math.max(0,1-u*u),.64);
    const a=v*PI*.5;
    return [sin(a)*w, .69-.85*w*cos(a)+.23*Math.abs(u)**3,u];
  });
  const deck=patch(32,1,(u,v)=>[v*Math.pow(Math.max(0,1-u*u),.64),.69+.23*Math.abs(u)**3,u]);
  const sail=patch(18,12,(u,v)=>{
    const billow=(1-u*u)*(1-v*v);
    return [billow*1.9+.23*sin(PI*u)+.035*sin(u*24),v-.16*(1-u*u),u*(1-.1*v)];
  });
  return {
    robe:mantle([[17,20,24],[21,19,24],[39,16,20],[54,13,15],
      [58,12,14],[67,13,17],[79,14,21],[85,12,23],[89,10,18],[92,7,9],[93,0,0]],16,.074),
    hood:mantle([[80,12,22,-4],[88,14,18,-2],[96,14,14],[106,15,13,1],
      [113,13,12,1],[119,9,9],[122,5,5],[123,0,0]],10,.037),
    sleeve:mantle([[-.52,0,0],[-.5,1.18,1.18],[-.3,1,1],[.24,.94,.94],[.44,.79,.79],[.53,.18,.18]],12,.065),
    gem:new T.OctahedronGeometry(1,0),
    keel,deck,sail,
    rope:new T.CylinderGeometry(1,1,1,6),
    arch:new T.TorusGeometry(1,.097,8,32,PI),
  };
}

function rod(part,key,tint,from,to,r1,r2=r1){
  const a=new T.Vector3(...from), b=new T.Vector3(...to);
  const mid=a.clone().lerp(b,.5), axis=b.clone().sub(a);
  const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0,1,0),axis.clone().normalize()),'YXZ');
  part(key,tint,mid.x,mid.y,mid.z,r1,axis.length(),r2,rot.y,rot.x,rot.z);
}

export function guardian(part,block,far) {
  const ash=0x898c82, basalt=0x4d565d, inlay=0xe2c48a, crystal=0xc39aff;
  part('tower',basalt,0,8,0,27,16,27);
  for(const y of [2,14,17]) part('gold',inlay,0,y,0,28,1.1,28);
  block(0,0,27);
  part('robe',ash,0,0,0,1,1,1);
  part('hood',basalt,0,0,0,1,1,1);
  // A recessed ceremonial mask, with a crown that follows the hood.
  part('ball',0x242834,12,101,0,5,12.6,9.7);
  part('gem',inlay,16,102,0,2.2,9.5,6.4);
  for(const side of [-1,1]) {
    rod(part,'rope',inlay,[16,103,0],[15,106,side*8],.72);
    rod(part,'rope',inlay,[16,104,side*2],[16,101,side*4.8],.47);
    rod(part,'sleeve',ash,[11,66,side*24],[0,84,side*18],7.8);
    rod(part,'sleeve',basalt,[12,67,side*23],[26,78,side*7],7.4);
    rod(part,'gold',inlay,[23,75,side*10],[24,76,side*9],6.4);
    rod(part,'sleeve',ash,[24,76,side*9],[27,79,side*3],3.9);
    rod(part,'rope',inlay,[11,87,side*13],[17,75,0],.7);
    for(let j=0;j<4;j++) {
      const z=side*(5+j*2.9);
      part('gem',j%2?inlay:ash,8-j*2,117+1.2*j,z,1.8,10+j*1.9,2.6,0,side*(.12+j*.09));
    }
  }
  part('gem',crystal,27,85,0,5,8,5);
  for(const [r,y] of [[36,98],[33,98],[11,85]]) part('ring',r===33?inlay:crystal,r===11?27:-14,y,0,r,r,19,PI/2);
  for(let j=0;j<32;j++){
    const a=TAU*j/32;
    part('gem',j%2?crystal:inlay,-14,98+39*cos(a),39*sin(a),1.6,j%4===0?10:4,1.4,0,a);
    if(!far) part('ball',crystal,-14,98+33*cos(a),33*sin(a),1,1,1);
  }
  // Remnants of a second sanctuary, behind the ring of broken pillars.
  for(const side of [-1,1]) for(let i=0;i<9;i++){
    const x=10-i*13,z=side*(109+i*4), h=31+27*sin(i*1.74)**2;
    part('tower',ash,x,h/2,z,3,h,3);
    part('gold',basalt,x,h-1,z,4.5,2,4.5);
    if(i%3===1) rod(part,'sleeve',ash,[x,h,z],[x+12,33+27*sin((i-1)*1.74)**2,z-side*4],2.3);
    block(x,z,3);
  }
}

export function harbour(part,far) {
  const oak=0x60351c, hemp=0x776051;
  for(let i=-1;i<=1;i++){
    const z=76+i*45;
    part('wall',oak,211,.12,z,93,.64,7);
    for(let j=0;j<11;j++) for(const side of [-1,1]){
      part('tower',oak,168+8.8*j,-3.3,z+side*3.55,.48,10,.48);
      if(!far && j<10) part('wall',hemp,172.4+8.8*j,1.3,z+side*3.55,9,.19,.18);
    }
  }
  // Coordinates are relative to the island plateau, 4.55 m above sea level.
  for(const [x,z,rig] of [[281,84,1.13],[303,-42,.9],[267,164,.76]]){
    const y=-5.2;
    part('keel',oak,x,y,z,8*rig,8*rig,34*rig);
    part('deck',0xad7640,x,y,z,8*rig,8*rig,34*rig);
    for(let j=-1;j<=1;j++){
      const h=rig*(49-8*Math.abs(j)), v=z+18*rig*j;
      part('rope',oak,x,y+h*.5,v,.42,h,.42);
      const end=[x,y+h,v];
      part('sail',j===0?0xc0462a:0x295583,x,y+h-2,v+3,.35,1.06,3.5);
      for(let k=0;k<3;k++){
        const w=rig*(8.6-k*.97), py=y+h-(9+10*k)*rig;
        part('sail',k===1?0xffe0a4:0xfff2d1,x,py,v,rig,4.75*rig,w);
        part('wall',oak,x,py+4.75*rig,v,.32,.35,w*2+.54);
      }
      if(!far) for(const side of [-1,1]){
        rod(part,'rope',hemp,end,[x+side*5.6*rig,y+5*rig,v],.082);
        rod(part,'rope',hemp,end,[x,y+6*rig,z+side*32*rig],.075);
      }
    }
  }
}
