import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { clamp, lerp } = T.MathUtils;
const f = .5 / Math.tan(T.MathUtils.degToRad(21));
const front = new T.Vector3();
const eye = new T.Vector3();
const pitchAxis = new T.Vector3(1,0,0);
const probe = new T.Vector3();

export const deskDepth = 2.24, deskCenterZ = -.025;
// The covers extend from x=-1.44 to .50 and from z=-.69 to .69.
// Aim at the page surface. A phone reads the right leaf, a wider lens the spine.
const spineX = -.47, pageY = .08;
const deskPitch = 1.385;
const halfDepth = .75;
const skew = .5 / (f * Math.tan(deskPitch));
const deskDistance = 2 * f * halfDepth * Math.sin(deskPitch) * (1-skew*skew);
const deskZ = halfDepth * skew;

function readingFrame(aspect) {
  const x = spineX * T.MathUtils.smoothstep(aspect, .52, 1);
  // Intersect the upper corners of the reading frustum with the desk, a
  // little below the paper. Every higher object has a narrower footprint.
  const depth = (deskDistance + pageY/Math.sin(deskPitch)) / (1-skew);
  const halfWidth = depth * aspect / (2*f);
  return { x, left:x-halfWidth, right:x+halfWidth };
}

// The two lens calibrations keep the seated composition of the original plates.
// Reconstruct the aisle in reference-camera coordinates. The side walls, ceiling
// and floor meet at the back of the car. q is the distance along a camera ray.
function compartment(aspect) {
  const tall = aspect < 1;
  const cx = tall ? .372 : .452, cy = tall ? .791 : .831;
  const pitch = tall ? .635 : .452;
  const span = tall ? Math.min(aspect*.471,.25) : Math.min(.29,aspect*.235);
  const distance = f / span;
  const origin = new T.Vector3(0,distance*Math.sin(pitch),distance*Math.cos(pitch));
  const vanX = tall ? .704 : .836, vanY = tall ? .504 : .519;

  function xyz(u,v,q,out = new T.Vector3()) {
    return out.set((u-cx)*aspect/f, (cy-v)/f, -1).multiplyScalar(distance*q)
      .applyAxisAngle(pitchAxis,-pitch).add(origin);
  }
  function depth(u,v) {
    const wall = (vanX-u)/vanX;
    const seats = (u-vanX)/(1-vanX);
    const floor = (v-vanY)/(1-vanY);
    const roof = (vanY-v)/vanY;
    const cushion = T.MathUtils.smoothstep(v,.45,.58) * (1-T.MathUtils.smoothstep(v,.78,.91));
    const side = Math.max(wall, seats + .20*cushion, .30);
    const arch = Math.max(0,roof+wall-1.38);
    const k = Math.max(side, floor, .96*roof) + .085 * arch * arch;
    return 1.34 / k;
  }
  const surface = (u,v,relief=0) => xyz(u,v,depth(u,v)-relief);
  const shell = new T.PlaneGeometry(1,1,80,54);
  const {position,uv} = shell.attributes;
  const q = new Float32Array(position.count);
  const border = [[],[],[],[]];
  const windowEdge = [];
  const maxU = tall ? .7375 : .8375;
  const maxV = tall ? 35/54 : 37/54;
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = 1-uv.getY(i);
    q[i] = depth(u,v);
    const point = xyz(u,v,q[i]);
    position.setXYZ(i,point.x,point.y,point.z);
    if (u===0) border[0].push(point);
    if (u===1) border[1].push(point);
    if (v===0) border[2].push(point);
    if (v===1) border[3].push(point);
    // Enclose every pane, including the anti-aliased contour at the sill.
    if (u<=maxU+.001 && v<=maxV+.001 &&
        (u===0 || v===0 || u>maxU-.001 || v>maxV-.001)) windowEdge.push(point);
  }
  shell.setAttribute('rayDepth',new T.BufferAttribute(q,1));

  // Follow the bevels in the reference art in 3D, with a proud brass insert.
  const lines = tall ? [
    [[.042,.553],[.047,.606],[.077,.633],[.128,.633],[.32,.598],[.604,.523],[.675,.498]],
    [[.400,0],[.492,.115],[.564,.230],[.602,.335],[.608,.423],[.606,.519]],
    [[.532,.169],[.584,.101],[.654,.05]],
  ] : [
    [[.044,.486],[.053,.605],[.079,.666],[.111,.681],[.34,.637],[.57,.594],[.77,.551],[.816,.524]],
    [[.681,0],[.731,.13],[.76,.254],[.77,.362],[.77,.545]],
    [[.745,.158],[.762,.078],[.794,.024]],
  ];
  const metal = lines.map((line,index) => {
    // Interpolate in the source lens to avoid bowing the rib at the ceiling.
    const path = new T.CatmullRomCurve3(line.map(([x,y])=>new T.Vector3(x,y,0)));
    const rib = new T.CatmullRomCurve3(path.getPoints(60).map(p=>surface(p.x,p.y,.023)));
    return new T.TubeGeometry(rib,64,index ? .006 : .009,7);
  });
  const trim = mergeGeometries(metal);
  metal.forEach(g=>g.dispose());

  return {shell,trim,origin,border,windowEdge,xyz,pitch,distance,span,tall,aspect,reading:readingFrame(aspect)};
}

