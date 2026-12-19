// Stage 1 vertical slice manifest.
// Silvermere already contains the production-quality lake, hamlet, mill,
// bridge and pavilion assets. This module gives those assets a single,
// deterministic content contract so the next procedural settlement pass can
// replace or extend them without losing the validated scene.

import {parts, routes, stream, inside} from './mere/plan.js';
import {ground, region, WATER} from './land.js';
import {WORLD_CONFIG, stableEntityId} from './world-config.js';

const BUILDINGS = new Set(['croft', 'guilder', 'baker', 'manor', 'mill', 'inn', 'stable']);
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

const slice = {
  id: 'sunlit-river-valley',
  regionId: '0,0',
  regionName: '圣辉王国',
  biome: '河谷与圣辉平原交界',
  center: {x: 140, z: -104},
  settlements: [
    {
      id: 'agriculture-village',
      type: 'agriculture-village',
      name: '银镜湖东岸农庄',
      center: {x: 152, z: -105},
      radius: 36,
      expectedBuildings: [6, 18],
      source: 'mere.plan/hamlet',
    },
    {
      id: 'river-town',
      type: 'river-town',
      name: '翡翠溪贸易镇',
      center: {x: 136, z: -64},
      radius: 92,
      expectedBuildings: [8, 35],
      source: 'mere.plan/mill-and-river-routes',
    },
  ],
  // Route 0 leaves the lake pavilion. The two interpolated bank points join
  // the east-bank approach, whose first five control points meet route 6 at
  // the market turn and continue uphill to the river town.
  primaryRoadRoutes: [0, 1, 6],
  landmarks: [
    {
      id: 'silver-mirror-pavilion',
      type: 'regional-landmark',
      name: '圣镜湖心亭',
      position: {x: 6, z: -104},
      source: 'mere.plan/pavilion',
      unique: true,
    },
  ],
  viewBands: [
    {id: 'near', label: '近距离', maxDistance: 120, expected: '完整建筑细节与道路附属物'},
    {id: 'mid', label: '中距离', maxDistance: 420, expected: '建筑主体、桥梁和聚落轮廓'},
    {id: 'far', label: '高空远景', maxDistance: 900, expected: '地标轮廓、河道和田地纹理'},
  ],
};

function coordinate(point) {
  return Array.isArray(point) ? {x: point[0], z: point[1]} : point;
}

function distance(a, b) {
  const aa = coordinate(a), bb = coordinate(b);
  return Math.hypot(aa.x - bb.x, aa.z - bb.z);
}

function buildingRows(center, radius) {
  return parts.filter(part => BUILDINGS.has(part.model) && distance(center, part) <= radius);
}

function roadPoints() {
  const pavilion = routes[0] || [];
  const approach = (routes[1] || []).slice(0, 5);
  const riverTown = routes[6] || [];
  return [...pavilion, [50, -104, 4], [74, -104, 5], ...approach, ...riverTown];
}

function bounds(points) {
  const all = [slice.center, ...points, ...slice.settlements.map(s => s.center), ...slice.landmarks.map(l => l.position)];
  const coordinates = all.map(coordinate);
  return {
    minX: Math.min(...coordinates.map(p => p.x)) - 48,
    maxX: Math.max(...coordinates.map(p => p.x)) + 48,
    minZ: Math.min(...coordinates.map(p => p.z)) - 48,
    maxZ: Math.max(...coordinates.map(p => p.z)) + 48,
  };
}

function metrics() {
  const errors = [];
  const warnings = [];
  const settlements = slice.settlements.map(settlement => {
    const buildings = buildingRows(settlement.center, settlement.radius);
    const terrainHeight = ground(settlement.center.x, settlement.center.z);
    const r = region(settlement.center.x, settlement.center.z);
    const min = settlement.expectedBuildings[0];
    const max = settlement.expectedBuildings[1];
    if (buildings.length < min || buildings.length > max) {
      errors.push(`${settlement.id} building count ${buildings.length} outside ${min}-${max}`);
    }
    if (!inside(settlement.center.x, settlement.center.z)) {
      errors.push(`${settlement.id} is outside the surveyed vertical slice`);
    }
    if (r.kind !== 0) errors.push(`${settlement.id} is outside the Saintlight region profile`);
    if (terrainHeight <= WATER) errors.push(`${settlement.id} is in water`);
    return {
      id: settlement.id,
      name: settlement.name,
      type: settlement.type,
      buildingCount: buildings.length,
      buildingModels: buildings.map(building => building.model),
      height: terrainHeight,
      regionId: r.kind,
      stableId: stableEntityId({
        regionId: slice.regionId,
        chunkId: Math.floor(settlement.center.x / WORLD_CONFIG.chunk.size) + ',' + Math.floor(settlement.center.z / WORLD_CONFIG.chunk.size),
        entityType: 'settlement',
        localOrdinal: slice.settlements.indexOf(settlement),
      }),
    };
  });

  const points = roadPoints();
  let maxGap = 0;
  let roadLength = 0;
  for (let i = 1; i < points.length; i++) {
    const gap = distance(points[i - 1], points[i]);
    maxGap = Math.max(maxGap, gap);
    roadLength += gap;
    if (!Number.isFinite(gap) || gap <= 0) errors.push(`primary road segment ${i} is invalid`);
  }
  if (maxGap > 42) errors.push(`primary road max gap ${maxGap.toFixed(2)}m exceeds 42m`);

  const roadTouches = slice.settlements.map(settlement => Math.min(...points.map(point => distance(settlement.center, point))));
  roadTouches.forEach((touch, index) => {
    if (touch > 56) warnings.push(`${slice.settlements[index].id} is ${touch.toFixed(1)}m from the primary road`);
  });

  const river = slice.settlements.find(settlement => settlement.id === 'river-town');
  const riverSample = stream(river.center.x);
  const riverDistance = Math.abs(river.center.z - riverSample.z);
  if (riverDistance > 56) errors.push(`river-town is ${riverDistance.toFixed(1)}m from the river corridor`);

  const landmark = slice.landmarks[0];
  const landmarkHeight = ground(landmark.position.x, landmark.position.z);
  if (landmarkHeight <= WATER) errors.push('silver-mirror-pavilion is below the water surface');
  const landmarkRoadDistance = Math.min(...points.map(point => distance(landmark.position, point)));
  if (landmarkRoadDistance > 28) errors.push(`landmark is ${landmarkRoadDistance.toFixed(1)}m from the primary road`);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    settlementCount: settlements.length,
    settlements,
    roadRouteCount: slice.primaryRoadRoutes.length,
    roadPointCount: points.length,
    roadLength,
    roadMaxGap: maxGap,
    roadTouches,
    landmarkRoadDistance,
    riverDistance,
    landmarkCount: slice.landmarks.length,
    viewBands: slice.viewBands,
    bounds: bounds(points),
  };
}

function fingerprint(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function createVerticalSlice() {
  const points = roadPoints();
  const report = metrics();
  const manifest = {
    ...slice,
    roads: [{
      id: 'silver-mirror-primary-road',
      type: 'primary',
      points,
      length: report.roadLength,
    }],
    report,
  };
  return Object.freeze({
    manifest,
    report,
    fingerprint: fingerprint(manifest),
    roads: manifest.roads,
    settlements: manifest.settlements,
    landmarks: manifest.landmarks,
    viewBands: manifest.viewBands,
  });
}

