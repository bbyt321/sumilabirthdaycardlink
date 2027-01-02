import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import layout from '../assets/models/layout.json' with { type: 'json' };

// Exercise the actual harbour polygons, including the prop colliders. Only
// replace the asset loading and chart image decoding normally done in the app.
const layoutUrl = new URL('../assets/models/layout.json', import.meta.url).href;
const hooks = registerHooks({
  load(url, context, next) {
    if (url !== layoutUrl) return next(url, context);
    return { format: 'module', source: `export default ${JSON.stringify(layout)}`, shortCircuit: true };
  }
});
const { indexMap, isWater, passable } = await import('../src/districts.js');
const { Pursuit } = await import('../src/operation/pursuit.js');
const { Crowd, Combat } = await import('../src/crowd.js');
const { clearSight, distance, trace } = await import('../src/operation/traffic/navigation.js');
hooks.deregister();
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => new Response(readFileSync(new URL('../public/hk-map.json', import.meta.url)));
globalThis.Image = class { async decode() {} };
await indexMap();
globalThis.fetch = originalFetch;
delete globalThis.Image;

function officer([role, x, z]) {
  const k = new THREE.Group(), arms = new THREE.Group(), rest = new THREE.Group();
  arms.add(new THREE.Group(), new THREE.Group());
  k.add(arms, rest);
  k.position.set(x, 0, z);
  k.userData = { role, arms, rest, dishWater: { visible: true }, hp: 100, home: k.position.clone() };
  return k;
}

function game(patrols = layout.points.patrols, [x, z] = layout.points.spawn) {
  const g = {
    scene: new THREE.Scene(), player: new THREE.Group(), velocity: new THREE.Vector3(),
    camera: new THREE.PerspectiveCamera(), cameraYaw: 0, shark: { visible: false },
    state: { wanted: 0, operation: { fragments: ['bank', 'drive'] }, pack: { equipped: 0, owned: [] } },
    weather: 'clear', quality: { crowd: 12 }, time: 0, delta: .05, bustedUntil: 0,
    festivals: { celebrating: false, floor: () => null }, buildings: { room: null }, quests: { active: null },
    kappas: patrols.map(officer), vehicles: [], pings: [], hits: 0, catches: 0,
    makeVehicle(type, position) {
      const vehicle = new THREE.Group();
      vehicle.position.copy(position);
      vehicle.userData.type = type;
      return vehicle;
    },
    controls: { weapon() {} }, audio: { tone() {}, flop() {} }, effects: { emit() {}, confetti() {}, trail() {} },
    combat: { hurt() { g.hits++; } }, radarPing(kind) { g.pings.push(kind); }, saveState() {},
    catchPlayer() { g.catches++; g.bustedUntil = g.time + 3; g.pursuit.clear(); },
    raiseWanted(stars) { g.pursuit.raise(stars); }
  };
  g.player.position.set(x, 0, z);
  for (const k of g.kappas) g.scene.add(k);
  g.pursuit = new Pursuit(g);
  return g;
}

function tick(g, dt = .05) {
  g.time += dt;
  g.pursuit.update(dt);
}

test('police contacts bump once, cap at three, and clear at home or during the private show', () => {
  const g = game([['land', -869, 389]], [-869, 388.5]);
  g.velocity.set(0, 0, 5);
  tick(g);
  tick(g);
  assert.equal(g.state.wanted, 1);
  g.raiseWanted(1);
  g.raiseWanted(3);
  assert.equal(g.state.wanted, 3);
  g.buildings.room = { isHome: true };
  tick(g);
  assert.equal(g.state.wanted, 0);
  g.buildings.room = null;
  g.festivals.active = 'birthday';
  g.raiseWanted(2);
  assert.equal(g.state.wanted, 2);
  g.festivals.celebrating = true;
  tick(g);
  assert.equal(g.state.wanted, 0);
  assert.ok(g.kappas[0].userData.arms.visible);
  assert.ok(!g.kappas[0].userData.rest.visible);
});

test('a foot patrol jumps into the harbour, swims, attacks visibly and climbs back out', () => {
  const g = game([['land', -869, 389]], [-869, 368]);
  const k = g.kappas[0];
  g.raiseWanted(1);
  for (let i = 0; i < 120; i++) tick(g);
  assert.equal(k.userData.mode, 'swim');
  assert.ok(k.visible && k.userData.arms.visible && g.hits > 0);
  assert.ok(g.pings.includes('splash') && g.pings.includes('siren'));
  assert.equal(g.pursuit.fleet.length, 0);
  g.player.position.set(-869, 0, 390);
  g.raiseWanted(1);
  for (let i = 0; i < 120; i++) tick(g);
  assert.equal(k.userData.mode, 'foot');
  assert.ok(k.userData.rest.visible);
});

