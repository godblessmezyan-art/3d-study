// Combat keeps a grounded collision proxy. The relay derives vertical travel
// from the same launch speed and gravity as local movement, never a submitted Y.
export const crouchDepth=.42;
export const jumpSpeed=mode=>mode==='field'?5.6:3.8;
export const stanceHeight=p=>p.crouched?-crouchDepth:p.hop||0;
export function combatStance(f,p,now){
  delete p.hop;
  if(!p.grounded||p.passing||p.mount||p.dropping||p.place||p.rest||!['field','walk'].includes(p.mode)){
    delete p.crouched;
    return;
  }
  if(p.crouched)p.running=false;
  if(!p.leap||!f.drawn||!f.health||now<f.rootUntil||['hit','down','revive','dodge'].includes(f.action?.kind))return;
  const v=jumpSpeed(p.mode);
  if(f.launched==null||now-f.launched>v/8.25*1000+90)f.launched=now;
  const t=(now-f.launched)/1000;
  p.hop=Math.max(0,t*(v-8.25*t));
  delete p.crouched;
}
