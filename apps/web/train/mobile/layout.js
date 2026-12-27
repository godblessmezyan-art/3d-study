import {icon} from '../icons.js';

// Normalized centres in the usable viewport, diameter in landscape height units.
const pads={
  stick:['移动',.135,.745,.29],
  left:['左射击',.08,.405,.146,'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z'],
  fire:['射击',.888,.645,.19,'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z'],
  aim:['开镜',.94,.39,.141,'M12 1v6m0 10v6M1 12h6m10 0h6M12 4a8 8 0 1 0 .01 0M12 11v2'],
  zoom:['倍率',.844,.255,.11],
  jump:['跳跃',.945,.871,.132,'M5 12 12 5 19 12M12 5v13M4 21h16'],
  crouch:['蹲伏',.841,.894,.128,'M12 5a2 2 0 1 0 .01 0M17 12l-5-3-5 5 8 2-1 5M7 14l-3 5h6'],
  reload:['换弹',.742,.76,.13,'M18 7a8 8 0 1 0 1 9M18 2v6h-6M11 10h3v6h-3z'],
  swap:['切换',.692,.92,.111,'M3 8h17l-4-4M21 16H4l4 4'],
  interact:['交互',.295,.62,.132,'M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v7q0 6-7 6-4 0-10-10 0-3 5 0Z'],
  tech:['武技',.736,.53,.126],
  heavy:['重击',.827,.435,.119],
  block:['格挡',.188,.4,.118],
  dodge:['闪避',.265,.855,.12],
};
export const names=Object.keys(pads);
export const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const $=id=>document.getElementById(id);
function markup(key,editing){
  const [title,,,,d]=pads[key];
  const symbol=d?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>':'';
  return '<button class="pad" data-pad="'+key+'" aria-label="'+title+'">'+symbol+
    '<span>'+(key==='zoom'?'1×':title)+'</span>'+(editing?'':'<small></small>')+'</button>';
}
function point(config,key){
  const [,x,y]=pads[key];
  return config.layout[key]||{x,y,size:1,opacity:.83};
}
function bounds(config,key,rect){
  const p=point(config,key);
  const diameter=clamp(rect.height*pads[key][3],key==='stick'?84:key==='fire'?72:39,key==='stick'?160:key==='fire'?94:68)*p.size;
  const half=diameter/2+2;
  const cx=clamp(rect.width*p.x,half,rect.width-half),cy=clamp(rect.height*p.y,half,rect.height-half);
  return {cx,cy,r:diameter/2,opacity:p.opacity};
}
function place(el,{cx,cy,r,opacity},rect,absolute=false){
  Object.assign(el.style,{left:(cx+(absolute?rect.x:0))+'px',top:(cy+(absolute?rect.y:0))+'px',
    width:2*r+'px',height:2*r+'px',opacity});
}

// Layout runs only on resize or edit. Keep the saved coordinates intact when
// rotating to a smaller display. Try the closest free spot in expanding rings.
function arrange(config,rect){
  const {width:w,height:h}=rect,mid=innerWidth/2-rect.x;
  const radar=clamp(innerHeight*.24,78,138),menu=clamp(innerHeight*.1,37,46);
  const bar=clamp(innerWidth*.29,163,304),bottom=h-clamp(innerHeight*.11,43,58);
  const reserved=[[0,0,radar,radar],[w-menu*2-7,0,w,menu],[mid-bar/2,bottom-28,mid+bar/2,h],
    [mid-50,bottom-54,mid+50,h],[mid-23,h/2-23,mid+23,h/2+23]];
  const result={},used=[];
  const order=names.filter(k=>!config.layout[k]).concat(names.filter(k=>config.layout[k]));
  for(const key of order){
    const pad=bounds(config,key,rect),{cx,cy,r}=pad;
    const free=(x,y)=>x>=r+1&&x<=w-r-1&&y>=r+1&&y<=h-r-1&&
      !used.some(p=>(p.cx-x)**2+(p.cy-y)**2<(r+p.r+3)**2)&&
      !reserved.some(([l,t,right,b])=>(x-clamp(x,l,right))**2+(y-clamp(y,t,b))**2<(r+2)**2);
    if(!free(cx,cy)){
      search:for(let d=5;d<=Math.max(w,h);d+=5){
        const count=Math.ceil(d*.8);
        for(let i=0;i<count;i++){
          const a=i*Math.PI*2/count,x=cx+d*Math.cos(a),y=cy+d*Math.sin(a);
          if(free(x,y)){pad.cx=x;pad.cy=y;break search;}
        }
      }
    }
    used.push(pad);
    result[key]=pad;
  }
  return result;
}

