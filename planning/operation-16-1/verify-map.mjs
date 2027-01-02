// Read-only Node 24 check. Load the game's collision code without a WebGL scene.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { district, indexMap, isWater, passable } from '../../src/districts.js';
import { Doors } from '../../src/doors.js';
import { layout } from '../../src/layout.js';
import anchors from '../../src/operation/anchors.js';
import { missionLanding } from '../../src/operation/birthday.js';
import { harbourFireworks } from '../../src/operation/events/schedule.js';
import { deliveryCourse, swimBuoys } from '../../src/operation/missions.js';
import { cakeHeight } from '../../src/scenery.js';

// Let indexMap transform the same offline data the game loads.
globalThis.fetch = async path => {
  assert.equal(path, '/hk-map.json');
  return new Response(readFileSync(new URL('../../public/hk-map.json', import.meta.url)));
};
globalThis.Image = class { async decode() {} };
await indexMap();
assert.equal(district.crs, anchors.grid);
assert.deepEqual(district.bounds, [-6000, -6300, 6600, 2100]);

function land([x, z]) {
  assert(!isWater(x, z) && passable(x, z), `Blocked land point at ${x},${z}`);
}

const doors = { cache: new Map(), get: Doors.prototype.get };
const g = { buildings: { doors } };
for (const id of [anchors.heist.bank, anchors.signal.tower, anchors.home.tower]) {
  const door = doors.get(id);
  assert(door, `No street entrance on footprint ${id}`);
  if (id === anchors.heist.bank) assert.equal(door.type, 'bank');
  land([door.x + door.nx * 1.55, door.z + door.nz * 1.55]);
  console.log(`Footprint ${id} has a door at (${door.x.toFixed(2)}, ${door.z.toFixed(2)})`);
}
for (const id of ['bank', 'signal', 'drive', 'van']) land(missionLanding(g, id));
const [swimX, swimZ] = swimBuoys[0];
const [landingX, landingZ] = missionLanding(g, 'swim', { x: swimX, z: swimZ });
assert(isWater(landingX, landingZ) && cakeHeight(landingX, landingZ) === null);
assert.equal(district.custom[anchors.signal.tower], anchors.signal.landmark);
land(anchors.heist.drop);
land(anchors.escape.alarm);
land(anchors.home.lookAt);
assert.deepEqual([harbourFireworks.x, harbourFireworks.z], anchors.finale.launch);
assert(isWater(...anchors.finale.launch) && cakeHeight(...anchors.finale.launch) === null);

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
      assert(passable(u, v, 0, mode) && isWater(u, v) === (mode === 'boat'), `${label} segment ${j} blocked at ${u},${v}`);
      if (mode === 'boat') assert(cakeHeight(u, v) === null, `${label} segment ${j} hits Cake Island at ${u},${v}`);
    }
  }
  console.log(`${label} covers ${length.toFixed(1)} m with clear ${mode} collision samples`);
}

const { drive, swim, van } = anchors;
const { path, gates } = deliveryCourse;
assert.deepEqual(path[0], drive.path[0]);
assert.deepEqual(path.at(-1), drive.path.at(-1));
assert(layout.points.rides.some(([type, x, z]) => type === drive.ride && x === path[0][0] && z === path[0][1]));
assert.equal(gates.length, drive.gates.length);
assert(gates.every((i, j) => path[i] && i > (gates[j - 1] ?? 0)));
assert.equal(gates.at(-1), path.length - 1);
assert.equal(swimBuoys.length, 3);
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
checkPath('Swim', [...swimBuoys, swim.capsule], 'boat');
checkPath('Delivery', path, 'car');
checkPath('Van', van.loop, 'car');
