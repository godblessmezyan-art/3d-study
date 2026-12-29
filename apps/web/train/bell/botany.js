import * as T from 'three';
import {randomAt} from '../atlas.js';
const {sin,cos,PI}=Math;

// Curved leaves and whorls of overlapping petals, built once per species.
// The stem axis is +Y. Each flower can open towards a different patch of sun.
export function sprig(kind,compact=false){
  const points=[],colors=[],faces=[];
  const paint=new T.Color();
  const vertex=(x,y,z,c)=>{
    points.push(x,y,z);
    colors.push(paint.r*c,paint.g*c,paint.b*c);
  };
  if(kind==='foliage'){
    for(let i=0;i<(compact?18:52);i++){
      const a=i*2.39996,tilt=randomAt(i,7)*2-1;
      const dx=cos(a),dz=sin(a);
      const r=.25+.48*randomAt(i,8),x=r*dx,z=r*dz,y=tilt*.56;
      const w=(.105+randomAt(i,15)*.096)*(compact?1.56:1);
      const n=points.length/3;
      paint.setHex([0x4f8037,0x83a342,0x568733,0x2a5b27,0x355d22][i%5]);
      vertex(x*.23,y*.65,z*.23,.5);
      vertex(x+w*dz,y,z-w*dx,1);
      vertex(x,y+.063,z,1.16);
      vertex(x-w*dz,y,z+w*dx,.85);
      vertex(x+.33*dx,y+tilt*.24-.1,z+.33*dz,1.05);
      faces.push(n,n+1,n+2,n,n+2,n+3,n+1,n+4,n+2,n+2,n+4,n+3);
    }
  }else{
    const rose=kind==='rose',count=compact?6:rose?17:9;
    for(let j=0;j<count;j++){
      const a=j*(rose?2.39996:PI*2/count);
      const r=rose?1-j*.037:1;
      const w=rose?.67:PI/count,n=points.length/3;
      paint.setHex(0xffffff);
      function polar(da,radius,h,value){
        vertex(cos(a+da)*r*radius,h,sin(a+da)*r*radius,value);
      }
      const up=rose?.28+j*.033:.17;
      polar(-w,.16,0,.41);polar(w,.16,0,.48);
      polar(-w,.81,up,.82);polar(w,.81,up,.94);
      polar(0,1,up-.05,1.2);polar(0,.67,up*.66,.86);
      faces.push(n,n+1,n+5,n,n+5,n+2,n+1,n+3,n+5,n+2,n+5,n+4,n+4,n+5,n+3);
    }
    if(!rose){
      paint.setHex(0xffc33f);
      const n=points.length/3;
      vertex(0,.26,0,1);
      for(let j=0;j<=8;j++){
        vertex(.32*cos(j*PI/4),.13,.32*sin(j*PI/4),1);
        if(j)faces.push(n,n+j,n+j+1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}

export function breeze(clock){
  const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  m.onBeforeCompile=sh=>{
    sh.uniforms.clock=clock;
    sh.vertexShader='uniform float clock;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wind=clock*1.4+instanceMatrix[3].x*.85+instanceMatrix[3].z*1.37;
      transformed.x+=.085*sin(wind)*length(position);
      transformed.y+=.064*sin(wind*1.4)*position.z;`);
  };
  return m;
}
