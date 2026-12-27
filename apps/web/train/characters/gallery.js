import template from './viewer.html?raw';
import {approved} from './released/manifest.json';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {startViewer} from './viewer.js';

// Only reviewed files get a URL. The actual GLB request waits for selection.
const urls=import.meta.glob('./released/*.glb',{query:'?url',import:'default',eager:true});
const models=approved.map(({file,title,triangles,bytes})=>({
  id:file.slice(0,-4),title,triangles,size:(bytes/1e6).toFixed(2),url:urls['./released/'+file]
}));
const page=new DOMParser().parseFromString(template,'text/html');
document.head.append(page.querySelector('style'));
document.body.append(page.querySelector('main'));
document.querySelector('#edition').textContent='角色展览　·　网页预览';
document.querySelector('#back').hidden=false;
startViewer(models,MeshoptDecoder);
