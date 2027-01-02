import * as THREE from 'three';
import anchors from './anchors.js';
import { groundAt, isWater } from '../districts.js';
import { MAP_SCALE } from '../map-scale.js';
import { award, ids } from './progress.js';
import { missionText } from './missions/text.js';
import { Rooftop } from './missions/roof.js';
import { beacon, buoy, checkpoint, courseTurn, dressVan, parcel } from './missions/visuals.js';

const point = ([x, z]) => ({ x, z });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const outside = door => ({ x: door.x + door.nx * 2, z: door.z + door.nz * 2 });

// Adjust the scaled delivery line around the waterfront buildings and street furniture.
// Entries replace single planning points with one or more points in world metres.
const driveDetours = {
  1: [[-39.25, -285.5]],
  2: [[-42.75, -278.5]],
  4: [[36, -263.825]],
  5: [[67.5, -266.825]],
  7: [[106.25, -266.75]],
  9: [[145.125, -269.575]],
  10: [[184.5, -270.4], [188.2, -270]],
  11: [[197.9, -270.1]],
  12: [[200.4, -272.5], [204.1, -272.9]]
};
export const deliveryCourse = { path: [], gates: [] };
for (const [i, anchor] of anchors.drive.path.entries()) {
  if (anchors.drive.gates.includes(i)) deliveryCourse.gates.push(deliveryCourse.path.length);
  deliveryCourse.path.push(...(driveDetours[i] ?? [anchor]));
}
const path = deliveryCourse.path.map(point);
const gates = deliveryCourse.gates;
const bendRange = path.slice(0, -1).map((p, i) => Math.min(3, distance(p, path[i + 1]) / 4));
const loop = anchors.van.loop.map(point);
// Cake Island keeps its game-sized collision surface. Shift the middle buoy to clear it.
export const swimBuoys = anchors.swim.buoys.map(([x, z], i) => i === 1 ? [x + 8, z + 8] : [x, z]);
const buoys = swimBuoys.map(point);
const capsule = point(anchors.swim.capsule);
const drop = point(anchors.heist.drop);
const vault = { x: 0, z: -5.35 };
const exit = { x: 0, z: 5.85 };
const holdTime = 2.4;
const driveTime = 65;
const escapeTime = 45;
const vanSpeed = 8;
const seconds = time => `${Math.ceil(time)} s`;

export class Missions {
  active = null;
  tracked = null;
  holding = false;
  held = 0;
  elapsed = 0;
  visited = new Set();
  vanSegment = 1;
  stopped = 0;

  constructor(g) {
    this.g = g;
    const doors = g.buildings.doors;
    this.bank = doors.get(anchors.heist.bank);
    this.tower = doors.get(anchors.signal.tower);
    this.van = g.makeVehicle('cake-van', new THREE.Vector3(loop[0].x, 0, loop[0].z));
    this.van.position.y = groundAt(loop[0].x, loop[0].z);
    this.vanMarker = dressVan(this.van);
    g.scene.add(this.van);
    this.starts = {
      bank: outside(this.bank), swim: buoys[0], drive: path[0], signal: outside(this.tower),
      van: this.van.position, escape: point(anchors.escape.alarm)
    };
    this.markers = new Map();
    for (const [index, id] of ids.entries()) {
      if (id === 'van') continue;
      const { x, z } = this.starts[id];
      const marker = beacon(index + 1);
      marker.position.set(x, groundAt(x, z), z);
      this.markers.set(id, marker);
      g.scene.add(marker);
    }
    this.floats = buoys.map(({ x, z }, index) => {
      const mesh = buoy(index + 1);
      mesh.position.set(x, 0, z);
      g.scene.add(mesh);
      return mesh;
    });
    this.gift = parcel(g.scene, capsule.x, .3, capsule.z, true);
    this.pier = beacon(1);
    this.pier.position.set(drop.x, groundAt(drop.x, drop.z), drop.z);
    g.scene.add(this.pier);
    this.course = gates.map(index => {
      const gate = checkpoint();
      const { x, z } = path[index];
      gate.group.position.set(x, groundAt(x, z), z);
      gate.group.rotation.y = Math.atan2(x - path[index - 1].x, z - path[index - 1].z);
      gate.group.scale.set(MAP_SCALE, 1, MAP_SCALE);
      g.scene.add(gate.group);
      return gate;
    });
    this.turn = courseTurn();
    g.scene.add(this.turn);
    this.draw();
  }

