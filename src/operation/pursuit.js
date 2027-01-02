import * as THREE from 'three';
import { groundAt, isWater, passable } from '../districts.js';
import { Ornament } from '../festival-art.js';
import { Roads, clearSight, distance, lane, nearPoint, route, trace, vehicleClear } from './traffic/navigation.js';

const level = n => Math.max(0, Math.min(3, Math.trunc(Number(n) || 0)));
const walk = (x, z) => passable(x, z);
const wet = (g, x, z) => isWater(x, z) && g.festivals?.floor?.(x, z) == null;
const body = k => k?.children.find(m => m.isMesh && m.geometry.attributes.finish);
const range = { foot: 60, swim: 66, car: 86, boat: 100 };
const speed = { foot: 4.25, swim: 4.9, car: 13, boat: 11 };
const reach = { foot: 2.35, swim: 2.45, car: 3.25, boat: 4 };

function policeVehicle(g, mode, position) {
  const boat = mode === 'boat';
  const model = g.makeVehicle(boat ? 'police-boat' : 'convertible', position.clone());
  model.name = `Kappa patrol ${mode}`;
  const trim = new Ornament();
  for (const side of [-1, 1]) {
    const z = side * (boat ? 1.04 : .886);
    trim.box(0xf1f6fa, 0, .67, z, boat ? 3.65 : 2.1, .32, .035);
    trim.box(0x173660, 0, .59, z, boat ? 3.67 : 2.12, .1, .05);
    for (let i = -2; i <= 2; i++) trim.box(0xffdb33, i * .3, .72, z * 1.025, .14, .12, .04);
  }
  const x = boat ? 0 : -.83, y = boat ? 2.68 : 1.49;
  if (!boat) for (const z of [-.59, .59]) trim.box(0x1d3655, x, 1.21, z, .08, .55, .08);
  trim.box(0x162635, x, y, 0, .25, .09, 1.47);
  trim.mesh(model);
  const lamps = [0xff243d, 0x248aff].map((color, i) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.24, .15, .65), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    lamp.position.set(x, y + .11, i ? .36 : -.36);
    model.add(lamp);
    return lamp;
  });
  g.scene.add(model);
  return { model, lamps };
}

export class Pursuit {
  unseen = 0;
  escapeTime = 0;
  lastSeen = new THREE.Vector3();
  sirenAt = 0;
  bumpAt = 0;
  dispatched = 0;
  fleet = [];

  constructor(g) {
    this.g = g;
    this.roads = new Roads();
    this.drive = (x, z) => this.roads.contains(x, z) && passable(x, z, 0, 'car');
    this.sail = (x, z) => passable(x, z, 0, 'boat') && walk(x, z) && g.festivals?.floor?.(x, z) == null;
    g.state.wanted = level(g.state.wanted);
    // The old sea rig batches a dinghy into its rigid body. Share the land
    // geometry so each officer can leave a vehicle with its own joints intact.
    const uniform = body(g.kappas.find(k => k.userData.role === 'land'));
    this.units = g.kappas.map((k, index) => {
      const d = k.userData;
      if (d.role === 'sea' && uniform && body(k)) body(k).geometry = uniform.geometry;
      d.hp ??= 100;
      d.home ??= k.position.clone();
      d.mode = wet(g, k.position.x, k.position.z) ? 'swim' : 'foot';
      d.visionAngle = Math.PI * .7;
      d.visionRange = range[d.mode];
      return { k, index, path: [], rethink: 0, vehicle: null, jump: 0, touching: false, scale: k.scale.clone() };
    });
  }

  raise(stars = 1) {
    const g = this.g;
    if (g.bustedUntil || g.buildings?.room?.isHome || g.festivals?.celebrating || !level(stars)) return;
    const before = level(g.state.wanted);
    g.state.wanted = level(before + level(stars));
    if (!before) {
      this.unseen = this.escapeTime = this.dispatched = 0;
      this.sirenAt = g.time;
    }
    if (!g.buildings?.room && (before < g.state.wanted || g.quests?.active !== 'escape')) {
      this.lastSeen.copy(g.player.position);
      this.unseen = 0;
    }
  }