const wallVertex = `
  attribute float rayDepth;
  varying vec3 stq;
  void main() {
    stq = vec3(uv,1.) * rayDepth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`;
const wallFragment = `
  varying vec3 stq;
  uniform vec3 light, mistTint;
  uniform sampler2D cabin, vapor;
  uniform vec2 parallax;
  uniform float sun, time, shade, portrait;

  // Seen through the opposite windows, the cloud banks pass rightward.
  // Use only the cloud texture so landmarks appear once, in the main window.
  vec3 bank(vec3 sky, vec2 uv, float strength) {
    float u = fract(uv.x);
    vec4 cloud = texture2D(vapor, vec2(u,clamp(uv.y,0.,1.)));
    float edge = min(min(u,1.-u),min(uv.y,1.-uv.y));
    return mix(sky,cloud.rgb,strength*cloud.a*smoothstep(0.,.08,edge));
  }
  vec3 oppositeSky(vec2 st) {
    vec2 p = st - vec2(.823,.50);
    vec3 sky = mix(vec3(.82,.84,.87),vec3(.32,.51,.72),smoothstep(.0,.19,p.y));
    sky = bank(sky,p*vec2(6.,10.)+parallax*.24+vec2(.23-time*.012,.03),.52);
    sky = bank(sky,p*vec2(3.5,6.)+parallax*.63+vec2(.52-time*.025,.39),.86);
    return sky*mistTint*vec3(.52,.58,.69);
  }

  void main() {
    vec2 st = stq.xy/stq.z;
    vec4 frame = texture2D(cabin,st);
    if (portrait < .5 && st.x > .823 && frame.a < .999) {
      frame = vec4(mix(oppositeSky(st),frame.rgb,frame.a),1.);
    }
    if (frame.a < .003) discard;
    vec3 base = frame.rgb;
    // Keep the chandelier bulbs warm after nightfall. Passing cloud shadows
    // affect the window-facing panels and the carpet more than the ceiling.
    float brass = smoothstep(.6,.95,base.r) * smoothstep(.1,.33,base.r-base.b);
    float wash = mix(.65,1.,smoothstep(.12,.5,st.y));
    float flash = .5+.5*sin(time*.72+st.x*3.);
    float pool = clamp(.24 + (.76-st.x)*.75 + (.45-st.y),0.,1.);
    vec3 color = base * mix(light,vec3(1.),brass*wash*.85);
    color *= 1. - pool*(1.-shade)*sun;
    color += brass * (.022+.025*flash) * vec3(1.,.72,.28);
    gl_FragColor = vec4(color,frame.a);
  }
`;