  get text() { return missionText(this.g.state.operation.language); }
  get player() { return this.g.player.position; }
  get ride() { return this.g.player.userData.mounted; }
  get driving() { return this.ride && !this.ride.userData.isBoat; }
  get room() { return this.g.buildings.room; }
  get atSea() {
    return this.ride ? this.ride.userData.isBoat : isWater(this.player.x, this.player.z);
  }

  done(id) { return this.g.state.operation.fragments.includes(id); }

  pins() {
    const labels = this.text;
    return ids.map((id, index) => {
      const { x, z } = this.starts[id];
      return { id, number: index + 1, x, z, label: labels[id], done: this.done(id) };
    });
  }

  focus(id) {
    if (!ids.includes(id) || this.done(id)) return;
    if (this.active && this.active !== id) this.cancel();
    this.retryUntil = 0;
    this.tracked = id;
    this.g.hudTime = 0;
  }

  begin(id) {
    this.retryUntil = 0;
    this.active = this.tracked = id;
    this.preview = this.g.festivals.override !== null;
    this.g.hudTime = 0;
    this.held = 0;
    if (id === 'bank') this.stage = 'vault';
    if (id === 'swim') {
      this.visited.clear();
      this.g.raiseWanted(1);
      this.visitBuoys();
    }
    if (id === 'drive') {
      this.gate = 0;
      this.bend = 1;
      this.remaining = driveTime;
    }
    if (id === 'escape') {
      this.remaining = escapeTime;
      this.g.raiseWanted(3);
    }
  }

  cancel() {
    const wasRoof = this.room?.isRoof;
    this.active = this.tracked = this.stage = null;
    this.holding = false;
    this.pullingAway = false;
    this.retryUntil = 0;
    this.held = this.remaining = this.stopped = 0;
    this.visited.clear();
    this.g.hudTime = 0;
    if (wasRoof) this.g.buildings.leave();
    this.draw();
  }

  retry(message) {
    const id = this.active;
    this.cancel();
    this.focus(id);
    this.g.showToast(message);
  }

  finish() {
    const g = this.g;
    const id = this.active;
    const op = g.state.operation;
    if (!id || this.done(id)) return this.cancel();
    if (id === 'escape' || id === 'bank' || id === 'swim') g.pursuit.clear();
    if (this.preview || g.festivals.override !== null) {
      this.cancel();
      g.showToast(this.text.preview);
      return;
    }
    const previousCard = op.card;
    if (!award(op, id)) return this.cancel();
    let saved = false;
    try { saved = g.saveState(); }
    catch { saved = false; }
    if (!saved) {
      op.fragments.pop();
      op.card = previousCard;
      this.retry(this.text.saveRetry);
      return;
    }
    // The bank handoff and last drive gate share gift coordinates. The drive
    // can end before the legacy pickup check runs for the first time here.
    if (!this.room) g.deferGiftHere?.();
    this.cancel();
    g.refreshFragments?.();
    g.audio?.chirp();
    g.effects?.confetti(g.player.position, 16);
    g.showToast(this.text.fragment(op.fragments.length));
    if (op.card === 'pending') {
      if (this.room) g.buildings.leave();
      g.startBirthday();
    }
  }