  clear() {
    this.g.state.wanted = 0;
    this.unseen = this.escapeTime = this.dispatched = 0;
    this.lastWater = false;
    for (const u of this.units) {
      u.path.length = 0;
      u.rethink = 0;
      if (u.vehicle) this.dismount(u);
    }
  }

  bark() {
    const g = this.g;
    if (!g.bustedUntil && !g.buildings?.room) g.crowd?.startle?.(g.player.position, g.time, 14, 2.4);
  }

  mount(u, mode) {
    const { k } = u;
    let vehicle = this.fleet.find(v => !v.owner && v.mode === mode);
    if (!vehicle) {
      vehicle = { ...policeVehicle(this.g, mode, k.position), mode };
      this.fleet.push(vehicle);
    }
    vehicle.owner = u;
    u.vehicle = vehicle;
    k.userData.mode = mode;
    if (mode === 'car') k.scale.copy(u.scale).multiplyScalar(.75);
    u.path.length = 0;
    u.rethink = 0;
  }

  dismount(u) {
    const { k, vehicle } = u;
    vehicle.model.visible = false;
    vehicle.owner = u.vehicle = null;
    k.scale.copy(u.scale);
    k.userData.mode = wet(this.g, k.position.x, k.position.z) ? 'swim' : 'foot';
    u.path.length = 0;
    u.rethink = 0;
  }

  dispatch(stars) {
    const g = this.g, target = this.lastSeen;
    const reserve = () => this.units.find(({ k, vehicle }) => k.userData.hp && !vehicle && !k.userData.dizzy &&
      !k.userData.distracted && distance(k.position, target) > 160);
    const nearby = (u, mode) => u.k.userData.hp && u.k.userData.mode === mode && distance(u.k.position, target) < 120;
    const deploy = (mode, spot) => {
      if (!spot) return;
      const u = reserve();
      if (!u) return;
      u.k.position.set(spot.x, groundAt(spot.x, spot.z), spot.z);
      u.k.rotation.y = Math.atan2(spot.x - target.x, spot.z - target.z);
      u.k.userData.mode = mode;
      u.path.length = 0;
      u.rethink = 0;
      if (mode === 'car' || mode === 'boat') this.mount(u, mode);
    };
    const atSea = this.lastWater = wet(g, target.x, target.z);
    const mode = atSea ? 'swim' : 'foot';
    if (reserve() && !this.units.some(u => nearby(u, mode) && distance(u.k.position, target) < 50)) {
      const free = p => wet(g, p.x, p.z) === atSea && walk(p.x, p.z) && trace(p, target, walk);
      deploy(mode, nearPoint(target, free, 26, 44));
    }
    if (!g.makeVehicle) return;
    if (reserve() && !atSea && !this.units.some(u => nearby(u, 'car'))) {
      let best, score = Infinity;
      for (const road of this.roads.near(target, 105)) {
        for (const forward of [true, false]) {
          const { start, end } = lane(road, forward);
          const d = distance(target, start);
          if (d < 24 || d > 110 || Math.abs(d - 48) >= score || distance(end, target) >= d) continue;
          if (!vehicleClear('car', start.x, start.z, (target.x - start.x) / d, (target.z - start.z) / d)) continue;
          const cost = Math.abs(d - 48) + (trace(start, target, walk) ? 0 : 42);
          if (cost < score) { score = cost; best = start; }
        }
      }
      deploy('car', best);
    }
    if (stars >= 2 && !this.units.some(u => nearby(u, 'boat'))) {
      const launch = p => {
        const d = distance(target, p) || 1;
        return vehicleClear('boat', p.x, p.z, (target.x - p.x) / d, (target.z - p.z) / d, this.sail);
      };
      const swimmer = this.units.find(u => nearby(u, 'swim') && !u.k.userData.dizzy && !u.k.userData.distracted && launch(u.k.position));
      if (swimmer && (!atSea || !reserve())) this.mount(swimmer, 'boat');
      else if (reserve()) deploy('boat', nearPoint(target, launch, 44, 100));
    }
  }

