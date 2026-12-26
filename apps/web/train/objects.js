import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;

function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint?.(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function gradient(g, stops) {
  for (const [position, color] of stops) g.addColorStop(position, color);
  return g;
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function horizontal(parent, w, d, material, x, y, z) {
  const surface = mesh(parent, new THREE.PlaneGeometry(w, d), material, x, y, z);
  surface.rotation.x = -Math.PI / 2;
  return surface;
}

// Soft penumbra and contact shading baked once instead of a live shadow map.
function shadow(parent, size, draw) {
  const map = texture(384, 384, ctx => {
    // Keep the opaque caster outside the bitmap, capturing only the blur.
    ctx.translate(192 + 768, 192);
    ctx.shadowOffsetX = -768;
    ctx.scale(384 / size, 384 / size);
    draw((blur, alpha, x, z, w, d) => {
      ctx.shadowColor = 'rgba(29,6,1,' + alpha + ')';
      ctx.shadowBlur = blur;
      ctx.beginPath();
      if (d) ctx.roundRect(x - w / 2, z - d / 2, w, d, .025);
      else ctx.arc(x, z, w, 0, TAU);
      ctx.fill();
    });
  });
  const plane = horizontal(parent, size, size, new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
  }), 0, .001, 0);
  plane.raycast = () => {};
  plane.renderOrder = -1;
  return plane;
}

function ring(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
}

function compass(ctx) {
  ctx.save();
  ctx.scale(1, 1.25);
  for (const radius of [117, 155, 169, 191]) {
    ctx.lineWidth = radius === 169 ? 5 : 2;
    ring(ctx, 0, 0, radius);
  }
  ctx.lineWidth = 2;
  for (let i = 0; i < 72; i++) {
    ctx.rotate(TAU / 72);
    if (i % 3 === 0) ctx.fillRect(-2, 175, 4, 8);
    ctx.fillRect(-1, 144, 2, i % 6 ? 8 : 19);
  }
  for (let i = 0; i < 16; i++) {
    const length = i % 2 ? 98 : i % 4 ? 146 : 225;
    const half = i % 2 ? 14 : 25;
    ctx.beginPath();
    ctx.moveTo(0, -length);
    ctx.lineTo(-half, -38);
    ctx.lineTo(0, -19);
    ctx.lineTo(half, -38);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -length);
    ctx.lineTo(0, -19);
    ctx.lineTo(half, -38);
    ctx.fill();
    ctx.rotate(TAU / 16);
  }
  ctx.lineWidth = 8;
  ring(ctx, 0, 0, 22);
  ctx.restore();
}

