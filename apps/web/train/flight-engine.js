import * as T from 'three';

const gold=0xffcf78, brass=0xc78940, copper=0xcf6a37, patina=0x24988b, jade=0x145557;
const iron=0x142737, shade=0x172c32, cyan=0xa4ffff, pi=Math.PI;
const V=p=>new T.Vector3(...p);
function profile(points,n=32) {
  return new T.LatheGeometry(points.map(([z,r])=>new T.Vector2(r,z)),n).rotateX(pi/2);
}
function pipe(b,points,r,tint,kind='metal',steps=16) {
  b.add(kind,tint,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(V)),steps,r,6,false),0,0,0);
}
function ring(b,x,y,z,r,w,tint,kind='metal',segments=32) {
  b.add(kind,tint,new T.TorusGeometry(r,w,6,segments),x,y,z);
}

// Curved, twisted lift surfaces built from successive airfoil sections.
function feather(b,side,spine,width,thickness,finish) {
  const curve=new T.CatmullRomCurve3(spine.map(([x,y,z])=>V([side*x,y,z])));
  const rows=18, cols=12;
  const pos=[],uv=[],indices=[],trim=[],light=[];
  for(let j=0;j<=rows;j++) {
    const t=j/rows,p=curve.getPointAt(t);
    const shape=.02+Math.pow(Math.sin(pi*t),.7)*(1.47-t);
    for(let i=0;i<=cols;i++) {
      const a=i*2*pi/cols;
      const u=width*shape*Math.cos(a);
      const q=[p.x,p.y+thickness*shape*Math.sin(a)+u*(t-.32)*.34,p.z+u];
      if(i===6)trim.push(q);
      if(i===2)light.push(q);
      pos.push(...q);
      uv.push(t,i/cols);
      if(i===cols||j===rows) continue;
      const k=j*(cols+1)+i,l=k+cols+1;
      if(side>0) indices.push(k,l,k+1,l,l+1,k+1);
      else indices.push(k,k+1,l,l,k+1,l+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  b.add('paint',finish,g,0,0,0);
  pipe(b,trim,.035,gold);
  pipe(b,light,.016,cyan,'aether');
}

// Expanding exhaust in coach-local space. The effect is a single particle
// draw. A continuous phase keeps the steam coherent as the vessel accelerates.
function exhaust(parent) {
  const g=new T.BufferGeometry();
  const pos=new Float32Array(420*3);
  let seed=72815;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<pos.length;i++) pos[i]=random();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  const u={time:{value:0},load:{value:0},phase:{value:0},lift:{value:0},night:{value:0}};
  const m=new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
    uniform float time,load,phase,lift,night;
    varying vec4 mist;
    void main(){
      bool vapor=position.z>.51;
      float age=fract(position.x+(vapor?time*.51:phase));
      float yaw=position.y*6.283185+2.*age;
      float w=sqrt(fract(position.z*17.));
      vec3 p;
      float span;
      if(vapor) {
        float width=.11+age*(1.1+.21*load);
        p=vec3(cos(yaw)*w*width,5.54+age*(3.85-1.65*load)+position.z*.27,
         -6.4+sin(yaw)*w*width+age*(2.2+load*14.5));
        p.x+=.4*age*sin(2.*age+time);
        span=.51+age*1.96;
        mist=vec4(mix(vec3(.99,.937,.862),vec3(.45,.55,.66),night),(.08+.06*load)*(1.-age)*smoothstep(0.,.13,age));
      }else{
        float side=position.z>.255?1.:-1.;
        float width=.36+.42*age*load;
        p=vec3(side*3.91+cos(yaw)*width*w,1.47+sin(yaw)*width*w,9.91+age*(2.8+load*8.));
        span=.54-.4*age;
        mist=vec4(mix(vec3(.11,.69,1.),vec3(.83,1.,.97),1.-w),lift*.64*(1.-age)*(1.-age));
      }
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(span*660./max(.1,-mv.z),1.,123.);
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`
      varying vec4 mist;
      void main(){
        float falloff=max(0.,1.-4.*dot(gl_PointCoord-.5,gl_PointCoord-.5));
        gl_FragColor=vec4(mist.rgb,falloff*falloff*mist.a);
      }
    `
  });
  const plume=new T.Points(g,m);
  plume.frustumCulled=false;
  plume.renderOrder=4;
  parent.add(plume);
  return (time,dt,power,extension,night,dist)=>{
    plume.visible=dist<115;
    u.time.value=time;
    u.load.value=power;
    u.phase.value=(u.phase.value+dt*(.75+power*1.8))%1;
    u.lift.value=extension;
    u.night.value=night;
  };
}

function hull(b) {
  // Flared chimney, brass cap, steam dome and pressure lines.
  const stack=profile([[0,.43],[.087,.46],[.19,.32],[.74,.238],[.93,.417],[1.16,.39],[1.22,.33],[1.21,.25],[.46,.19]],36);
  b.add('metal',iron,stack,0,4.30,-6.4,-pi/2);
  for (const [h,r] of [[.082,.44],[.25,.306],[.68,.265],[.96,.421],[1.17,.4]]) {
    b.add('metal',gold,new T.TorusGeometry(r,.038,6,36),0,4.30+h,-6.4,pi/2);
  }
  b.cylinder('metal',shade,0,4.67,-6.4,.197,.03);
  b.orb('metal',copper,0,4.33,-4.3,.408,.47,.408);
  for (const [h,r] of [[4.36,.45],[4.44,.43],[4.77,.153]]) b.cylinder('metal',gold,0,h,-4.3,r,.094,0,0,r,32);
  for(const s of [-1,1]) {
    pipe(b,[[.13*s,4.63,-4.4],[.32*s,4.66,-4.67],[.37*s,4.64,-5.27],[.20*s,4.79,-6.31]],.054,brass);
    for(const z of [-8.1,-4.71,3.52,8.1]) {
      b.cylinder('metal',brass,s*1.12,4.49,z,.07,.54,0,0,.042);
      b.orb('metal',gold,s*1.12,4.78,z,.071);
    }
    b.cylinder('metal',gold,s*1.12,4.67,0,.032,16.21,pi/2);
  }
  // Enamel prow, recessed boiler bands and five gilded longitudinal ribs.
  b.add('paint',jade,profile([[-13.78,.013],[-13.54,.235],[-13.05,.45],[-12.36,.65],[-11.14,.787],[-10.21,.82],[-9.92,.81]],48).scale(2.11,1,1),0,1.21,0);
  for(const [z,r] of [[-13.49,.253],[-12.36,.654],[-11.19,.79],[-10.43,.82]]) {
    b.add('metal',brass,new T.TorusGeometry(r,.034,6,48).scale(2.11,1,1),0,1.21,z);
  }
  for(const s of [-1,1]) {
    for(const dy of [-.45,.04,.45]) {
      const scale=Math.sqrt(1-dy*dy);
      pipe(b,[[.02*s,1.21,-13.78],[.945*s*scale,1.21+.45*dy,-13.05],[1.38*s*scale,1.21+.65*dy,-12.36],
        [1.67*s*scale,1.21+.79*dy,-11.15],[1.85*s*scale,1.21+.85*dy,-9.94]],dy===.04?.047:.027,dy===.04?cyan:gold,dy===.04?'aether':'metal');
    }
    b.orb('metal',brass,s*.85,1.78,-11.37,.321,.275,.55);
    b.orb('bulb',gold,s*.85,1.79,-11.69,.255,.211,.285);
    for (const z of [-7.1,6.92]) {
      b.box('metal',shade,1.13*s,.48,z,.48,.36,2.48,.11);
      b.box('metal',brass,1.13*s,.32,z,.52,.071,2.18,.034);
    }
    // Vaulted bands follow the original roof and leave both panoramic bays free.
    for (const x of [.51,1.48]) {
      const path=[[-9.89,4.09],[-9.11,4.335],[-7.05,4.43],[-2.8,4.43],[1,4.36],[6.5,4.43],[9.39,4.31],[9.95,4.12]];
      pipe(b,path.map(([z,y])=>[s*x,y,z]),.063,copper,'metal',28);
    }
    for (const [a,d] of [[-9.78,2.22],[3.8,9.66]]) {
      const z=(a+d)/2;
      b.cylinder('metal',copper,1.82*s,.906,z,.092,d-a,pi/2);
      b.cylinder('aether',cyan,1.848*s,1.079,z,.023,d-a,pi/2);
      for(let k=a+.15;k<d;k+=.83) b.cylinder('metal',gold,s*1.82,.906,k,.112,.072,pi/2);
    }
    for (const z of [-8.9,-6.05,-2.55,1.89,4.05,6.5,9.47]) {
      pipe(b,[[1.825*s,3.76,z],[1.75*s,4.172,z],[1.35*s,4.27,z],[0,4.273,z]],.036,gold);
    }
    // Swept rear stabilisers with enamel inlay.
    for(let i=0;i<3;i++) {
      feather(b,s,[[1.27,1.20,5.22+i*.79],[2.9,1.2,6.12+i*.85],[5.22-.75*i,1.6,7.9+i*.99],[7.34-1.05*i,2.23+.44*i,10.13+i*1.14]],1.16-.15*i,.16,i===1?patina:jade);
    }
    feather(b,s,[[1.61,1.08,-8.97],[2.65,1.19,-8.12],[3.86,1.36,-7.22],[5.18,1.64,-5.24]],1.04,.14,jade);
    feather(b,s,[[1.12,4.21,6.57],[1.82,4.41,7.82],[2.02,5.26,9.36],[2.41,6.1,11.86]],.88,.09,jade);
  }
}

function drive(b,hub,x,y,z) {
  b.add('paint',jade,profile([[-2.46,.01],[-2.28,.34],[-1.95,.582],[-1.4,.72],[-.83,.76],[.82,.74],[1.17,.679],[1.78,.58],[2.145,.708],[2.18,.675],[2.18,.54],[1.71,.46],[1.66,.01]]),x,y,z);
  for(const [dz,r,tint] of [[-2.26,.37,brass],[-1.93,.59,gold],[-1.43,.72,copper],[-.87,.78,gold],[.75,.76,gold],[1.16,.69,brass],[1.74,.593,copper],[2.18,.696,gold]]) {
    ring(b,x,y,z+dz,r,.045,tint);
  }
  b.orb('aether',cyan,x,y,z+1.86,.511,.511,.31);
  ring(b,x,y,z+2.19,.54,.047,cyan,'aether');
  for(let j=0;j<10;j++) {
    const a=pi*2*j/10;
    const path=[[-1.4,.72],[-.47,.784],[.41,.773],[1.12,.71],[1.78,.59]];
    pipe(b,path.map(([dz,r])=>[x+r*Math.cos(a),y+r*Math.sin(a),z+dz]),.034,j%2?gold:copper,'metal',7);
  }
  ring(b,x,y,z+.19,1.064,.079,brass);
  ring(b,x,y,z+.19,1.148,.021,cyan,'aether');
  ring(b,x,y,z+.19,.983,.022,gold);
  for (let i=0;i<12;i++) {
    const a=i*pi/6;
    hub.box('metal',gold,.899*Math.cos(a),.899*Math.sin(a),0,.263,.071,.184,0,0,0,a+.24);
    hub.box('aether',cyan,1.065*Math.cos(a),1.065*Math.sin(a),.087,.059,.344,.018,0,0,0,a);
  }
}

function observatory(b) {
  // Brass armillary, suspended star and equatorial dial in the observation salon.
  const x=-1.105,y=2.48,z=-3.09;
  b.cylinder('metal',brass,x,2.011,z,.179,.07,0,0,.11,22);
  b.cylinder('metal',gold,x,2.135,z,.028,.219);
  for (const [r,angle,tilt] of [[.294,.68,.12],[.31,1.13,.71],[.28,1.6,1.13],[.229,.32,1.05]]) {
    b.add('metal',gold,new T.TorusGeometry(r,.008,5,36),x,y,z,angle,tilt);
  }
  b.orb('aether',cyan,x,y,z,.091);
  b.cylinder('metal',brass,x,y,z,.006,.744,0,.34);
  b.orb('metal',gold,x-.122,y+.347,z,.031);
  for (let j=0;j<6;j++) b.orb('metal',j%2?gold:patina,x+.25*Math.cos(j),y+.105*Math.sin(j),z+.22*Math.sin(j),.021);
}

export function flightEngine(parent,materials,batch,still) {
  materials.aether=new T.MeshStandardMaterial({vertexColors:true,emissive:0x2eeeff,emissiveIntensity:1.45,roughness:.19});
  const lift=new T.Group(),skids=new T.Group(),rotors=[];
  parent.add(lift,skids);
  const b=batch(lift,materials), shoe=batch(skids,materials);
  hull(b);
  observatory(still);
  for(const s of [-1,1]) {
    const x=3.91*s,y=1.47,z=7.76;
    const rotor=new T.Group();
    lift.add(rotor);
    rotor.position.set(x,y,z+.19);
    const spinning=batch(rotor,materials);
    drive(b,spinning,x,y,z);
    spinning.finish();
    rotors.push(rotor);
    for(const dz of [-.5,-.15,.18]) {
      pipe(b,[[s*1.62,1.3,4.98+dz],[s*2.15,1.56,5.41+dz],[s*3.16,1.67,6.4+dz],[s*3.63,1.63,6.94+dz]],.088,dz<0?copper:brass);
    }
    for(const u of [-1,1]) {
      const sz=u*7;
      shoe.box('metal',iron,1.14*s,.091,sz,.651,.182,2.91,.085);
      shoe.box('metal',brass,1.14*s,.205,sz,.453,.078,2.56,.036);
      for(const t of [-.72,.72])shoe.cylinder('metal',copper,1.14*s,.41,sz+t,.12,.407,0,0,.158);
    }
  }
  b.finish();shoe.finish();
  const plumes=exhaust(lift);
  let extension=0;
  return (time,dt,speed,airborne,dist,night)=>{
    const power=Math.min(1,Math.abs(speed)/80);
    extension=T.MathUtils.damp(extension,airborne?1:0,6,dt);
    plumes(time,dt,power,extension,night,dist);
    skids.position.y=extension*.52;
    skids.visible=extension<.99;
    lift.visible=dist<580;
    for(const [i,rotor] of rotors.entries()) rotor.rotation.z+=(i?1:-1)*dt*(.55+power*5.3);
    materials.aether.emissiveIntensity=.41+extension*(1.24+power*1.3+.18*Math.sin(time*3.7));
  };
}
