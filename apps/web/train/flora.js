import * as T from 'three';
import { rushes } from './wildlife/rushes.js';
import { hill } from './heritage/hill.js';
import { hash, SIZE, WATER } from './land.js';
import {canopy, canopyMaterial, treeTint} from './wildlife/canopy.js';
import {boulders} from './geology/boulders.js';

const olive=new T.Color(0x4f6c38), lime=new T.Color(0xb1b85f);
const fir=new T.Color(0x285246), newGrowth=new T.Color(0x718337);
const ochre=new T.Color(0xc2772c), amber=new T.Color(0xf1bd59);
function groveTint(color,name,hue) {
  if(name==='cypress') return color.lerpColors(fir,newGrowth,.06+.61*hue);
  if(name==='stonepine') return color.lerpColors(fir,newGrowth,.43+.54*hue);
  if(hue>.91) return color.lerpColors(ochre,amber,(hue-.91)/.09);
  return color.lerpColors(olive,lime,hue*.88);
}

// Shared, indexed Blender reductions. No change to the worker's scatter,
// transforms, collision radii or the number of batches per tile.
export function boulder(lod,variant) {
  const [positions,tint,indices]=boulders[variant][lod];
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions.map(v=>v/10000),3));
  g.setAttribute('color',new T.Uint8BufferAttribute(tint,3,true));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// A fan of five flowers shares one surveyed root and the reed wind shader.
function wildflowers(variant,drift=false,distant=false) {
  const points=[], colors=[], normals=[];
  function face(a,b,c,color) {
    points.push(...a,...b,...c);
    for(let i=0;i<3;i++){
      colors.push(...color);
      normals.push(0,1,0);
    }
  }
  for(let i=0;i<(drift?4:5);i++){
    const angle=i*2.4, radius=.17+i*.12;
    const x=radius*Math.cos(angle),z=radius*Math.sin(angle);
    const h=.55+.42*hash(i,variant,613);
    const center=[x,h,z], green=[.18,.55,.066];
    if(distant) {
      // At 120+ metres a folded crown covers the same pixels as six petals.
      face([0,-.08,0],[x+.04,h,z],[x-.04,h,z],green);
      face([x-.22,h,z-.12],[x+.22,h+.03,z-.14],[x,h+.16,z+.24],[1.21,1.18,1.03]);
      continue;
    }
    face([0,-.14,0],[x+.017,h,z],[x-.017,h,z],green);
    face([0,-.14,0],[x,h,z-.017],[x,h,z+.017],green);
    face([x*.37,h*.37,z*.37],[x+.2,h*.67,z+.1],[x*.51,h*.54,z*.51],green);
    for(let k=0;k<6;k++){
      const a=angle+k*Math.PI/3;
      const scale=drift?.155:.085;
      const tip=t=>[x+scale*Math.cos(t),h+(drift?.081:.036),z+scale*Math.sin(t)];
      face(center,tip(a+.48),tip(a-.48),[1.25,1.19,1.02]);
    }
    face([x-.032,h+.018,z-.022],[x,h+.022,z+.032],[x+.032,h+.018,z-.022],[1.2,.45,.03]);
  }
  const g=new T.BufferGeometry();
  for(const [key,list] of Object.entries({position:points,color:colors,normal:normals}))
    g.setAttribute(key,new T.Float32BufferAttribute(list,3));
  return g;
}

