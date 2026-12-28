import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {T,addon,root} from './glb.mjs';
import {heroes} from '../../apps/web/train/characters/appearance.js';
import {createTraveler} from '../../apps/web/train/traveler.js';
import {createArmMotion} from '../../apps/web/train/combat/arms.js';
import {createCompany} from '../../apps/web/train/characters/company.js';

const {MeshoptDecoder}=await addon('libs/meshopt_decoder.module');
const {GLTFLoader}=await addon('loaders/GLTFLoader');
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:'skipImages',loadTexture:()=>Promise.resolve(null)}));
const assets=new Map();
for(const id of [...heroes,'gear']){
  const path=id==='gear'?'combat/regalia.glb':'characters/released/'+id+'.glb';
  const bytes=readFileSync(resolve(root,'apps/web/train',path));
  const asset=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  assets.set(id,asset);
}
const point=n=>n.getWorldPosition(new T.Vector3());
const store={get:id=>assets.get(id),dispose(){}};

test('All six skinned players follow grip targets in a moving frame',()=>{
  for(const id of heroes){
    const actor=createTraveler('player',{...store,get:()=>assets.get(id)});
    actor.controlled=true;
    const motion=createArmMotion(actor);
    const train=new T.Group();
    train.position.set(241,110,-87);train.rotation.set(.2,-2.3,.05);train.add(actor.root);
    actor.root.rotation.y=1.52;
    actor.update(.016);
    const skin=actor.model.getObjectByProperty('isSkinnedMesh',true);
    assert.equal(skin.skeleton.bones.length,24);
    assert.notEqual(skin.skeleton,assets.get(id).scene.getObjectByProperty('isSkinnedMesh',true).skeleton);
    for(const weapon of ['sword','great','spear','shield','rifle','bow','staff','dual']){
      for(const t of [0,.2,.45,.7,1]){
        actor.update(.033,{speed:3});
        motion.pose(weapon,t,.45,true,false,0,1);
        actor.animate({wield:true});
        for(const limb of actor.limbs){
          const hand=point(actor.root.getObjectByName(limb.prefix+'Hand'));
          assert(Math.abs(point(limb.mount).distanceTo(hand)-.065)<1e-4,id+' '+weapon);
        }
      }
    }
    motion.rest();
    for(const [pose,params,expected] of [
      [{running:true,speed:6},{},'Run'],[{mode:'seat'},{},'Idle'],[{mode:'bike'},{},'Idle'],
      [{},{kind:'down',down:1},'Fall'],[{},{kind:'revive',down:.5},'Fall'],
      [{},{kind:'hit'},'Hit'],[{},{guard:1},'Threat'],[{},{},'Idle']
    ]){
      actor.update(.16,pose);actor.animate(params);train.updateMatrixWorld(true);
      assert.equal(actor.clip,expected);
      assert(skin.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
      if(pose.mode==='seat'){
        const knee=actor.root.worldToLocal(point(actor.root.getObjectByName('RightLeg')));
        assert(knee.z<-.21,id+' seated knee '+knee.z);
      }
    }
    actor.dispose();
  }
});

test('Nearby NPCs share assets, have independent actions, and respect draw budgets',()=>{
  const scene=new T.Scene(),company=createCompany(scene,store);
  const p={x:410,y:20,z:257,yaw:.2};
  const roles=['patrol','watch','bandit','swordsman','hunter','mage'];
  const frame=low=>company.begin(.016,p,256,256,low);
  frame(false);
  for(const role of roles)assert(company.show(role,role,p,'patrol'));
  assert.equal(new Set(company.stats().map(a=>a.model)).size,6);
  assert.equal(scene.children.length,6);
  assert(!company.show('cow','cow',p,'patrol'));
  assert(!company.show('far','watch',{...p,x:470},'attack'));
  assert.deepEqual(scene.children[0].position.toArray(),[154,20,1]);
  for(const [state,clip] of Object.entries({rest:'Idle',attack:'Strike',chase:'Run',dead:'Fall',warn:'Threat',hit:'Hit'})){
    frame(true);
    for(const role of roles)company.show(role,role,p,state);
    assert.equal(company.stats().length,5);
    assert(company.stats().every(a=>a.clip===clip));
  }
  company.dispose();assert.equal(scene.children.length,0);
});