  move(u, target, dt, pace) {
    const { k } = u, d = k.userData, p = k.position, g = this.g;
    const allowed = d.mode === 'boat' ? this.sail : d.mode === 'car' ? this.drive : walk;
    if (g.time >= u.rethink && this.routesLeft > 0) {
      this.routesLeft--;
      u.path = route(p, target, allowed, u.vehicle ? 3.5 : 2.4);
      u.rethink = g.time + (u.path.length > 1 ? 1.15 : .4) + .03 * (u.index % 4);
      if (!u.path.length && u.vehicle) this.dismount(u);
    }
    const next = u.path[0];
    if (!next) return;
    const dist = distance(p, next);
    if (dist < .15) { u.path.shift(); return; }
    const dx = (next.x - p.x) / dist, dz = (next.z - p.z) / dist;
    const travel = Math.min(dist, dt * pace);
    const end = { x: p.x + travel * dx, z: p.z + travel * dz };
    const safe = (x, z) => allowed(x, z) && (!u.vehicle || vehicleClear(d.mode, x, z, dx, dz, this.sail));
    if (!trace(p, end, safe, .32)) {
      u.path.length = 0;
      if (u.vehicle) this.dismount(u);
      return;
    }
    p.x = end.x;
    p.z = end.z;
    k.rotation.y = Math.atan2(-dx, -dz);
    if (travel >= dist) u.path.shift();
  }

