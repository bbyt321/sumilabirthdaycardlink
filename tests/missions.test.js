import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import planning from '../planning/operation-16-1/anchors.json' with { type: 'json' };
import anchors from '../src/operation/anchors.js';
import { layout } from '../src/layout.js';
import { ids, operationSave } from '../src/operation/progress.js';
import { deliveryCourse, Missions, swimBuoys } from '../src/operation/missions.js';
import { Doors } from '../src/doors.js';
import { indexMap, passable } from '../src/districts.js';

// Load the production collision grid and door resolver without Vite or a renderer.
const fetch = globalThis.fetch;
const Image = globalThis.Image;
try {
  globalThis.fetch = async () => new Response(readFileSync(new URL('../public/hk-map.json', import.meta.url)));
  globalThis.Image = class { async decode() {} };
  await indexMap();
} finally {
  globalThis.fetch = fetch;
  if (Image) globalThis.Image = Image;
  else delete globalThis.Image;
}

function game(fragments = []) {
  const doors = Object.create(Doors.prototype);
  doors.cache = new Map();
  doors.nearby = [doors.get(anchors.heist.bank), doors.get(anchors.signal.tower)];
  const g = {
    scene: new THREE.Scene(), player: new THREE.Group(), contact: new THREE.Group(), kappas: [],
    state: { operation: operationSave({ fragments }), wanted: 0, pack: { items: Array(8).fill('gold') } },
    events: [],
    makeVehicle(type, position) {
      const vehicle = new THREE.Group();
      vehicle.position.copy(position);
      vehicle.userData = { type, isBoat: type === 'boat' };
      return vehicle;
    },
    nearbyRide() { return this.vehicles.find(v => v.position.distanceTo(this.player.position) < 7); },
    tryRide() { this.player.userData.mounted = this.nearbyRide(); },
    raiseWanted(amount) { this.state.wanted = Math.min(3, this.state.wanted + amount); },
    pursuit: { clear() { g.state.wanted = 0; } },
    festivals: { override: null, flashSignal() { g.events.push('signal'); } },
    saveState() { this.events.push(structuredClone(this.state.operation)); return !this.fail; },
    startBirthday() { this.events.push('birthday'); },
    showToast(message) { this.toast = message; },
    buildings: {
      doors, room: null,
      enter(door) {
        this.room = { door, scene: new THREE.Scene(), dispose() {} };
        this.room.scene.add(g.player, g.contact);
        this.place(0, .003, 3.8);
      },
      place(x, y, z) { g.player.position.set(x, y, z); },
      leave() {
        g.scene.add(g.player, g.contact);
        this.room.dispose();
        this.room = null;
      }
    }
  };
  g.scene.add(g.player, g.contact);
  g.vehicles = layout.points.rides.map(([type, x, z]) => g.makeVehicle(type, new THREE.Vector3(x, 0, z)));
  const q = g.quests = new Missions(g);
  g.move = p => g.player.position.set(p.x ?? p[0], 0, p.z ?? p[1]);
  g.start = id => {
    g.move(q.pins().find(p => p.id === id));
    assert.ok(q.prompt(), id);
    assert.equal(q.interact(), true, id);
  };
  return g;
}

test('runtime anchors scale outdoor coordinates and preserve planning metadata', () => {
  const scale = ([x, z]) => [x * .75, z * .75];
  assert.deepEqual(anchors, {
    ...planning,
    heist: { ...planning.heist, drop: scale(planning.heist.drop) },
    swim: { buoys: planning.swim.buoys.map(scale), capsule: scale(planning.swim.capsule) },
    drive: { ...planning.drive, path: planning.drive.path.map(scale) },
    van: { loop: planning.van.loop.map(scale) },
    escape: { alarm: scale(planning.escape.alarm) },
    home: { ...planning.home, lookAt: scale(planning.home.lookAt) },
    finale: { launch: scale(planning.finale.launch) }
  });
});

test('escape can be first, pauses, soft-fails in safety and clears after 45 active seconds', () => {
  const g = game(), q = g.quests;
  assert.deepEqual(q.pins().map(pin => pin.id), ids);
  g.start('escape');
  assert.equal(g.state.wanted, 3);
  q.update(12);
  g.buildings.room = { isHome: true };
  q.update(40);
  assert.equal(q.active, null);
  assert.deepEqual(g.events, []);
  g.buildings.room = null;
  g.start('escape');
  g.paused = true;
  q.update(60);
  g.paused = false;
  q.update(44.9);
  assert.match(q.objective().progress, /1 s/);
  assert.deepEqual(g.events, []);
  q.update(.1);
  assert.equal(g.state.wanted, 0);
  assert.deepEqual(g.state.operation.fragments, ['escape']);
  assert.equal(q.interact(), false);
  assert.equal(g.events.length, 1);
});

test('vault hold resets on release and range exit, parcel stays outside a full backpack', () => {
  const g = game(), q = g.quests;
  g.start('bank');
  assert.equal(q.interact(), false);
  g.move([0, -5]);
  q.holding = true;
  q.update(1.2);
  assert.equal(q.prompt().progress, .5);
  q.holding = false;
  q.update(.02);
  assert.equal(q.prompt().progress, 0);
  q.holding = true;
  q.update(1);
  g.move([0, 0]);
  q.update(1);
  g.move([0, -5]);
  assert.equal(q.prompt().progress, 0);
  q.update(2.4);
  assert.ok(q.bankParcel.visible);
  assert.ok(q.interact());
  assert.equal(g.state.wanted, 2);
  assert.equal(g.state.pack.items.length, 8);
  g.buildings.leave();
  g.move(anchors.heist.drop);
  assert.ok(q.interact());
  assert.deepEqual(g.state.operation.fragments, ['bank']);
  assert.equal(q.interact(), false);
});