  action() {
    const g = this.g;
    if (g.bustedUntil || this.room?.isHome || g.player.userData.vertical > .1) return null;
    const near = (target, range) => distance(this.player, target) <= range;
    const room = this.room;
    if (room) {
      if (room.isRoof) {
        if (near(exit, 1.75)) return 'lobby';
        if (near(vault, 1.75)) return room.scanning ? 'drone' : 'upload';
      } else if (near(vault, 1.75)) {
        if (room.door.id === this.bank.id && !this.done('bank') && (!this.active || this.active === 'bank')) {
          if (this.stage !== 'delivery') return this.stage === 'parcel' ? 'parcel' : 'vault';
        }
        if (room.door.id === this.tower.id && !this.done('signal') && !this.active) return 'lift';
      }
      return null;
    }
    if (this.active === 'bank' && this.stage === 'delivery' && near(drop, 4.5)) return 'deliver';
    if (this.active === 'swim' && this.visited.size === buoys.length && this.atSea && near(capsule, 6)) return 'capsule';
    if (this.active === 'van' && this.stopped > 0 && !this.ride && near(this.van.position, 3.8)) return 'collectVan';
    if (this.active) return null;
    if (!this.done('swim') && this.atSea && near(buoys[0], 7)) return 'swimStart';
    if (!this.done('drive') && near(path[0], 6.5) && !this.ride?.userData.isBoat) return 'driveStart';
    if (!this.done('escape') && near(this.starts.escape, 5)) return 'alarm';
    if (!this.done('van') && (near(this.van.position, 12) || near(loop[0], 5))) return 'trackVan';
    if (!this.ride) {
      const door = g.buildings.doors.closest(this.player);
      if (door?.id === this.bank.id && !this.done('bank')) return 'bank';
      if (door?.id === this.tower.id && !this.done('signal')) return 'signal';
    }
    if (this.driving && !g.state.wanted && this.elapsed < this.retryUntil) return 'retryRun';
    return null;
  }

  prompt() {
    const key = this.action();
    if (!key) return null;
    const label = this.text[key];
    if (key === 'vault' || key === 'upload') return { label, hold: true, progress: this.held / holdTime };
    return { label };
  }

  interact() {
    const g = this.g;
    if (g.paused || g.bustedUntil) return false;
    const key = this.action();
    if (!key) return false;
    switch (key) {
      case 'bank':
      case 'signal':
        this.focus(key);
        g.buildings.enter(key === 'bank' ? this.bank : this.tower);
        g.showToast(key === 'bank' ? this.text.vault : this.text.lift);
        break;
      case 'vault':
        if (!this.active) this.begin('bank');
        break;
      case 'parcel':
        this.stage = 'delivery';
        g.raiseWanted(2);
        g.showToast(this.text.bankDrop);
        break;
      case 'deliver':
      case 'capsule':
      case 'collectVan':
        this.finish();
        break;
      case 'swimStart':
        this.begin('swim');
        break;
      case 'driveStart':
        if (!this.ride) this.boardCar();
        if (this.driving) this.begin('drive');
        else g.showToast(this.text.board);
        break;
      case 'retryRun': {
        const { x, z } = path[0];
        const yaw = Math.atan2(x - path[1].x, z - path[1].z);
        this.ride.position.set(x, groundAt(x, z), z);
        this.ride.rotation.y = yaw + Math.PI / 2;
        g.buildings.place(x, this.ride.position.y, z, yaw);
        this.begin('drive');
        break;
      }
      case 'lift':
        this.begin('signal');
        this.enterRoof();
        break;
      case 'lobby':
        this.returnToLobby();
        this.cancel();
        break;
      case 'trackVan':
        this.begin('van');
        break;
      case 'alarm':
        this.begin('escape');
        break;
    }
    g.hudTime = 0;
    return true;
  }

  objective() {
    const t = this.text;
    const id = this.active || this.tracked;
    if (this.room?.isHome) return null;
    if (this.room) {
      if (this.room.isRoof) return { label: this.room.scanning ? t.drone : t.upload, target: vault };
      if (this.room.door.id === this.bank.id && !this.done('bank') && (!this.active || this.active === 'bank')) {
        if (this.stage === 'delivery') return { label: t.bankExit, target: exit };
        return { label: this.stage === 'parcel' ? t.parcel : t.vault, target: vault };
      }
      if (this.room.door.id === this.tower.id && !this.done('signal') && !this.active) return { label: t.lift, target: vault };
      return null;
    }
    if (!id || this.done(id)) return null;
    if (!this.active) return { label: t[id], target: this.starts[id] };
    switch (id) {
      case 'bank':
        return this.stage === 'delivery' ? { label: t.bankDrop, target: drop } : { label: t.bank, target: this.starts.bank };
      case 'swim': {
        const remaining = buoys.filter((_, i) => !this.visited.has(i));
        remaining.sort((a, b) => distance(a, this.player) - distance(b, this.player));
        return { label: remaining.length ? t.buoy : t.capsule, target: remaining[0] || capsule, progress: `${this.visited.size} / 3` };
      }
      case 'drive':
        return {
          label: this.driving ? (this.bend === gates[this.gate] ? t.gate : t.turn) : t.board,
          target: path[this.bend], progress: `${this.gate} / ${gates.length} · ${seconds(this.remaining)}`
        };
      case 'van':
        if (!this.stopped) return { label: t.stopVan, target: this.van.position };
        return { label: this.ride ? t.exitRide : t.collectVan, target: this.van.position, progress: seconds(this.stopped) };
      case 'escape':
        return { label: t.chase, target: this.escapeDirection(), progress: seconds(this.remaining) };
      default:
        return null;
    }
  }