// All gilt is rendered into one reusable cover texture, including the current book's title.
function paintCover(ctx, title) {
  ctx.save();
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 570, 1060), [
    [0, '#356b63'], [.34, '#165556'], [.77, '#0b3940'], [1, '#082931'],
  ]);
  ctx.fillRect(0, 0, 768, 1060);
  const tile = document.createElement('canvas');
  tile.width = tile.height = 96;
  const grain = ctx.createImageData(96, 96);
  for (let i = 0; i < grain.data.length; i += 4) {
    grain.data.fill(Math.random() < .5 ? 0 : 255, i, i + 3);
    grain.data[i + 3] = Math.random() * 16;
  }
  tile.getContext('2d').putImageData(grain, 0, 0);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, 768, 1060);
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 77, 0), [
    [0, '#0c2427'], [.27, '#38655c'], [.62, '#152f30'], [.75, '#081f22'],
    [.83, '#51776a'], [1, '#51776a00'],
  ]);
  ctx.fillRect(0, 0, 77, 1060);
  const gold = gradient(ctx.createLinearGradient(220, 0, 580, 1060), [
    [0, '#ffe299'], [.27, '#f0bc68'], [.45, '#fff8c4'], [.57, '#da9e43'],
    [.72, '#fff2a7'], [1, '#c88d43'],
  ]);
  ctx.strokeStyle = ctx.fillStyle = gold;
  ctx.shadowColor = '#021513';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 2;
  for (const d of [21, 34, 52]) {
    ctx.lineWidth = d === 34 ? 5 : 2;
    ctx.strokeRect(64 + d, d, 704 - d * 2, 1060 - d * 2);
  }
  const scroll = new Path2D('M0 162 Q8 111 54 86 C151 53 83 7 65 43 C55 70 90 70 80 47 M0 0 C83 0 56 107 6 56 C-12 26 38 15 32 39 M0 0 Q39 29 142 12 Q58 7 37 80');
  for (const [x, flipX] of [[116, 1], [716, -1]]) {
    for (const [y, flipY] of [[52, 1], [1008, -1]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flipX, flipY);
      ctx.lineWidth = 4;
      ctx.stroke(scroll);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(55, -7, 14, 14);
      ctx.restore();
    }
  }
  ctx.translate(416, 394);
  compass(ctx);
  const letters = Array.from(title);
  const rows = [title];
  if (letters.length > 8) {
    let split = Math.min(12, Math.ceil(letters.length / 2));
    // Prefer a nearby space for Latin titles, keeping CJK titles balanced.
    const space = letters.lastIndexOf(' ', split);
    if (space >= split - 4 && space > 1) split = space;
    rows[0] = letters.slice(0, split).join('').trim();
    const rest = Array.from(letters.slice(split).join('').trim());
    rows.push(rest.length > 12 ? rest.slice(0, 11).join('') + '…' : rest.join(''));
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + (rows.length === 1 ? 122 : 86) + 'px "Songti SC", "STSong", "SimSun", serif';
  rows.forEach((line, i) => ctx.fillText(line, 0, 398 + (i - (rows.length - 1) / 2) * 106, 521));
  ctx.fillRect(-133, 544, 111, 3);
  ctx.fillRect(22, 544, 111, 3);
  ctx.translate(0, 545);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-10, -10, 20, 20);
  ctx.restore();
}

