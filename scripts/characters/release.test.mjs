import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {verifyRelease,characterRelease} from './release.mjs';
import {root} from './glb.mjs';

test('existing game assets are accounted for',()=>verifyRelease(resolve(root,'apps/web/train')));
test('an unapproved asset stops a release even when Git ignores it',t=>{
  const dir=mkdtempSync(resolve(tmpdir(),'skybound-release-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=resolve(dir,'characters/released'),models=resolve(dir,'ecology/models');
  mkdirSync(store,{recursive:true});mkdirSync(models,{recursive:true});
  const manifest=approved=>writeFileSync(resolve(store,'manifest.json'),JSON.stringify({approved}));
  manifest([]);
  assert.equal(verifyRelease(dir),0);
  writeFileSync(resolve(store,'test.glb'),'unapproved');
  assert.throws(()=>verifyRelease(dir),/Unapproved/);
  const item={file:'test.glb',author:'test',source:'local',license:'pending',reviewedBy:'test',
    evidence:'local',conversionAllowed:true,publicWebAllowed:true,repositoryAllowed:true};
  manifest([item]);
  assert.throws(()=>verifyRelease(dir),/license/);
  item.license='fixture';
  for(const flag of ['publicWebAllowed','repositoryAllowed','conversionAllowed']){
    manifest([{...item,[flag]:false}]);
    assert.throws(()=>verifyRelease(dir),/permission/);
  }
  manifest([item]);
  assert.throws(()=>verifyRelease(dir),/Unreviewed change/);
  manifest([]);
  rmSync(resolve(store,'test.glb'));
  writeFileSync(resolve(models,'surprise.glb'),'unreviewed');
  assert.throws(()=>verifyRelease(dir),/Unreviewed ecology/);
  const plugin=characterRelease(dir);
  assert.throws(()=>plugin.load.call({error:msg=>{throw Error(msg)}},'D:/character-lab/exports/test.glb?url'),/private/);
});
