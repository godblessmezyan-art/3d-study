// Desktop controls have their own storage. Never reinterpret a touch profile.
export const bindings={
  forward:['前进','KeyW'],back:['后退','KeyS'],left:['向左','KeyA'],right:['向右','KeyD'],
  sprint:['冲刺','ShiftLeft'],crouch:['蹲伏','ControlLeft'],jump:['跳跃','Space'],
  reload:['换弹','KeyR'],mode:['射击模式','KeyB'],swap:['切换武器','KeyL'],
  interact:['互动','KeyE'],attack:['攻击','KeyF'],block:['格挡','KeyQ'],dodge:['闪避','KeyX']
};
export const limits={
  sensitivity:[100,10,300],vertical:[100,10,200],ads:[80,10,200],fov:[76,55,100],
  scale:[100,75,130],opacity:[100,30,100],reticle:[100,60,170],resolution:[100,50,150]
};
export const choices={
  color:['#fff1c6','#73ffe4','#fb9468','#ffffff'],shape:['cross','dot','ring'],
  shadows:['auto','off','1024','2048']
};
export const keyName=code=>({ControlLeft:'Ctrl',ShiftLeft:'Shift',Space:'空格',
  BracketLeft:'[',BracketRight:']',Comma:',',Period:'.',Slash:'/'}[code]||code.replace(/^Key/,''));
// Only armed controls can override a letter. The hotbar and Escape stay reserved.
export const bindable=code=>/^(Key[A-Z]|ShiftLeft|ControlLeft|Space|BracketLeft|BracketRight|Comma|Period|Slash|Minus|Equal|Arrow(Up|Down|Left|Right))$/.test(code);
export const leftCode=code=>code==='ControlRight'?'ControlLeft':code==='ShiftRight'?'ShiftLeft':code;
export function desktopPreferences(raw){
  let data;
  try{data=JSON.parse(raw);}catch{}
  const result={bindings:{},fps:data?.fps===true,aa:data?.aa!==false};
  for(const [k,[fallback,min,max]] of Object.entries(limits)){
    result[k]=Number.isFinite(data?.[k])?Math.max(min,Math.min(max,data[k])):fallback;
  }
  for(const [k,values] of Object.entries(choices))result[k]=values.includes(data?.[k])?data[k]:values[0];
  const keys=Object.keys(bindings),stored=keys.map(k=>data?.bindings?.[k]);
  const valid=stored.every(bindable)&&new Set(stored).size===keys.length;
  for(const k of keys)result.bindings[k]=valid?data.bindings[k]:bindings[k][1];
  return result;
}

// Older engines either ignore the options dictionary or return void. Retry
// without the option only for unsupported raw movement, never on an Esc denial.
export async function lockMouse(canvas){
  if(!canvas.requestPointerLock)return false;
  try{await canvas.requestPointerLock({unadjustedMovement:true});}
  catch(error){
    if(!['NotSupportedError','TypeError'].includes(error.name))return false;
    try{await canvas.requestPointerLock();}catch{return false;}
  }
  return true;
}
