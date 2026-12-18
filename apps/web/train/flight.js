import * as T from 'three';
import fragmentShader from './journey.frag?raw';
import { createCapital } from './capital.js';
import { createFlightClouds } from './flight-clouds.js';
import { createSkyLife } from './sky-life.js';
import { createSailing } from './sailing.js';

const {smoothstep} = T.MathUtils;
const courses = {
  // Seconds, forward displacement, vanishing point (wide / tall), elevation.
  isles: [91,.93,.68,.46,.405],
  coast: [76,.415,.74,.454,.335],
  frost: [86,.395,.69,.546,.318],
  tide:  [81,.385,.697,.498,.36],
};

// Reference rays intersect a shallow landscape. The distant skyline moves
// less than the terrain. The harbour and every boat share the z=-1 plane.
function depthAt(world,u,v) {
  const front = smoothstep(v,.76,1);
  switch (world) {
    case 'isles': return 5.3 - 3.56*smoothstep(v,.56,.99);
    case 'coast': return 1 + .58*(1-smoothstep(v,.025,.16)) - .19*front;
    case 'frost': {
      const mountains = smoothstep(u,.545,.69)*(1-smoothstep(v,.255,.43));
      return 1 + .96*mountains - .18*front;
    }
    default: return 1 + .42*smoothstep(u,.49,.74)*(1-smoothstep(v,.16,.29)) - .16*front;
  }
}

function landscape(world,ratio) {
  const g = new T.PlaneGeometry(1,1,80,72);
  const {uv,position} = g.attributes;
  for (let i=0; i<uv.count; i++) {
    const u = uv.getX(i), v = 1-uv.getY(i);
    const d = depthAt(world,u,v);
    position.setXYZ(i,(u-.5)*ratio*d,(.5-v)*d,-d);
  }
  return g;
}

const terrainVertex = `
  varying vec3 sourceRay;
  varying vec3 windowXY;
  void main() {
    sourceRay = vec3(uv.x,1.-uv.y,1.)*(-position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    windowXY = vec3(gl_Position.xy * vec2(.5,-.5),gl_Position.w);
  }
`;

