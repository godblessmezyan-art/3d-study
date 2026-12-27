import {readFileSync,existsSync,mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {lab,samples,sha,unpack} from './glb.mjs';

const inbox=resolve(lab,'inbox');
mkdirSync(inbox,{recursive:true});
assert.equal(realpathSync(inbox),inbox,'No symlinked inbox');
for(const [id,meta] of Object.entries(samples)){
  assert.match(id,/^[a-z0-9-]+$/);
  assert.equal(meta.conversionAllowed,true);
  assert.equal(meta.license,'CC0-1.0');
  assert.equal(meta.download,'https://grab3d.com/dl/'+id+'-rigged/'+id+'-rigged.glb');
  const path=resolve(inbox,id+'.glb');
  const found=existsSync(path);
  const bytes=found?readFileSync(path):execFileSync('curl',[
    '-fsSL','--proto','=https','--proto-redir','=https','--max-time','180','--retry','1',meta.download
  ],{maxBuffer:64*1024*1024});
  assert.equal(sha(bytes),meta.sha256,'Recheck author and file before updating '+id);
  unpack(bytes);
  if(!found)writeFileSync(path,bytes,{flag:'wx'});
  console.log(id,found?'verified':'downloaded',bytes.length);
}
