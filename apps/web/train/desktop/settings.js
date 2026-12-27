import {bindings,limits,choices,desktopPreferences,keyName,bindable,leftCode} from './preferences.js';

const $=id=>document.getElementById(id);
const ranges={sensitivity:'鼠标灵敏度',vertical:'垂直系数',ads:'开镜系数',fov:'垂直视野',
  scale:'界面缩放',opacity:'界面不透明度',reticle:'准星大小',resolution:'渲染分辨率'};
const sections=['视角','键位','界面','画面'];
function sliders(...names){
  return names.map(k=>`<label>${ranges[k]}<input id="pc-${k}" type="range" min="${limits[k][1]}" max="${limits[k][2]}"><output></output></label>`).join('');
}
function select(name,k,labels){
  return `<label>${name}<select id="pc-${k}">${labels.map((v,i)=>`<option value="${choices[k][i]}">${v}</option>`).join('')}</select></label>`;
}

export function desktopSettings({config,releaseInput,world,save,toggleSound},apply){
  const panel=document.createElement('dialog');
  panel.id='pc-panel';panel.className='panel';
  panel.setAttribute('aria-labelledby','pc-title');
  panel.innerHTML=`
    <header><div><small>苍 穹 旅 人　 /　F2</small><h2 id="pc-title">键鼠与画面</h2></div><button class="dismiss" aria-label="关闭">×</button></header>
    <nav>${sections.map((s,i)=>`<button data-tab="${i}">${s}</button>`).join('')}</nav>
    <section>${sliders('sensitivity','vertical','ads','fov')}
      <p>点击战斗画面锁定鼠标，Esc 释放。按住右键开镜，滚轮调节倍率。高倍镜会进一步降低转向速度。</p>
      <button id="pc-audio"></button></section>
    <section><div id="pc-keys">${Object.entries(bindings).map(([k,[name]])=>
      `<button data-bind="${k}">${name}<kbd></kbd></button>`).join('')}</div>
      <p id="pc-bind-info" role="status"></p></section>
    <section>${select('准星样式','shape',['十字','圆点','光环'])}${select('准星颜色','color',['月金','星碧','琥珀','雪白'])}
      ${sliders('reticle','scale','opacity')}</section>
    <section><label>画质<select id="pc-quality">${$('quality').innerHTML}</select></label>
      ${select('实时阴影','shadows',['随画质','关闭','1024','2048'])}
      <label>抗锯齿<select id="pc-aa"><option value="1">开启</option><option value="0">关闭</option></select></label>
      ${sliders('resolution')}
      <label>帧率与帧耗时<input type="checkbox" id="pc-fps"></label>
      <button id="pc-screen"></button><p id="pc-buffer"></p></section>
    <footer><button id="pc-defaults">恢复键鼠与界面默认值</button><span id="pc-note" role="status"></span></footer>`;
  document.body.append(panel);
  const launcher=document.createElement('button');
  launcher.id='pc-open';launcher.textContent='键鼠与画面　F2';
  $('options').querySelector('header').after(launcher);
  const startupAA=config.aa;
  const keys=[...panel.querySelectorAll('[data-bind]')];
  let listening;
  function refreshKeys(message){
    for(const el of keys){
      el.querySelector('kbd').textContent=el===listening?'…':keyName(config.bindings[el.dataset.bind]);
      el.setAttribute('aria-pressed',String(el===listening));
    }
    $('pc-bind-info').textContent=message||'持武器时生效。点击动作后按新键，重复键位会互换。Esc 取消。';
  }
  function screen(){
    $('pc-screen').textContent=document.fullscreenElement?'切换为窗口模式':'进入全屏';
  }
  function refresh(){
    for(const k of Object.keys(ranges)){
      const el=$('pc-'+k);
      el.value=config[k];
      el.nextElementSibling.value=config[k]+(k==='fov'?'°':'%');
    }
    for(const k of Object.keys(choices))$('pc-'+k).value=config[k];
    $('pc-audio').textContent=$('sound').getAttribute('aria-pressed')==='true'?'关闭环境与战斗音效':'开启环境与战斗音效';
    $('pc-quality').value=$('quality').value;
    $('pc-aa').value=+config.aa;
    $('pc-fps').checked=config.fps;
    $('pc-note').textContent=config.aa!==startupAA?'抗锯齿将在刷新页面后生效':'更改自动保存';
    $('pc-buffer').textContent='当前绘制尺寸　'+$('scene').width+' × '+$('scene').height+'　·　分辨率按画质基准缩放';
    refreshKeys();screen();
  }
  function commit(resize=false){
    save();apply();
    if(resize)world()?.resize();
    refresh();
  }
  for(const el of keys)el.onclick=()=>{
    listening=el;
    refreshKeys('可用字母、方向键、标点或已有战斗键。持武器时优先使用新绑定。');
  };
  panel.addEventListener('keydown',e=>{
    if(!listening)return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    if(e.code==='Escape'){listening=null;return refreshKeys();}
    const code=leftCode(e.code);
    if(!bindable(code))return refreshKeys('该键已保留。请用方向键、标点键或已有战斗键。');
    const name=listening.dataset.bind;
    const other=Object.keys(bindings).find(id=>config.bindings[id]===code);
    if(other)config.bindings[other]=config.bindings[name];
    config.bindings[name]=code;listening=null;
    commit();
  });
  panel.onclose=()=>{listening=null;};
  for(const button of panel.querySelectorAll('[data-tab]'))button.onclick=()=>{
    listening=null;
    panel.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
    panel.querySelectorAll('section').forEach((el,i)=>{el.hidden=i!==+button.dataset.tab;});
    refresh();
  };
  for(const k of Object.keys(ranges))$('pc-'+k).oninput=e=>{
    config[k]=+e.target.value;commit(k==='resolution');
  };
  for(const k of Object.keys(choices))$('pc-'+k).onchange=e=>{
    config[k]=e.target.value;commit(k==='shadows');
  };
  $('pc-fps').onchange=e=>{config.fps=e.target.checked;commit();};
  $('pc-aa').onchange=e=>{config.aa=e.target.value==='1';commit();};
  $('pc-quality').onchange=e=>{
    $('quality').value=e.target.value;
    $('quality').dispatchEvent(new Event('change'));
    refresh();
  };
  $('pc-defaults').onclick=()=>{
    const defaults=desktopPreferences();
    for(const k of ['bindings','shape','color','reticle','scale','opacity','sensitivity','ads','vertical','fov'])config[k]=defaults[k];
    listening=null;commit();
  };
  $('pc-screen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{$('pc-note').textContent='浏览器未允许全屏，可试用 F11';}
  };
  document.addEventListener('fullscreenchange',screen);
  $('pc-audio').onclick=async()=>{await toggleSound();refresh();};
  panel.querySelector('[data-tab]').click();
  function open(){
    releaseInput();
    $('options').close();
    refresh();panel.showModal();
  }
  launcher.onclick=open;
  return open;
}
