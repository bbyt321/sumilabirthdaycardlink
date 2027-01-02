import { district, groundAt, isWater, passable } from '../../districts.js';
import { MAP_SCALE } from '../../map-scale.js';

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function trace(a, b, allowed, spacing = .65) {
  const steps = Math.max(1, Math.ceil(distance(a, b) / spacing));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!allowed(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, t)) return false;
  }
  return true;
}

export function clearSight(a, b, eye = 1.5, targetHeight = .65) {
  const y = a.y + eye, dy = b.y + targetHeight - y;
  // Sample within the 36 cm foot collider, including narrow street furniture.
  return trace(a, b, (x, z, t) => passable(x, z, Math.max(.35, y + dy * t - groundAt(x, z))), .3);
}

export function nearPoint(origin, allowed, min, radius) {
  for (let r = min; r <= radius; r += 4) {
    for (let i = 0; i < 16; i++) {
      const a = (i + r / 17) * Math.PI / 8;
      const point = { x: origin.x + r * Math.cos(a), z: origin.z + r * Math.sin(a) };
      if (allowed(point)) return point;
    }
  }
  return null;
}

const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Search a bounded local grid when a straight approach is blocked. Keep the
// closest reachable waypoint if the target is off the road or behind a wall.
export function route(start, goal, allowed, step = 3) {
  if (trace(start, goal, allowed)) return [goal];
  const startDistance = distance(start, goal);
  const origin = { x: start.x, z: start.z, i: 0, j: 0, cost: 0, score: startDistance, prev: null };
  const open = [origin], visited = new Map([[0, origin]]);
  let best = origin, remaining = startDistance;
  for (let expanded = 0; open.length && expanded < 64; expanded++) {
    let index = 0;
    for (let i = 1; i < open.length; i++) if (open[i].score < open[index].score) index = i;
    const node = open[index];
    open[index] = open.at(-1);
    open.pop();
    if (node.closed) continue;
    node.closed = true;
    const d = distance(node, goal);
    if (d < remaining) { best = node; remaining = d; }
    if (startDistance - remaining > 24) break;
    if (d < step * 2.5 && trace(node, goal, allowed)) {
      best = { x: goal.x, z: goal.z, prev: node };
      break;
    }
    for (const [di, dj] of neighbors) {
      const i = node.i + di, j = node.j + dj;
      const key = i * 256 + j, old = visited.get(key);
      const cost = node.cost + step * (di && dj ? Math.SQRT2 : 1);
      if (old && cost >= old.cost - .001) continue;
      const next = { x: start.x + i * step, z: start.z + j * step, i, j, cost, prev: node };
      if (!allowed(next.x, next.z) || !trace(node, next, allowed, .85)) continue;
      next.score = cost + distance(next, goal) * 1.1;
      if (old) old.closed = true;
      visited.set(key, next);
      open.push(next);
    }
  }
  const path = [];
  for (let node = best; node.prev; node = node.prev) path.push({ x: node.x, z: node.z });
  return path.reverse();
}

const tile = 48;
const key = (i, j) => i * 1024 + j;

export class Roads {
  cells = new Map();

  constructor(rows = district.roads) {
    for (const row of rows || []) {
      const width = row[0];
      if (width < 5.5 * MAP_SCALE) continue;
      for (let i = 3; i < row.length; i += 2) {
        const x = row[i - 2], z = row[i - 1], dx = row[i] - x, dz = row[i + 1] - z;
        const length = Math.hypot(dx, dz);
        if (length < .1) continue;
        const road = { x, z, dx, dz, length, width };
        const r = width / 2;
        for (let u = Math.floor((Math.min(x, x + dx) - r) / tile); u <= Math.floor((Math.max(x, x + dx) + r) / tile); u++) {
          for (let v = Math.floor((Math.min(z, z + dz) - r) / tile); v <= Math.floor((Math.max(z, z + dz) + r) / tile); v++) {
            const id = key(u, v);
            if (!this.cells.has(id)) this.cells.set(id, []);
            this.cells.get(id).push(road);
          }
        }
      }
    }
  }

  near(point, radius) {
    const roads = new Set();
    for (let u = Math.floor((point.x - radius) / tile); u <= Math.floor((point.x + radius) / tile); u++) {
      for (let v = Math.floor((point.z - radius) / tile); v <= Math.floor((point.z + radius) / tile); v++) {
        for (const road of this.cells.get(key(u, v)) || []) roads.add(road);
      }
    }
    return roads;
  }

  contains(x, z) {
    const roads = this.cells.get(key(Math.floor(x / tile), Math.floor(z / tile)));
    return roads?.some(road => {
      const t = project(road, x, z);
      return (x - road.x - t * road.dx) ** 2 + (z - road.z - t * road.dz) ** 2 < (road.width / 2 - .75) ** 2;
    }) ?? false;
  }
}

function project(road, x, z) {
  return Math.max(0, Math.min(1, ((x - road.x) * road.dx + (z - road.z) * road.dz) / road.length ** 2));
}

export function lane(road, forward) {
  const sign = forward ? 1 : -1, offset = Math.min(1.5, road.width * .22) * sign / road.length;
  const x = road.x + offset * road.dz, z = road.z - offset * road.dx;
  const a = { x, z }, b = { x: x + road.dx, z: z + road.dz };
  return { road, forward, start: forward ? a : b, end: forward ? b : a };
}

const carOffsets = [0, 1.1, -1.1];
// The officer stands on the forward deck, 1.65 m ahead of the hull centre.
const boatOffsets = [0, -1.65, -3.1];

export function vehicleClear(mode, x, z, dx, dz, sail) {
  for (const offset of mode === 'car' ? carOffsets : boatOffsets) {
    const a = x + dx * offset, b = z + dz * offset;
    if (mode === 'boat' ? !sail(a, b) : !passable(a, b, 0, 'car')) return false;
  }
  return true;
}

export function shore(x, z) {
  return !isWater(x, z, -.5) && passable(x, z);
}