// Flying through a bank briefly obscures even the nearest objects. A change
// to the next approach is made only inside its opaque core. The noise uses
// uninterrupted flight time and window coordinates, never the terrain UVs.
function cloudPass(uniforms) {
  const scene = new T.Scene();
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthTest:false, depthWrite:false,
    vertexShader:`
      varying vec2 screen;
      void main(){
        screen=vec2(uv.x,1.-uv.y);
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 screen;
      uniform float passage, miles, ratio;
      uniform vec3 mistTint;
      uniform vec4 view;
      uniform sampler2D vapor;
      float mistNoise(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = fract(p);
        f=f*f*(3.-2.*f);
        vec4 k = dot(cell,vec2(19.,103.)) + vec4(0.,19.,103.,122.);
        vec4 h = fract(sin(k)*14573.32);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      void main(){
        vec2 ray = (screen-.5)*view.zw*vec2(ratio,1.);
        vec2 q = ray + vec2(miles*.158,-miles*.034);
        float n = mistNoise(q*2.6)*.54 + mistNoise(q*6.3)*.3 + mistNoise(q*14.5)*.16;
        float roll = texture2D(vapor,vec2(fract(q.x*.41),.42-.22*ray.y)).a;
        float density = n + .14*roll + .27*ray.y;
        float alpha = smoothstep(.0,1.,passage + (density-.54)*1.6*passage*(1.-passage));
        vec3 cloud = mix(vec3(.58,.664,.774),vec3(.977,.95,.899),clamp(.8*density-.1*ray.x,0.,1.));
        gl_FragColor = vec4(cloud * mistTint,alpha);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return scene;
}

export function createFlight(uniforms) {
  const camera = new T.PerspectiveCamera(50,1,.015,20);
  const sky = new T.Scene();
  const capital = createCapital(uniforms);
  const relief = new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
    uniforms,vertexShader:terrainVertex,fragmentShader,depthTest:false,depthWrite:false,
  }));
  relief.frustumCulled = false;
  sky.add(relief,capital.group);
  const clouds = createFlightClouds(uniforms);
  const fog = cloudPass(uniforms);
  const life = createSkyLife();
  const harbour = new T.Vector4();
  let sailing, route, ratio, tall, course;
  let offsetX, offsetY, advance, focusX, focusY;

  function layout(world,portrait,sw,sh) {
    const scale = uniforms.ratio.value;
    if (world.id !== route || ratio !== scale) {
      route = world.id;
      course = courses[route];
      ratio = scale;
      relief.geometry.dispose();
      relief.geometry = landscape(route,ratio);
    }
    tall = portrait;
    if (route === 'isles') {
      // Frame once at departure; turning the head never changes world scale.
      const width = Math.min(.385,.60*sw,.46*sh);
      capital.group.scale.setScalar(width*ratio);
      capital.group.position.set(((tall ? world.center : .502)+.10*width-.5)*ratio,.053,-1);
    }
  }

  function advanceTo(miles) {
    const [length,reach,wide,portrait,y] = course;
    const lap = Math.floor(miles/length);
    const t = miles-lap*length;
    const fraction = t/length;
    const fogIn = smoothstep(t,length-6,length-.55);
    const fogOut = lap ? 1-smoothstep(t,.55,5.4) : 0;
    uniforms.passage.value = Math.max(fogIn,fogOut);
    uniforms.miles.value = miles;

    // Constant forward speed gives perspective acceleration at close range.
    // Each leg clears the landmark at a slightly different height and bearing.
    const bend = Math.sin(lap*2.4);
    const climb = Math.sin(lap*1.71);
    advance = fraction*reach;
    focusX = (tall ? portrait : wide) + .026*Math.sin(miles*.061);
    focusY = y+.012*Math.sin(miles*.095);
    let heading = focusX + bend*(tall ? .07 : .133);
    if (route === 'isles') {
      const width = capital.group.scale.x / ratio;
      const centre = .5 + capital.group.position.x/ratio;
      // Alternate sides inside the opaque cloud. Ease into a tangent that
      // clears the outer terrace but stays inside the background panorama.
      const side = lap % 2 ? -1 : 1;
      if (side < 0) focusX = 2*centre-focusX;
      const approach = width*(.287+.10*bend);
      const clearance = Math.min(width*1.347,.47-side*(centre-.5));
      const turn = smoothstep(fraction,.18,.91);
      heading = centre + side*T.MathUtils.lerp(approach,clearance,turn);
      focusX = T.MathUtils.lerp(focusX,heading,.46*turn);
    }
    offsetX = (heading-.5)*advance;
    offsetY = (.5-focusY-.043*climb)*advance;
    return uniforms.passage.value;
  }

  function draw(renderer,time,aspect,budget) {
    const v = uniforms.view.value;
    const n = camera.near;
    // Off-axis lens shared by the real window, terrain and passing clouds.
    camera.projectionMatrix.makePerspective(
      (v.x-.5-v.z*.5)*ratio*n,(v.x-.5+v.z*.5)*ratio*n,
      (.5-v.y+v.w*.5)*n,(.5-v.y-v.w*.5)*n,n,camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.set(offsetX*ratio,offsetY,-advance);
    capital.group.visible = route === 'isles' && advance < .90;
    renderer.render(sky,camera);

    if (route === 'coast') {
      // Invert the lens at the water depth so the keels follow the channel.
      const d = 1-advance;
      harbour.set(.5+(v.x-.5)*d+offsetX,.5+(v.y-.5)*d-offsetY,v.z*d,v.w*d);
      sailing ??= createSailing();
      sailing.update(time,harbour,aspect);
      renderer.render(sailing.scene,sailing.camera);
    }
    if (route !== 'tide') {
      life.update(time,route,v,aspect,budget);
      renderer.render(life.scene,life.camera);
    }
    camera.position.set(0,0,0);
    clouds.update(uniforms.miles.value,focusX,focusY,ratio,budget);
    renderer.render(clouds.scene,camera);
    if (uniforms.passage.value>0) renderer.render(fog,camera);
  }
  return {layout,advanceTo,draw,load:loader=>capital.load(loader)};
}
