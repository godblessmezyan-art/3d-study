// Server-only. The browser keeps a private capability, never editable stats.
// Coalesce updates per profile and atomically replace the last complete file.
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {readFileSync,mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {WORLD_ID} from '../atlas.js';
import {newProgress} from './growth.js';

export function createProfiles(directory=process.env.SKYBOUND_PROFILES||join(homedir(),'.skybound','profiles',WORLD_ID)){
  const open=new Map();
  function acquire(ticket) {
    let id,learn,pending;
    if(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(ticket)){
      if(open.has(ticket)) {
        const active=open.get(ticket);
        active.users++;
        return active;
      }
      try {
        learn=JSON.parse(readFileSync(join(directory,ticket+'.json'),'utf8'));
        id=ticket;
      } catch(error) {
        if(error.code!=='ENOENT')console.error('Cannot read magic profile',error.code);
      }
    }
    id??=randomUUID();
    learn??=newProgress();
    // Old profiles only chose a weapon style. Never infer a vocation from it.
    learn.vocation??=null;
    learn.attributes.strength??=0;
    const path=join(directory,id+'.json');
    function flush(){
      if(!pending)return;
      clearTimeout(pending);
      pending=null;
      try {
        mkdirSync(directory,{recursive:true,mode:0o700});
        writeFileSync(path+'.tmp',JSON.stringify(learn),{mode:0o600});
        renameSync(path+'.tmp',path);
      } catch(error) {console.error('Cannot save magic profile',error.code);}
    }
    const profile={id,learn,users:1,save(){pending??=setTimeout(flush,250);},
      close(){flush();if(!--profile.users)open.delete(id);}};
    open.set(id,profile);
    return profile;
  }
  return {acquire};
}
