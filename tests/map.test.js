import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import anchors from '../src/operation/anchors.js';
import {layout} from '../src/layout.js';
import {MAP_SCALE} from '../src/map-scale.js';
import {district, indexMap, isWater, passable} from '../src/districts.js';
import {cakeHeight} from '../src/scenery.js';
import {swimBuoys} from '../src/operation/missions.js';
import {operationSave} from '../src/operation/progress.js';
import {distance, projection, visibleBounds, withinMap, zoomAt} from '../src/operation/map/projection.js';
import {bindGestures} from '../src/operation/map/gestures.js';
import {drawScene} from '../src/operation/map/draw.js';
import {createRouter} from '../src/operation/map/routes.js';
import {filterNames, legend, liveMarkers, mapText, playerPoint} from '../src/operation/map/markers.js';

const bounds = [-6000, -6300, 6600, 2100];
const fetch = globalThis.fetch, Image = globalThis.Image;
try {
  globalThis.fetch = async () => new Response(readFileSync(new URL('../public/hk-map.json', import.meta.url)));
  globalThis.Image = class { async decode() {} };
  await indexMap();
} finally {
  globalThis.fetch = fetch;
  if (Image) globalThis.Image = Image;
  else delete globalThis.Image;
}

test('projection, camera heading, north lock and inverse use the runtime chart bounds', () => {
  assert.deepEqual(district.bounds, bounds);
  const [left, top, right, bottom] = district.bounds;
  const chart = projection(3360, 2240, [(left + right) / 2, (top + bottom) / 2], 3360 / (right - left));
  assert.deepEqual(chart.project(left, top), [0, 0]);
  assert.deepEqual(chart.project(right, bottom), [3360, 2240]);
  assert.deepEqual(visibleBounds(chart), bounds);
  const camera = projection(220, 220, [0, 0], .5, Math.PI / 2);
  assert.deepEqual(camera.project(-100, 0), [110, 60]);
  assert.deepEqual(projection(220, 220, [0, 0], .5).project(0, -100), [110, 60]);
  for (const angle of [0, .72, -2.76]) {
    const view = projection(591, 306, layout.points.spawn, .78, angle);
    for (const p of [...swimBuoys, anchors.finale.launch, ...anchors.van.loop]) {
      assert(distance(view.unproject(...view.project(...p)), p) < 1e-9);
    }
    const start = [51, 177], end = [110, 185];
    const zoom = projection(591, 306, zoomAt(view, start, end, 2.3), 2.3, angle);
    assert(distance(zoom.unproject(...end), view.unproject(...start)) < 1e-9);
  }
});

test('one tap pins, drags and pinches preserve the gesture focus and suppress release taps', t => {
  const events = {}, taps = [];
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { observe() {} };
  t.after(() => {globalThis.ResizeObserver = previous;});
  const canvas = {
    clientWidth: 500, clientHeight: 300, setPointerCapture() {},
    addEventListener(name, listener) { events[name] = listener; },
    getBoundingClientRect: () => ({left: 20, top: 15})
  };
  const input = (type, id, x, y) => events[type]({type, button: 0, pointerId: id, clientX: x + 20, clientY: y + 15, preventDefault() {}});
  const gestures = bindGestures(canvas, district.bounds, () => {}, (_, point) => taps.push(point));
  const [x, z] = layout.points.spawn;
  gestures.set([x, z], 1);
  input('pointerdown', 1, 250, 150);
  input('pointerup', 1, 250, 150);
  input('pointerdown', 1, 100, 150);
  input('pointermove', 1, 150, 150);
  assert.deepEqual(gestures.view.center, [x - 50, z]);
  input('pointerdown', 2, 250, 150);
  const focus = gestures.view.unproject(200, 150);
  input('pointermove', 2, 350, 150);
  assert.equal(gestures.view.scale, 2);
  assert.deepEqual(gestures.view.unproject(250, 150), focus);
  input('pointerup', 2, 350, 150);
  input('pointerup', 1, 150, 150);
  input('pointerdown', 3, 99, 120);
  input('pointercancel', 3, 99, 120);
  input('lostpointercapture', 3, 99, 120);
  assert.deepEqual(taps, [[x, z]]);
});

test('chart labels project landmarks and travel stops in world metres', () => {
  const labels = new Map();
  const ctx = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, strokeText() {},
    createRadialGradient: () => ({addColorStop() {}}),
    measureText: text => ({width: text.length * 4}),
    fillText: (text, x, z) => labels.set(text, [x, z])
  };
  const [x, z] = layout.points.spawn;
  const game = {buildings: {}, player: {position: {x, z}}, cameraYaw: 0, state: {operation: {language: 'en'}}};
  const view = projection(900, 560, [260, -275], .24);
  drawScene(ctx, view, game, {district, layout, markers: [], tiles() {}}, false);
  const [centralX, centralY] = view.project(x, z);
  const [promenadeX, promenadeY] = view.project(258, -274.5);
  assert.deepEqual(labels.get('Central'), [centralX, centralY + 38]);
  assert.deepEqual(labels.get('Victoria Harbour'), view.project(-273.75, 48.75));
  assert.deepEqual(labels.get('TST Promenade'), [promenadeX, promenadeY + 23]);

  const overview = projection(900, 560, [300, -2100], .1);
  labels.clear();
  drawScene(ctx, overview, game, {district, layout, markers: [], tiles() {}}, false);
  assert.deepEqual(labels.get('Kowloon'), [450, 280]);
});

