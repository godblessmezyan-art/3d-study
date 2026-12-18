import * as T from 'three';

// Offsets from the flight path (right, down), bank width, optical density.
// The high wisps pass to the sides; most sunlit crests stay below the skyline.
const banks = [
  [-1.48, .84, 1.82, .64],
  [  .84, 1.35, 2.42, .76],
  [ -.68, 1.22, 2.12, .83],
  [-1.09, .58, 1.54, .36],
  [ 1.52, .86, 1.74, .54],
  [ -.24, 1.54, 2.56, .86],
  [-1.31, 1.06, 2.23, .81],
  [  .64, .99, 1.87, .67],
  [ -.75, .81, 1.71, .66],
  [-1.88, 1.28, 2.35, .78],
  [ 1.13, .64, 1.48, .38],
];
const count = 8, gap = 1.125, far = 10;
const smooth = T.MathUtils.smoothstep;

export function createFlightClouds(uniforms) {
  const scene = new T.Scene();
  // Trim the empty margins of cloud.webp to avoid shading transparent sky.
  const geometry = new T.PlaneGeometry(1, .324 * .74);
  const optics = new T.InstancedBufferAttribute(new Float32Array(2 * count * 2), 2);
  optics.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('optics', optics);
  const material = new T.ShaderMaterial({
    uniforms: { vapor: uniforms.vapor, mistTint: uniforms.mistTint, shade: uniforms.shade },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      attribute vec2 optics;
      varying vec2 st, air;
      void main() {
        vec4 cloud = modelViewMatrix * instanceMatrix * vec4(position,1.);
        st = vec2(mix(uv.x, 1.-uv.x, optics.y), .07+.74*uv.y);
        air = vec2(optics.x, smoothstep(2.,9.,-cloud.z));
        gl_Position = projectionMatrix * cloud;
      }`,
    fragmentShader: `
      uniform sampler2D vapor;
      uniform vec3 mistTint;
      uniform float shade;
      varying vec2 st, air;
      void main() {
        vec4 puff = texture2D(vapor,st);
        float edge = smoothstep(0.,.09,min(st.x,1.-st.x))
                   * smoothstep(0.,.035,min(st.y-.07,.81-st.y));
        float luma = dot(puff.rgb,vec3(.30,.59,.11));
        vec3 color = mix(puff.rgb,vec3(luma),.68);
        color = mix(color,vec3(.79,.84,.90),.41*air.y);
        gl_FragColor = vec4(color*mistTint*(.86+.14*shade),puff.a*edge*air.x);
      }`,
  });
  const field = new T.InstancedMesh(geometry, material, count * 2);
  field.instanceMatrix.setUsage(T.DynamicDrawUsage);
  field.frustumCulled = false;
  scene.add(field);
  const matrix = new T.Matrix4();
  const scale = new T.Vector3();

  function update(time, focusX, focusY, ratio, budget) {
    const parallax = uniforms.parallax.value;
    const travel = .62*time + .34;
    const head = Math.floor(travel/gap);
    const firstDepth = far - (travel - head*gap);
    let used = 0;
    function puff(d, x, y, width, loft, roll, opacity, flip) {
      // The train follows an oblique line towards the vanishing point.
      // Fixed offsets project as 1/d, so each bank naturally grows and
      // accelerates away from the horizon without animating its dimensions.
      matrix.makeRotationZ(roll);
      matrix.scale(scale.set(width*ratio, width*ratio*loft, 1));
      matrix.setPosition(
        ((focusX-.5)*d + x - 2.1*parallax.x)*ratio,
        (.5-focusY)*d - y + 2.1*parallax.y,
        -d,
      );
      field.setMatrixAt(used, matrix);
      optics.setXY(used++, opacity, flip);
    }

    // Submit far to near in a single draw. Each bank's rear lobe fits
    // inside its own depth interval, preserving transparent draw order.
    for (let i=0; i<count; i++) {
      const d = firstDepth - i*gap;
      const opacity = smooth(d,1,1.95) * (1-smooth(d,3.6,far));
      if (opacity < .002) continue;
      const id = head + banks.length - i;
      const [lane, drop, span, density] = banks[id % banks.length];
      const a = Math.sin(id*2.32 + 2.1), b = Math.sin(id*3.82 + .7);
      const x = lane + .18*a;
      const y = drop + .09*b;
      const width = span*(1+.13*b);
      const roll = .048*a - .022;
      const alpha = density*opacity;
      if (!budget) {
        puff(d+.42, x+width*(a>0 ? .28 : -.28), y-.104, width*.70,
          .99-.18*a, -roll, alpha*.57, +(b<0));
      }
      puff(d, x, y, width, .94+.15*a, roll, alpha, +(b>=0));
    }
    field.count = used;
    field.instanceMatrix.needsUpdate = true;
    optics.needsUpdate = true;
  }
  return { scene, update };
}
