import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const existing=JSON.parse(readFileSync(new URL('./ecology-baseline.json',import.meta.url),'utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const regular=path=>{
  assert(lstatSync(path).isFile()&&realpathSync(path)===path,'Expected regular local file: '+path);
  return readFileSync(path);
};

export function verifyRelease(root){
  root=realpathSync(root);
  const released=resolve(root,'characters/released');
  const {approved}=JSON.parse(regular(resolve(released,'manifest.json')));
  assert(Array.isArray(approved),'Expected approved array');
  const names=new Set(['manifest.json']);
  for(const a of approved){
    assert(/^[a-z0-9][a-z0-9-]*\.glb$/.test(a.file)&&!names.has(a.file),'Invalid or duplicate filename');
    for(const field of ['author','source','license','evidence','reviewedBy']){
      const s=a[field];
      assert(typeof s==='string'&&s.trim()&&!/^(unknown|pending|tbd|n\/a|未知|未确认|待定)$/i.test(s.trim()),
        'Missing '+field+' for '+a.file);
    }
    for(const flag of ['conversionAllowed','publicWebAllowed','repositoryAllowed']){
      assert.equal(a[flag],true,'Missing permission: '+flag);
    }
    const bytes=regular(resolve(released,a.file));
    assert.equal(digest(bytes),a.sha256,'Unreviewed change to '+a.file);
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    assert.equal(bytes.readUInt32LE(4),2);
    assert.equal(bytes.readUInt32LE(8),bytes.length);
    const g=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    assert(g.skins?.length&&g.animations?.length&&g.meshes?.length,'Incomplete character');
    assert(![...g.buffers,...(g.images||[])].some(x=>'uri' in x),'External dependencies');
    names.add(a.file);
  }
  for(const file of readdirSync(released))assert(names.has(file),'Unapproved file: '+file);
  // ecology/view.js imports every GLB here, even ones that never spawn.
  const folder=resolve(root,'ecology/models');
  for(const file of readdirSync(folder).filter(n=>/\.glb$/i.test(n))){
    assert.equal(digest(regular(resolve(folder,file))),existing[file],
      'Unreviewed ecology GLB: '+file+'. Keep new characters in the lab until approved.');
  }
  return approved.length;
}

export function characterRelease(root){
  return {
    name:'skybound-character-release',
    enforce:'pre',
    apply:'build',
    buildStart(){verifyRelease(root);},
    load(id){
      if(/(?:^|[\\/])character-lab[\\/]/i.test(id))this.error('Character lab imports are private');
      return null;
    }
  };
}