test('street routes use shared junctions, obey car restrictions and reject blocked destinations', () => {
  const roads = [[6, 0, 0, 100, 0, 100, 100], [-2, 0, 0, 100, 100]];
  const route = createRouter({roads}, {isWater: () => false, passable: x => x !== 150});
  assert.deepEqual(route([0, 0], [100, 100], 'foot').points, [[0, 0], [100, 100]]);
  assert.deepEqual(route([0, 0], [100, 100], 'car').points, [[0, 0], [100, 0], [100, 100]]);
  assert.equal(route([0, 0], [150, 0]), null);
  assert.equal(route([0, 0], [550, 500]), null);
});

test('water routes reject even a narrow island, including a boat-only obstacle', () => {
  const land = [[49.2, -2, 49.5, -2, 49.5, 2, 49.2, 2]];
  const route = createRouter({land, roads: []}, {
    isWater: (x, z) => z > 2 || z < -2 || x < 49.2 || x > 49.5,
    passable: (x, z, h, mode) => mode !== 'boat' || x < 30 || x > 60
  });
  assert.equal(route([0, 0], [100, 0]), null);
  assert.equal(route([0, 10], [100, 10], 'boat'), null);
  assert.deepEqual(route([0, 10], [100, 10]).points, [[0, 10], [100, 10]]);
});

test('real harbour routes cover Central pier, the road loop, three buoys and a shore crossing', () => {
  const route = createRouter(district, {isWater, passable, waterObstacle: (x, z) => cakeHeight(x, z) !== null});
  assert.equal(route(layout.points.spawn, anchors.heist.drop).kind, 'road');
  const loop = anchors.van.loop;
  assert.deepEqual(route(loop[0], loop[5], 'car').points, loop.slice(0, 6));
  const swimRoute = [...swimBuoys, anchors.swim.capsule];
  for (let i = 1; i < swimRoute.length; i++) {
    assert.equal(route(swimRoute[i - 1], swimRoute[i], 'boat').kind, 'water');
  }
  for (const destination of [anchors.escape.alarm, anchors.finale.launch]) {
    const crossing = route(layout.points.spawn, destination);
    assert.equal(crossing.kind, 'water');
    assert.deepEqual(crossing.points[0], layout.points.spawn);
    assert.deepEqual(crossing.points.at(-1), destination);
    assert(crossing.points.every(point => withinMap(point, district.bounds)));
    assert(crossing.points.some(p => isWater(...p)));
  }
});

test('saved waypoint, language and radar orientation survive reload, including a zero coordinate', () => {
  const saved = operationSave({waypoint: [0, -55], language: 'zh-Hant', north: true});
  assert.deepEqual(saved.waypoint, [0, -41.25]);
  assert.deepEqual(operationSave(JSON.parse(JSON.stringify(saved))), saved);
  assert.deepEqual(operationSave({waypoint: [0, -55], waypointScale: MAP_SCALE}).waypoint, [0, -55]);
  assert.equal(operationSave({waypoint: [Infinity, 0]}).waypoint, null);
  for (const value of [...filterNames, ...Object.values(legend), ...layout.points.travel.map(stop => stop[0])]) {
    assert.equal(mapText(value, 'en'), value);
    assert.notEqual(mapText(value, 'zh-Hant'), value);
  }
});

test('live mission, van, patrol, home, screen and festival layers respect filtering and the calendar', () => {
  const position = {x: 13, z: 4};
  const game = {
    state: {operation: {fragments: ['bank']}}, time: 4,
    player: {position}, vehicles: [], boats: [],
    buildings: {doors: {get: id => id === anchors.home.tower && position, destinations: [], nearby: []}},
    festivals: {clock: {month: 1, day: 16}, fireworks: true, target: position},
    quests: {pins: () => ['bank','swim','drive','signal','van','escape'].map((id, i) => ({id, number: i + 1, x: i, z: i})),
      objective: () => ({target: position}), van: {position, visible: false}},
    kappas: ['foot','swim','car','boat'].map(mode => ({position, userData: {mode, hp: 100}}))
  };
  const markers = filter => liveMarkers(game, filter, [[20, 30]], []);
  const missions = markers('missions');
  assert.deepEqual(missions.filter(m => m.pin).map(m => m.pin.number), [1, 2, 3, 4, 5, 6]);
  assert.equal(missions.filter(m => m.kind === 'done').length, 1);
  assert.deepEqual(missions.filter(m => m.kind === 'buoy').map(m => m.point), swimBuoys);
  assert.deepEqual(markers('police').map(m => m.kind), ['foot', 'swim', 'patrolCar', 'patrolBoat']);
  assert.deepEqual(markers('home').map(m => m.kind), ['home', 'screen']);
  assert.deepEqual(markers('vehicles')[0].point, [13, 4]);
  position.x = 72;
  assert.deepEqual(markers('missions').find(m => m.pin?.id === 'van').point, [72, 4]);
  assert.deepEqual(markers('holiday').find(m => m.kind === 'firework').point, anchors.finale.launch);
  game.festivals.clock = {month: 10, day: 31};
  assert.deepEqual(markers('holiday'), []);
  game.buildings.room = {door: {x: 2, z: 5, nx: 1, nz: 0}};
  assert.deepEqual(playerPoint(game), [3.55, 5]);
});
