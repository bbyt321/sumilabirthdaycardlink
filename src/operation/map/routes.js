import {clamp, distance} from './projection.js';
import {streetIndex} from './geometry.js';

const CELL = 112;
const SNAP = 65;
const JOIN = 0.2;
const key = (x, z) => x * 131072 + z;
const byCost = (a, b) => a.cost - b.cost;
const same = (a, b) => distance(a, b) < .02;

function nearestOn(a, b, p) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return [a[0] + dx * t, a[1] + dz * t];
}

function clearSegment(a, b, allowed, step) {
  const steps = Math.max(1, Math.ceil(distance(a, b) / step));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!allowed(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
  }
  return true;
}

function roadGraph(streets) {
  const nodes = [], edges = [], cells = new Map(), ids = new Map();
  const visited = new Set(), loaded = new Set();
  function node(x, z) {
    const id = key(Math.round(x / JOIN), Math.round(z / JOIN));
    if (!ids.has(id)) {
      ids.set(id, nodes.length);
      nodes.push({p: [x, z], edges: []});
    }
    return ids.get(id);
  }
  function add(road) {
    const [width, x, z] = road;
    let a = node(x, z);
    for (let i = 3; i < road.length; i += 2) {
      const b = node(road[i], road[i + 1]);
      if (a === b) continue;
      const p = nodes[a].p, q = nodes[b].p;
      const id = edges.length;
      edges.push({a, b, width, length: distance(p, q), car: undefined, foot: undefined});
      nodes[a].edges.push(id);
      nodes[b].edges.push(id);
      for (let u = Math.floor(Math.min(p[0], q[0]) / CELL); u <= Math.floor(Math.max(p[0], q[0]) / CELL); u++) {
        for (let v = Math.floor(Math.min(p[1], q[1]) / CELL); v <= Math.floor(Math.max(p[1], q[1]) / CELL); v++) {
          const cell = key(u, v);
          if (!cells.has(cell)) cells.set(cell, []);
          cells.get(cell).push(id);
        }
      }
      a = b;
    }
  }
  function load(x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    if (visited.has(key(i, j))) return;
    visited.add(key(i, j));
    for (const row of streets(i * CELL - SNAP, j * CELL - SNAP, (i + 1) * CELL + SNAP, (j + 1) * CELL + SNAP)) {
      if (loaded.has(row)) continue;
      loaded.add(row);
      add(row);
    }
  }
  return {nodes, edges, cells, load};
}

class Queue {
  entries = [];

  push(entry) {
    const rows = this.entries;
    let i = rows.length;
    rows.push(entry);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (rows[parent].cost <= entry.cost) break;
      rows[i] = rows[parent];
      i = parent;
    }
    rows[i] = entry;
  }

  pop() {
    const rows = this.entries, first = rows[0], last = rows.pop();
    if (!rows.length) return first;
    let i = 0;
    for (let child = 1; child < rows.length; child = 2 * i + 1) {
      if (child + 1 < rows.length && rows[child + 1].cost < rows[child].cost) child++;
      if (last.cost <= rows[child].cost) break;
      rows[i] = rows[child];
      i = child;
    }
    rows[i] = last;
    return first;
  }
}

function compact(points) {
  return points.filter((point, i) => i === 0 || !same(point, points[i - 1]));
}

