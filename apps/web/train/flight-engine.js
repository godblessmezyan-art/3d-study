import * as T from 'three';

const gold=0xffcf78, brass=0xc78940, copper=0xcf6a37, patina=0x24988b;
const iron=0x142737, cyan=0xa4ffff, pi=Math.PI;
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

// Keep the chimney and the two buffer nozzles aligned with their particle emitters.
const stackZ=-8.24, outlet=new T.Vector3(1.09,.575,10.43);
const sides=[-1,1], white=0xffffff, black=0x101b22, oxblood=0x90382a;
const bogies=[-7,7], axleOffset=.91, wheelRadius=.49, wheelY=.51;
const boilerY=1.365, beamZ=-11.68;

// Expanding exhaust in coach-local space. The effect is a single particle
// draw. A continuous phase keeps the steam coherent as the vessel accelerates.
function exhaust(parent) {
  const g=new T.BufferGeometry();
  const pos=new Float32Array(420*3);
  let seed=72815;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<pos.length;i++) pos[i]=random();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  const u={outlet:{value:outlet},stackZ:{value:stackZ},time:{value:0},load:{value:0},phase:{value:0},lift:{value:0},night:{value:0}};
  const m=new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
    uniform vec3 outlet;
    uniform float time,load,phase,lift,night,stackZ;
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
        p=vec3(cos(yaw)*w*width,5.42+age*(3.85-1.65*load)+position.z*.27,
         stackZ+sin(yaw)*w*width+age*(2.2+load*14.5));
        p.x+=.4*age*sin(2.*age+time);
        span=.51+age*1.96;
        mist=vec4(mix(vec3(.99,.937,.862),vec3(.45,.55,.66),night),(.08+.06*load)*(1.-age)*smoothstep(0.,.13,age));
      }else{
        float side=position.z>.255?1.:-1.;
        float width=.145+age*(.09+.13*load);
        p=vec3(side*outlet.x+cos(yaw)*width*w,outlet.y+sin(yaw)*width*w,outlet.z+age*(1.54+load*6.4));
        span=.32-.23*age;
        mist=vec4(mix(vec3(.11,.69,1.),vec3(.83,1.,.97),1.-w),lift*(.29+.36*load)*(1.-age)*(1.-age));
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

function roof(b) {
  // A shallow lantern roof with recessed louvres, above the existing ceiling.
  b.box('metal',brass,0,4.231,1.55,2.36,.09,15.36,.044);
  b.box('paint',iron,0,4.343,1.55,2.22,.21,15.21,.1);
  b.box('livery',white,0,4.46,1.55,2.35,.20,15.38,.1);
  for(const s of sides) {
    b.box('metal',gold,s*1.165,4.427,1.55,.033,.035,15.12);
    for(let i=0;i<20;i++) {
      b.box('metal',brass,s*1.108,4.337,-5.67+.76*i,.034,.133,.045);
    }
    for(const z of [-9.14,-6.36,-2.55,1.89,4.05,6.5,9.4]) {
      pipe(b,[[1.82*s,3.89,z],[1.79*s,4.084,z],[1.65*s,4.219,z],[1.48*s,4.244,z],[0,4.244,z]],.021,brass,'metal',12);
    }
    for(const z of [-3.16,1.55,6.26]) {
      b.box('metal',brass,s*.78,4.564,z,.038,.023,4.51);
    }
    pipe(b,[[.16*s,4.53,-6.58],[.33*s,4.57,-6.92],[.36*s,4.58,-7.67],[.2*s,4.69,stackZ]],.042,brass);
  }
  // Flared funnel and a copper steam dome. The pilot's sightline stays clear.
  const stack=profile([[0,.49],[.105,.49],[.21,.34],[.76,.256],[.92,.423],[1.16,.433],[1.22,.36],[1.22,.29],[.42,.185]]);
  b.add('metal',iron,stack,0,4.23,stackZ,-pi/2);
  for(const [h,r] of [[.10,.49],[.23,.34],[.72,.28],[.94,.436],[1.16,.44]]) {
    b.add('metal',gold,new T.TorusGeometry(r,.033,6,32),0,4.23+h,stackZ,pi/2);
  }
  b.cylinder('metal',black,0,4.62,stackZ,.199,.03);
  b.orb('metal',copper,0,4.32,-6.63,.396,.468,.396);
  for(const [y,r] of [[4.3,.46],[4.42,.42],[4.75,.158]]) b.cylinder('metal',gold,0,y,-6.63,r,.09,0,0,r,24);
  for(const z of [-3.16,1.55,6.26]) {
    b.cylinder('metal',iron,0,4.6,z,.366,.119,0,0,.31,24);
    b.cylinder('metal',brass,0,4.67,z,.39,.052,0,0,.39,24);
    b.orb('livery',white,0,4.695,z,.372,.107,.372);
  }
}

// Raised eight-point compass on the smokebox door.
function compass(b) {
  const star=new T.Shape();
  for(let i=0;i<16;i++) {
    const a=i*pi/8, r=i%2?.117:i%4?.235:.353;
    const x=r*Math.cos(a),y=r*Math.sin(a);
    if(i)star.lineTo(x,y);else star.moveTo(x,y);
  }
  star.closePath();
  b.add('metal',gold,new T.ExtrudeGeometry(star,{depth:.025,bevelThickness:.009,bevelSize:.009,bevelSegments:1}),0,boilerY,-12.034);
  ring(b,0,boilerY,-12.045,.096,.016,brass);
  b.orb('aether',cyan,0,boilerY,-12.051,.08,.08,.038);
}

function locomotive(b) {
  // A short round smokebox between two narrow running boards.
  b.box('metal',iron,0,.816,-10.65,3.52,.325,2.38,.092);
  b.box('paint',oxblood,0,.737,beamZ,3.58,.285,.35,.068);
  b.box('metal',gold,0,.925,-10.83,3.59,.058,2.10,.024);
  b.cylinder('livery',white,0,boilerY,-10.95,.748,1.99,pi/2,0,.748,40);
  for(const z of [-10.37,-10.92,-11.48,-11.79])ring(b,0,boilerY,z,.746,.036,brass);
  b.cylinder('metal',iron,0,boilerY,-11.898,.694,.191,pi/2,0,.694,40);
  ring(b,0,boilerY,-11.964,.674,.052,gold,'metal',40);
  ring(b,0,boilerY,-11.993,.516,.025,brass);
  b.cylinder('livery',white,0,boilerY,-11.998,.477,.019,pi/2,0,.477,40);
  ring(b,0,boilerY,-12.014,.414,.011,gold);
  compass(b);
  for(let j=0;j<16;j++) {
    const a=(j+.5)*pi/8;
    b.cylinder('metal',gold,.594*Math.cos(a),boilerY+.594*Math.sin(a),-12.007,.032,.044,pi/2);
  }
  for(const s of sides) {
    // Enamel side tanks, vented panels and hooded brass headlights.
    b.box('livery',white,s*1.12,1.25,-10.81,1.174,.656,1.485,.126);
    for(const y of [1.034,1.48]) b.box('metal',brass,s*1.701,y,-10.81,.029,.045,1.358);
    for(let j=0;j<7;j++)b.box('metal',iron,s*1.706,1.255,-11.252+j*.15,.028,.269,.065,0,-.19);
    b.cylinder('metal',brass,s*1.212,1.327,-11.566,.254,.348,pi/2,0,.273,24);
    ring(b,s*1.212,1.327,-11.762,.24,.042,gold,'metal',24);
    b.orb('bulb',0xffedbb,s*1.212,1.327,-11.767,.21,.21,.11);
    pipe(b,[[s*.65,1.53,-11.66],[s*.88,1.711,-11.43],[s*.89,1.713,-10.45],[s*1.05,1.86,-10.218]],.035,gold);
    b.cylinder('metal',iron,s*1.301,.747,-11.923,.122,.198,pi/2);
    b.cylinder('metal',brass,s*1.301,.747,-12.034,.183,.075,pi/2,0,.183,20);
    b.orb('metal',brass,s*1.59,.21,-11.92,.067);
  }
  // Sloping pilot bars meet a shallow V at the foot of the locomotive.
  for(let i=-8;i<=8;i++) {
    const x=i*.191, run=.4-.24*Math.abs(i)/8;
    b.cylinder('metal',iron,x,.434,-11.77-run/2,.042,Math.hypot(.449,run),Math.atan2(run,.449));
  }
  pipe(b,[[-1.59,.21,-11.92],[0,.21,-12.17],[1.59,.21,-11.92]],.066,brass,'metal',12);
}

function wheel(b,s,z) {
  const x=s*1.76;
  // Recessed wheel face, a steel tyre and ten spokes behind the crank.
  b.cylinder('metal',black,1.604*s,wheelY,z,wheelRadius,.274,0,pi/2,wheelRadius,24);
  b.cylinder('metal',iron,1.737*s,wheelY,z,.403,.025,0,pi/2,.403,24);
  for(const [r,tint] of [[.458,brass],[.375,gold]]) {
    b.add('metal',tint,new T.TorusGeometry(r,.024,5,24),x,wheelY,z,0,pi/2);
  }
  for(let i=0;i<5;i++)b.box('metal',brass,x,wheelY,z,.054,.773,.045,0,i*pi/5);
  b.cylinder('metal',gold,1.8*s,wheelY,z,.149,.086,0,pi/2,.149,16);
  b.cylinder('paint',oxblood,1.85*s,wheelY,z,.105,.036,0,pi/2,.105,16);
}

function chassis(b,shoe) {
  for(const s of sides) {
    // The lower pinstripes stop at the sliding door on the boarding side.
    const runs=s<0?[[-9.87,9.87]]:[[-9.87,2.26],[3.74,9.87]];
    for(const [a,d] of runs) {
      const z=(a+d)/2;
      b.box('metal',iron,s*1.697,.975,z,.22,.177,d-a);
      b.box('metal',brass,s*1.804,1.044,z,.045,.049,d-a);
    }
    for(const z of bogies) {
      b.box('metal',iron,1.11*s,.673,z,.86,.4,3.41,.065);
      b.box('metal',iron,1.635*s,.715,z,.24,.267,1.11,.055);
      b.box('metal',brass,1.769*s,.793,z,.065,.079,1.17);
      for(const h of [.59,.65,.71])b.box('metal',brass,1.761*s,h,z,.028,.024,.55+(h-.59)*2);
      for(const sign of sides) {
        wheel(b,s,z+sign*axleOffset);
        b.cylinder('metal',gold,s*1.871,.404,z+sign*axleOffset,.068,.08,0,pi/2);
      }
      b.box('metal',brass,1.87*s,.404,z,.042,.084,axleOffset*2,.028);
      b.box('metal',iron,1.899*s,.404,z,.017,.029,1.45);
      // Retractable landing pads sit inside the wheels, centred on the axles.
      shoe.box('metal',iron,1.14*s,.091,z,.611,.182,2.91,.085);
      shoe.box('metal',brass,1.14*s,.205,z,.453,.078,2.56,.036);
      for(const t of sides)shoe.cylinder('metal',copper,1.14*s,.41,z+t*axleOffset,.12,.407,0,0,.158);
      // Brass lines and a diamond over each bogie.
      for(const dir of sides) {
        b.box('metal',gold,s*1.816,1.508,z+dir*1.32,.022,.034,1.99);
        b.box('metal',brass,s*1.816,1.428,z+dir*.911,.022,.024,1.184);
      }
      b.box('metal',gold,s*1.825,1.507,z,.025,.266,.266,0,pi/4);
      b.box('livery',white,s*1.843,1.507,z,.021,.195,.195,0,pi/4);
      b.box('metal',gold,s*1.858,1.507,z,.016,.098,.098,0,pi/4);
    }
    for(const z of [-3,0,3]) {
      b.box('metal',iron,s*1.355,.6,z,.453,.52,2.85,.074);
      for(const dz of [-1.22,1.22])b.box('metal',brass,s*1.582,.599,z+dz,.029,.409,.053);
      b.cylinder('aether',cyan,s*1.591,.55,z,.016,2.38,pi/2);
    }
  }
}

function tail(b) {
  // The buffers double as flush thrust outlets underneath the rear lights.
  const {x,y,z}=outlet;
  b.box('metal',iron,0,.651,9.829,3.26,.455,.751,.08);
  b.box('metal',brass,0,.961,10.253,3.374,.042,.035);
  b.box('metal',black,0,.567,10.20,.513,.341,.425,.065);
  ring(b,0,.487,10.415,.146,.043,brass,'metal',16);
  for(const s of sides) {
    b.add('metal',iron,profile([[-.73,.305],[-.36,.357],[-.23,.292],[-.064,.335],[0,.33],[0,.247],[-.12,.204],[-.12,0]],24),s*x,y,z);
    ring(b,s*x,y,z-.252,.296,.035,brass,'metal',24);
    ring(b,s*x,y,z-.018,.314,.037,gold,'metal',24);
    ring(b,s*x,y,z-.02,.225,.024,cyan,'aether',24);
    b.orb('aether',cyan,s*x,y,z-.092,.165,.165,.077);
  }
}

// Preserve the same silhouette when the detailed shell is culled at 70 m.
export function distantEngine(b) {
  b.box('livery',white,0,4.385,1.55,2.34,.345,15.38);
  b.cylinder('paint',iron,0,4.83,stackZ,.321,1.22,0,0,.379);
  b.cylinder('paint',gold,0,5.311,stackZ,.459,.104);
  b.box('paint',iron,0,.805,-10.65,3.53,.31,2.38);
  b.box('livery',white,0,1.233,-10.81,3.402,.648,1.485);
  b.cylinder('livery',white,0,boilerY,-10.95,.748,1.99,pi/2,0,.748,16);
  b.cylinder('paint',brass,0,boilerY,-11.91,.715,.185,pi/2,0,.715,16);
  b.cylinder('paint',iron,0,boilerY,-12.023,.595,.05,pi/2,0,.595,16);
  b.box('paint',oxblood,0,.737,beamZ,3.58,.285,.35);
  b.box('paint',iron,0,.463,-11.86,3.15,.528,.21,0,.42);
  b.box('paint',oxblood,0,.95,10.044,3.57,.246,.412);
  for(const s of sides) {
    b.cylinder('bulb',gold,s*1.212,1.327,-11.628,.228,.439,pi/2);
    b.cylinder('paint',iron,s*outlet.x,outlet.y,10,.335,.865,pi/2);
    b.cylinder('paint',cyan,s*outlet.x,outlet.y,outlet.z,.207,.03,pi/2);
    for(const z of bogies) {
      b.cylinder('paint',black,0,wheelY,z+s*axleOffset,wheelRadius,3.52,0,pi/2);
      b.box('paint',brass,s*1.78,.448,z,.05,.099,1.94);
      for(const t of sides)b.cylinder('paint',brass,s*1.78,wheelY,z+t*axleOffset,.139,.065,0,pi/2);
    }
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
  const skids=new T.Group();
  parent.add(skids);
  const shoe=batch(skids,materials);
  roof(still);
  locomotive(still);
  chassis(still,shoe);
  tail(still);
  observatory(still);
  shoe.finish();
  const plumes=exhaust(parent);
  let extension=0;
  return (time,dt,speed,airborne,dist,night)=>{
    const power=Math.min(1,Math.abs(speed)/80);
    extension=T.MathUtils.damp(extension,airborne?1:0,6,dt);
    plumes(time,dt,power,extension,night,dist);
    skids.position.y=extension*.52;
    skids.visible=extension<.99 && dist<70;
    materials.aether.emissiveIntensity=.41+extension*(1.24+power*1.3+.18*Math.sin(time*3.7));
  };
}
