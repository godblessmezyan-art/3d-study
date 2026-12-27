import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export const here=dirname(fileURLToPath(import.meta.url)), root=resolve(here,'../..');
export const lab=resolve(root,'../character-lab');
export const samples=JSON.parse(readFileSync(resolve(here,'sources.json'),'utf8'));
export const web=createRequire(resolve(root,'apps/web/package.json'));
export const T=await import(pathToFileURL(resolve(dirname(web.resolve('three')),'three.module.js')).href);
export const addon=name=>import(pathToFileURL(web.resolve('three/addons/'+name+'.js')).href);
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export function unpack(bytes){
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
  const end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,end));
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
  assert.equal(bytes.readUInt32LE(end)+end+8,bytes.length);
  assert.equal(doc.buffers.length,1);
  assert(!doc.buffers[0].uri && !doc.images?.some(i=>i.uri),'External dependency');
  return {doc,bin:bytes.subarray(end+8)};
}

export function pack(doc,bin){
  const json=Buffer.from(JSON.stringify(doc)), length=Math.ceil(json.length/4)*4;
  assert.equal(bin.length%4,0);
  const out=Buffer.alloc(28+length+bin.length,32);
  [0x46546c67,2,out.length,length,0x4e4f534a].forEach((n,i)=>out.writeUInt32LE(n,i*4));
  json.copy(out,20);
  out.writeUInt32LE(bin.length,20+length);
  out.writeUInt32LE(0x004e4942,24+length);
  bin.copy(out,28+length);
  return out;
}

// Three's image decoder needs a DOM. Only the in-memory rig probe skips materials.
// The standalone viewer separately exercises the unmodified file with WebGL.
export async function readRig(bytes){
  const {GLTFLoader}=await addon('loaders/GLTFLoader');
  const {doc,bin}=unpack(bytes);
  for(const m of doc.meshes)for(const p of m.primitives)delete p.material;
  delete doc.images; delete doc.textures; delete doc.materials;
  const gltf=await new GLTFLoader().parseAsync(pack(doc,bin).buffer,'');
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}
