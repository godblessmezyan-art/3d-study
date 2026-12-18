import * as T from 'three';

// Closed courses in coast-clean.webp coordinates (origin at upper left). The small
// ship uses the strait above the cathedral, within the portrait window crop.
const routes = [
  // center u/v, radii u/v, slope, period in seconds, phase, size, depression
  [.410,.281,.019,.012,0,       88,-1.89,.015,.28],
  [.630,.618,.038,.021,.019, -114,-1.93,.030,.45],
  [.819,.665,.104,.064,.023,  182,-1.68,.050,.56],
];

// +X is the bow. Paint the foam, water shadow, hull, deck and canvas in order
// so one instanced draw can composite all three ships without writing depth.
function brig() {
  const positions = [], colors = [], effects = [], indices = [];
  function point(x,y,z,color,effect=0) {
    positions.push(x,y,z);
    colors.push(color[0],color[1],color[2],color[3] ?? 1);
    effects.push(effect);
    return effects.length-1;
  }
  function join(a,b) {
    if (a) for (let i=1; i<b.length; i++) {
      indices.push(a[i-1],a[i],b[i], a[i-1],b[i],b[i-1]);
    }
    return b;
  }
  const shadow = [.018,.069,.116,.43];
  const timber = [.225,.135,.084], rail = [.87,.654,.358], ivory = [1,.957,.82];
  for (const side of [-1,1]) {
    let wake;
    for (let i=0; i<=20; i++) {
      const t=i/20, x=.48-2.18*t, z=side*(.48*t+.083*Math.sin(3*t));
      const strength=.8*(1-t)**1.6;
      const foam = a=>[.95,.987,1,a*strength];
      wake=join(wake,[
        point(x,0,z-side*(.04+.35*t),foam(0),1),
        point(x,0,z,foam(.68),1),
        point(x,0,z+side*.026,foam(1),1),
        point(x,0,z+side*.064,foam(0),1),
      ]);
    }
  }

  let shade, hull;
  for (const [x,r,h] of [
    [-.47,.091,.17],[-.35,.125,.134],[-.16,.14,.108],
    [.12,.133,.105],[.32,.102,.129],[.52,.004,.17],
  ]) {
    shade=join(shade,[
      point(x,0,-r,shadow,-1),
      point(x,0, r,shadow,-1),
    ]);
    hull=join(hull,[
      point(x,0,-r*.72,timber), point(x,h-.022,-r,timber), point(x,h,-r,rail),
      point(x,h,0,[.48,.283,.147]), point(x,h,r,rail),
      point(x,h-.022,r,timber), point(x,0,r*.72,[.08,.05,.03]),
    ]);
  }
  function spar(x,bottom,top) {
    join([point(x-.016,bottom,0,timber),point(x+.016,bottom,0,rail)],
      [point(x-.008,top,0,timber),point(x+.008,top,0,rail)]);
    join([point(x,bottom,-.014,timber),point(x,bottom,.014,timber)],
      [point(x,top,-.007,timber),point(x,top,.007,timber)]);
  }
  function sail(x,y,w,h) {
    let strip;
    for (let i=0; i<=5; i++) {
      const t=i/5, row=[];
      for (let j=0; j<=6; j++) {
        const s=j/3-1, width=w*(1-.21*t);
        const belly=Math.sin(t*Math.PI)*(1-.48*s*s);
        const glow=.99-.19*(1-t)**3-.09*s*s;
        row.push(point(x+.114*belly+s*width*.75, y+h*t+.033*(1-s*s)*(1-t), width*s,
          [glow+.048,glow,glow-.126,.97],2*belly));
      }
      strip=join(strip,row);
    }
  }
  for (const [x,k] of [[-.153,1],[.21,.81]]) {
    spar(x,.085,.17+.835*k);
    sail(x,.184,.222*k,.383*k);
    sail(x,.197+.40*k,.164*k,.28*k);
    indices.push(point(x,.17+.81*k,0,[.69,.24,.09]),
      point(x,.17+.76*k,0,rail),point(x-.186,.17+.786*k,.02,[.76,.15,.05]));
  }
  indices.push(point(.23,.68,.012,ivory),point(.33,.226,.015,[.78,.676,.512]),
    point(.568,.224,.04,ivory));
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('pigment',new T.Float32BufferAttribute(colors,4));
  g.setAttribute('effect',new T.Float32BufferAttribute(effects,1));
  return g;
}

export function createSailing() {
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-.5,.5,.5,-.5,.1,3);
  const model = new T.Object3D();
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, depthTest:false, side:T.DoubleSide, forceSinglePass:true,
    uniforms:{time:{value:0}},
    vertexShader:`
      uniform float time;
      attribute vec4 pigment;
      attribute float effect;
      varying vec4 colorInk;
      void main() {
        float ship = float(gl_InstanceID);
        float wind = time*1.72 + ship*2.5;
        vec3 p = position;
        colorInk = pigment;
        if (effect == 1.) {
          float foam = sin(wind*2.8 + p.x*15. + p.z*9.);
          p.z += .014*foam;
          colorInk.a *= .78+.21*foam;
        } else if (effect > 0.) {
          p.x += .014*effect*sin(wind + p.y*4.);
        }
        vec4 world = instanceMatrix*vec4(p,1.);
        if (effect < 0.) {
          world.xy += vec2(.19,-.065)*length(instanceMatrix[0].xyz);
        } else {
          colorInk.rgb = mix(colorInk.rgb,vec3(.68,.756,.80),.276-.103*ship);
        }
        gl_Position = projectionMatrix*modelViewMatrix*world;
      }`,
    fragmentShader:`
      varying vec4 colorInk;
      void main() { gl_FragColor = colorInk; }`,
  });
  const fleet = new T.InstancedMesh(brig(),material,routes.length);
  fleet.frustumCulled = false;
  scene.add(fleet);

  function update(time,view,aspect) {
    camera.left=-aspect*.5;
    camera.right=aspect*.5;
    camera.updateProjectionMatrix();
    material.uniforms.time.value=time;
    routes.forEach(([cx,cy,rx,ry,slope,period,phase,size,pitch],i)=>{
      const angle = phase + time*(2*Math.PI/period);
      const a = Math.cos(angle), b = Math.sin(angle);
      const sx = aspect/view.z, sy = 1/view.w;
      model.position.set((cx+rx*a-view.x)*sx,(view.y-cy-ry*b-slope*a)*sy,-1);
      // Align the keel with the projected course, compensating for the
      // foreshortening of the water plane viewed from above.
      const dx=-rx*b*sx/period, dy=(ry*a-slope*b)*sy/period;
      const yaw=Math.atan2(dy/Math.sin(pitch),dx);
      model.rotation.set(pitch,-yaw,.039*Math.sin(1.78*time+i));
      model.scale.setScalar(size*sy*(1+.095*b));
      model.updateMatrix();
      fleet.setMatrixAt(i,model.matrix);
    });
    fleet.instanceMatrix.needsUpdate=true;
  }
  return {scene,camera,update};
}