test('car and boat deployments use the map, keep both meshes visible and retire on clear', () => {
  const g = game();
  g.raiseWanted(1);
  tick(g);
  assert.deepEqual(g.pursuit.fleet.map(v => v.mode), ['car']);
  g.raiseWanted(1);
  tick(g);
  assert.deepEqual(g.pursuit.fleet.map(v => v.mode), ['car', 'boat']);
  for (const v of g.pursuit.fleet) {
    assert.ok(v.model.visible && v.owner.k.visible);
    assert.equal(v.owner.k.userData.mode, v.mode);
    const { x, z } = v.model.position;
    assert.ok(passable(x, z, 0, v.mode));
    if (v.mode === 'car') assert.ok(g.pursuit.roads.contains(x, z));
  }
  for (let i = 0; i < 65; i++) {
    const previous = g.kappas.map(k => k.position.clone());
    tick(g);
    g.kappas.forEach((k, j) => {
      if (k.visible) assert.ok(trace(previous[j], k.position, (x, z) => passable(x, z), .1));
    });
  }
  g.pursuit.clear();
  assert.ok(g.pursuit.fleet.every(v => !v.model.visible));
  assert.equal(g.vehicles.length, 0);
});

test('a boat can attack offshore, remains visible, and vanishes with its defeated officer', () => {
  const g = game(undefined, [-699, 199]);
  g.raiseWanted(3);
  for (let i = 0; i < 70; i++) tick(g);
  const boat = g.pursuit.fleet.find(v => v.mode === 'boat');
  const k = boat.owner.k;
  assert.ok(g.hits && k.visible && boat.model.visible);
  assert.ok(distance(k.position, g.player.position) < 4);
  k.userData.hp = 0;
  k.userData.returnAt = g.time + 13;
  tick(g);
  assert.ok(!boat.model.visible && !k.visible);
  tick(g, 13);
  assert.equal(k.userData.hp, 100);
});

test('a road patrol stays on the mapped street with its driver visible at contact', () => {
  const g = game(undefined, [181.2, -509.9]);
  g.raiseWanted(2);
  tick(g);
  const car = g.pursuit.fleet.find(v => v.mode === 'car');
  const k = car.owner.k;
  for (let i = 0; i < 80; i++) {
    tick(g);
    const { x, z } = car.model.position;
    assert.ok(g.pursuit.roads.contains(x, z) && passable(x, z, 0, 'car'));
  }
  assert.ok(g.hits > 0 && k.visible && car.model.visible && k.userData.arms.visible);
  assert.ok(distance(k.position, g.player.position) < 3.25);
});

test('a witnessed crossing can deploy a boat after a two-star chase began inland', () => {
  const g = game([...layout.points.patrols, ['land', -869, 389]], [181.2, -509.9]);
  g.raiseWanted(2);
  tick(g);
  assert.ok(!g.pursuit.fleet.some(v => v.mode === 'boat'));
  const witness = g.kappas.at(-1);
  witness.rotation.y = 0;
  g.player.position.set(-869, 0, 368);
  tick(g);
  assert.equal(g.pursuit.unseen, 0);
  tick(g);
  const boat = g.pursuit.fleet.find(v => v.mode === 'boat');
  assert.ok(boat.model.visible && boat.owner.k.visible);
});

test('blocked sight and moving through a real Central building are both prevented', () => {
  const g = game([['land', -905, 387]], [-885, 387]);
  const k = g.kappas[0];
  k.rotation.y = -Math.PI / 2;
  assert.ok(!clearSight(k.position, g.player.position));
  g.raiseWanted(1);
  tick(g);
  assert.equal(g.pursuit.unseen, .05);
  for (let i = 0; i < 90; i++) {
    const previous = k.position.clone();
    tick(g);
    assert.ok(trace(previous, k.position, (x, z) => passable(x, z), .05));
  }
});

test('reacquisition at 19 seconds resets escape, or 20 seconds unseen clears the stars', () => {
  const g = game([['land', -869, 389]], [-869, 388]);
  g.raiseWanted(1);
  tick(g);
  g.player.position.set(181, 0, -510);
  tick(g, 19);
  assert.equal(g.pursuit.unseen, 19);
  g.player.position.set(-869, 0, 388);
  tick(g);
  assert.equal(g.pursuit.unseen, 0);
  g.player.position.set(181, 0, -510);
  tick(g, 20);
  assert.equal(g.state.wanted, 0);
});

