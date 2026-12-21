import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../apps/web/train/movement.js', import.meta.url),'utf8');
for (const token of ['function jump()', 'body.grounded', 'running:false', 'verticalVelocity', 'ShiftLeft']) assert.ok(source.includes(token), `movement.js is missing ${token}`);
console.log('Skybound movement checks passed');
