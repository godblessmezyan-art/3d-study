// Developer-facing Stage 0 world diagnostics.
// F3 opens this panel. ?debug=1 keeps it open on startup for capture runs.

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
  if (!panel) return {toggle() {}, update() {}, dispose() {}};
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
  let disposed = false;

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
    const grid = world.debug.sampleGrid(position.x || 0, position.z || 0);
    const sample = inspect.sample;
    panel.hidden = false;
    if (readout) {
      readout.innerHTML = [
        `<b>${inspect.world}</b>　<span>${inspect.worldId}</span>`,
        `生成器 v${inspect.generatorVersion}　Schema v${inspect.schemaVersion}　种子 <code>0x${inspect.seed.toString(16)}</code>`,
        `坐标 ${format(sample.x, 0)} / ${format(sample.z, 0)}　区块 <code>${inspect.chunk.id}</code>　${inspect.chunk.size}m`,
        `区域 ${sample.regionName}　核心度 ${format(sample.regionCore * 100, 0)}%　${sample.blended ? '边界混合' : '核心区'}`,
        `高程 ${format(sample.height, 1)}m　坡度 ${format(sample.slope, 1)}°　${sample.water ? '水面' : '陆地'}`,
        `水源距离 ${sample.waterDistance == null ? '远' : format(sample.waterDistance, 0) + 'm'}　文明密度 ${format(sample.density * 100, 0)}%　选址评分 ${format(sample.siteScore * 100, 0)}%`,
        `实体 ID 示例 <code>${inspect.entityExample}</code>`,
      ].join('<br>');
    }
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
    panel.hidden = !visible;
    if (visible) update(true);
  }

  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      mode = button.dataset.debugMode;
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
    dispose() {
      disposed = true;
    },
  };
}