export function createRouter(district, {isWater, passable, waterObstacle = () => false}, streets = streetIndex(district.roads)) {
  const allowed = {
    foot: (x, z) => !isWater(x, z) && passable(x, z, 0, 'foot'),
    car: (x, z) => !isWater(x, z) && passable(x, z, 0, 'car'),
    swim: (x, z) => isWater(x, z) && !waterObstacle(x, z),
    boat: (x, z) => isWater(x, z) && passable(x, z, 0, 'boat') && !waterObstacle(x, z)
  };
  const coast = (district.land ?? []).flatMap(poly => {
    const edges = [];
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      edges.push([[poly[j], poly[j + 1]], [poly[i], poly[i + 1]]]);
    }
    return edges;
  });
  let graph = roadGraph(streets);

  function validEdge(edge, mode) {
    edge[mode] ??= clearSegment(graph.nodes[edge.a].p, graph.nodes[edge.b].p, allowed[mode], 3);
    return edge[mode];
  }

  function access(p, mode) {
    graph.load(...p);
    const {nodes, edges, cells} = graph, [x, z] = p, candidates = [];
    const seen = new Set();
    for (let u = Math.floor((x - SNAP) / CELL); u <= Math.floor((x + SNAP) / CELL); u++) {
      for (let v = Math.floor((z - SNAP) / CELL); v <= Math.floor((z + SNAP) / CELL); v++) {
        for (const id of cells.get(key(u, v)) ?? []) {
          const edge = edges[id];
          if (seen.has(id) || (mode === 'car' && edge.width < 0)) continue;
          seen.add(id);
          const point = nearestOn(nodes[edge.a].p, nodes[edge.b].p, p);
          const cost = distance(p, point);
          if (cost <= SNAP) candidates.push({id, point, cost});
        }
      }
    }
    candidates.sort(byCost);
    const nearby = [];
    for (const snap of candidates) {
      if (nearby.length >= 5 || snap.cost > (nearby[0]?.cost ?? SNAP) + 14) break;
      const edge = edges[snap.id];
      if (clearSegment(p, snap.point, allowed[mode], 1.2) && validEdge(edge, mode)) nearby.push(snap);
    }
    return nearby;
  }

  function road(a, b, mode, shoreLeg = false) {
    const directLimit = shoreLeg ? 110 : mode === 'foot' ? 45 : 8;
    if (distance(a, b) < directLimit && clearSegment(a, b, allowed[mode], .65)) return compact([a, b]);
    const starts = access(a, mode), ends = access(b, mode);
    if (!starts.length || !ends.length) return null;
    const {nodes, edges} = graph;
    const goals = new Map(), records = new Map(), queue = new Queue();
    let best = distance(a, b) * 2.5 + 150, result = null;
    // Snap to segments, so a tap midway down a long road need not visit both ends.
    for (const snap of ends) {
      const {a, b} = edges[snap.id];
      for (const id of [a, b]) {
        const cost = snap.cost + distance(nodes[id].p, snap.point);
        if (cost < (goals.get(id)?.cost ?? Infinity)) goals.set(id, {cost, point: snap.point});
      }
    }
    function push(id, length, parent, point) {
      if (length >= (records.get(id)?.length ?? Infinity)) return;
      const cost = length + distance(nodes[id].p, b);
      if (cost >= best) return;
      records.set(id, {length, parent, point});
      queue.push({id, length, cost});
    }
    for (const start of starts) {
      for (const end of ends) {
        if (start.id !== end.id) continue;
        const cost = start.cost + end.cost + distance(start.point, end.point);
        if (cost < best) { best = cost; result = [a, start.point, end.point, b]; }
      }
      const edge = edges[start.id];
      for (const id of [edge.a, edge.b]) push(id, start.cost + distance(start.point, nodes[id].p), null, start.point);
    }
    const budget = shoreLeg ? 850 : 6000;
    for (let i = 0; queue.entries.length && i < budget; i++) {
      const {id, length, cost} = queue.pop();
      if (cost >= best) break;
      if (records.get(id).length !== length) continue;
      const end = goals.get(id);
      if (end && length + end.cost < best) {
        best = length + end.cost;
        const points = [b, end.point];
        let next = id;
        while (next !== null) {
          const record = records.get(next);
          points.push(nodes[next].p);
          if (record.point) points.push(record.point);
          next = record.parent;
        }
        result = [...points, a].reverse();
      }
      graph.load(...nodes[id].p);
      for (const index of nodes[id].edges) {
        const edge = edges[index];
        if (mode === 'car' && edge.width < 0) continue;
        const neighbor = edge.a === id ? edge.b : edge.a;
        if (length + edge.length >= (records.get(neighbor)?.length ?? Infinity) || !validEdge(edge, mode)) continue;
        push(neighbor, length + edge.length, id);
      }
    }
    return result && compact(result);
  }

  function water(a, b, mode) {
    if (!allowed[mode](...a) || !allowed[mode](...b)) return false;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    for (const [p, q] of coast) {
      if (Math.max(a[0], b[0]) < Math.min(p[0], q[0]) || Math.min(a[0], b[0]) > Math.max(p[0], q[0]) ||
          Math.max(a[1], b[1]) < Math.min(p[1], q[1]) || Math.min(a[1], b[1]) > Math.max(p[1], q[1])) continue;
      const u = q[0] - p[0], v = q[1] - p[1], determinant = dx * v - dz * u;
      if (!determinant) continue;
      const x = p[0] - a[0], z = p[1] - a[1];
      const t = (x * v - z * u) / determinant, s = (x * dz - z * dx) / determinant;
      if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return false;
    }
    return clearSegment(a, b, allowed[mode], 3);
  }

  function shore(origin, toward) {
    const candidates = [];
    for (const [a, b] of coast) {
      const edgeLength = distance(a, b);
      if (edgeLength < 1) continue;
      const p = nearestOn(a, b, origin), length = distance(origin, p);
      if (length > 900) continue;
      const nx = (a[1] - b[1]) / edgeLength, nz = (b[0] - a[0]) / edgeLength;
      for (const side of [1, -1]) {
        const dry = [p[0] + nx * side * 1.3, p[1] + nz * side * 1.3];
        const wet = [p[0] - nx * side * 3.1, p[1] - nz * side * 3.1];
        if (allowed.foot(...dry) && allowed.swim(...wet)) {
          candidates.push({dry, wet, cost: length + .5 * distance(wet, toward)});
          break;
        }
      }
    }
    candidates.sort(byCost);
    const links = [];
    for (const candidate of candidates) {
      if (links.length === 16 || candidate.cost > (links[0]?.cost ?? Infinity) + 520) break;
      if (links.some(link => distance(link.wet, candidate.wet) < 24)) continue;
      links.push(candidate);
    }
    return links;
  }

  return function route(start, target, mode = 'foot') {
    if (graph.nodes.length > 18000) graph = roadGraph(streets);
    const startWet = isWater(...start), targetWet = isWater(...target);
    const waterMode = mode === 'boat' ? 'boat' : 'swim';
    if (startWet && targetWet) return water(start, target, waterMode) ? {points: [start, target], kind: 'water'} : null;

    if (!startWet && !allowed.foot(...start) || !targetWet && !allowed.foot(...target)) return null;
    // A wide channel between two dry points calls for two short access legs.
    // Avoid expanding thousands of disconnected street nodes on opposite shores.
    let channel = false;
    if (!startWet && !targetWet && distance(start, target) > 220) {
      let waterLength = 0;
      const steps = Math.ceil(distance(start, target) / 30);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const wet = isWater(start[0] + (target[0] - start[0]) * t, start[1] + (target[1] - start[1]) * t);
        waterLength = wet ? waterLength + 1 : 0;
        if (waterLength >= 7) {channel = true; break;}
      }
    }
    if (!startWet && !targetWet && !channel) {
      const landRoute = road(start, target, mode === 'car' ? 'car' : 'foot');
      if (landRoute) return {points: landRoute, kind: 'road'};
      if (mode === 'car' || clearSegment(start, target, (x, z) => !isWater(x, z), 3)) return null;
    }

    const from = startWet ? [{wet: start}] : shore(start, target);
    const to = targetWet ? [{wet: target}] : shore(target, start);
    const crossings = from.flatMap(a => to.map(b => ({a, b,
      cost: distance(start, a.wet) + distance(a.wet, b.wet) + distance(b.wet, target)}))).sort(byCost);
    const connections = new Map();
    function landLeg(origin, link) {
      if (!link.dry) return [origin];
      if (!connections.has(link)) connections.set(link, road(origin, link.dry, 'foot', true));
      return connections.get(link);
    }
    for (const {a, b} of crossings) {
      if (connections.has(a) && !connections.get(a) || connections.has(b) && !connections.get(b)) continue;
      if (!water(a.wet, b.wet, waterMode)) continue;
      const first = landLeg(start, a);
      if (!first) continue;
      const last = landLeg(target, b);
      if (first && last) return {points: compact([...first, a.wet, b.wet, ...last.slice().reverse()]), kind: 'water'};
    }
    if (channel) {
      const landRoute = road(start, target, mode === 'car' ? 'car' : 'foot');
      if (landRoute) return {points: landRoute, kind: 'road'};
    }
    return null;
  };
}
