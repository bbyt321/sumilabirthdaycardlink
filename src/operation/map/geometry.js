// Index source rows by reference. Street routing and the local tiles share this grid.
const size = 192;
const key = (i, j) => i * 1024 + j;

export function spatialIndex(rows, points, offset = 0, margin = 0) {
  const cells = new Map();
  for (const row of rows) {
    const p = points(row);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = offset; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]);
      x1 = Math.max(x1, p[i]);
      z0 = Math.min(z0, p[i + 1]);
      z1 = Math.max(z1, p[i + 1]);
    }
    for (let i = Math.floor((x0 - margin) / size); i <= Math.floor((x1 + margin) / size); i++) {
      for (let j = Math.floor((z0 - margin) / size); j <= Math.floor((z1 + margin) / size); j++) {
        const id = key(i, j);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(row);
      }
    }
  }
  return (x0, z0, x1, z1) => {
    const visible = new Set();
    for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++) {
      for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++) {
        const cell = cells.get(key(i, j));
        if (cell) for (const row of cell) visible.add(row);
      }
    }
    return visible;
  };
}

export function streetIndex(roads) {
  return spatialIndex(roads, row => row, 1, 16);
}