function bindBook(book) {
  const floor = shadow(book, 2.3, stamp => {
    stamp(30, .36, .09, .09, 1.05, 1.42);
    stamp(5, .49, .06, .066, 1.08, 1.46);
    stamp(7, .95, 0, 0, 1.02, 1.39);
  });
  const leftShadow = floor.clone();
  leftShadow.position.x = -.94;
  leftShadow.material = floor.material.clone();
  leftShadow.raycast = floor.raycast;
  book.add(leftShadow);

  const leather = new THREE.MeshPhongMaterial({ color: 0x10393a, specular: 0x503d20 });
  const board = new RoundedBoxGeometry(1, .023, 1.38, 2, .009);
  mesh(book, board, leather, 0, .014);
  const spine = mesh(book, new RoundedBoxGeometry(.088, .143, 1.38, 3, .043), leather, -.467, .074);
  const hinge = new THREE.Group();
  book.add(hinge);
  mesh(hinge, board, leather, .47);
  const cover = texture(768, 1060);
  horizontal(hinge, .989, 1.367, new THREE.MeshPhongMaterial({
    map: cover, specular: 0x322d1b, shininess: 22,
  }), .47, .012, 0);

  const edges = texture(256, 128, ctx => {
    for (let i = 0; i < 128; i++) {
      ctx.fillStyle = 'hsl(36, 72%, ' + (62 + Math.random() * 32) + '%)';
      ctx.fillRect(0, i, 256, 1);
    }
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 128), [
      [0, '#502409e0'], [.22, '#37140311'], [.7, '#37140300'], [1, '#7839158c'],
    ]);
    ctx.fillRect(0, 0, 256, 128);
  });
  mesh(book, new RoundedBoxGeometry(.91, .104, 1.325, 1, .004),
    new THREE.MeshLambertMaterial({ map: edges }), .015, .075);

  const ribbon = texture(64, 128, ctx => {
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 64, 0), [
      [0, '#690e0a'], [.12, '#ce5132'], [.5, '#aa130d'], [.91, '#e04c39'], [1, '#530a0a'],
    ]);
    ctx.fill(new Path2D('M0 0 H64 V128 L32 106 L0 128Z'));
    ctx.fillStyle = '#eca356';
    ctx.fillRect(4, 0, 2, 120);
    ctx.fillRect(58, 0, 2, 120);
  });
  const bookmark = horizontal(book, .074, .24,
    new THREE.MeshLambertMaterial({ map: ribbon, alphaTest: .3, side: THREE.DoubleSide }), .26, .049, .745);
  bookmark.rotation.x -= .36;
  bookmark.rotation.order = 'YXZ';
  bookmark.rotation.y = .21;

  const paper = texture(256, 384, ctx => {
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 256, 0), [
      [0, '#865734'], [.17, '#ead5aa'], [.63, '#fff7df'], [1, '#eddaa9'],
    ]);
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = ctx.fillStyle = '#a07846';
    ring(ctx, 128, 65, 19);
    ctx.translate(128, 65);
    ctx.scale(.1, .1);
    compass(ctx);
  });
  const sheet = new THREE.MeshLambertMaterial({ map: paper, side: THREE.DoubleSide });
  horizontal(book, .935, 1.325, sheet, .0025, .1274, 0);
  const leaves = Array.from({ length: 3 }, () =>
    mesh(book, new THREE.PlaneGeometry(.93, 1.32, 20, 1).rotateX(-Math.PI / 2), sheet, -.466, 0, 0)
  );

  // Crossfade the model and its contact shadows into the reader. In particular,
  // the left-hand leaf would otherwise protrude from behind a single HTML page.
  const solids = new Set();
  book.traverse(({ material }) => {
    if (material && !material.transparent) solids.add(material);
  });
  let previous, previousDesk;
  function open(progress, desk = 0) {
    book.visible = desk < 1;
    if (!book.visible) return;
    if (desk !== previousDesk) {
      for (const material of solids) {
        if (material.transparent !== (desk > 0)) {
          material.transparent = desk > 0;
          material.needsUpdate = true;
        }
        material.opacity = 1-desk;
      }
      floor.material.opacity = 1-desk;
      previousDesk = desk;
    }
    const angle = Math.min(progress * 1.44, 1) * Math.PI;
    leftShadow.material.opacity = (1-desk) * Math.max(0, (angle - 2.1) / (Math.PI - 2.1));
    if (progress === previous) return;
    previous = progress;
    hinge.rotation.z = angle;
    hinge.position.set(-.47, .081 + .062 * Math.cos(angle), 0);
    const fold = THREE.MathUtils.smoothstep(angle, 0, Math.PI);
    spine.scale.y = 1 - .79 * fold;
    spine.position.y = .074 * spine.scale.y;
    leftShadow.visible = angle > 2.1;
    // Warp each leaf separately, letting the outer edge lag as the spine turns.
    leaves.forEach((leaf, i) => {
      const { geometry } = leaf;
      const p = THREE.MathUtils.smoothstep(progress, .14 + i * .12, .76 + i * .12);
      leaf.visible = progress > 0;
      const theta = p * Math.PI;
      const coords = geometry.attributes.position;
      for (let j = 0; j < coords.count; j++) {
        const t = geometry.attributes.uv.getX(j);
        const a = theta - .46 * t * Math.sin(theta);
        const curl = .093 * Math.exp(-t * 9) + .024 * Math.sin(Math.PI * t);
        const y = .084 + (.046 - i * .001) * Math.cos(theta) + curl * p;
        coords.setX(j, .932 * t * Math.cos(a));
        coords.setY(j, y + .92 * t * Math.sin(a));
      }
      coords.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    });
  }

  let lastTitle;
  function setTitle(title) {
    const name = title?.trim().replace(/\s+/g, ' ') || '无尽旅途';
    if (lastTitle === name) return;
    lastTitle = name;
    paintCover(cover.image.getContext('2d'), name);
    cover.needsUpdate = true;
  }
  open(0);
  setTitle();
  return { open, setTitle, cover };
}