test('swim counts distinct buoys by boat or swimming and requires a nearby capsule pickup', () => {
  const g = game(), q = g.quests;
  g.start('swim');
  q.update(.1);
  assert.equal(q.objective().progress, '1 / 3');
  g.move(anchors.swim.capsule);
  assert.equal(q.interact(), false);
  g.player.userData.mounted = g.makeVehicle('boat', g.player.position);
  for (const i of [2, 2, 1]) {
    g.move(swimBuoys[i]);
    q.update(.1);
  }
  assert.equal(q.objective().progress, '3 / 3');
  assert.equal(q.interact(), false);
  g.move(anchors.swim.capsule);
  assert.ok(q.interact());
  assert.deepEqual(g.state.operation.fragments, ['swim']);
});

test('driving needs a road vehicle, ordered checkpoints and a fresh timer on retry', () => {
  const g = game(), q = g.quests;
  const { path, gates } = deliveryCourse;
  assert.deepEqual(q.course.map(({group}) => [group.position.x, group.position.z]), gates.map(i => path[i]));
  g.start('drive');
  assert.ok(g.player.userData.mounted);
  g.move(path[gates[2]]);
  q.update(66);
  assert.match(q.prompt().label, /Retry/);
  assert.ok(q.interact());
  assert.deepEqual(g.player.position.toArray(), g.player.userData.mounted.position.toArray());
  g.move(path[gates[1]]);
  q.update(1);
  assert.match(q.objective().progress, /^0 \/ 6/);
  g.player.userData.mounted = null;
  g.move(path[gates[0]]);
  q.update(1);
  assert.match(q.objective().progress, /^0 \/ 6/);
  q.update(64);
  assert.equal(q.active, null);
  assert.deepEqual(g.events, []);
  g.start('drive');
  for (let i = 1; i < path.length; i++) {
    if (i > gates.at(-2)) {
      const { x, z } = q.objective().target;
      assert.deepEqual([x, z], path[i]);
    }
    g.move(path[i]);
    q.update(2);
  }
  assert.deepEqual(g.state.operation.fragments, ['drive']);
});

test('Two IFC lift, roof boundary, drone interruption, lobby return and signal flash', () => {
  const g = game(), q = g.quests;
  g.start('signal');
  g.move(q.objective().target);
  assert.ok(q.interact());
  const roof = g.buildings.room;
  assert.ok(roof.isRoof && !roof.clear(7, 0) && roof.clear(0, -5));
  g.move(q.objective().target);
  q.update(4.8);
  q.holding = true;
  q.update(.2);
  assert.ok(q.prompt().progress > 0);
  q.update(1);
  assert.ok(roof.scanning);
  assert.equal(q.held, 0);
  q.holding = false;
  q.update(2);
  q.holding = true;
  q.update(2.5);
  assert.equal(g.buildings.room.door.id, anchors.signal.tower);
  assert.equal(g.player.parent, g.buildings.room.scene);
  assert.equal(q.active, null);
  assert.equal(g.events[0], 'signal');
  assert.deepEqual(g.state.operation.fragments, ['signal']);
});

test('van follows streets, requires a physical stop and rejects remote and expired pickups', () => {
  const g = game(), q = g.quests;
  const pin = q.pins()[4];
  assert.ok(q.van.isObject3D && q.van.parent === g.scene);
  assert.ok(!g.vehicles.includes(q.van));
  for (let i = 0; i < 500; i++) {
    q.update(.1);
    const { x, z } = q.pins()[4];
    assert.ok(passable(x, z, 0, 'car'));
  }
  assert.notEqual(q.pins()[4].x, pin.x);
  g.start('van');
  assert.equal(q.interact(), false);
  g.player.userData.mounted = g.vehicles.find(ride => ride.userData.type === anchors.drive.ride);
  q.update(.05);
  assert.ok(q.stopped);
  assert.equal(q.interact(), false);
  g.player.userData.mounted = null;
  g.move([0, 0]);
  assert.equal(q.interact(), false);
  q.update(15);
  g.move(q.van.position);
  assert.equal(q.interact(), false);
  g.move([0, 0]);
  q.update(.1);
  g.move(q.van.position);
  q.update(0);
  assert.ok(q.interact());
  assert.deepEqual(g.state.operation.fragments, ['van']);
});

test('live localization, cancellation, preview and failed sixth save preserve prior fragments', () => {
  const previous = ids.slice(0, 5);
  const g = game(previous), q = g.quests;
  q.focus('escape');
  g.state.operation.language = 'zh-Hant';
  assert.match(q.objective().label, /天星碼頭/);
  g.start('escape');
  q.update(44);
  q.cancel();
  q.update(10);
  assert.deepEqual(g.events, []);
  g.festivals.override = 0;
  g.start('escape');
  g.festivals.override = null;
  q.update(45);
  assert.deepEqual(g.events, []);
  g.fail = true;
  g.start('escape');
  q.update(45);
  assert.equal(g.state.operation.card, 'collecting');
  assert.deepEqual(g.state.operation.fragments, previous);
  assert.equal(g.events.length, 1);
  g.fail = false;
  g.start('escape');
  q.update(45);
  assert.deepEqual(g.events[1].fragments, ids);
  assert.equal(g.events[1].card, 'pending');
  assert.equal(g.events[2], 'birthday');
  assert.ok(q.pins().every(pin => pin.done));
});
