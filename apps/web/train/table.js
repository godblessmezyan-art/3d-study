import * as T from 'three';

// One continuous turned profile. Each ring carries an inset, height, shade and brass fraction.
const moulding = [
  [.032, 0, 1, 0], [.016, -.002, 1.28, 0], [.007, -.008, 1.52, 0],
  [.002, -.016, 1.05, 0], [0, -.029, .66, 0], [.001, -.034, .76, 1],
  [.002, -.039, 1.28, 1], [.004, -.046, .59, 1], [.005, -.048, .45, 0],
  [.015, -.06, .31, 0], [.026, -.064, .33, 0], [.026, -.107, .71, 0],
  [.011, -.113, 1.19, 0], [.01, -.117, 1.05, 1], [.009, -.122, .48, 1],
  [.012, -.127, .6, 0], [.022, -.144, .34, 0], [.051, -.155, .2, 0],
];

function slab(width, depth) {
  const vertices = [0, 0, 0], finish = [1, 0], indices = [];
  const segments = 10, count = (segments + 1) * 4;
  const x = width / 2 - .225, z = depth / 2 - .225;
  for (const [inset, y, shade, brass] of moulding) {
    const start = vertices.length / 3;
    for (let k = 0; k < count; k++) {
      const corner = Math.floor(k / (segments + 1));
      const theta = (corner + k % (segments + 1) / segments) * Math.PI / 2;
      vertices.push((corner === 1 || corner === 2 ? -x : x) + (.225 - inset) * Math.cos(theta),
        y, (corner > 1 ? -z : z) + (.225 - inset) * Math.sin(theta));
      finish.push(shade, brass);
      const a = start + k, b = start + (k + 1) % count;
      if (start === 1) indices.push(0, b, a);
      else indices.push(a - count, b - count, a, b - count, b, a);
    }
  }
  const base = vertices.length / 3 - count;
  for (let k = 1; k < count - 1; k++) indices.push(base, base + k, base + k + 1);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('finish', new T.Float32BufferAttribute(finish, 2));
  geometry.setIndex(indices);
  return geometry;
}

// Tileable pebbled hide. Bake cell boundaries once instead of searching each fragment.
function grainMap() {
  let seed = 1749;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cells = Float32Array.from({ length: 32 * 32 * 2 }, rng);
  const pixels = new Uint8Array(256 * 256);
  for (let i = 0; i < pixels.length; i++) {
    const x = (i % 256) / 8, y = (i >> 8) / 8;
    let first = 10, second = 10;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 1; k++) {
        const n = ((j & 31) * 32 + (k & 31)) * 2;
        const dx = k + cells[n] - x, dy = j + cells[n + 1] - y;
        const d = dx * dx + dy * dy;
        if (d < first) { second = first; first = d; }
        else if (d < second) second = d;
      }
    }
    pixels[i] = 86 * rng() + Math.min(155, 520 * (Math.sqrt(second) - Math.sqrt(first)));
  }
  const map = new T.DataTexture(pixels, 256, 256, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  return map;
}

function goldStamp() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ctx = tile.getContext('2d');
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const scroll = new Path2D('M9 11Q90 87 148 43C185 13 121 -2 117 26C114 46 145 43 137 25 M51 44Q112 68 166 24Q203 -6 241 11 M12 12Q70 -5 79 33C86 65 60 87 57 132Q56 163 78 172');
  const leaf = new Path2D('M18 14Q65 19 65 36Q42 37 18 14 M67 41Q90 28 92 7Q103 41 67 41 M84 48Q107 42 110 33Q111 55 84 48 M148 43Q163 28 192 37Q171 39 148 43 M169 21Q194 14 197 22Q182 27 169 21');
  for (let side = 0; side < 2; side++) {
    ctx.stroke(scroll);
    ctx.fill(leaf);
    ctx.transform(0, 1, 1, 0, 0, 0);
  }
  ctx.fill(new Path2D('M62 62Q109 81 136 136Q81 109 62 62 M136 136L161 148L166 166L148 161Z'));
  const map = new T.CanvasTexture(tile);
  map.flipY = false;
  return map;
}

