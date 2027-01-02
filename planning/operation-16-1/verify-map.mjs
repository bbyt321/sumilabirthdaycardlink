// Read-only Node 24 check. Load the game's collision code without a WebGL scene.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import anchors from './anchors.json' with { type: 'json' };
import layout from '../../assets/models/layout.json' with { type: 'json' };

// Vite normally supplies JSON loading, the offline map request and chart decoding.
const layoutUrl = new URL('../../assets/models/layout.json', import.meta.url).href;
registerHooks({
  load(url, context, next) {
    if (url !== layoutUrl) return next(url, context);
    return { format: 'module', source: `export default ${JSON.stringify(layout)}`, shortCircuit: true };
  }
});
globalThis.fetch = async path => {
  assert.equal(path, '/hk-map.json');
  return new Response(readFileSync(new URL('../../public/hk-map.json', import.meta.url)));
};
globalThis.Image = class { async decode() {} };
const { district, indexMap, passable, isWater } = await import('../../src/districts.js');
const { Doors } = await import('../../src/doors.js');
await indexMap();
assert.equal(district.crs, anchors.grid);

function land([x, z]) {
  assert(!isWater(x, z) && passable(x, z), `Blocked land point at ${x},${z}`);
}

for (const id of [anchors.heist.bank, anchors.signal.tower, anchors.home.tower]) {
  const door = Doors.prototype.get.call({ cache: new Map() }, id);
  assert(door, `No street entrance on footprint ${id}`);
  if (id === anchors.heist.bank) assert.equal(door.type, 'bank');
  land([door.x + door.nx * 1.55, door.z + door.nz * 1.55]);
  console.log(`Footprint ${id} has a door at (${door.x.toFixed(2)}, ${door.z.toFixed(2)})`);
}
assert.equal(district.custom[anchors.signal.tower], anchors.signal.landmark);
land(anchors.heist.drop);
land(anchors.escape.alarm);
land(anchors.home.lookAt);
assert(isWater(...anchors.finale.launch));

function checkPath(label, points, mode) {
  let length = 0;
  for (let j = 1; j < points.length; j++) {
    const [x, z] = points[j - 1];
    const dx = points[j][0] - x, dz = points[j][1] - z;
    const distance = Math.hypot(dx, dz);
    assert(distance > 0);
    length += distance;
    const samples = Math.ceil(distance / 0.2);
    for (let i = 0; i <= samples; i++) {
      const u = x + dx * i / samples, v = z + dz * i / samples;
      assert(passable(u, v, 0, mode), `${label} segment ${j} blocked at ${u},${v}`);
      if (mode === 'boat') assert(Math.hypot(u + 452, v + 30) > 26, 'Too close to Cake Island');
    }
  }
  console.log(`${label} covers ${length.toFixed(1)} m with clear ${mode} collision samples`);
}

const { drive, swim, van } = anchors;
assert(layout.points.rides.some(([type, x, z]) => type === drive.ride && x === drive.path[0][0] && z === drive.path[0][1]));
assert(drive.gates.every((i, j) => drive.path[i] && i > (drive.gates[j - 1] ?? 0)));
assert.equal(drive.gates.at(-1), drive.path.length - 1);
assert.equal(swim.buoys.length, 3);
assert.deepEqual(van.loop[0], van.loop.at(-1));
const streets = new Set();
for (const [width, ...points] of district.roads) {
  if (width <= 0) continue;
  for (let i = 0; i < points.length - 2; i += 2) {
    const a = points.slice(i, i + 2), b = points.slice(i + 2, i + 4);
    streets.add(`${a}/${b}`);
  }
}
for (let i = 1; i < van.loop.length; i++) {
  const a = van.loop[i - 1], b = van.loop[i];
  assert(streets.has(`${a}/${b}`) || streets.has(`${b}/${a}`), `Van leaves road at ${a}`);
}
checkPath('Swim', [...swim.buoys, swim.capsule], 'boat');
checkPath('Delivery', drive.path, 'car');
checkPath('Van', van.loop, 'car');
