import assert from 'node:assert/strict';
import {WORLD_CONFIG, chunkOf, stableEntityId, worldId} from '../apps/web/train/world-config.js';
import {createWorldBaseline} from '../apps/web/train/world-baseline.js';

const baseline = createWorldBaseline();
assert.equal(worldId(), '73a4b15e-4');
assert.equal(WORLD_CONFIG.chunk.size, 128);
assert.equal(chunkOf(0, 0).id, '0,0');
assert.equal(chunkOf(-.01, -.01).id, '-1,-1');
assert.equal(chunkOf(128, 128).id, '1,1');

const idA = stableEntityId({regionId: '0,0', chunkId: '2,-3', entityType: 'village', localOrdinal: 7});
const idB = stableEntityId({regionId: '0,0', chunkId: '2,-3', entityType: 'village', localOrdinal: 7});
const idC = stableEntityId({regionId: '0,0', chunkId: '2,-3', entityType: 'village', localOrdinal: 8});
assert.equal(idA, idB);
assert.notEqual(idA, idC);
assert.match(idA, /^sb-[0-9a-f]{16}$/);

const positions = [[0, 0], [240, -180], [-720, 380], [1850, 1850]];
const fingerprints = [];
for (const [x, z] of positions) {
  const point = baseline.inspect(x, z);
  assert.equal(point.worldId, '73a4b15e-4');
  assert.equal(point.chunk.size, 128);
  assert.ok(Number.isFinite(point.sample.height));
  assert.ok(point.sample.slope >= 0 && point.sample.slope < 90);
  assert.ok(point.sample.density >= 0 && point.sample.density <= 1);
  assert.ok(point.sample.siteScore >= 0 && point.sample.siteScore <= 1);
  fingerprints.push(baseline.fingerprint(x, z));
}

const grid = baseline.sampleGrid(0, 0, 256, 11);
assert.equal(grid.cells.length, 121);
assert.ok(grid.density.min <= grid.density.max);
assert.ok(grid.slope.min <= grid.slope.max);
assert.ok(grid.siteScore.min <= grid.siteScore.max);

console.log(JSON.stringify({
  stage: 0,
  worldId: worldId(),
  chunkSize: WORLD_CONFIG.chunk.size,
  sampleCount: positions.length,
  gridCells: grid.cells.length,
  fingerprints,
}, null, 2));