// The third coordinate of each lathe profile sets its glaze texture row.
function porcelain(tea, profile, map) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 72, -Math.PI);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - profile[i % profile.length][2] / 256);
  mesh(tea, geometry, new THREE.MeshPhongMaterial({ map, specular: 0xd6aa7b, shininess: 55 }));
}

function gilt(ctx, y, height) {
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 1024, 0), [
    [0, '#6e3a09'], [.08, '#ffe495'], [.17, '#be7224'], [.24, '#fff8ab'],
    [.32, '#925815'], [.34, '#fff9e6'], [.4, '#f4bb50'], [.52, '#935413'],
    [.63, '#e2a441'], [.68, '#fff3a9'], [.75, '#90520e'], [.95, '#f9cc63'], [1, '#744311'],
  ]);
  ctx.fillRect(0, y, 1024, height);
}

function steam(tea) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float time;
      void main() {
        float y = vUv.y;
        float density = 0.;
        for (int i = 0; i < 3; i++) {
          float a = float(i) * 2.1;
          float t = 10. * y - 1.3 * time + a;
          float width = .024 + .04 * y + .009 * sin(t * 2.);
          float x = vUv.x - .5 + .083 * sin(a) + .105 * y
            + (.02 + .088 * y) * sin(t) + .025 * sin(1.35 * t + a);
          density += (.13 + .075 * sin(1.35 * t)) * exp(-x*x / (width*width));
        }
        float mask = smoothstep(.0,.12,y) * (1. - smoothstep(.22, 1., y));
        gl_FragColor = vec4(1., .94, .79, density * mask);
      }
    `
  });
  const vapor = mesh(tea, new THREE.PlaneGeometry(.54, .69), material, 0, .601, 0);
  vapor.renderOrder = 1;
  return material.uniforms.time;
}

function pourTea(tea) {
  shadow(tea, 1.7, stamp => {
    stamp(27, .38, .09, .09, .349);
    stamp(10, .55, .083, .077, .362);
    stamp(16, .95, .002, .003, .264);
  });
  const saucer = texture(1024, 256, ctx => {
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 256), [
      [0, '#482317'], [.39, '#997657'], [.55, '#efd9ae'], [.68, '#fff4ce'],
      [.74, '#ffedbf'], [.85, '#cb9970'], [1, '#a66737'],
    ]);
    ctx.fillRect(0, 0, 1024, 256);
    gilt(ctx, 65, 11);
    gilt(ctx, 90, 3);
    gilt(ctx, 134, 4);
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 1024, 0), [
      [0, '#ffedb344'], [.36, '#ffffff00'], [.55, '#77370e66'], [.79, '#a0521040'], [1, '#ffedb344'],
    ]);
    ctx.fillRect(0, 0, 1024, 256);
  });
  porcelain(tea, [
    [.16, .002, 256], [.204, .002, 250], [.216, .012, 238], [.271, .02, 226],
    [.32, .032, 216], [.356, .045, 201], [.38, .054, 196], [.385, .058, 189],
    [.385, .063, 185], [.38, .066, 177], [.359, .061, 164], [.294, .043, 130],
    [.24, .036, 105], [.18, .032, 68], [.108, .031, 12], [0, .031, 0],
  ], saucer);
  const china = texture(1024, 256, ctx => {
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 256), [
      [0, '#572b14'], [.19, '#bf9577'], [.25, '#fff6d2'], [.5, '#fff6da'],
      [.77, '#fae5c1'], [.88, '#be8f61'], [1, '#96633a'],
    ]);
    ctx.fillRect(0, 0, 1024, 256);
    gilt(ctx, 55, 13);
    gilt(ctx, 76, 3);
    gilt(ctx, 141, 3);
    gilt(ctx, 220, 6);
    gilt(ctx, 241, 9);
    ctx.fillStyle = '#13504a';
    ctx.fillRect(0, 82, 1024, 55);
    ctx.strokeStyle = ctx.fillStyle = '#ffdc87';
    ctx.lineWidth = 2;
    const leaf = new Path2D('M0 133 Q13 113 32 123 Q55 137 64 95 Q73 137 96 123 Q115 113 128 133');
    const bud = new Path2D('M64 118 C55 102 45 115 42 94 Q60 98 64 118 M64 118 C73 102 83 115 86 94 Q68 98 64 118 M64 85 L69 96 L64 101 L59 96 Z M0 96 Q32 92 36 119 Q30 104 0 96 M128 96 Q96 92 92 119 Q98 104 128 96');
    ctx.save();
    for (let i = 0; i < 8; i++) {
      ctx.fill(bud);
      ctx.stroke(leaf);
      ctx.translate(128, 0);
    }
    ctx.restore();
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 1024, 0), [
      [0, '#ffead248'], [.25, '#ffedb311'], [.34, '#fff9dd78'], [.38, '#ffedb300'],
      [.53, '#9c4a130e'], [.68, '#902f0a39'], [.71, '#ffdaa414'], [.77, '#9c581026'], [1, '#ffead248'],
    ]);
    ctx.fillRect(0, 0, 1024, 256);
  });
  porcelain(tea, [
    [.089, .031, 256], [.112, .031, 249], [.119, .04, 240], [.111, .055, 226],
    [.114, .067, 220], [.133, .08, 208], [.152, .098, 192], [.168, .12, 173],
    [.183, .147, 150], [.192, .173, 130], [.2, .214, 100], [.204, .251, 79],
    [.209, .273, 67], [.212, .279, 63], [.21, .284, 60], [.205, .284, 58],
    [.201, .28, 55], [.195, .26, 47], [.186, .21, 0],
  ], china);

  const handle = new THREE.CatmullRomCurve3([
    [.19, .236], [.252, .257], [.3, .252], [.326, .225],
    [.329, .197], [.312, .16], [.276, .134], [.218, .114], [.157, .112],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  mesh(tea, new THREE.TubeGeometry(handle, 36, .018, 10),
    new THREE.MeshPhongMaterial({ color: 0xffebc3, specular: 0xfee4ba }));
  const gold = new THREE.MeshPhongMaterial({ color: 0xe4a441, specular: 0xffefab });
  mesh(tea, new THREE.TubeGeometry(handle, 36, .003, 5), gold, 0, 0, .016);

  const liquid = texture(256, 256, ctx => {
    ctx.fillStyle = gradient(ctx.createRadialGradient(118, 95, 0, 128, 128, 128), [
      [0, '#542005'], [.54, '#7d2c00'], [.87, '#d06109'], [.94, '#ed971e'], [1, '#401404'],
    ]);
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fff5bb72';
    ctx.fill(new Path2D('M33 81 Q101 -38 216 49 Q124 33 33 81'));
    ctx.fillStyle = '#fffad9db';
    ctx.fill(new Path2D('M32 85 Q57 32 96 27 Q61 41 32 85'));
  });
  const surface = mesh(tea, new THREE.CircleGeometry(.196, 72),
    new THREE.MeshPhongMaterial({ map: liquid, specular: 0xffe28f }), 0, .257);
  surface.rotation.x = -Math.PI / 2;
  const steamTime = steam(tea);
  return time => {
    steamTime.value = time;
    // A shallow, damped surface tilt moves the window reflection inside the rim.
    const roll = Math.sin(3.21*time);
    surface.rotation.x = -Math.PI/2 + .012*roll + .004*Math.sin(8.12*time);
    surface.rotation.y = .016*Math.sin(1.62*time+.48);
    liquid.offset.set(.008*roll,.011*Math.cos(3.21*time));
  };
}

export function createObjects() {
  const book = new THREE.Group();
  const tea = new THREE.Group();
  const { open, setTitle, cover } = bindBook(book);
  const updateTea = pourTea(tea);
  return {
    book,
    tea,
    cover,
    setTitle,
    update(time, progress, desk) {
      updateTea(time);
      open(progress, desk);
    },
  };
}
