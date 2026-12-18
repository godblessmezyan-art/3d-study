import * as T from 'three';

const tau = 2 * Math.PI;
const { sin, cos } = Math;

// One indexed surface per wyvern. Local +X points towards the nose, +Z towards
// the camera. Draw the far wing, body and near wing in that order so the thin
// membranes can transmit light without touching the carriage's depth buffer.
function wyvern() {
  const positions = [], shading = [], triangles = [];
  function vertex(x, y, z, light, wing = 0) {
    positions.push(x, y, z);
    shading.push(light, wing);
    return shading.length / 2 - 1;
  }
  function strip(previous, row) {
    if (previous) {
      for (let i = 1; i < row.length; ++i) {
        triangles.push(previous[i-1], row[i-1], row[i], previous[i-1], row[i], previous[i]);
      }
    }
    return row;
  }
  function wing(side) {
    // Span, leading edge, trailing edge, camber. The trailing scallops meet
    // the extended fingers, with a raised wrist at the fifth station.
    const profile = [
      [.032, .16, -.27, .028], [.18, .12, -.28, .036], [.31, .055, -.35, .024],
      [.46, .18, -.29, .065], [.59, .28, -.39, .096], [.72, .21, -.29, .085],
      [.84, .14, -.33, .065], [.94, .04, -.23, .032], [1.04, -.07, -.21, -.005],
      [1.18, -.27, -.27, -.091],
    ];
    let last;
    profile.forEach(([span, front, back, y], i) => {
      const z = span * side;
      const width = front - back;
      const light = side < 0 ? .77 : .49;
      last = strip(last, [
        vertex(front, y, z, .77, 1),
        vertex(front - width * .095, y - .014, z, .05, 1),
        vertex(front - width * .16, y, z, .26, 1),
        vertex(front - width * .5, y + width * .09, z, light, 1),
        vertex(back, y - .045, z, i % 2 ? light : .14, 1),
      ]);
    });
  }
  wing(-1);
  // A tapered, serpentine tail, deep ribcage and arched neck. Only the
  // camera-facing half of the loft is needed at these shallow bank angles.
  let last;
  for (const [x,y,r] of [
    [-1.27,.02,.001], [-1.14,-.04,.013], [-1,-.072,.017], [-.84,-.067,.021],
    [-.67,-.025,.026], [-.48,-.001,.041], [-.32,0,.062], [-.17,.005,.081],
    [.04,.004,.101], [.17,.012,.075], [.27,.049,.047], [.39,.099,.036],
    [.46,.109,.045], [.504,.103,.044], [.576,.078,.02], [.6,.083,.002],
  ]) {
    last = strip(last, [
      vertex(x,y+r,0,.67), vertex(x,y+r*.55,r*.7,.15),
      vertex(x,y-r*.19,r*.88,.03), vertex(x,y-r,0,.12),
    ]);
  }
  for (const [x,y,dx,dy,w] of [
    [.49,.13,-.115,.074,.048], [.455,.127,-.113,.034,.042],
    [.01,.066,-.072,.077,.077], [-.093,.06,-.057,.071,.065],
    [-.19,.054,-.06,.065,.067], [-.29,.034,-.064,.06,.053],
    [-.2,-.022,-.09,-.114,.075], [-.29,-.106,-.118,.007,.044],
  ]) {
    triangles.push(vertex(x,y,.03,.08),vertex(x+dx,y+dy,.03,.2),vertex(x-w,y,.03,.09));
  }
  wing(1);
  const mesh = new T.BufferGeometry();
  mesh.setIndex(triangles);
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('shade', new T.Float32BufferAttribute(shading,2));
  return mesh;
}

