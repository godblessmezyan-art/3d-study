// Stage 0 world contract.
// Keep this file free of renderer imports so workers, tests and the browser
// entry point can use the same world identity and coordinate rules.

export const WORLD_CONFIG = Object.freeze({
  schemaVersion: 1,
  world: '艾瑟兰',
  seed: 0x73a4b15e,
  generatorVersion: 4,
  coordinateSystem: 'y-up, north=-z, metres',
  chunk: Object.freeze({
    size: 128,
    halo: 16,
    maxLoaded: 49,
    lodRings: Object.freeze([160, 480, 1120]),
  }),
  performance: Object.freeze({
    targetFps: 60,
    fallbackFps: 30,
    maxFrameMs: 16.67,
    maxVisibleChunks: 49,
  }),
  regions: Object.freeze([
    Object.freeze({id: 'sunlit-kingdom', kind: 0, name: '圣辉王国', palette: 'white-stone-gold'}),
    Object.freeze({id: 'sky-realm', kind: 1, name: '苍穹之境', palette: 'pale-blue-silver'}),
    Object.freeze({id: 'emerald-forest', kind: 2, name: '永恒之森', palette: 'emerald-leaf'}),
    Object.freeze({id: 'frost-kingdom', kind: 3, name: '凛冬王国', palette: 'ice-blue'}),
    Object.freeze({id: 'golden-empire', kind: 4, name: '黄金帝国', palette: 'amber-sand'}),
    Object.freeze({id: 'ember-realm', kind: 5, name: '熔火之域', palette: 'obsidian-ember'}),
    Object.freeze({id: 'azure-sea', kind: 6, name: '蔚蓝海境', palette: 'sea-blue'}),
    Object.freeze({id: 'lost-land', kind: 7, name: '失落之地', palette: 'violet-ruin'}),
  ]),
});

export function worldId(config = WORLD_CONFIG) {
  return config.seed.toString(16) + '-' + config.generatorVersion;
}

export function chunkCoordinate(value, size = WORLD_CONFIG.chunk.size) {
  return Math.floor(value / size);
}

export function chunkKey(cx, cz) {
  return cx + ',' + cz;
}

export function chunkOf(x, z, config = WORLD_CONFIG) {
  const size = config.chunk.size;
  const cx = chunkCoordinate(x, size);
  const cz = chunkCoordinate(z, size);
  return {
    cx,
    cz,
    id: chunkKey(cx, cz),
    minX: cx * size,
    minZ: cz * size,
    maxX: (cx + 1) * size,
    maxZ: (cz + 1) * size,
  };
}

// A small, platform-stable string hash. Entity IDs must not depend on load
// order, object allocation order or the current renderer implementation.
function stringHash(value, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function stableEntityId({
  regionId = 'world',
  chunkId = '0,0',
  entityType = 'entity',
  localOrdinal = 0,
  config = WORLD_CONFIG,
} = {}) {
  const key = [worldId(config), regionId, chunkId, entityType, localOrdinal].join('|');
  const a = stringHash(key, 2166136261);
  const b = stringHash(key, 2246822519);
  return 'sb-' + a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

