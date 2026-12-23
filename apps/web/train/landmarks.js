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

export function rod(part,key,tint,from,to,r1,r2=r1){
  const a=new T.Vector3(...from), b=new T.Vector3(...to);
  const mid=a.clone().lerp(b,.5), axis=b.clone().sub(a);
  const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0,1,0),axis.clone().normalize()),'YXZ');
  part(key,tint,mid.x,mid.y,mid.z,r1,axis.length(),r2,rot.y,rot.x,rot.z);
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
