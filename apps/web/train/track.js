import * as T from 'three';
import { railXs, entry, sector } from './railway.js';

const span = 80;
const stone = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#534b43';
  g.fillRect(0,0,256,256);
  let u = 7123;
  const random = () => (u = Math.imul(48271,u)>>>0) / 4294967296;
  for(let i=0; i<4200; i++) {
    const x = random()*256, y = random()*256, r = 1+random()*4;
    g.fillStyle = 'hsl(33,9%,'+(22+random()*44)+'%)';
    g.beginPath();
    g.ellipse(x,y,r,r*.75,random()*3,0,Math.PI*2);
    g.fill();
    g.strokeStyle = '#2a282348';
    g.stroke();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
};

export function createTrack(scene) {
  const gravel = stone();
  const ballast = new T.MeshLambertMaterial({ map:gravel });
  const metal = new T.MeshPhongMaterial({color:0x898582,specular:0xffe5cf,shininess:42});
  const wood = new T.MeshLambertMaterial({color:0x654532});
  const post = new T.MeshLambertMaterial({color:0xf3deac});
  const cube = new T.BoxGeometry();
  const cache = new Map();
  function section(id, near) {
    const start = id*span;
    const group = new T.Group();
    const positions = [], uv = [], indices = [], rails = [], sleepers = [], markers = [];
    function strip(x0,x1,z,w,y) {
      const j = positions.length/3;
      for(const [x,zz] of [[x0,z],[x1,z+2]]) {
        for (const k of [-1,-.79,.79,1]) {
          positions.push(x+k*w, y-(Math.abs(k)===1 ? .235 : 0), zz);
          uv.push(k*1.2, zz*.55);
        }
      }
      for(let i=j; i<j+3; i++) indices.push(i,i+4,i+1,i+1,i+4,i+5);
    }
    for(let z=0; z<span; z+=2) {
      const a = railXs(start+z), b = railXs(start+z+2);
      for(let side=0;side<Math.max(a.length,b.length);side++) {
        const x0 = a[side] ?? a[0], x1 = b[side] ?? b[0];
        const mid = (x0+x1)*.5, gap = mid-(a[0]+b[0])*.5;
        if (side && gap < .03) continue;
        const yaw = Math.atan2(x1-x0,2), length = Math.hypot(x1-x0,2);
        strip(x0,x1,z,2.08,-.18+side*.005);
        for(const sign of [-1,1]) {
          rails.push([mid+sign*.78,-.05+side*.002,z+1,.086,.10,length+.01,yaw]);
        }
        if (near && (!side || gap > 1.6)) {
          for (const f of [1/6,.5,5/6]) {
            sleepers.push([x0+(x1-x0)*f,-.14+side*.006,z+2*f,2.55,.10,.22,yaw]);
          }
        }
      }
    }
    const turnout = -entry(sector(-start));
    if (turnout>=start && turnout<start+span) {
      const x = railXs(turnout)[0]+2.7, z = turnout-start;
      markers.push([x,.75,z,.105,2.05,.105,0],[x,1.64,z,.48,.48,.1,.78]);
    }
    const base = new T.BufferGeometry();
    base.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    base.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    base.setIndex(indices);
    base.computeVertexNormals();
    const bed = new T.Mesh(base,ballast);
    bed.receiveShadow = near;
    group.add(bed);
    for (const [list,mat] of [[rails,metal],[sleepers,wood],[markers,post]]) {
      if (!list.length) continue;
      const mesh = new T.InstancedMesh(cube,mat,list.length);
      const m = new T.Matrix4(), v = new T.Vector3();
      list.forEach(([x,y,z,w,h,d,yaw],i) => {
        m.makeRotationY(yaw).scale(v.set(w,h,d)).setPosition(x,y,z);
        mesh.setMatrixAt(i,m);
      });
      mesh.receiveShadow = near;
      group.add(mesh);
    }
    scene.add(group);
    return {group,near,remove(){
      scene.remove(group);
      base.dispose();
      for (const m of group.children) if (m.isInstancedMesh) m.dispose();
    }};
  }
  function update(x,z,ox,oz,low) {
    const center = Math.floor(z/span), range = low ? 5 : 8;
    const show = Math.abs(x) < 950;
    for(const [id,item] of cache) {
      if(!show || Math.abs(id-center)>range) { item.remove(); cache.delete(id); }
    }
    if(!show) return;
    for(let id=center-range; id<=center+range; id++) {
      const near = Math.abs(center-id) <= (low ? 1 : 2);
      let item = cache.get(id);
      if (item?.near !== near) {
        item?.remove();
        item = section(id,near);
        cache.set(id,item);
      }
      item.group.position.set(-ox,0,id*span-oz);
    }
  }
  return {update,dispose(){
    for(const item of cache.values()) item.remove();
    cache.clear();
    for(const x of [gravel,cube,ballast,metal,wood,post]) x.dispose();
  }};
}
