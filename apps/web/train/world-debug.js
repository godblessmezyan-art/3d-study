// Developer-facing Stage 0 world diagnostics.
// F3 opens this panel. ?debug=1 keeps it open on startup for capture runs.

import {ground,WATER} from './land.js';
import {names as landforms} from './geology/landforms.js';
import {seed as terrainSeed} from './country/plan.js';
import {zones} from './valley/regions.js';
const $ = (selector, root) => root.querySelector(selector);

function format(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function cssColor(mode, cell) {
  if (mode === 'slope') {
    const t = Math.max(0, Math.min(1, cell.slope / 35));
    return `hsl(${120 - t * 120} 68% ${30 + (1 - t) * 16}%)`;
  }
  if (mode === 'water') {
    if (cell.water) return '#2b9cc5';
    const t = Math.max(0, Math.min(1, cell.waterAccess));
    return `hsl(${188 - t * 145} ${42 + t * 28}% ${19 + t * 28}%)`;
  }
  const t = Math.max(0, Math.min(1, cell.density));
  return `hsl(${22 + t * 92} ${58 + t * 25}% ${20 + t * 35}%)`;
}

export function createWorldDebugPanel({getWorld, getPosition}) {
  const panel = document.getElementById('world-debug');
  if (!panel) return {toggle() {}, frame() {}, update() {}, dispose() {}};
  const canvas = $('canvas', panel);
  const context = canvas?.getContext('2d');
  const modeButtons = [...panel.querySelectorAll('[data-debug-mode]')];
  const closeButton = panel.querySelector('[data-debug-close]');
  const readout = $('[data-debug-readout]', panel);
  const hint = $('[data-debug-hint]', panel);
  const openOnStart = new URLSearchParams(location.search).get('debug') === '1';
  let mode = 'density';
  let visible = openOnStart;
  let last = 0;
  let fingerprintKey = '';
  let fingerprint = '';
  let grid;
  let disposed = false;
  let previousFrame;
  const intervals=[];

  function renderMap(grid) {
    if (!context || !grid) return;
    const size = canvas.width;
    const cellSize = size / grid.resolution;
    context.clearRect(0, 0, size, size);
    context.fillStyle = '#07121d';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < grid.cells.length; i++) {
      const row = Math.floor(i / grid.resolution);
      const column = i % grid.resolution;
      context.fillStyle = cssColor(mode, grid.cells[i]);
      context.fillRect(column * cellSize, row * cellSize, Math.ceil(cellSize) + 1, Math.ceil(cellSize) + 1);
    }
    const center = size / 2;
    context.strokeStyle = '#ffe8ae';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(center - 10, center);
    context.lineTo(center + 10, center);
    context.moveTo(center, center - 10);
    context.lineTo(center, center + 10);
    context.stroke();
    context.strokeStyle = '#ffffff55';
    context.strokeRect(.5, .5, size - 1, size - 1);
  }

  // The river and relief come from the actual terrain. Cache the cartography
  // separately from the live position, so walking does not re-sample the map.
  const maps=new Map();
  let manualHalf=null;
  canvas.addEventListener('click',()=>{
    if(mode!=='network') return;
    manualHalf=!(manualHalf??(getPosition().x>1280));
    update(true);
  });
  function renderRoutes(stage,position,commerce) {
    if(!context || !stage) return;
    const size=canvas.width, network=mode==='network';
    const east=network && (manualHalf??(position.x>1280));
    const sheet=east?'east':mode;
    canvas.style.cursor=network?'pointer':'';
    if(!maps.has(sheet)) {
      const map=document.createElement('canvas');
      map.width=map.height=size;
      const ctx=map.getContext('2d');
      const routes=stage.roads.filter(r=>!r.country);
      const nodes=routes.flatMap(r=>r.points).filter(([x])=>!network || (east?x>=1100:x<=1280));
      const x=nodes.map(p=>p[0]),z=nodes.map(p=>p[1]);
      const cx=(Math.max(...x)+Math.min(...x))/2,cz=(Math.max(...z)+Math.min(...z))/2;
      const scale=(size-76)/Math.max(Math.max(...x)-Math.min(...x),Math.max(...z)-Math.min(...z));
      const point=(u,v)=>[size/2+(u-cx)*scale,size/2+(v-cz)*scale];
      for(let i=0;i<size;i+=5) for(let j=0;j<size;j+=5) {
        const y=ground(cx+(i+2.5-size/2)/scale,cz+(j+2.5-size/2)/scale);
        ctx.fillStyle=y<=WATER?'#145375':`hsl(165 35% ${17+Math.min(16,Math.floor(y/9)*2)}%)`;
        ctx.fillRect(i,j,5,5);
      }
      ctx.lineCap='round';
      for(const r of routes) {
        const water=r.kind==='ferry', stone=r.kind==='bridge'||r.key==='causeway';
        ctx.strokeStyle=water?'#76fff0':stone?'#fff7da':'#e9b75c';
        ctx.setLineDash(water?[4,7]:[]);
        ctx.lineWidth=water?4:stone?5:r.kind==='street'?1.8:3;
        ctx.beginPath();
        r.points.forEach(([u,v],i)=>i?ctx.lineTo(...point(u,v)):ctx.moveTo(...point(u,v)));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font='bold 19px sans-serif';
      ctx.lineJoin='round';
      function label(u,v,name,dy,dx=0) {
        const [a,b]=point(u,v),w=ctx.measureText(name).width;
        const left=Math.min(size-w-9,Math.max(9,a-w/2+dx));
        if(Math.abs(dy)>39 || dx) {
          ctx.beginPath();
          ctx.moveTo(a,b);ctx.lineTo(left+w/2,b+dy-7);
          ctx.strokeStyle='#edd196';ctx.lineWidth=1.6;ctx.stroke();
        }
        ctx.fillStyle='#ffe0a0';
        ctx.beginPath();ctx.arc(a,b,5,0,2*Math.PI);ctx.fill();
        ctx.lineWidth=5;
        ctx.strokeStyle='#10222b';
        ctx.strokeText(name,left,b+dy);
        ctx.fillStyle='#ffedcb';
        ctx.fillText(name,left,b+dy);
      }
      for(const s of stage.settlements) {
        if(s.country)continue;
        if(network && Boolean(s.town)!==east) continue;
        for(const p of s.lots??[]) {
          const [a,b]=point(p.x,p.z);
          ctx.fillStyle='#d99763';
          ctx.fillRect(a-p.rx*scale,b-p.rz*scale,2*p.rx*scale,2*p.rz*scale);
        }
        const {x,z}=s.center??s;
        label(x,z,s.name,east?51:s.type==='town'?39:s.type==='village'?33:-17);
      }
      if(east) {
        const offsets={garden:[81,0],goddess:[-25,23],port:[-65,-3],skybridge:[83,-18],
          fort:[-23,0],abbey:[-27,0]};
        for(const p of stage.landmarks) if(offsets[p.key])
          label(p.x,p.z,p.name,...offsets[p.key]);
      } else if(network) {
        const loc=key=>stage.roads.find(r=>r.key===key).points[0];
        const [gx,gz]=loc('highway'),[hx,hz]=loc('hamlet'),[bx,bz]=loc('jadeBridge');
        label(gx,gz,'王都南门',33);
        label(hx,hz,'银镜湖农庄',-17);
        label(bx,bz,'石桥',-15);
        const [fx,fz]=loc('eastPier');
        label(fx,fz,'渡口',65);
        for(const p of stage.landmarks) if(p.x<=1280) {
          const offsets={mill:[46,0],skybridge:[-11,0],lotus:[-54,-28],memorial:[-8,8]};
          label(p.x,p.z,p.name,...(offsets[p.key]??[-16,0]));
        }
      } else for(const l of stage.landmarks) label(l.position.x,l.position.z,l.name,34);
      ctx.fillStyle='#eddfc2';
      ctx.font='18px sans-serif';
      if(network) ctx.fillText((east?'东行驿道':'翡翠河谷')+'　·　点击切换',16,28);
      ctx.fillText('↑ 北',size-58,28);
      ctx.fillRect(16,size-20,100*scale,3);
      ctx.fillText('100 m',16,size-28);
      maps.set(sheet,{map,point});
    }
    const {map,point}=maps.get(sheet);
    context.drawImage(map,0,0);
    if(network && commerce) for(const cart of commerce.carts) {
      if(east?cart.x<1100:cart.x>1280)continue;
      context.save();
      context.translate(...point(cart.x,cart.z));
      context.rotate(-cart.yaw);
      context.beginPath();
      context.moveTo(0,10);context.lineTo(-6,-6);context.lineTo(6,-6);context.closePath();
      context.fillStyle='#ffb14a';context.fill();
      context.strokeStyle='#241310';context.lineWidth=2;context.stroke();
      context.restore();
    }
    context.beginPath();
    context.arc(...point(position.x,position.z),6,0,2*Math.PI);
    context.fillStyle='#ff634c';context.fill();
    context.strokeStyle='white';context.lineWidth=2;context.stroke();
  }
  function update(force = false) {
    if (disposed || !visible) return;
    const now = performance.now();
    if (!force && now - last < 650) return;
    last = now;
    const world = getWorld?.();
    const position = getPosition?.() || {x: 0, z: 0};
    if (!world?.debug) {
      if (readout) readout.textContent = '场景尚未准备完成';
      return;
    }
    const inspect = world.debug.inspect(position.x || 0, position.z || 0);
    const stage = mode==='network' ? world.stageTwo : world.stageOne;
    const commerce=mode==='network' && world.creatures?.commerce?.();
    const sample = inspect.sample;
    panel.hidden = false;
    if (readout) {
      const lines = [
        `<b>${inspect.world}</b>　<span>${inspect.worldId}</span>`,
        `生成器 v${inspect.generatorVersion}　世界种子 <code>0x${inspect.seed.toString(16)}</code>　地貌种子 <code>${terrainSeed}</code>`,
        `坐标 ${format(sample.x, 0)} / ${format(sample.z, 0)}　区块 <code>${inspect.chunk.id}</code>　${inspect.chunk.size}m`,
        `区域 ${sample.regionName}　${zones[sample.zone]?.name??(sample.blended?'边界混合':'核心区')}　核心度 ${format(sample.regionCore * 100, 0)}%`,
        `地貌 ${landforms[sample.landform]??'城郊与驿道'}　高程 ${format(sample.height, 1)}m　坡度 ${format(sample.slope, 1)}°　${sample.water ? '水面' : '陆地'}`,
        `水源距离 ${sample.waterDistance == null ? '远' : format(sample.waterDistance, 0) + 'm'}　文明密度 ${format(sample.density * 100, 0)}%　选址评分 ${format(sample.siteScore * 100, 0)}%`,
        `实体 ID 示例 <code>${inspect.entityExample}</code>`,
      ];
      const stats=world.stats?.();
      if(stats) {
        const sum=intervals.reduce((a,b)=>a+b,0);
        const fps=sum?1000*intervals.length/sum:NaN;
        const p95=intervals.sort((a,b)=>a-b)[Math.ceil(intervals.length*.95)-1];
        intervals.length=0;
        lines.splice(2,0,
          `航行监测　${format(fps)} FPS　P95 ${format(p95)} ms　${world.low?'节能':'精细'}`,
          `绘制 ${stats.calls} 次　${format(stats.triangles/10000)} 万三角形`,
          `地形 ${stats.tiles} 块　待处理 ${stats.pending}　预取命中 ${stats.preloaded}`);
        if(stats.highCityTotal && stats.highCity!=='unloaded'){
          const failed=stats.highCityFailed.length?'　失败 '+stats.highCityFailed.join('、'):'';
          const decoder=stats.highCityDecoder || (stats.highCity==='failed'?'解码器加载失败':'准备中');
          lines.splice(5,0,`王都模型 ${stats.highCityModels}/${stats.highCityTotal}　${decoder}${failed}`);
        }
      }
      if (mode === 'slice' && stage) {
        const report = stage.report;
        lines.push(
          `<hr><b>阶段一垂直样板区</b>　${report.valid ? '质量检查通过' : '质量检查失败'}`,
          `农业村庄 ${report.settlements[0]?.buildingCount || 0} 栋　河畔城镇 ${report.settlements[1]?.buildingCount || 0} 栋`,
          `主道路 ${format(report.roadLength, 0)}m　最大控制点间距 ${format(report.roadMaxGap, 1)}m　河道距离 ${format(report.riverDistance, 1)}m`,
          `区域级地标 ${report.landmarkCount} 个　观察层级 ${report.viewBands.length} 级　指纹 <code>${stage.fingerprint}</code>`,
          report.errors.length ? `错误 ${report.errors.join(' · ')}` : '错误 0',
        );
      }
      if(mode==='network' && stage) {
        const r=stage.report;
        lines.splice(3,0,
          `<hr><b>圣辉巡礼 · ${stage.landmarks.length} 处地标</b>　${r.valid?'陆路全线连通':r.errors.join(' · ')}`,
          ...stage.settlements.filter(s=>!s.country).map(s=>`${s.name} · ${s.lots.length} 栋　${zones[s.zone].name}　选址 ${format(s.score*100,0)}%`),
          `外郡聚落 ${stage.settlements.filter(s=>s.country).length} 处　显示河谷与东境详图`,
          `路网 ${format(r.length,0)}m　其中街巷 ${format(r.streetLength,0)}m　新建桥梁 ${r.bridgeCount} 座`,
          `两岸码头 · 乘船 ${format(r.ferry?.distance,0)}m　步行 ${format(r.detour?.distance,0)}m`,
          `金线为道路，白线为桥，青色虚线为渡船，红点为当前位置<hr>`);
        if(commerce) {
          const {hour,town,city,carts}=commerce;
          const clock=[Math.floor(hour),Math.floor(hour*60)%60].map(n=>String(n).padStart(2,'0')).join(':');
          lines.splice(3,0,`<b>商路 · ${clock}</b>　橙色箭头标示 ${carts.length} 支商队`,
            `翡翠溪河市 ${town?'营业中':'休市'}　曦门城 ${city?'营业中':'休市'}`);
        }
      }
      readout.innerHTML = lines.join('<br>');
    }
    if ((mode === 'slice'||mode==='network') && stage) {
      if (hint) hint.textContent = mode==='network'?'圣辉王国 · 路网指纹 '+stage.fingerprint:
        `阶段一 ${stage.manifest.regionName} · ${stage.manifest.biome} · 指纹 ${stage.fingerprint}`;
      renderRoutes(stage,position,commerce);
      return;
    }
    if(!grid || Math.hypot(grid.x-sample.x,grid.z-sample.z)>4)
      grid=world.debug.sampleGrid(sample.x,sample.z);
    const nextFingerprintKey = inspect.chunk.id + ':' + Math.round((position.x || 0) / 64) + ':' + Math.round((position.z || 0) / 64);
    if (nextFingerprintKey !== fingerprintKey) {
      fingerprintKey = nextFingerprintKey;
      fingerprint = world.debug.fingerprint(position.x || 0, position.z || 0);
    }
    if (hint) hint.textContent = `视图范围 ${grid.extent * 2}m · 指纹 ${fingerprint}`;
    renderMap(grid);
  }

  function toggle(force) {
    visible = typeof force === 'boolean' ? force : !visible;
    previousFrame=undefined;
    intervals.length=0;
    panel.hidden = !visible;
    if (visible) update(true);
  }

  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      mode = button.dataset.debugMode;
      manualHalf=null;
      $('header small',panel).textContent=mode==='network'?'STAGE 6　/　TRADE ROUTES':
        mode==='slice'?'STAGE 1　/　VALLEY':'STAGE 0　/　WORLD BASELINE';
      $('header h2',panel).textContent=mode==='network'?'地标与交通':mode==='slice'?'河谷样板区':'世界基线';
      panel.scrollTop=0;
      for (const other of modeButtons) other.classList.toggle('active', other === button);
      update(true);
    });
  }
  closeButton?.addEventListener('click', () => toggle(false));
  modeButtons.find(button => button.dataset.debugMode === mode)?.classList.add('active');
  panel.hidden = !visible;
  if (visible) update(true);

  return {
    toggle,
    update,
    frame(now) {
      if(!visible || disposed) return;
      if(previousFrame!==undefined) intervals.push(now-previousFrame);
      previousFrame=now;
    },
    dispose() {
      disposed = true;
    },
  };
}

