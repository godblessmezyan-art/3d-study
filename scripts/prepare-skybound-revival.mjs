import {MeshoptDecoder} from '../apps/web/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import fs from 'node:fs';
// Optional asset preparation, independent of Vite, verification and deployment.
// Only use the reviewed CC0 inputs. Rebuilding never needs project credentials.
const base='.tmp/revival/';
fs.mkdirSync(base,{recursive:true});
const {sources}=JSON.parse(fs.readFileSync('docs/revival-sources.json'));
for(const [name,{source,sha256}] of Object.entries(sources)){
  const file=base+name+'.glb';
  if(!fs.existsSync(file))execFileSync('curl',['--retry','2','--fail','--location',source,'--output',file]);
  if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==sha256)
    throw Error('Unexpected source revision for '+name);
}
fs.copyFileSync('apps/web/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js',base+'basis.cjs');
const basis=createRequire(import.meta.url)(resolve(base+'basis.cjs'));
await MeshoptDecoder.ready;
for(const id of ['ghost','goblin']){
 const input=fs.readFileSync('.tmp/revival/'+id+'.glb'),n=input.readUInt32LE(12);
 const j=JSON.parse(input.subarray(20,20+n)),bin=input.subarray(28+n),out=Buffer.alloc(j.buffers[1].byteLength);
 for(const v of j.bufferViews){
  const a=v.extensions?.EXT_meshopt_compression;
  if(!a)continue;
  MeshoptDecoder.decodeGltfBuffer(out.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),a.count,a.byteStride,bin.subarray(a.byteOffset||0,(a.byteOffset||0)+a.byteLength),a.mode,a.filter);
  delete v.extensions;
 }
 j.buffers=[{uri:id+'.bin',byteLength:bin.length+out.length}];
 for(const v of j.bufferViews)if(v.buffer===1){v.buffer=0;v.byteOffset=(v.byteOffset||0)+bin.length}
 if(j.images){
 const B=await basis({wasmBinary:fs.readFileSync('apps/web/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm')});B.initializeBasis();
 const f=new B.KTX2File(bin.subarray(0,j.bufferViews[0].byteLength));
 const w=f.getWidth(),h=f.getHeight(),buf=new Uint8Array(w*h*4);
 if(!f.startTranscoding()||!f.transcodeImage(buf,0,0,0,13,0,-1,-1))throw Error('KTX2');
 fs.writeFileSync('.tmp/revival/pixels',buf);execFileSync('python',['-c',`from PIL import Image; Image.frombytes('RGBA',(${w},${h}),open('.tmp/revival/pixels','rb').read()).save('.tmp/revival/goblin.png')`]);
 f.close();f.delete();
 j.images=[{uri:'goblin.png'}];j.textures=[{source:0}];
 }
 j.extensionsRequired=j.extensionsUsed=['KHR_mesh_quantization'];
 fs.writeFileSync('.tmp/revival/'+id+'.bin',Buffer.concat([bin,out]));
 fs.writeFileSync('.tmp/revival/'+id+'.gltf',JSON.stringify(j));
}
