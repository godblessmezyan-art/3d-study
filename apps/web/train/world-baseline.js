// Stage 0 diagnostic sampler.
// It intentionally samples the same height field used by terrain and landing
// checks. This makes the debug maps useful for validating future placement
// rules instead of visualising a second, unrelated approximation.

import {territory} from './atlas.js';
import {zoneAt, zones, suitability} from './valley/regions.js';
import {ground as liveGround, noise, region, WATER, landformsAt} from './land.js';
import {dominant} from './geology/landforms.js';
import {WORLD_CONFIG, chunkOf, stableEntityId, worldId} from './world-config.js';

const TAU = Math.PI * 2;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

function fbm(x, z, scale, seed) {
  let amplitude = .5;
  let frequency = 1;
  let total = 0;
  let normal = 0;
  for (let octave = 0; octave < 4; octave++) {
    total += noise(x, z, scale / frequency, seed + octave * 97) * amplitude;
    normal += amplitude;
    frequency *= 2;
    amplitude *= .5;
  }
  return total / normal;
}

function waterDistance(x, z, height, ground) {
  if (height <= WATER) return 0;
  let nearest = Infinity;
  const rings = [24, 56, 112, 192];
  for (const radius of rings) {
    for (let i = 0; i < 8; i++) {
      const angle = i * TAU / 8;
      if (ground(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius) <= WATER) {
        nearest = Math.min(nearest, radius);
      }
    }
    if (nearest < Infinity) break;
  }
  return nearest;
}

export function sampleTerrain(x, z, ground=liveGround) {
  const height = ground(x, z);
  const delta = 2;
  const dx = (ground(x + delta, z) - ground(x - delta, z)) / (delta * 2);
  const dz = (ground(x, z + delta) - ground(x, z - delta)) / (delta * 2);
  const slope = Math.atan(Math.hypot(dx, dz)) * 180 / Math.PI;
  const r = region(x, z);
  const water = height <= WATER;
  const distanceToWater = waterDistance(x, z, height, ground);
  const waterAccess = water ? 1 : distanceToWater === Infinity ? 0 : clamp(1 - distanceToWater / 192);
  const terrainSuitability = clamp(1 - slope / 32) * (water ? .15 : 1);
  const accessibility = clamp(.32 + .45 * r.core + .23 * (1 - clamp(r.d / 1900)));
  const resourceValue = clamp(.46 + .34 * fbm(x, z, 420, 181) + .2 * waterAccess);
  const historicalValue = clamp(.2 + .8 * r.core);
  const noiseDensity = clamp(.5 + .5 * fbm(x, z, 260, 503));
  const hazardPenalty = clamp((slope - 20) / 24) + (water ? .62 : 0);
  const density = clamp(
    .30 * terrainSuitability +
    .20 * waterAccess +
    .15 * accessibility +
    .15 * resourceValue +
    .10 * historicalValue +
    .10 * noiseDensity -
    .30 * hazardPenalty,
  );
  const siteScore = clamp(
    .30 * terrainSuitability +
    .20 * waterAccess +
    .15 * accessibility +
    .15 * resourceValue +
    .10 * clamp(1 - slope / 45) +
    .10 * historicalValue -
    .30 * hazardPenalty,
  );
  const {capital, weights} = territory(x, z);
  const sample = {
    x,
    z,
    height,
    slope,
    water,
    waterDistance: Number.isFinite(distanceToWater) ? distanceToWater : null,
    waterAccess,
    terrainSuitability,
    accessibility,
    resourceValue,
    historicalValue,
    density,
    siteScore,
    kind: r.kind,
    regionCore: r.core,
    regionDistance: r.d,
    regionId: capital.id,
    regionName: capital.name,
    landform: dominant(landformsAt(x,z,r)),
    blended: !!weights,
  };
  sample.zone=zoneAt(x,z,r,height,sample.waterDistance);
  if(sample.zone) {
    sample.siteScore=suitability(sample);
    sample.density=sample.siteScore ? clamp(zones[sample.zone].density *
      (.45*sample.siteScore+.32*density+.23*noiseDensity)) : 0;
  }
  return sample;
}

function range(values, field) {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value[field]);
    max = Math.max(max, value[field]);
  }
  return {min, max};
}

export function createWorldBaseline(config = WORLD_CONFIG) {
  function inspect(x = 0, z = 0) {
    const sample = sampleTerrain(x, z);
    const chunk = chunkOf(x, z, config);
    return {
      world: config.world,
      worldId: worldId(config),
      schemaVersion: config.schemaVersion,
      generatorVersion: config.generatorVersion,
      seed: config.seed,
      coordinateSystem: config.coordinateSystem,
      chunk: {
        id: chunk.id,
        cx: chunk.cx,
        cz: chunk.cz,
        size: config.chunk.size,
        halo: config.chunk.halo,
      },
      entityExample: stableEntityId({
        regionId: sample.regionId,
        chunkId: chunk.id,
        entityType: 'debug-sample',
        localOrdinal: 0,
        config,
      }),
      sample,
    };
  }

  function sampleGrid(x = 0, z = 0, extent = 256, resolution = 21) {
    const cells = [];
    const step = extent * 2 / (resolution - 1);
    for (let row = 0; row < resolution; row++) {
      for (let column = 0; column < resolution; column++) {
        cells.push(sampleTerrain(
          x - extent + column * step,
          z - extent + row * step,
        ));
      }
    }
    return {
      x,
      z,
      extent,
      resolution,
      cells,
      density: range(cells, 'density'),
      slope: range(cells, 'slope'),
      siteScore: range(cells, 'siteScore'),
    };
  }

  function fingerprint(x = 0, z = 0) {
    const grid = sampleGrid(x, z, 192, 9);
    let hash = 2166136261;
    for (const cell of grid.cells) {
      const values = [cell.height, cell.slope, cell.density, cell.siteScore];
      for (const value of values) {
        const text = Math.round(value * 1000000).toString();
        for (let i = 0; i < text.length; i++) {
          hash ^= text.charCodeAt(i);
          hash = Math.imul(hash, 16777619) >>> 0;
        }
      }
    }
    return hash.toString(16).padStart(8, '0');
  }

  return Object.freeze({
    config,
    inspect,
    sampleGrid,
    fingerprint,
  });
}