  draw() {
    this.drawRoom();
    const outdoors = !this.room;
    const near = (p, range) => outdoors && distance(p, this.player) < range;
    for (const [id, marker] of this.markers) {
      marker.visible = !this.done(id) && !this.active && near(marker.position, 170);
    }
    this.van.visible = near(this.van.position, 250);
    if (this.vanMarker) this.vanMarker.visible = !this.done('van');
    this.pier.visible = this.stage === 'delivery' && near(drop, 165);
    this.floats.forEach((mesh, index) => {
      mesh.visible = this.active === 'swim' && !this.visited.has(index) && near(buoys[index], 310);
      mesh.position.y = .11 * Math.sin(this.elapsed * 2 + index);
    });
    this.gift.visible = this.visited.size === buoys.length && near(capsule, 125);
    this.gift.position.y = .34 + .09 * Math.sin(this.elapsed * 2);
    this.course.forEach(({ group, glow }, i) => {
      group.visible = this.active === 'drive' && i >= this.gate && near(group.position, 155);
      if (group.visible) glow.material.color.setScalar(i === this.gate ? 1 : .24);
    });
    this.turn.visible = outdoors && this.active === 'drive' && this.bend < gates[this.gate];
    if (this.turn.visible) {
      const { x, z } = path[this.bend];
      const next = path[this.bend + 1];
      this.turn.position.set(x, groundAt(x, z) + .09, z);
      this.turn.rotation.y = Math.atan2(next.x - x, next.z - z);
    }
  }

  drawRoom() {
    const room = this.room;
    if (room !== this.decoratedRoom) {
      this.decoratedRoom = room;
      this.indoorMarker = this.bankParcel = null;
      if (!room || room.isHome || room.isRoof) return;
      if (room.door.id === this.bank.id || room.door.id === this.tower.id) {
        const bank = room.door.id === this.bank.id;
        this.indoorMarker = beacon(bank ? 1 : 4, .66, 1.65);
        this.indoorMarker.position.set(vault.x, 0, vault.z);
        room.scene.add(this.indoorMarker);
        if (bank) this.bankParcel = parcel(room.scene, 0, .35, -5.71);
      }
    }
    if (this.indoorMarker) {
      const id = this.bankParcel ? 'bank' : 'signal';
      this.indoorMarker.visible = !this.done(id) && (!this.active || this.active === id) && this.stage !== 'delivery' && distance(this.player, vault) > 1.75;
      if (this.bankParcel) this.bankParcel.visible = this.stage === 'parcel';
    }
  }

  enterRoof() {
    const g = this.g;
    const lobby = this.room;
    const roof = new Rooftop(g, this.tower, anchors.signal.landmark);
    roof.scene.add(g.player, g.contact);
    lobby.dispose();
    g.buildings.room = roof;
    roof.advance(0, g.player.position);
    g.buildings.place(0, .003, 3.8, 0);
    g.showToast(this.text.upload);
  }

  returnToLobby() {
    const g = this.g;
    const roof = this.room;
    g.buildings.enter(this.tower);
    roof.dispose();
  }

  boardCar() {
    const g = this.g;
    if (!g.nearbyRide()) {
      const car = g.vehicles.find(v => v.userData.type === anchors.drive.ride && !v.userData.mounted);
      if (!car) return;
      const { x, z } = path[0];
      car.position.set(x, groundAt(x, z), z);
    }
    g.tryRide();
  }

  run(dt) {
    this.remaining -= dt;
    if (this.remaining <= 0) {
      this.retry(this.text.driveRetry);
      if (this.driving && !this.g.state.wanted) this.retryUntil = this.elapsed + 10;
      return;
    }
    if (this.room || !this.driving) return;
    const next = gates[this.gate];
    while (this.bend < next && distance(this.player, path[this.bend]) <= bendRange[this.bend]) this.bend++;
    if (distance(this.player, path[next]) > 5) return;
    this.gate++;
    if (this.gate === gates.length) return this.finish();
    this.g.audio?.chirp();
    this.bend = next + 1;
  }

