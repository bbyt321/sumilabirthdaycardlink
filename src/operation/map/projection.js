export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function worldPoint(value) {
  const point = Array.isArray(value) ? value : [value?.x, value?.z];
  return point.length === 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]) ? point : null;
}

export function withinMap([x, z], [left, top, right, bottom]) {
  return x >= left && x <= right && z >= top && z <= bottom;
}

// The chart is north-up. Radar rotation uses the same X-east, Z-south grid.
export function projection(width, height, center, scale, rotation = 0) {
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const [cx, cz] = center;
  return {
    width, height, center, scale, rotation,
    project(x, z) {
      const dx = (x - cx) * scale, dz = (z - cz) * scale;
      return [width / 2 + dx * cos - dz * sin, height / 2 + dx * sin + dz * cos];
    },
    unproject(x, y) {
      const dx = (x - width / 2) / scale, dy = (y - height / 2) / scale;
      return [cx + dx * cos + dy * sin, cz - dx * sin + dy * cos];
    },
    transform(ctx) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cz);
    }
  };
}

export function zoomAt(view, from, to, scale) {
  const at = view.unproject(...from);
  const offset = projection(view.width, view.height, [0, 0], scale, view.rotation).unproject(...to);
  return [at[0] - offset[0], at[1] - offset[1]];
}

export function visibleBounds(view) {
  const corners = [[0, 0], [view.width, 0], [view.width, view.height], [0, view.height]]
    .map(point => view.unproject(...point));
  const xs = corners.map(point => point[0]), zs = corners.map(point => point[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