function stoneMaterial(crag,valley) {
  const m=new T.MeshStandardMaterial({color:0xaba69e,vertexColors:true,roughness:.93});
  if(crag) m.onBeforeCompile=shader=>{
    shader.uniforms.stone=crag.color;
    shader.uniforms.stoneXYH=crag.relief;
    shader.uniforms.stoneReady=crag.ready;
    shader.uniforms.valley=valley;
    shader.vertexShader='varying vec3 vStone, vSlope; varying float vBank;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 site=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      vStone=site*.5;
      vSlope=inverseTransformDirection(transformedNormal,viewMatrix);
      vBank=site.y-(${WATER.toFixed(2)});
    `);
    shader.fragmentShader='uniform sampler2D stone,stoneXYH; uniform float valley,stoneReady; varying vec3 vStone,vSlope; varying float vBank;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 w=vSlope*vSlope; w*=w;
        w/=max(.0001,dot(w,vec3(1.)));
        vec4 rock=texture2D(stone,vStone.zy)*w.x
                 +texture2D(stone,vStone.xz)*w.y
                 +texture2D(stone,vStone.xy)*w.z;
        float grain=clamp(dot(rock.rgb,vec3(1.45,4.23,.62)),.14,1.9);
        float wetBank=1.-smoothstep(.07,.58+.17*valley,vBank+.23*(grain-1.));
        diffuseColor.rgb*=mix(1.,grain,stoneReady)*mix(.57,1.,smoothstep(-.05,.65,vSlope.y));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.48,.53),wetBank);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(mix(roughnessFactor,rock.a,stoneReady),.24,wetBank);
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 x=texture2D(stoneXYH,vStone.zy).rg-.5;
        vec2 y=texture2D(stoneXYH,vStone.xz).rg-.5;
        vec2 z=texture2D(stoneXYH,vStone.xy).rg-.5;
        vec3 g=vec3(0.,x.yx)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z,0.)*w.z;
        vec3 bump=mat3(viewMatrix)*g;
        normal=normalize(normal+stoneReady*2.75*(bump-normal*dot(normal,bump)));`);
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

export function createFlora(crag,valley={value:0}) {
  const rock=stoneMaterial(crag,valley), up=new T.Vector3(0,1,0), normal=new T.Vector3();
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
  const detail=new WeakMap();
  function shapeFor(name,lod,variant,cutout) {
    const key=name+lod+variant;
    if (!geometry.has(key)) {
      const shape=cutout?canopy(name,lod,variant):
        name==='shingle'?boulder(2,variant).scale(.93,.58,.84):
        name==='flowers'||name==='blossom'?wildflowers(variant,name==='blossom',lod>0 && name==='blossom'):
        name==='rocks'?boulder(lod,variant):name==='reeds'?rushes(lod,variant):palmShape(lod);
      geometry.set(key,shape);
    }
    return geometry.get(key);
  }
  function plant(group,tile,name,low,data=tile[name]) {
    if (!data.length) return;
    const lod=Math.min(2,(tile.coverLod??tile.lod)+(low?1:0));
    const column=name==='cypress', parasol=name==='stonepine';
    const cutout=column || parasol || ['willow','broad','trees','grass','shrubs'].includes(name);
    const variant=tile.variant??(hash(tile.cx,tile.cz,65)>.48?1:0);
    const stone=name==='rocks'||name==='shingle';
    const bloom=name==='flowers'||name==='blossom';
    const finish=cutout?foliage.material:stone?rock:name==='reeds'||bloom?shore:material;
    const mesh=new T.InstancedMesh(shapeFor(name,lod,variant,cutout),finish,data.length/6);
    mesh.name=name;
    const distant=tile.coverLod===2 && !bloom;
    // A prefix of this stable permutation retains a cross-section of
    // species tints and sizes instead of clearing a row along a tile edge.
    const order=distant?Array.from({length:mesh.count},(_,i)=>i):null;
    if(distant) for(let j=order.length-1;j>0;j--) {
      const k=Math.floor(hash(tile.cx,tile.cz,1701+j)*(j+1));
      [order[j],order[k]]=[order[k],order[j]];
    }
    for (let i=0; i<data.length; i+=6) {
      const x=data[i], y=data[i+1], z=data[i+2], size=data[i+3], yaw=data[i+4], hue=data[i+5];
      transform.position.set(x,y,z);
      const tree=name==='trees' || name==='broad' || name==='willow' || column || parasol;
      const grass=name==='grass' && tile.dawn;
      const breadth=tree ? .87+(yaw%1)*.49 : grass?1.18+(yaw%1)*1.47:name==='grass'?1.47:1;
      const depth=tree ? 1.07+(yaw%1)*.15:breadth;
      transform.rotation.set(0,yaw,tree?(yaw%1-.5)*(column?.047:.12):0);
      if(stone || (name==='grass' && tile.normals)) {
        const stride=2<<tile.lod;
        const vertex=Math.round(x/stride)+(1+SIZE/stride)*Math.round(z/stride);
        normal.fromArray(tile.normals,vertex*3).normalize();
        transform.quaternion.setFromUnitVectors(up,normal);
        transform.rotateY(yaw);
        if(stone) transform.position.addScaledVector(normal,(name==='shingle'?-.047:-.129)*size);
      }
      transform.scale.set(size*breadth,size*(.77+hue*.39),size*depth);
      transform.updateMatrix();
      const index=distant?order[i/6]:i/6;
      mesh.setMatrixAt(index,transform.matrix);
      if(name==='blossom') color.setHex(hue<.29?0xffbd58:hue<.47?0xb88bf2:hue<.58?0xfff6ea:hue<.73?0xe4718b:0x886bdd);
      else if(name==='willow') color.setHex(hue<.4?0x82a93e:0x7ead64);
      else if(bloom) color.setHex(hue<.34?0xffca56:hue<.63?0xbcabff:0xfffae8);
      else if(name==='shingle') color.setRGB(.49+hue,.48+.8*hue,.43+.62*hue);
      else if(tile.dawn && name==='grass') color.setRGB(.34+.57*hue,.62+.31*hue,.47+.15*hue);
      else if(name==='shrubs') color.setRGB(.33+.45*hue,.79-hue*.24,.33+hue*.28);
      else if(column || parasol || (tile.dawn && name==='broad')) groveTint(color,name,hue);
      else if(tile.avenue) treeTint(color,hue);
      else if(tile.kind===3 && name==='trees') color.setRGB(1.67+hue,1.58+hue,3.37+hue);
      else if(tile.kind===2 && name==='broad') color.setRGB(.09+.12*hue,.43+.18*hue,.18+.42*hue);
      else if (name==='broad') treeTint(color,.07+.81*hue);
      else if (name==='trees') color.setRGB(.62+hue*.74,.88+hue*.36,1.34-hue*.88);
      else color.setRGB(.61+hue*.5,.72+hue*.37,.67+hue*.32);
      mesh.setColorAt(index,color);
    }
    const near=(tile.coverLod??tile.lod)===0;
    if(distant) {
      mesh.computeBoundingSphere();
      detail.get(group).push({mesh,full:mesh.count,low});
    }
    mesh.castShadow=!low && near && name!=='grass' && name!=='shrubs';
    mesh.receiveShadow=near;
    if(name==='blossom' && near){
      // Keep roots stable on the current tile when switching to the cheap crown.
      const farKey='blossom'+1+variant;
      if(!geometry.has(farKey)) geometry.set(farKey,wildflowers(variant,true,true));
      const close=mesh.geometry,far=geometry.get(farKey);
      const eye=new T.Vector3();
      mesh.computeBoundingSphere();
      mesh.onBeforeRender=(_,scene,camera)=>{
        eye.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        mesh.geometry=eye.distanceTo(camera.position)>98?far:close;
      };
    }
    if (bloom || name==='shingle') {
      mesh.castShadow=false;
      mesh.layers.set(1);
    }
    // The worker's horizontal range sets the maximum detail and owns all
    // placement. Select cheaper geometry above the valley without swapping
    // the instance buffers or changing the collision and landing surfaces.
    if(tile.cx!==undefined && lod<2 && !bloom && !['grass','shrubs','shingle'].includes(name)) {
      const levels=[];
      for(let i=lod;i<=2;i++) levels[i]=shapeFor(name,i,variant,cutout);
      mesh.computeBoundingSphere();
      const {center,radius}=mesh.boundingSphere;
      const small=stone||name==='reeds';
      const stagger=hash(tile.cx,tile.cz,423+name.length)*14;
      const range=Math.min(38,radius*.47)+stagger;
      detail.get(group).push({mesh,levels,lod,level:lod,center,small,near,low,
        close:range+(small?44:91),middle:range+(small?104:197)});
    }
    if (name==='grass' || name==='flowers') {
      // Use short patches so frustum culling removes vegetation behind the
      // player. The remaining patches thin out gradually beyond the meadow.
      mesh.computeBoundingSphere();
      const center=new T.Vector3(), eye=new T.Vector3(), limit=bloom?25:low?33:62, full=mesh.count;
      mesh.onBeforeRender=(_,scene,camera)=>{
        center.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        const distance=center.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
        mesh.count=Math.floor(full*T.MathUtils.clamp((limit+24-distance)/32,0,1));
      };
    }
    group.add(mesh);
  }
  return {
    palms:material,shore,rock,
    focus(group,x,y,z) {
      const cover=detail.get(group);
      if(!cover?.length) return;
      if(cover[0].full) {
        const d=Math.hypot(x-SIZE*.5,z-SIZE*.5),low=cover[0].low;
        const density=1-T.MathUtils.smoothstep(d,low?395:498,low?554:702);
        for(const {mesh,full} of cover) {
          mesh.count=Math.round(full*density);
          mesh.visible=mesh.count>0;
        }
        return;
      }
      for(const item of cover) {
        const {mesh,center,small,lod,level,levels,near,low}=item;
        const d=Math.hypot(x-center.x,y-center.y,z-center.z);
        // Separate enter/exit distances keep banking and hovering stable.
        const wanted=d<item.close+(level===0?12:0)?0:d<item.middle+(level<=1?17:0)?1:2;
        item.level=Math.max(lod,wanted);
        mesh.geometry=levels[item.level];
        mesh.castShadow=!low && near && (!small || item.level<2);
      }
    },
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
      detail.set(group,[]);
      const ordinary=tile.mixed?{...tile,kind:0}:tile;
      for(const name of ['trees','broad','rocks'])plant(group,ordinary,name,low,tile[name]);
      if(tile.palms?.length)plant(group,tile,'palms',low,tile.palms);
      if(tile.firs?.length)plant(group,{...tile,kind:3},'trees',low,tile.firs);
      if(tile.canopy?.length)plant(group,{...tile,kind:2},'broad',low,tile.canopy);
      if(tile.stonepine?.length) plant(group,tile,'stonepine',low);
      if(tile.willow?.length) plant(group,tile,'willow',low);
      if(tile.blossom?.length && (!low || !tile.coverLod)) plant(group,tile,'blossom',low);
      if(tile.reeds?.length) plant(group,tile,'reeds',low);
      if(!low && tile.shingle?.length) plant(group,tile,'shingle',low);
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
          const local={...tile,variant:i%3===0?1:0};
          plant(group,local,'grass',low,patch);
          // Reuse surveyed grass positions, including the farm exclusion
          // mask. Cluster in patches and avoid waterways and footpaths.
          if(tile.dawn && !low && patch.length){
            const flowers=[];
            for(let j=0;j<patch.length;j+=6) {
              const y=patch[j+1],size=patch[j+3],hue=patch[j+5];
              if(size<.32 || y<WATER+.51 || hue>.19) continue;
              flowers.push(patch[j],y,patch[j+2],size*1.52,patch[j+4],(hue*5.2+i*.37)%1);
            }
            plant(group,local,'flowers',low,flowers);
          }
        }
      }
    },
    dispose() {
      for (const g of geometry.values()) g.dispose();
      foliage.dispose();material.dispose();rock.dispose();shore.dispose();
    }
  };
}