function skin() {
  return new T.ShaderMaterial({
    transparent:true, depthTest:false, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
    uniforms:{ flight:{value:new T.Vector4()}, night:{value:0} },
    vertexShader:`
      attribute vec2 shade;
      uniform vec4 flight; // shoulder, wrist, tail phase, atmospheric visibility
      uniform float night;
      varying vec4 ink;
      void main() {
        vec3 p = position;
        float light = shade.x;
        if (shade.y > .5) {
          float arm = min(abs(p.z), .59);
          float hand = abs(p.z) - arm;
          p.y += arm * sin(flight.x) + hand * sin(flight.y);
          p.z = sign(p.z) * (arm * cos(flight.x) + hand * cos(flight.y));
          light *= .84 + .23 * sin(flight.x);
        } else if (p.x < -.29) {
          float flex = smoothstep(.29,1.27,-p.x);
          p.z += .16 * flex * sin(flight.z + 4.7*p.x);
          p.y += .08 * flex * cos(flight.z + 3.2*p.x);
        }
        vec3 bronze = mix(vec3(.14,.16,.195),vec3(.86,.59,.346),light);
        vec3 silver = mix(vec3(.042,.073,.112),vec3(.394,.496,.594),light);
        ink = vec4(mix(bronze,silver,night), flight.w * (1. - .25*light));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main() { gl_FragColor = ink; }`,
  });
}

export function createSkyLife() {
  const scene = new T.Scene();
  // At this field of view the frustum height at depth d is d.
  const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(.5)), 1, .1, 30);
  const shape = wyvern();
  const flock = [
    { lag:3.7, offset:.047, depth:10.4, seed:3.6 },
    { lag:2.1, offset:-.035, depth:8.5, seed:1.9 },
    { lag:0, offset:0, depth:6.15, seed:.4 },
  ].map(route => {
    const dragon = new T.Mesh(shape,skin());
    scene.add(dragon);
    return { ...route, dragon };
  });

  function update(time, worldId, view, aspect, budget) {
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const night = worldId === 'frost';
    const coast = worldId === 'coast';
    const direction = coast ? -1 : 1;
    const altitude = night ? .208 : coast ? .176 : .242;
    const period = night ? 67 : coast ? 49 : 56;
    const start = night ? .56 : coast ? .61 : .36;
    const size = Math.min(.266/view.w, .345*aspect);
    for (const { lag, offset, depth, seed, dragon } of flock) {
      dragon.visible = !budget || lag === 0;
      if (!dragon.visible) continue;
      // The wrap occurs outside the image, independently of the viewer's pan.
      const u = ((time-lag)/period + start) % 1;
      const arc = tau*u;
      const distance = depth * (1 + .152*cos(arc));
      const x = .5 + direction * (u-.5) * 1.45 * depth / distance;
      const y = altitude + offset + .043*sin(arc + .3) + .008*sin(.47*time+seed);
      const phase = time * (4.29 + .125*seed) + 3.7*seed;
      // Short bursts of powered flight give way to long, banked glides.
      const beat = T.MathUtils.smoothstep(sin(.515*time+seed),-.13,.7);
      const shoulder = .18 + .055*sin(.9*time+seed) + .58*beat*sin(phase);
      const wrist = -.094 + .073*sin(1.2*time+seed) + .8*beat*sin(phase-.79);
      const roll = .39 + .24*sin(arc*2+seed*.19) + .046*sin(.65*time+seed);
      const yaw = direction * (-.67 + .26*cos(arc));
      const pitch = direction * (.04 - .083*cos(arc) + .035*beat*sin(phase-.5));
      dragon.position.set((x-view.x)*aspect*distance/view.z,
        (view.y-y)*distance/view.w - size*.036*beat*sin(phase), -distance);
      dragon.scale.set(direction*size,size,size);
      dragon.rotation.set(roll,yaw,pitch,'ZYX');
      const uniforms = dragon.material.uniforms;
      uniforms.night.value = +night;
      uniforms.flight.value.set(shoulder,wrist,time*1.85+seed,1.09-distance*.048);
    }
  }
  return {scene,camera,update};
}