test('open water breaks detection early while repeated escape alarms protect all 45 seconds', () => {
  const g = game([]);
  g.raiseWanted(1);
  g.player.position.set(-699, 0, 199);
  tick(g, 3);
  assert.equal(g.state.wanted, 0);
  g.quests.active = 'escape';
  for (let i = 1; i <= 44; i++) {
    g.raiseWanted(3);
    tick(g, 1);
    assert.equal(g.state.wanted, 3);
  }
  tick(g, 1);
  assert.equal(g.state.wanted, 0);
});

test('cucumbers and shock stun interrupt attacks and restore the dish', () => {
  const g = game([['land', -869, 389]], [-869, 388]);
  const k = g.kappas[0], data = k.userData;
  data.distracted = 1;
  data.distractTarget = { x: -869, z: 393 };
  g.raiseWanted(1);
  for (let i = 0; i < 20; i++) tick(g);
  assert.ok(k.position.z > 389 && !data.distractTarget);
  data.dizzy = .5;
  data.dishWater.visible = false;
  tick(g, .5);
  assert.equal(g.hits, 0);
  assert.ok(data.dishWater.visible && !k.rotation.z);
});

test('density, umbrellas, bark, heist panic and spectators work on both shores', () => {
  const g = game([]);
  const crowd = g.crowd = new Crowd(g.scene), p = g.player.position;
  const frame = (dt = .05) => crowd.update(dt, g.time += dt, p, g);
  g.weather = 'rain';
  frame();
  assert.equal(crowd.visible.length, 12);
  assert.equal(crowd.umbrellas.count, 12);
  const close = crowd.visible[0];
  g.pursuit.bark();
  assert.ok(close.gasp > g.time && close.panic > close.gasp);
  const before = distance(close.position, p);
  for (let i = 0; i < 28; i++) frame();
  assert.ok(distance(close.position, p) > before);
  g.quality.crowd = 26;
  g.weather = 'storm';
  g.quests.active = 'bank';
  g.quests.stage = 'delivery';
  frame();
  assert.equal(crowd.umbrellas.count, 26);
  assert.ok(crowd.visible.some(person => person.panic > g.time + 3));
  g.quests.active = null;
  g.time += 8;
  g.weather = 'clear';
  g.festivals.fireworks = { kind: 'birthday' };
  for (const [x,z] of [[-872,389],[-56,-359.1]]) {
    p.set(x,0,z);
    for (let i = 0; i < 170; i++) frame();
    assert.equal(crowd.umbrellas.count, 0);
    assert.ok(crowd.visible.some(person => person.watch && distance(person.position,person.watch) < 1));
    assert.ok(crowd.visible.every(person => !isWater(person.position.x,person.position.z)));
  }
});

test('human drivers travel on streets independently of mountable vehicles', () => {
  const g = game([]);
  const crowd = g.crowd = new Crowd(g.scene);
  crowd.update(.05, 0, g.player.position, g);
  const cars = crowd.traffic.cars;
  assert.ok(cars.length > 0 && cars.length <= 2);
  const first = cars[0], start = first.model.position.clone();
  assert.ok(first.driver.parent === first.model && first.driver.children.length >= 2);
  for (let i = 1; i < 20; i++) crowd.update(.05, i * .05, g.player.position, g);
  assert.ok(distance(first.model.position, start) > 1);
  for (const { model } of cars) assert.ok(passable(model.position.x, model.position.z, 0, 'car'));
  assert.equal(g.vehicles.length, 0);
});

test('combat raises wanted, draws proportional bars and hands a single zero-HP bust to the game', t => {
  const g = game([['land', -869, 389]], [-869, 391]);
  const hud = { style: {}, parentElement: { setAttribute() {} } };
  globalThis.document = { querySelector: () => hud, body: { classList: { contains: () => false } } };
  t.after(() => { delete globalThis.document; });
  g.crowd = new Crowd(g.scene);
  g.combat = new Combat(g);
  g.combat.fire();
  assert.equal(g.state.wanted, 1);
  assert.equal(g.kappas[0].userData.hp, 82);
  g.combat.update();
  const bar = g.combat.bar;
  assert.equal(bar.count, 2);
  const bg = new THREE.Matrix4(), fill = new THREE.Matrix4();
  bar.getMatrixAt(0,bg);
  bar.getMatrixAt(1,fill);
  assert.ok(Math.abs(fill.elements[0] / bg.elements[0] - .94 * .82) < .001);
  g.combat.hurt(100);
  g.combat.hurt(100);
  assert.equal(g.combat.health, 0);
  assert.equal(g.catches, 1);
  assert.equal(g.state.wanted, 0);
  assert.deepEqual(g.state.operation.fragments, ['bank', 'drive']);
});