const vertexShader = `
  attribute vec2 finish;
  varying vec2 trim;
  varying vec3 point, eye;
  void main() {
    point = position;
    trim = finish;
    eye = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`;

const fragmentShader = `
  uniform sampler2D grain, stamp;
  uniform float time, daylight;
  uniform vec2 extent;
  varying vec2 trim;
  varying vec3 point, eye;

  void main() {
    vec2 p = point.xz, edge = extent - abs(p);
    vec2 corner = .225 - edge;
    float d = .225 - length(max(corner, vec2(0.))) - min(0., max(corner.x, corner.y));
    float aa = max(.0008, .52 * fwidth(d));
    float tooling = abs(d - .104);
    float band = min(abs(d - .145) - .006, abs(d - .167) - .002);
    vec2 scroll = (edge - .149) / .31;
    float flourish = texture2D(stamp, scroll).a;
    vec2 reach = abs(scroll - .5);
    float foil = max(1. - smoothstep(-aa, aa, band), max(reach.x, reach.y) < .5 ? flourish : 0.);
    foil = max(foil, trim.y);

    float left = clamp(.5 - .5 * p.x / extent.x, 0., 1.);
    float ripple = texture2D(grain, p * vec2(.52, .89)).r;
    float pores = texture2D(grain, p * vec2(1.8, 2.1)).r;
    vec3 hide = mix(vec3(.028,.061,.119), vec3(.112,.203,.312), left);
    hide += (pores - .5) * .076 + (ripple - .5) * .027;
    float rings = 5. * p.y + 3. * point.y + .023 * sin(5. * p.x);
    float veneer = texture2D(grain, vec2(.095 * p.x, rings)).r;
    vec3 wood = mix(vec3(.165,.049,.026),vec3(.551,.225,.071), veneer);
    vec3 base = mix(wood, hide, smoothstep(.102-aa,.102+aa,d));
    base *= trim.x * (.56 + .44 * smoothstep(.0,.012,tooling));

    // Soft stripes from the window mullions, with a narrower reflection on the gilt.
    vec3 dir = normalize(eye);
    float slide = .057 * sin(.34*time) + .027 * sin(.53*time);
    float pane = p.y - .237 * p.x + slide + .022 * p.x * p.x;
    float shadowGap = smoothstep(.08,.25,abs(sin(5.3 * pane + 1.)));
    float pool = left * left * left * (.47 + .53 * shadowGap) * (.86 + .14 * sin(.44*time));
    float sheen = pow(max(0.,.55 - .45 * dir.y), 2.);
    float sparkle = .5 + .5 * sin(13. * p.x + 8. * p.y + 6. * dir.x + slide);
    vec3 gold = mix(vec3(.53,.27,.074),vec3(1.,.84,.46),.25 + .58 * sparkle + .17 * pores);
    gold += pow(sparkle, 14.) * vec3(.35,.33,.42);
    base = mix(base, gold * trim.x, foil);
    base += vec3(1.,.77,.54) * pool * daylight * (.47 + .32 * pores + .73 * sheen);
    base *= mix(vec3(.7,.76,.99),vec3(1.),daylight);
    gl_FragColor = vec4(base,1.);
  }
`;

export function createTable() {
  const group = new T.Group();
  const uniforms = {
    extent: { value: new T.Vector2() }, grain: { value: grainMap() }, stamp: { value: goldStamp() },
    time: { value: 0 }, daylight: { value: 1 },
  };
  const material = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false });
  const desk = new T.Mesh(new T.BufferGeometry(), material);
  group.add(desk);
  function resize(width, depth) {
    const extent = uniforms.extent.value;
    if (width === extent.x * 2 && depth === extent.y * 2) return;
    extent.set(width / 2, depth / 2);
    desk.geometry.dispose();
    desk.geometry = slab(width, depth);
  }
  function update(time, daylight) {
    uniforms.time.value = time;
    uniforms.daylight.value = daylight;
  }
  resize(5.9, 2.2);
  return { group, resize, update };
}
