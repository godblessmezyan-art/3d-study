import * as T from 'three';

const vec = (x, y, z) => new T.Vector3(x, y, z);
const up = vec(0, 1, 0);

// Cut glass uses an analytic reflection of the warm window and dark cabin.
// The lower lattice catches bright facets without a second scene render.
function crystal() {
  const profile = [
    [0, .002], [.086, .002], [.102, .008], [.107, .018], [.107, .036],
    [.117, .075], [.124, .118], [.12, .147], [.1, .201], [.063, .274],
    [.05, .315], [.049, .35], [.056, .376], [.062, .382], [.062, .387],
    [.056, .391], [.048, .388], [.045, .376],
  ].map(([x, y]) => new T.Vector2(x, y));
  const glass = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 n, eye;
      varying vec2 cut;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        eye = cameraPosition - world.xyz;
        n = mat3(modelMatrix) * normal;
        cut = vec2(uv.x,position.y);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 n, eye;
      varying vec2 cut;
      void main() {
        vec3 norm = normalize(n), dir = normalize(eye);
        float rim = pow(1. - clamp(dot(norm,dir),0.,1.), 2.);
        vec3 r = reflect(-dir,norm);
        float a = cut.x * 37.699, y = cut.y;
        float lattice = max(abs(cos(a + 60.*y)), abs(cos(a - 60.*y)));
        float diamond = smoothstep(.97,1.,lattice) * smoothstep(.045,.06,y) * (1.-smoothstep(.18,.22,y));
        float flash = pow(max(0.,dot(r,normalize(vec3(-.84,.26,.47)))),16.);
        float stripe = 1.-smoothstep(.012,.14,abs(r.x+.46));
        float line = 1.-smoothstep(.001,.005, min(abs(y-.157),abs(y-.031)));
        float shine = clamp(rim + flash + .92*stripe + .68*line + .49*diamond,0.,1.);
        vec3 hue = mix(vec3(.28,.14,.07),vec3(1.,.74,.41),.62 + .3*r.y);
        hue = mix(hue,vec3(1.,.97,.83),shine);
        gl_FragColor = vec4(hue, .18 + .79*shine);
      }
    `,
  });
  return new T.Mesh(new T.LatheGeometry(profile, 40), glass);
}

// All three shoots, branchlets, leaves and blossoms share the same vertex-colour mesh.
function bouquet() {
  const positions = [], colours = [], triangles = [];
  function vertex(v, c) {
    positions.push(v.x, v.y, v.z);
    colours.push(c.r, c.g, c.b);
    return positions.length / 3 - 1;
  }
  function stem(points, radius) {
    const curve = new T.CatmullRomCurve3(points);
    const tube = new T.TubeGeometry(curve, points.length * 2, radius, 5);
    const offset = positions.length / 3, green = new T.Color(0x8d8842);
    const p = tube.attributes.position;
    for (let i = 0; i < p.count; i++) vertex(vec().fromBufferAttribute(p,i), green);
    for (const id of tube.index.array) triangles.push(offset + id);
    return curve;
  }

  // Fold each petal across a raised centre vein; leaves taper to a point.
  function blade(origin, axis, side, normal, length, leaf) {
    const root = new T.Color(leaf ? 0x5f682d : 0xeeb879);
    const face = new T.Color(leaf ? 0x97ab53 : 0xfff4e6).multiplyScalar(leaf ? 1 : 1.55);
    const tip = new T.Color(leaf ? 0xdfde86 : 0xfffdf1).multiplyScalar(leaf ? 1 : 1.9);
    const point = (x, y, z, c) => vertex(origin.clone().addScaledVector(axis, length*x)
      .addScaledVector(side, length*y).addScaledVector(normal, length*z), c);
    const w = leaf ? .19 : .46;
    const b = point(0, 0, 0, root);
    const l = point(.55, -w, leaf ? .2 : .35, face);
    const m = point(.62, 0, leaf ? .29 : .16, tip);
    const r = point(.55, w, leaf ? .2 : .35, face);
    const t = point(1, 0, leaf ? .01 : .38, tip);
    triangles.push(b,m,r, b,l,m);
    if (leaf) triangles.push(m,t,r, m,l,t);
    else {
      const a = point(.89, -.32, .34, tip), c = point(.89, .32, .34, face);
      triangles.push(m,l,a, m,a,t, m,t,c, m,c,r);
    }
  }
  function flower(center, radius, angle) {
    const normal = vec(.66*Math.sin(angle), .52 + .43*Math.cos(angle), .72).normalize();
    const x = up.clone().cross(normal).normalize(), y = normal.clone().cross(x);
    const pollen = new T.Color(0xffbd31).multiplyScalar(1.4);
    const peak = vertex(center.clone().addScaledVector(normal, radius*.36), new T.Color(0xffea73));
    for (let i = 0; i < 6; i++) {
      const theta = angle + i * Math.PI / 3;
      const axis = x.clone().multiplyScalar(Math.cos(theta)).addScaledVector(y, Math.sin(theta));
      vertex(center.clone().addScaledVector(axis,radius*.32).addScaledVector(normal,radius*.17),pollen);
      triangles.push(peak, peak+1+i, peak+1+(i+1)%6);
    }
    for (let i = 0; i < 6; i++) {
      const theta = angle + i * Math.PI / 3;
      const axis = x.clone().multiplyScalar(Math.cos(theta)).addScaledVector(y, Math.sin(theta));
      blade(center, axis, normal.clone().cross(axis), normal, radius*(1+.09*Math.sin(i+angle)), false);
    }
  }
  function shoot(x, y, z, angle) {
    const main = stem([vec(-x*.36,.03,-z),vec(-x*.08,.26,0),vec(.13*x,.4,z*.15),
      vec(x*.54, .4 + (y-.4)*.61, z*.36),vec(x,y,z)],.0037);
    flower(main.getPoint(1),.032,angle);
    for (let i = 0; i < 4; i++) {
      const sign = i % 2 ? 1 : -1;
      const base = main.getPoint(.54 + i*.084);
      const bud = main.getPoint(.75 + i*.065).add(vec(.052*sign,-.013,.055*Math.sin(angle+2*i)));
      stem([base, base.clone().lerp(bud,.55).add(vec(0,.016,0)), bud],.0021);
      flower(bud,.016 + i*.003,angle + i*1.68);
      const axis = vec(sign, .55 + i*.15, .7*Math.cos(i+angle)).normalize();
      blade(base,axis,vec(0,-.5,.87).cross(axis).normalize(),vec(0,.7,.7),.08-i*.008,true);
    }
  }
  shoot(-.145,.637,.024,-1.04);
  shoot(.038,.763,-.035,.19);
  shoot(.142,.673,.06,1.39);
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide }));
}

function footprint() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const ctx = tile.getContext('2d');
  ctx.translate(60,64);
  ctx.rotate(.65);
  function glow(x, w, h, colour) {
    ctx.save();
    ctx.translate(x,0);
    ctx.scale(w,h);
    const g = ctx.createRadialGradient(0,0,.1,0,0,1);
    g.addColorStop(0,colour);
    g.addColorStop(1,'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  glow(57,88,35,'#240f028a');
  glow(0,39,38,'#100701d6');
  glow(42,28,13,'#ffce76b5');
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  const shadow = new T.Mesh(new T.PlaneGeometry(.68,.68),
    new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.1275,.001,.1133);
  shadow.renderOrder = -1;
  return shadow;
}

export function createFlowers() {
  const group = new T.Group();
  const sprigs = bouquet();
  group.add(footprint(),sprigs,crystal());
  group.userData.update = time => { sprigs.rotation.z = .009*Math.sin(time*1.9) + .004*Math.sin(time*3.1); };
  return group;
}