  pose(u, dt, party) {
    const g = this.g, { k, vehicle } = u, p = k.position, d = k.userData;
    if (!vehicle) {
      const swimming = wet(g, p.x, p.z);
      if (swimming && d.mode === 'foot') {
        u.jump = .55;
        g.effects?.emit(p, 0xc3f4ff, 8, 2, 'wake');
        g.radarPing?.('splash', p);
      }
      d.mode = swimming ? 'swim' : 'foot';
    }
    const swim = d.mode === 'swim', boat = d.mode === 'boat';
    const bob = .05 * Math.sin(g.time * 3 + u.index);
    u.jump = Math.max(0, u.jump - dt);
    const ground = g.festivals?.floor?.(p.x, p.z) ?? groundAt(p.x, p.z);
    p.y = swim ? -1.03 + bob + u.jump * 1.9 + .48 * Math.sin(Math.PI * u.jump / .55) : ground;
    const flash = Math.sin(g.time * 10) > 0;
    d.beacon?.material.color.setHex(flash ? 0xff3344 : 0x409cff);
    if (vehicle) {
      const { model, lamps } = vehicle;
      model.visible = k.visible;
      model.rotation.y = k.rotation.y + Math.PI / 2;
      model.position.set(p.x, boat ? bob : ground, p.z);
      if (boat) {
        model.translateX(-1.65);
        p.y = .48 + bob;
      } else p.y += .27;
      lamps[0].material.color.setHex(flash ? 0xff2939 : 0x681321);
      lamps[1].material.color.setHex(flash ? 0x112f67 : 0x298bff);
    }
    if (d.arms && d.rest) {
      d.arms.visible = party || swim || !!vehicle;
      d.rest.visible = !d.arms.visible;
      const clap = .5 + .5 * Math.sin(g.time * Math.PI * 4);
      d.arms.children.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.position.x = side * (party ? .49 - .32 * clap : .37);
        arm.rotation.x = swim && !party ? side * .7 * Math.sin(g.time * 7) : 0;
      });
      if (party) p.y += .063 * clap;
    }
  }

  update(dt) {
    const g = this.g, player = g.player, p = player.position, party = g.festivals?.celebrating;
    if (g.bustedUntil || g.buildings?.room?.isHome || party) this.clear();
    if (g.bustedUntil || g.buildings?.room) return;
    const stars = g.state.wanted = level(g.state.wanted);
    if (!stars && this.dispatched) this.clear();
    const escape = g.quests?.active === 'escape';
    this.escapeTime = stars && escape ? this.escapeTime + dt : 0;
    const backup = escape && this.escapeTime < 45 && this.unseen >= 8 && g.time >= this.backupAt;
    const crossed = stars > 1 && this.lastWater !== wet(g, this.lastSeen.x, this.lastSeen.z);
    if (stars > this.dispatched || backup || crossed) {
      if (backup || stars > this.dispatched) this.lastSeen.copy(p);
      this.backupAt = g.time + 10;
      this.dispatch(stars);
      this.dispatched = stars;
    }
    this.routesLeft = 1;
    let seen = false, inRange = false, closest = Infinity, siren;
    for (const u of this.units) {
      const { k, index } = u, d = k.userData, q = k.position;
      if (!d.hp) {
        if (u.vehicle) this.dismount(u);
        if (g.time < d.returnAt && !party) { k.visible = false; continue; }
        q.copy(d.home);
        d.hp = 100;
        d.returnAt = 0;
        d.mode = wet(g, q.x, q.z) ? 'swim' : 'foot';
        d.dizzy = d.distracted = 0;
        d.distractTarget = null;
        u.path.length = 0;
        k.rotation.z = 0;
        if (d.dishWater) d.dishWater.visible = true;
      }
      const dist = distance(q, p);
      k.visible = dist < 148;
      if (u.vehicle) u.vehicle.model.visible = k.visible;
      if (!k.visible && !d.dizzy && !d.distracted) continue;
      if (party) {
        k.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
        if (dist < 45 && g.time >= (d.nextThrow ?? 0)) {
          g.effects?.confetti(q, 9);
          d.nextThrow = g.time + 1;
        }
      } else if (d.dizzy > 0) {
        d.dizzy = Math.max(0, d.dizzy - dt);
        k.rotation.z = d.dizzy ? Math.sin(g.time * 12) * .28 : 0;
        if (!d.dizzy && d.dishWater) d.dishWater.visible = true;
        u.rethink = 0;
      } else if (d.distracted > 0 && d.distractTarget) {
        if (u.vehicle) this.dismount(u);
        if (u.lure !== d.distractTarget) { u.lure = d.distractTarget; u.rethink = 0; }
        if (distance(q, d.distractTarget) > 1.5) this.move(u, d.distractTarget, dt, speed[d.mode] * .85);
        d.distracted = Math.max(0, d.distracted - dt);
        if (!d.distracted) { d.distractTarget = null; u.rethink = 0; }
      } else if (k.visible) {
        const touching = dist < (player.userData.mounted ? 2.8 : 1.05);
        if (touching && !u.touching && g.time >= this.bumpAt && clearSight(q, p) &&
            (player.userData.mounted || g.velocity?.lengthSq() > 9)) {
          this.raise(1);
          this.bumpAt = g.time + 2;
        }
        u.touching = touching;
        d.visionRange = range[d.mode] * (g.weather === 'fog' ? .66 : 1) + stars * 5;
        if (stars) {
          const facing = (q.x - p.x) * Math.sin(k.rotation.y) + (q.z - p.z) * Math.cos(k.rotation.y);
          if (dist < d.visionRange) inRange = true;
          const sees = dist < d.visionRange && (dist < 10 || facing > dist * Math.cos(d.visionAngle / 2)) && clearSight(q, p);
          if (sees) { seen = true; this.lastSeen.copy(p); }
          if (dist < closest) { closest = dist; siren = q; }
          if (sees && dist < reach[d.mode] && (player.userData.vertical ?? 0) < .8 && Math.abs(q.y - p.y) < 2.8) {
            if (g.festivals?.hunt && g.time - g.combat.hitAt >= 1.1) g.effects.confetti(q, 24);
            this.pose(u, dt, false);
            g.combat.hurt(10 + stars * 2);
            if (g.bustedUntil) return;
            continue;
          }
          if (distance(q, this.lastSeen) > 1) this.move(u, this.lastSeen, dt, speed[d.mode] * (1 + stars * .11));
          else k.rotation.y += dt * 1.8;
        } else {
          const a = index * 2.4 + g.time * .3, x = q.x + Math.sin(a) * dt * .7, z = q.z + Math.cos(a) * dt * .7;
          if (walk(x, z) && wet(g, x, z) === (d.mode === 'swim')) { q.x = x; q.z = z; }
          k.rotation.y = a + Math.PI;
        }
      }
      this.pose(u, dt, party);
    }
    if (!stars) return;
    if (siren && g.time >= this.sirenAt) {
      g.radarPing?.('siren', siren);
      g.audio?.tone?.(660, .42, 'triangle', .11);
      g.audio?.tone?.(940, .42, 'triangle', .1, .38);
      this.sirenAt = g.time + 1.8;
    }
    this.unseen = seen ? 0 : this.unseen + dt;
    const offshore = !inRange && this.unseen >= 3 && wet(g, p.x, p.z);
    if ((!escape || this.escapeTime >= 45) && (this.unseen >= 20 || offshore)) {
      this.clear();
      g.saveState?.();
    }
  }
}
