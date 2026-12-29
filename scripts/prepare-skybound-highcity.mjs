// Optional authoring step. Run from the repository root. Keep full-resolution
// sources in the ignored workspace and only package Blender's derivatives.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {MeshoptDecoder} from '../apps/web/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
const dir='.tmp/regalia/';
fs.mkdirSync(dir,{recursive:true});
const {assets}=JSON.parse(fs.readFileSync(process.argv.includes('--bell')?'docs/bell-sources.json':'docs/highcity-sources.json'));
await MeshoptDecoder.ready;
for(const [id,{source,page,sha256,lodHashes=[]}] of Object.entries(assets)){
  [sha256,...lodHashes].forEach((hash,level)=>prepare(id,page,source.replace('lod0','lod'+level),hash,level));
}
function prepare(id,page,source,sha256,level){
  const tevy=page.startsWith('https://tevy.dev/');
  const suffix=level?'-'+level:'';
  const file=dir+(tevy?'tevy_':'')+page.split('/').pop()+suffix+'.glb';
  if(!fs.existsSync(file))execFileSync('curl',['-fLsS','--retry','2',source,'-o',file]);
  const input=fs.readFileSync(file);
  if(createHash('sha256').update(input).digest('hex')!==sha256)throw Error('Unexpected revision of '+id);
  if(!tevy)return;
  id+=suffix;
  // The stone kit is re-coloured in Blender. Decode its quantized geometry
  // and leave the KTX2 material sets in the archive.
  const n=input.readUInt32LE(12),j=JSON.parse(input.subarray(20,20+n)),bin=input.subarray(28+n);
  const out=Buffer.alloc(j.buffers[1].byteLength);
  const remap=new Map();
  j.bufferViews=j.bufferViews.filter((v,i)=>{
    const a=v.extensions?.EXT_meshopt_compression;
    if(!a)return false;
    MeshoptDecoder.decodeGltfBuffer(out.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),
      a.count,a.byteStride,bin.subarray(a.byteOffset||0,(a.byteOffset||0)+a.byteLength),a.mode,a.filter);
    v.buffer=0;
    delete v.extensions;
    remap.set(i,remap.size);
    return true;
  });
  for(const a of j.accessors)a.bufferView=remap.get(a.bufferView);
  j.buffers=[{uri:id+'.bin',byteLength:out.length}];
  j.materials=j.materials.map(({name})=>({name:name.replace(/_l(od)?[12]$/,'')}));
  for(const mesh of j.meshes)for(const p of mesh.primitives)delete p.attributes.COLOR_0;
  for(const k of ['images','textures','samplers','animations'])delete j[k];
  j.extensionsRequired=j.extensionsUsed=['KHR_mesh_quantization'];
  fs.writeFileSync(dir+id+'.bin',out);
  fs.writeFileSync(dir+id+'.gltf',JSON.stringify(j));
}
