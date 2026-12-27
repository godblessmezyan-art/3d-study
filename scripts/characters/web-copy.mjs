/** Optional local tools only. Repack reviewed GLBs for the web, never publish them here. */
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {lab,pack,sha,samples,unpack} from './glb.mjs';

const tools=createRequire(resolve(lab,'research/package.json'));
const sharp=tools('sharp');
const cli=resolve(tools.resolve('gltfpack'),'../cli.js');
const out=resolve(lab,'publish');
mkdirSync(out,{recursive:true});
assert.equal(realpathSync(out),out);
let total=0;
for(const id of Object.keys(samples)){
  const path=resolve(lab,'exports',id+'-game');
  const {source,output}=JSON.parse(readFileSync(path+'.json'));
  const bytes=readFileSync(path+'.glb');
  assert.equal(sha(bytes),output.sha256);
  assert.equal(source.sha256,samples[id].sha256);
  const {doc,bin}=unpack(bytes);
  const base=doc.textures[doc.materials[0].pbrMetallicRoughness.baseColorTexture.index].source;
  const parts=[];
  let size=0;
  for(const [index,view] of doc.bufferViews.entries()){
    const start=view.byteOffset??0;
    let part=bin.subarray(start,start+view.byteLength);
    const image=doc.images.findIndex(i=>i.bufferView===index);
    if(image>=0){
      assert.equal(doc.images[image].mimeType,'image/jpeg');
      part=await sharp(part).resize(image===base?1280:768).jpeg({quality:image===base?83:78}).toBuffer();
    }
    view.byteOffset=size;
    view.byteLength=part.length;
    const pad=(4-part.length%4)%4;
    parts.push(part,Buffer.alloc(pad));
    size+=part.length+pad;
  }
  doc.buffers[0].byteLength=size;
  const src=resolve(out,id+'-textures.glb'),dst=resolve(out,id+'.glb');
  writeFileSync(src,pack(doc,Buffer.concat(parts)));
  execFileSync(process.execPath,[cli,'-i',src,'-o',dst,'-cc','-ce','ext','-kn','-km','-vp','16','-vt','14','-af','0']);
  const data=readFileSync(dst);
  total+=data.length;
  console.log(id,data.length,sha(data));
}
console.log('Total bytes',total);
