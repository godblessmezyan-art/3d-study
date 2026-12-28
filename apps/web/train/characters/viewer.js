import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export function startViewer(models,decoder,initial='armored-knight',onReady=()=>{}){
const $=q=>document.querySelector(q), canvas=$('canvas'), status=$('#load');
const labels={Idle:'待机',Stride:'行走',Run:'奔跑',Threat:'格挡',Strike:'攻击',Hit:'受击',Fall:'倒地'};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.03,50);
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(env,.04).texture;
scene.environmentIntensity=.72;
pmrem.dispose();env.dispose();
const orbit=new OrbitControls(camera,canvas);
orbit.enableDamping=true;
orbit.minDistance=.45;
orbit.maxDistance=8;
orbit.maxPolarAngle=Math.PI*.55;
const ground=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({opacity:.32}));
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
function light(color,intensity,x,y,z){
  const d=new T.DirectionalLight(color,intensity);
  d.position.set(x,y,z);scene.add(d);return d;
}
const key=light(0xffecd4,1.95,3,5,-3);
key.castShadow=true;
key.shadow.mapSize.set(1024,1024);
Object.assign(key.shadow.camera,{left:-2,right:2,bottom:-2,top:2,near:.1,far:12});
key.shadow.normalBias=.008;
light(0xa5d2ff,2,-2,3,2);
light(0xffe1c4,1,1,1,3);
const loader=new GLTFLoader();
if(decoder)loader.setMeshoptDecoder(decoder);
let model,mixer,action,helper,generation=0,clip='Idle',playing=true,speed=1,portrait=false;
const timeline=$('input');
function frame(close=false){
  portrait=close;
  const target=close?1.51:.86;
  orbit.target.set(0,target,0);
  const dist=Math.max(close?1.6:4.95,(close?.5:1.4)/camera.aspect);
  camera.position.set(.15*dist,target+.055*dist,-dist);
  orbit.update();
  $('#zoom').textContent=close?'全身':'近看';
}
function resize(){
  const {clientWidth:w,clientHeight:h}=canvas;
  renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.setViewOffset(w,h,0,h*.047,w,h);
  camera.updateProjectionMatrix();
  frame(portrait);
}
new ResizeObserver(resize).observe($('article'));
function mark(panel,id){
  for(const b of $(panel).children)b.setAttribute('aria-pressed',String(b.dataset.id===id));
}
function pause(value){
  playing=!value;$('#play').textContent=playing?'暂停':'播放';
}
function motion(name){
  if(!model)return;
  clip=name;mark('.actions',name);
  mixer.stopAllAction();
  action=mixer.clipAction(T.AnimationClip.findByName(model.animations,name)).reset().play();
  mixer.update(0);
  pause(false);
}
function release(old){
  old.scene.traverse(obj=>{
    if(!obj.isMesh)return;
    obj.geometry.dispose();obj.skeleton?.dispose();
    for(const map of Object.values(obj.material))if(map?.isTexture){
      map.dispose();map.image?.close?.();
    }
    obj.material.dispose();
  });
}
async function select(id){
  const token=++generation;
  onReady(null);
  const entry=models.find(m=>m.id===id);
  status.textContent='正在载入'+entry.title+'…';
  mark('nav',id);
  try{
    const next=entry.url?await loader.loadAsync(entry.url):
      await loader.parseAsync(Uint8Array.from(atob($('#data-'+id).textContent),c=>c.charCodeAt(0)).buffer,'');
    if(token!==generation){release(next);return;}
    if(model){
      mixer.stopAllAction();scene.remove(model.scene,helper);helper.dispose();release(model);
    }
    model=next;
    model.scene.traverse(o=>{
      if(o.isMesh){
        if(!o.material.map?.image||!o.material.normalMap?.image||!o.material.roughnessMap?.image)
          throw Error('未能读取完整贴图');
        o.castShadow=true;o.frustumCulled=false;
      }
    });
    scene.add(model.scene);
    helper=new T.SkeletonHelper(model.scene);
    helper.visible=$('#bones').getAttribute('aria-pressed')==='true';
    scene.add(helper);
    mixer=new T.AnimationMixer(model.scene);
    motion(clip);frame(portrait);
    $('h2').textContent=entry.title;
    $('#rank').textContent='NO. 0'+(models.indexOf(entry)+1)+'　/　'+id.toUpperCase().replaceAll('-',' ');
    $('#stats').textContent=entry.triangles.toLocaleString('en-US')+' 三角面　·　'+helper.bones.length+' 关节　·　'+entry.size+' MB';
    status.textContent='';
    onReady(id);
  }catch(err){
    if(token!==generation)return;
    status.textContent='预览失败　'+err.message;
    console.error(err);
  }
}
function button(panel,id,text,fn){
  const b=document.createElement('button');
  b.textContent=text;b.dataset.id=id;b.onclick=()=>fn(id);
  $(panel).append(b);return b;
}
models.forEach(({id,title},i)=>{
  const b=button('nav',id,title,select);
  const n=document.createElement('span');n.textContent='0'+(i+1);b.prepend(n);
});
for(const [id,title] of Object.entries(labels))button('.actions',id,title,motion);
$('#bones').onclick=e=>{
  if(helper)e.target.setAttribute('aria-pressed',String(helper.visible=!helper.visible));
};
$('#reset').onclick=()=>frame();
$('#zoom').onclick=()=>frame(!portrait);
$('#play').onclick=()=>pause(playing);
$('#speed').onclick=e=>{
  speed=speed===1?.5:speed===.5?.25:1;e.target.textContent=speed+'×';
};
timeline.oninput=()=>{
  if(!action)return;
  pause(true);action.time=Math.min(.99999,timeline.value/1000)*action.getClip().duration;
  mixer.update(0);
};
let last=performance.now();
renderer.setAnimationLoop(now=>{
  const dt=Math.min(.08,(now-last)/1000);
  last=now;
  if(action){
    if(playing)mixer.update(dt*speed);
    const length=action.getClip().duration;
    timeline.value=String(Math.round(action.time*1000/length));
    $('#time').textContent=action.time.toFixed(2)+' / '+length.toFixed(2)+' s';
  }
  orbit.update();
  renderer.render(scene,camera);
});
resize();
select(initial);
}
