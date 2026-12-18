import * as T from 'three';
import citadelURL from './art/citadel.webp';

// A shallow round terrace with a recessed dome and a tapering undercroft.
// The texture is a frontal projection. Depth increases towards the flanks,
// so the visible ledges and suspended tip separate as the train passes.
function terrace() {
  const geometry = new T.PlaneGeometry(1,1,104,76);
  const { position, uv } = geometry.attributes;
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = 1-uv.getY(i);
    const radius = Math.max(.14,1 - Math.max(0,v-.48)*1.65);
    const arc = Math.min(1,Math.abs(2*u-1)/radius);
    const depth = .104*radius*(1-arc*arc) - .046*T.MathUtils.smoothstep(.42-v,0,.30);
    position.setXYZ(i,u-.5,(.5-v)*.75,depth);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

const vertex = `
  varying vec2 st;
  varying float eyeDepth;
  void main() {
    st = vec2(uv.x,1.-uv.y);
    vec4 eye = modelViewMatrix * vec4(position,1.);
    eyeDepth = -eye.z;
    gl_Position = projectionMatrix * eye;
  }
`;

function monument(map,uniforms) {
  map.premultiplyAlpha = true;
  map.needsUpdate = true;
  const material = new T.ShaderMaterial({
    uniforms:{ city:{value:map}, time:uniforms.time, shade:uniforms.shade },
    transparent:true, depthWrite:false, vertexShader:vertex,
    fragmentShader:`
      uniform sampler2D city;
      uniform float time, shade;
      varying vec2 st;
      varying float eyeDepth;
      void main() {
        vec4 pixel = texture2D(city,vec2(st.x,1.-st.y));
        if (pixel.a < .016) discard;
        vec3 stone = pixel.rgb/max(.016,pixel.a);
        float luma = dot(stone,vec3(.30,.58,.12));
        stone = mix(stone,vec3(luma),.26);
        float shadow = smoothstep(-.3,.9,sin(8.*st.x+st.y*4.-time*.27));
        stone *= (.91+.09*shade)*(.99-.093*shadow);
        vec3 haze = mix(vec3(.51,.65,.79),vec3(.89,.87,.81),st.y);
        float density = .052 + .21*smoothstep(.19,1.04,eyeDepth) + .05*st.y;
        gl_FragColor = vec4(mix(stone,haze,density),pixel.a);
      }`,
  });
  return new T.Mesh(terrace(),material);
}

// Water is anchored to the battlements in local coordinates. The thin
// filaments fall at different velocities and dissipate above the clouds.
function cataracts(uniforms) {
  const g = new T.BufferGeometry();
  const coords = [], uv = [], indices = [];
  for (const [x,y,z,width,length] of [
    [.135,.52,.018,.028,.31],[.227,.516,.042,.014,.41],
    [.75,.504,.054,.036,.40],[.857,.506,.018,.017,.285],
  ]) {
    const first = coords.length/3;
    for (let i=0; i<=12; i++) {
      const t = i/12;
      for (const sign of [-1,1]) {
        coords.push(x-.5 + sign*width*(.45+t*t*.69) - .024*t*t, (.5-y)*.75-length*t, z+.018*t);
        uv.push(.5+.5*sign,1-t);
      }
      const n = first+i*2;
      if (i) indices.push(n-2,n,n+1,n-2,n+1,n-1);
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms:{time:uniforms.time}, vertexShader:vertex, transparent:true, depthWrite:false,
    fragmentShader:`
      uniform float time;
      varying vec2 st;
      varying float eyeDepth;
      void main() {
        float x = st.x+.022*sin(10.*st.y-time*1.72);
        float channel = sin(18.*x+sin(x*37.));
        float flow = sin(45.*sqrt(st.y+.01)-time*(6.3+channel)+x*14.);
        float opacity = (1.-smoothstep(.22,1.,st.y))*smoothstep(0.,.27,min(st.x,1.-st.x));
        opacity *= .27+.095*channel+.05*flow+.05*sin(87.*x);
        gl_FragColor = vec4(.86,.90,.93,opacity*(1.-.33*eyeDepth));
      }`,
  });
  const water = new T.Mesh(g,material);
  water.renderOrder = 1;
  return water;
}

export function createCapital(uniforms) {
  const group = new T.Group();
  let loading;
  function load(loader) {
    loading ??= loader.loadAsync(citadelURL).then(texture => {
      group.add(monument(texture,uniforms),cataracts(uniforms));
    }).catch(error => { loading = null; throw error; });
    return loading;
  }
  return {group,load};
}