// Each boundary is sampled at the actual mesh vertices, so turning and
// stepping never uncover the outside edge of the cabin projection.
function frameCamera(camera, room, pose, time, width, height) {
  const {pitch,distance,origin,aspect,tall,xyz,border} = room;
  const {turn,tilt,rise,step,stride,gaze,close:lean} = pose;
  const travel = 1-lean;
  const sway = Math.sin(time*1.62)*.0014 + Math.sin(time*3.21)*.00058;
  const lateral = (step*.163+turn*.031-gaze*.058)*Math.min(aspect,1.85);
  const yaw = (gaze*.042-turn*.11-step*.055)*Math.min(aspect,1.9);
  const angle = pitch - .081*gaze + .054*tilt + .045*rise;
  const targetX = .5 + turn*.169 + step*.125 - gaze*(tall ? .17 : .116);
  const targetY = .5 + tilt*.142 - gaze*.188 - rise*.037 + sway + stride*.42;
  xyz(targetX,targetY,2.25,front);
  eye.set(lateral,.19*rise + .038*gaze + sway + stride,-.075*rise-.139*gaze)
    .multiplyScalar(distance).add(origin);
  camera.position.copy(eye);
  camera.rotation.set(-angle,yaw,.043*stride+.41*sway,'YXZ');
  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  const sample = p => {
    probe.copy(p).applyMatrix4(view);
    probe.x *= -f / (probe.z*aspect);
    probe.y *= f / probe.z;
    return probe;
  };

  let left = -Infinity, right = Infinity, top = -Infinity, bottom = Infinity;
  for (const p of border[0]) left = Math.max(left,sample(p).x);
  for (const p of border[1]) right = Math.min(right,sample(p).x);
  for (const p of border[2]) top = Math.max(top,sample(p).y);
  for (const p of border[3]) bottom = Math.min(bottom,sample(p).y);
  const lens = Math.max(1.012+.46*gaze+.135*rise+.137*Math.abs(step)+.215*Math.abs(turn)+.185*Math.abs(tilt),
    1.008/(right-left),1.008/(bottom-top));
  const target = sample(front);
  const offsetX = clamp(lens*target.x,lens*left+.503,lens*right-.503);
  const offsetY = clamp(lens*target.y,lens*top+.503,lens*bottom-.503);
  // The dolly and tilt down to the open spine share the carriage camera.
  if (lean>0) {
    // Finish the approach before the live text replaces the printed leaves.
    // The eye stays in the same place throughout that handoff.
    const theta = lerp(angle,deskPitch,lean);
    const radius = lerp(distance,deskDistance,lean);
    camera.position.set(lerp(eye.x,room.reading.x*pose.page,lean),
      Math.sin(theta)*radius + (eye.y-origin.y)*travel + pageY*lean,
      Math.cos(theta)*radius + (eye.z-origin.z)*travel + deskZ*lean);
    camera.rotation.set(-theta,yaw*travel,.41*sway*travel,'YXZ');
  }
  camera.zoom = lerp(lens,1,lean);
  camera.setViewOffset(width,height,width*offsetX*travel,height*offsetY*travel,width,height);
  camera.updateMatrixWorld();
}

export function createCarriage(uniforms) {
  const walls = new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
    uniforms, vertexShader:wallVertex, fragmentShader:wallFragment,
    transparent:true, side:T.DoubleSide, forceSinglePass:true,
  }));
  walls.renderOrder = -5;
  const rail = new T.Mesh(new T.BufferGeometry(),new T.MeshPhongMaterial({
    color:0x9a6126,specular:0xffdda0,shininess:40,
  }));
  let room;
  function resize(aspect) {
    if (room?.aspect === aspect) return room;
    walls.geometry.dispose();
    rail.geometry.dispose();
    room = compartment(aspect);
    walls.geometry = room.shell;
    rail.geometry = room.trim;
    return room;
  }
  return {
    walls, rail, resize,
    visiblePane(camera,out) {
      let x0=1, y0=1, x1=0, y1=0;
      for (const vertex of room.windowEdge) {
        const p = probe.copy(vertex).project(camera);
        const x = clamp(.5+.5*p.x,0,1), y = clamp(.5-.5*p.y,0,1);
        x0 = Math.min(x0,x); y0 = Math.min(y0,y);
        x1 = Math.max(x1,x); y1 = Math.max(y1,y);
      }
      return out.set(x0,y0,x1,y1);
    },
    aim(camera,pose,time,width,height) { frameCamera(camera,room,pose,time,width,height); },
  };
}
