import template from './viewer.html?raw';
import {approved} from './released/manifest.json';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {startViewer} from './viewer.js';
import {selectedHero,wear,followHero} from './appearance.js';

// Only reviewed files get a URL. The actual GLB request waits for selection.
const urls=import.meta.glob('./released/*.glb',{query:'?url',import:'default',eager:true});
const models=approved.map(({file,title,triangles,bytes})=>({
  id:file.slice(0,-4),title,triangles,size:(bytes/1e6).toFixed(2),url:urls['./released/'+file]
}));
const page=new DOMParser().parseFromString(template,'text/html');
document.head.append(page.querySelector('style'));
document.body.append(page.querySelector('main'));
document.querySelector('#edition').textContent='游戏外观　·　当前浏览器';
document.querySelector('#back').hidden=false;
const apply=document.querySelector('#wear');
apply.parentElement.hidden=false;
let current;
function refresh(){
  const equipped=selectedHero()===current;
  apply.disabled=!current||equipped;
  apply.textContent=equipped?'✓ 已装备 · '+models.find(m=>m.id===current).title:'设为我的角色';
}
apply.onclick=()=>{
  if(wear(current))refresh();
  else apply.textContent='无法保存，请允许本地存储后重试';
};
followHero(refresh);
startViewer(models,MeshoptDecoder,selectedHero(),id=>{current=id;refresh();});