  visitBuoys() {
    if (!this.atSea) return;
    buoys.forEach((target, i) => {
      if (this.visited.has(i) || distance(this.player, target) > 7) return;
      this.visited.add(i);
      this.g.audio?.chirp();
      if (this.g.state.wanted < 1) this.g.raiseWanted(1);
    });
  }

  moveVan(dt) {
    const p = this.van.position;
    if (this.stopped > 0) {
      this.stopped = Math.max(0, this.stopped - dt);
      if (!this.stopped) {
        this.pullingAway = true;
        this.g.showToast(this.text.vanRetry);
      }
      return;
    }
    let travel = vanSpeed * dt;
    while (travel > 0) {
      const next = loop[this.vanSegment];
      const length = distance(p, next);
      const dx = next.x - p.x, dz = next.z - p.z;
      this.van.rotation.y = Math.atan2(-dz, dx);
      if (length > travel) {
        p.x += travel * dx / length;
        p.z += travel * dz / length;
        break;
      }
      p.x = next.x;
      p.z = next.z;
      travel -= length;
      this.vanSegment = this.vanSegment === loop.length - 1 ? 1 : this.vanSegment + 1;
    }
    p.y = groundAt(p.x, p.z);
    if (distance(this.player, p) > 6) this.pullingAway = false;
    if (this.room || this.active !== 'van' || this.pullingAway || this.g.player.userData.vertical > .1) return;
    const dx = this.player.x - p.x, dz = this.player.z - p.z;
    const cos = Math.cos(this.van.rotation.y), sin = Math.sin(this.van.rotation.y);
    const along = dx * cos - dz * sin, across = Math.abs(dx * sin + dz * cos);
    const blocked = along >= -.65 && along <= 2.8 && across < 1.35;
    const bumped = this.driving && Math.abs(along) < 4 && across < 2;
    if (!blocked && !bumped) return;
    this.stopped = 14;
    this.g.raiseWanted(2);
    this.g.showToast(this.ride ? this.text.exitRide : this.text.collectVan);
  }

  escapeDirection() {
    const p = this.player;
    let closest = null;
    for (const kappa of this.g.kappas) {
      if (!kappa.visible || !kappa.userData.hp) continue;
      if (!closest || distance(kappa.position, p) < distance(closest, p)) closest = kappa.position;
    }
    if (!closest) return this.driving ? path[4] : capsule;
    const scale = 35 / Math.max(1, distance(closest, p));
    return { x: p.x + (p.x - closest.x) * scale, z: p.z + (p.z - closest.z) * scale };
  }

  chase(dt) {
    if (this.room) return this.retry(this.text.escapeRetry);
    if (!this.g.state.wanted) this.g.raiseWanted(3);
    if (!this.g.state.wanted) return;
    this.remaining -= dt;
    if (this.remaining < 1e-8) this.finish();
  }

  updateHold(dt) {
    const key = this.holding && this.room && this.action();
    if (key !== 'vault' && key !== 'upload') {
      this.held = 0;
      return;
    }
    if (!this.active) this.begin('bank');
    this.held += dt;
    if (this.held + 1e-8 < holdTime) return;
    this.held = 0;
    if (key === 'vault') {
      this.stage = 'parcel';
      this.g.showToast(this.text.parcel);
    } else {
      this.g.festivals.flashSignal();
      this.returnToLobby();
      this.finish();
    }
  }

  update(dt) {
    if (this.g.paused || this.g.bustedUntil) return;
    this.elapsed += dt;
    if (this.active && this.g.festivals.override !== null) this.preview = true;
    if (this.room?.isHome && this.active) this.cancel();
    if (this.room?.isRoof) this.room.advance(dt, this.player);
    this.moveVan(dt);
    this.updateHold(dt);
    if (this.active === 'escape') this.chase(dt);
    if (this.active === 'drive') this.run(dt);
    if (this.active === 'swim' && !this.room) this.visitBuoys();
    if (this.active === 'signal' && !this.room?.isRoof) this.cancel();
    this.draw();
  }
}
