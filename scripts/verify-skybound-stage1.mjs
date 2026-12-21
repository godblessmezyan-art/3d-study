import assert from 'node:assert/strict';
import {createVerticalSlice} from '../apps/web/train/vertical-slice.js';

const first = createVerticalSlice();
const second = createVerticalSlice();
const {report} = first;

assert.equal(report.valid, true, report.errors.join('; '));
assert.equal(report.settlementCount, 2);
assert.equal(report.settlements[0].id, 'agriculture-village');
assert.equal(report.settlements[1].id, 'river-town');
assert.ok(report.settlements[0].buildingCount >= 6);
assert.ok(report.settlements[1].buildingCount >= 15);
const owners=report.settlements.flatMap(s=>s.buildingIds);
assert.equal(new Set(owners).size,owners.length,'Each building must be counted only once');
assert.equal(report.landmarkCount, 1);
assert.equal(report.viewBands.length, 3);
assert.ok(report.roadLength > 180);
assert.ok(report.roadMaxGap <= 42);
assert.ok(report.riverDistance <= 56);
assert.ok(report.landmarkRoadDistance <= 28);
assert.equal(first.fingerprint, second.fingerprint);
assert.deepEqual(first.manifest, second.manifest);
assert.match(report.settlements[0].stableId, /^sb-[0-9a-f]{16}$/);
assert.match(report.settlements[1].stableId, /^sb-[0-9a-f]{16}$/);

console.log(JSON.stringify({
  stage: 1,
  slice: first.manifest.id,
  valid: report.valid,
  fingerprint: first.fingerprint,
  settlements: report.settlements.map(({id, buildingCount}) => ({id, buildingCount})),
  roadLength: Math.round(report.roadLength * 100) / 100,
  roadMaxGap: Math.round(report.roadMaxGap * 100) / 100,
  landmarkCount: report.landmarkCount,
  viewBands: report.viewBands.map(({id, maxDistance}) => ({id, maxDistance})),
}, null, 2));

