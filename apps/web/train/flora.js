import * as T from 'three';
import { rushes } from './wildlife/rushes.js';
import { hill } from './heritage/hill.js';
import { hash, SIZE } from './land.js';
import {canopy, canopyMaterial, treeTint} from './wildlife/canopy.js';

const olive=new T.Color(0x4f6c38), lime=new T.Color(0xb1b85f);
const fir=new T.Color(0x285246), newGrowth=new T.Color(0x718337);
const ochre=new T.Color(0xc2772c), amber=new T.Color(0xf1bd59);
function groveTint(color,name,hue) {
  if(name==='cypress') return color.lerpColors(fir,newGrowth,.06+.61*hue);
  if(name==='stonepine') return color.lerpColors(fir,newGrowth,.43+.54*hue);
  if(hue>.91) return color.lerpColors(ochre,amber,(hue-.91)/.09);
  return color.lerpColors(olive,lime,hue*.88);
}

// Flatten and fracture each clast along a different bedding plane. Keep
// the lower volume intact so even steep slopes cut a natural silhouette.
function boulder(lod,variant) {
  const g=new T.IcosahedronGeometry(.53,lod?1:2);
  const v=g.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i), y=v.getY(i), z=v.getZ(i);
    const rough=1+.135*Math.sin(11*x+7*z+3*variant)*Math.cos(y*13-z*4);
    v.setXYZ(i,(x+.19*y)*rough,Math.min(.38,y*rough+.14*x)*.84,z*rough*(variant?.87:1.05));
  }
  g.computeVertexNormals();
  return g;
}

function stoneMaterial(crag) {
  const m=new T.MeshStandardMaterial({color:0x928e83,roughness:.93});
  if(crag) m.onBeforeCompile=shader=>{
    shader.uniforms.stone={value:crag};
    shader.vertexShader='varying vec3 vStone, vSlope;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vStone=position*.29+instanceMatrix[3].xyz*.23;
      vSlope=normal;
    `);
    shader.fragmentShader='uniform sampler2D stone; varying vec3 vStone,vSlope;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 w=vSlope*vSlope;
        vec3 rock=texture2D(stone,vStone.zy).rgb*w.x
                 +texture2D(stone,vStone.xz).rgb*w.y
                 +texture2D(stone,vStone.xy).rgb*w.z;
        diffuseColor.rgb*=clamp(vec3(dot(rock,vec3(2.3,5.2,1.5))),.38,1.5);
      `);
  };
  return m;
}