export function createLayout({config,save,settings,budget,world,canvas,releaseInput,gyro,fullscreen}){
  const panel=document.createElement('dialog'),editor=document.createElement('dialog');
  const sliders={look:'普通视角',hip:'腰射',ads:'开镜 · 1×',x2:'瞄准 · 2×',x4:'瞄准 · 4×',smooth:'滑动平滑',assist:'辅助瞄准',gyro:'陀螺仪'};
  panel.id='touch-panel';panel.className='panel';
  panel.innerHTML=`<header><h2>触屏操作</h2><small id="graphics-note"></small><button class="dismiss" aria-label="关闭">${icon('close')}</button></header>
    <nav><button id="edit-pads">自定义布局</button><button id="expand-game">横屏全屏</button>
    <button id="gyro-toggle">启用陀螺仪</button></nav><small id="gyro-note">陀螺仪仅在战斗时工作，需设备许可。</small>
    <div class="tunings">
    <label>开镜方式<select id="aim-style"><option value="tap">点击切换</option><option value="hold">按住开镜</option></select></label>
    <label>画质<select id="fps-quality">${$('quality').innerHTML}</select></label>
    ${Object.entries(sliders).map(([key,label])=>{
      const limited=['smooth','assist'].includes(key);
      return '<label>'+label+'<input type="range" data-tune="'+key+'" min="'+(limited?0:10)+'" max="'+(limited?40:200)+'" value="'+config[key]+'"><output>'+config[key]+'%</output></label>';
    }).join('')}
    <label>射击与命中振动<input id="haptic" type="checkbox"></label>
    <button id="fps-sound">环境音与战斗音效</button></div>
    <p>点物品栏第 2 格拔出武器，横屏时点「步枪」切换。拖动右射击键可边打边瞄。辅助瞄准仅在准星靠近目标时减速。</p>`;
  editor.id='pad-editor';editor.className='panel';
  editor.innerHTML=`<div class="safe">${names.map(k=>markup(k,true)).join('')}</div>
    <footer><select id="pad-name" aria-label="选择按键">${names.map(k=>'<option value="'+k+'">'+pads[k][0]+'</option>').join('')}</select>
    <label>大小<input id="pad-size" type="range" min="72" max="150"></label>
    <label>透明度<input id="pad-opacity" type="range" min="25" max="100"></label>
    <button id="pad-reset">重置</button><button id="pad-cancel" class="dismiss">取消</button><button id="pad-done">完成</button></footer>`;
  document.body.append(panel,editor);
  const area=$('pads'),joy=$('joystick');
  area.innerHTML=names.slice(1).map(k=>markup(k,false)).join('');
  const nodes=Object.fromEntries([...area.children].map(el=>[el.dataset.pad,el]));
  const safe=editor.querySelector('.safe'),footer=editor.querySelector('footer');
  let current,drag,draft;
  function resize(){
    if(panel.open)graphicsNote();
    if(editor.open){
      const rect=safe.getBoundingClientRect();
      const positions=arrange(draft,rect);
      for(const el of safe.children)place(el,positions[el.dataset.pad],rect);
    }
    if(!$('train').classList.contains('fps')){
      for(const key of ['width','height','opacity','top','left'])joy.style[key]='';
      return;
    }
    if(area.hidden)return;
    const rect=area.getBoundingClientRect(),positions=arrange(config,rect);
    for(const key of names)place(nodes[key]||joy,positions[key],rect,key==='stick');
  }
  function select(el){
    current?.classList.remove('selected');
    current=el;
    current.classList.add('selected');
    const key=current.dataset.pad,p=point(draft,key);
    $('pad-name').value=key;
    $('pad-size').value=p.size*100;$('pad-opacity').value=p.opacity*100;
    footer.classList.toggle('below',current.offsetTop<safe.clientHeight*.4);
  }
  function adjust(change){
    const key=current.dataset.pad;
    draft.layout[key]={...point(draft,key),...change};
    const rect=safe.getBoundingClientRect();
    place(current,bounds(draft,key,rect),rect);
  }
  safe.onpointerdown=e=>{
    const el=e.target.closest('button');
    if(!el||drag)return;
    e.preventDefault();
    select(el);
    const r=el.getBoundingClientRect();
    drag={id:e.pointerId,x:r.x+r.width/2-e.clientX,y:r.y+r.height/2-e.clientY};
    safe.setPointerCapture(e.pointerId);
  };
  safe.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const r=safe.getBoundingClientRect();
    adjust({x:clamp((e.clientX+drag.x-r.x)/r.width,0,1),y:clamp((e.clientY+drag.y-r.y)/r.height,0,1)});
  };
  safe.onpointerup=safe.onlostpointercapture=safe.onpointercancel=e=>{
    if(e.pointerId===drag?.id){drag=null;resize();select(current);}
  };
  $('pad-name').onchange=e=>select(safe.querySelector('[data-pad="'+e.target.value+'"]'));
  $('pad-size').oninput=e=>adjust({size:e.target.value/100});
  $('pad-opacity').oninput=e=>adjust({opacity:e.target.value/100});
  $('pad-size').onchange=$('pad-opacity').onchange=resize;
  $('pad-reset').onclick=()=>{draft.layout={};resize();select(current);};
  $('pad-done').onclick=()=>{
    // Apply the hit areas before returning control. The close event is queued
    // and may arrive after the first touch on the newly positioned button.
    config.layout=draft.layout;
    editor.close();
    resize();
    save();
  };
  editor.onclose=()=>{drag=null;};
  $('edit-pads').onclick=()=>{
    draft={layout:{...config.layout}};
    panel.close();editor.showModal();resize();select(safe.querySelector('[data-pad=fire]'));
  };
  panel.oninput=e=>{
    const key=e.target.dataset.tune;
    if(!key)return;
    config[key]=+e.target.value;
    e.target.nextElementSibling.textContent=config[key]+'%';
  };
  $('aim-style').value=config.hold?'hold':'tap';
  $('haptic').checked=config.haptics&&!!navigator.vibrate;
  $('haptic').disabled=!navigator.vibrate;
  function graphicsNote(){
    const tier=world()?.profile?.tier;
    if(!tier)return;
    const quality=$('fps-quality').querySelector('option[value="'+tier+'"]').textContent;
    const rate=budget.fps?' · 近期 '+budget.fps+' FPS':'';
    $('graphics-note').textContent=(budget.limited?'已降至':'')+quality+' · '+canvas.width+'×'+canvas.height+rate;
  }
  panel.onchange=e=>{
    if(e.target.id==='aim-style')config.hold=e.target.value==='hold';
    if(e.target.id==='haptic')config.haptics=e.target.checked;
    if(e.target.id==='fps-quality'){
      $('quality').value=e.target.value;
      $('quality').dispatchEvent(new Event('change'));
      graphicsNote();
    }
    save();
  };
  panel.onclose=save;
  $('expand-game').onclick=()=>{panel.close();fullscreen();};
  $('fps-sound').onclick=()=>{panel.close();$('sound').click();};
  $('gyro-toggle').onclick=gyro;
  function open(){
    releaseInput();
    $('expand-game').textContent=document.fullscreenElement||document.webkitFullscreenElement?'退出全屏':'横屏全屏';
    $('fps-quality').value=settings.quality;
    graphicsNote();
    $('fps-sound').textContent=($('sound').getAttribute('aria-pressed')==='true'?'关闭':'开启')+'环境音与战斗音效';
    panel.showModal();
  }
  $('touch-options').onclick=$('fps-settings').onclick=open;
  return {resize,nodes};
}
