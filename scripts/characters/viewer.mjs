import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {web,root,lab,samples,sha} from './glb.mjs';
const here=resolve(root,'apps/web/train/characters');

const {build}=await import(pathToFileURL(web.resolve('vite')));
const three=resolve(web.resolve('three'),'../..');
const [{output:[js]}]=await build({
  configFile:false,publicDir:false,
  resolve:{alias:[
    {find:/^three\/addons\//,replacement:resolve(three,'examples/jsm').replaceAll('\\','/')+'/'},
    {find:/^three$/,replacement:resolve(three,'build/three.module.js')}
  ]},
  build:{write:false,lib:{entry:resolve(here,'viewer.js'),formats:['iife'],name:'CharacterLab'}}
});
const catalog=[],parts=[];
for(const [id,meta] of Object.entries(samples)){
  const file=resolve(lab,'exports',id+'-game');
  const data=readFileSync(file+'.glb');
  const {source,output}=JSON.parse(readFileSync(file+'.json','utf8'));
  assert.equal(sha(data),output.sha256);
  assert.equal(meta.sha256,source.sha256);
  catalog.push({id,title:meta.title,triangles:output.triangles,size:(data.length/1e6).toFixed(2)});
  parts.push('<script type="application/octet-stream" id="data-'+id+'">'+data.toString('base64')+'</script>');
}
parts.push('<script type="application/json" id="catalog">'+JSON.stringify(catalog)+'</script>');
const page=readFileSync(resolve(here,'viewer.html'),'utf8')
  .replace('/*VIEWER*/',()=>js.code.replaceAll('</script','<\\/script')+
    '\nCharacterLab.startViewer(JSON.parse(document.getElementById("catalog").textContent));')
  .replace('<!--DATA-->',()=>parts.join('\n'));
writeFileSync(resolve(lab,'viewer.html'),page);
