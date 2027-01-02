import * as THREE from 'three';
import { groundAt, passable } from '../../districts.js';
import { distance, lane, trace, vehicleClear } from './navigation.js';

const drivable = (x, z) => passable(x, z, 0, 'car');

// Follow the left lane of the mapped road, including short segments at bends.
function continuation(roads, current) {
  const { road, forward, end } = current;
  const sign = forward ? 1 : -1;
  let best, score = -.4;
  for (const next of roads.near(end, 5)) {
    if (next === road) continue;
    for (const direction of [true, false]) {
      const candidate = lane(next, direction);
      if (distance(end, candidate.start) > 3.6) continue;
      const dot = sign * (direction ? 1 : -1) * (road.dx * next.dx + road.dz * next.dz) / (road.length * next.length);
      if (dot > score && trace(end, candidate.start, drivable)) {
        best = candidate;
        score = dot;
      }
    }
  }
  return best;
}

function inFront(p, q, dx, dz, gap) {
  const x = q.x - p.x, z = q.z - p.z;
  const along = dx * x + dz * z;
  return along > 0 && along < gap && Math.abs(dx * z - dz * x) < 1.7;
}

export class Traffic {
  cars = [];
  refillAt = 0;
  pingAt = 0;

  constructor(g, drivers) {
    this.g = g;
    this.drivers = drivers;
    this.roads = g.pursuit.roads;
    this.prototype = g.makeVehicle('convertible', new THREE.Vector3());
  }

  populate(p, cap) {
    const candidates = [];
    for (const road of this.roads.near(p, 125)) {
      if (road.length < 12) continue;
      for (const forward of [true, false]) {
        const path = lane(road, forward);
        const d = distance(p, path.start);
        if (d > 125 || d < 22 || distance(p, path.end) > d + 15) continue;
        candidates.push({ path, d });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    for (const { path } of candidates) {
      let car = this.cars.find((car, i) => i < cap && !car.model.visible);
      if (!car && this.cars.length >= cap) break;
      const { start, end } = path;
      if (this.cars.some(c => c.model.visible && distance(c.model.position, start) < 18)) continue;
      const dx = (end.x - start.x) / path.road.length, dz = (end.z - start.z) / path.road.length;
      if (!vehicleClear('car', start.x, start.z, dx, dz) || !trace(start, { x: start.x + 10 * dx, z: start.z + 10 * dz }, drivable)) continue;
      if (!car) {
        const model = this.prototype.clone();
        model.name = 'City traffic';
        const driver = this.drivers[this.cars.length % this.drivers.length].clone();
        model.add(driver);
        this.g.scene.add(model);
        car = { model, driver, cruise: 6.5 + this.cars.length % 4 };
        this.cars.push(car);
      }
      car.path = path;
      car.speed = car.cruise;
      car.model.position.set(start.x, groundAt(start.x, start.z), start.z);
      car.model.rotation.y = Math.atan2(-dz, dx);
      car.model.visible = true;
    }
  }

  update(dt, t, player, people, density) {
    const cap = Math.ceil(density / 6);
    if (t >= this.refillAt) {
      if (this.cars.filter(c => c.model.visible).length < cap) this.populate(player, cap);
      this.refillAt = t + 1.4;
    }
    for (const [index, car] of this.cars.entries()) {
      const { model } = car, p = model.position;
      if (!model.visible) continue;
      if (index >= cap || distance(player, p) > 155) { model.visible = false; continue; }
      if (distance(p, car.path.end) < .15) {
        const next = continuation(this.roads, car.path);
        if (!next) { model.visible = false; continue; }
        car.path = next;
      }
      const end = car.path.end, d = distance(p, end);
      if (d < .01) continue;
      const dx = (end.x - p.x) / d, dz = (end.z - p.z) / d;
      const blocked = inFront(p, player, dx, dz, 7) || people.some(person => inFront(p, person.position, dx, dz, 6)) ||
        this.cars.some(other => other !== car && other.model.visible && inFront(p, other.model.position, dx, dz, 9)) ||
        this.g.vehicles?.some(v => !v.userData.isBoat && inFront(p, v.position, dx, dz, 8));
      const cruise = this.g.weather === 'storm' ? car.cruise * .7 : car.cruise;
      car.speed = THREE.MathUtils.damp(car.speed, blocked ? 0 : cruise, blocked ? 6 : 1.8, dt);
      const step = Math.min(d, car.speed * dt);
      if (step < .001) continue;
      const goal = { x: p.x + step * dx, z: p.z + step * dz };
      if (!trace(p, goal, (x, z) => vehicleClear('car', x, z, dx, dz), .4)) {
        model.visible = false;
        continue;
      }
      p.set(goal.x, groundAt(goal.x, goal.z), goal.z);
      const turn = Math.atan2(-dz, dx) - model.rotation.y;
      model.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
      if (car.speed > 7 && distance(player, p) < 35 && t >= this.pingAt) {
        this.g.radarPing?.('car', p);
        this.pingAt = t + 1.5;
      }
    }
  }
}