function palmShape(lod) {
  const points=[], colors=[];
  let seed=0;
  const random=()=>hash(seed++, 347);
  function face(a,b,c,tint) {
    const color=new T.Color(tint).multiplyScalar(.84+random()*.29);
    for (const p of [a,b,c]) {
      points.push(p[0],p[1],p[2]);
      const shade=p[3] ?? 1;
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
  }
  function ring(x,y,z,r,n,rough=0,h=0,light=1,angle=0) {
    return Array.from({length:n},(_,i)=>{
      const radius=r*(1+rough*(random()-.5)), a=angle+i/n*2*Math.PI;
      return [x+radius*Math.cos(a),y+h*(random()-.5),z+radius*Math.sin(a),light];
    });
  }
  function strip(bottom,top,color) {
    for (let i=0;i<bottom.length;i++) {
      const j=(i+1)%bottom.length;
      face(bottom[i],top[i],bottom[j],color);
      face(bottom[j],top[i],top[j],color);
    }
  }
  const rings=lod?4:11;
  let previous;
  for(let i=0;i<=rings;i++) {
    const u=i/rings;
    const trunk=ring(.084*u*u,.814*u-.03,.027*Math.sin(4*u),.018-.007*u,lod?4:8,.114,0,i%2?.71:1);
    if(previous) strip(previous,trunk,0x996537);
    previous=trunk;
  }
  for(let i=0;i<(lod===2?5:11);i++) {
    const a=2.4*i, dx=Math.sin(a), dz=Math.cos(a);
    const layers=lod===2?2:lod===1?4:10;
    const length=.27+.14*random();
    const droop=.23*random();
    let prior;
    for(let j=0;j<=layers;j++) {
      const s=j/layers;
      const x=.084+dx*length*s, z=-.02+dz*length*s, y=.775+.165*Math.sin(s*2.8)-droop*s;
      const w=.046*Math.sin(s*Math.PI)*(.75+.42*random());
      const row=[[x+dz*w,y-w*.55,z-dx*w,.71],[x-dz*w,y-w*.33,z+dx*w,1.24]];
      if (prior) {
        const tone=i%3===0?0xb6a839:i%2?0x47783b:0x87a843;
        face(prior[0],prior[1],row[1],tone);face(row[0],prior[0],row[1],tone);
      }
      prior=row;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createFlora(crag) {
  const rock=stoneMaterial(crag), up=new T.Vector3(0,1,0), normal=new T.Vector3();
  const material = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const foliage=canopyMaterial();
  const shore=material.clone(), clock={value:0};
  shore.onBeforeCompile=shader=>{
    shader.uniforms.windTime=clock;
    shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 anchor=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      float wind=sin(dot(anchor.xz,vec2(.392699,.19634954))+windTime*2.3);
      transformed.x+=.085*max(0.,position.y)*position.y*wind;
    `);
  };
  const geometry = new Map(), transform = new T.Object3D(), color = new T.Color();
  function plant(group,tile,name,low,data=tile[name]) {
    if (!data.length) return;
    const lod=Math.min(2,(tile.coverLod??tile.lod)+(low?1:0));
    const column=name==='cypress', parasol=name==='stonepine';
    const cutout=column || parasol || ['broad','trees','grass','shrubs'].includes(name);
    const variant=tile.variant??(hash(tile.cx,tile.cz,65)>.48?1:0);
    const key=name+lod+variant;
    if (!geometry.has(key)) {
      const shape=cutout?canopy(name,lod,variant):name==='rocks'?boulder(lod,variant):name==='reeds'?rushes(lod,variant):palmShape(lod);
      geometry.set(key,shape);
    }
    const mesh=new T.InstancedMesh(geometry.get(key),cutout?foliage.material:name==='rocks'?rock:name==='reeds'?shore:material,data.length/6);
    mesh.name=name;
    for (let i=0; i<data.length; i+=6) {
      const x=data[i], y=data[i+1], z=data[i+2], size=data[i+3], yaw=data[i+4], hue=data[i+5];
      transform.position.set(x,y,z);
      const tree=name==='trees' || name==='broad' || column || parasol;
      const breadth=tree ? .87+(yaw%1)*.49 : name==='grass' ? 1.47:1;
      const depth=tree ? 1.07+(yaw%1)*.15:breadth;
      transform.rotation.set(0,yaw,tree?(yaw%1-.5)*(column?.047:.12):0);
      if(name==='rocks') {
        const stride=2<<tile.lod;
        const vertex=Math.round(x/stride)+(1+SIZE/stride)*Math.round(z/stride);
        normal.fromArray(tile.normals,vertex*3).normalize();
        transform.quaternion.setFromUnitVectors(up,normal);
        transform.rotateY(yaw);
        transform.position.addScaledVector(normal,-.129*size);
      }
      transform.scale.set(size*breadth,size*(.77+hue*.39),size*depth);
      transform.updateMatrix();
      mesh.setMatrixAt(i/6,transform.matrix);
      if(name==='shrubs') color.setRGB(.33+.45*hue,.79-hue*.24,.33+hue*.28);
      else if(column || parasol || (tile.dawn && name==='broad')) groveTint(color,name,hue);
      else if(tile.avenue) treeTint(color,hue);
      else if(tile.kind===3 && name==='trees') color.setRGB(1.67+hue,1.58+hue,3.37+hue);
      else if(tile.kind===2 && name==='broad') color.setRGB(.09+.12*hue,.43+.18*hue,.18+.42*hue);
      else if (name==='broad') treeTint(color,.07+.81*hue);
      else if (name==='trees') color.setRGB(.62+hue*.74,.88+hue*.36,1.34-hue*.88);
      else color.setRGB(.61+hue*.5,.72+hue*.37,.67+hue*.32);
      mesh.setColorAt(i/6,color);
    }
    mesh.castShadow=!low && !tile.lod && name!=='grass' && name!=='shrubs';
    mesh.receiveShadow=!tile.lod;
    if (name==='grass') {
      // Use short patches so frustum culling removes vegetation behind the
      // player. The remaining patches thin out gradually beyond the meadow.
      mesh.computeBoundingSphere();
      const center=new T.Vector3(), eye=new T.Vector3(), limit=low?33:62, full=mesh.count;
      mesh.onBeforeRender=(_,scene,camera)=>{
        center.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        const distance=center.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
        mesh.count=Math.floor(full*T.MathUtils.clamp((limit+24-distance)/32,0,1));
      };
    }
    group.add(mesh);
  }
  return {
    update(time,ox,oz){clock.value=time;foliage.update(time,ox,oz);},
    avenue(group,rows,low,dawn=false) {
      const bushes=[];
      // Ground-level borders break up the view between tree trunks.
      for(const [x,y,z,h,yaw,hue] of rows) {
        if(hue<.21 || Math.hypot(x,z)<72) continue;
        for(let j=0;j<3;j++) {
          const a=yaw+1.1*j;
          const u=x+Math.cos(a)*1.45, v=z+Math.sin(a)*1.45;
          const r=Math.hypot(u,v);
          const base=dawn && r<134 ? hill(r)+.139 : y;
          bushes.push(u,base,v,.78+h*.046,a,(hue+j*.18)%1);
        }
      }
      plant(group,{kind:0,lod:0},'shrubs',low,bushes);
      if(dawn) {
        // Preserve the planner's exact trunk and collision coordinates.
        const batches={cypress:[],stonepine:[],broad:[]};
        for(const [x,y,z,h,yaw,hue] of rows) {
          const r=Math.hypot(x,z);
          const boulevard=x>60 && Math.abs(z)<41;
          const species=boulevard || r<72 || (r>144 && hue<.29)?'cypress':
            r>144 && hue<.63?'stonepine':'broad';
          const height=species==='cypress'?h*1.38:species==='stonepine'?h*1.12:h;
          batches[species].push(x,y,z,height,yaw,(yaw*.61+hue)%1);
        }
        for(const [name,data] of Object.entries(batches))
          plant(group,{kind:0,lod:0,variant:0,avenue:true,dawn},name,low,data);
        return;
      }
      for(let variant=0;variant<2;variant++) {
        const data=rows.filter((_,i)=>i%2===variant).flat();
        plant(group,{variant,kind:0,lod:0,avenue:true},'broad',low,data);
      }
    },
    add(group,tile,low) {
      for (const name of ['trees','broad','rocks']) {
        const palm=name==='broad' && (tile.kind===4 || tile.kind===6);
        plant(group,tile,palm?'palms':name,low,tile[name]);
      }
      if(tile.stonepine?.length) plant(group,tile,'stonepine',low);
      if(tile.reeds?.length) plant(group,tile,'reeds',low);
      if(tile.shrubs?.length) plant(group,tile,'shrubs',low);
      if (tile.grass.length) {
        const patches=Array.from({length:16},()=>[]);
        const data=tile.grass;
        for(let i=0;i<data.length;i+=6) {
          const cell=Math.min(3, Math.floor(data[i]/32))+4*Math.min(3, Math.floor(data[i+2]/32));
          const patch=patches[cell];
          for(let j=0;j<6;j++) patch.push(data[i+j]);
        }
        for (const [i,patch] of patches.entries()) {
          // Instance count selects a prefix. Shuffle whole records once so
          // density falls evenly instead of wiping the patch from the east.
          for(let j=patch.length/6-1;j>0;j--) {
            const k=Math.floor(hash(tile.cx,tile.cz,i*8192+j)*(j+1));
            for(let c=0;c<6;c++){
              const a=6*j+c,b=6*k+c,tmp=patch[a];
              patch[a]=patch[b];patch[b]=tmp;
            }
          }
          plant(group,{...tile,variant:i%3===0?1:0},'grass',low,patch);
        }
      }
    },
    dispose() {
      for (const g of geometry.values()) g.dispose();
      foliage.dispose();material.dispose();rock.dispose();shore.dispose();
    }
  };
}
