import {MAP_SCALE} from '../../map-scale.js';
import {spatialIndex} from './geometry.js';
import {visibleBounds} from './projection.js';

function path(ctx, points, start = 0) {
  ctx.moveTo(points[start], points[start + 1]);
  for (let i = start + 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  if (!start) ctx.closePath();
}

function coastline(land) {
  const result = new Path2D();
  for (const polygon of land) path(result, polygon);
  return result;
}

function shores(ctx, coast, scale) {
  ctx.lineJoin = 'round';
  for (const [width, color] of [[94 * MAP_SCALE, '#65d8cd33'], [40 * MAP_SCALE, '#70e8d24d'], [3 / scale, '#def9e3bb']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(coast);
  }
}

function detail(ctx, coast, piers, roads, blocks, parks, scale) {
  shores(ctx, coast, scale);
  ctx.fillStyle = '#bdcec2';
  ctx.fill(coast, 'evenodd');
  ctx.fillStyle = '#78b799';
  ctx.beginPath();
  for (const area of parks) path(ctx, area);
  ctx.fill();
  ctx.beginPath();
  for (const [, outline] of piers) path(ctx, outline);
  ctx.fillStyle = '#ebdfbd';
  ctx.fill();
  ctx.strokeStyle = '#fff3c8';
  ctx.lineWidth = 1.5 / scale;
  ctx.stroke();

  const byWidth = new Map();
  for (const row of roads) {
    if (!byWidth.has(row[0])) byWidth.set(row[0], new Path2D());
    path(byWidth.get(row[0]), row, 1);
  }
  ctx.lineCap = 'round';
  for (const [width, line] of byWidth) {
    ctx.lineWidth = Math.max(1.8 / scale, Math.abs(width) + (width > 0 ? 3 : .7) * MAP_SCALE);
    ctx.strokeStyle = width > 0 ? '#849ea0' : '#edf0d3';
    ctx.stroke(line);
  }
  for (const [width, line] of byWidth) {
    if (width < 0) continue;
    ctx.strokeStyle = '#fff9df';
    ctx.lineWidth = Math.max(1.1 / scale, width);
    ctx.stroke(line);
  }
  if (scale > 1) {
    ctx.lineWidth = .7;
    ctx.setLineDash([4, 4]);
    for (const [width, line] of byWidth) {
      if (width > 0 && width < 7 * MAP_SCALE) continue;
      ctx.strokeStyle = width < 0 ? '#809a86' : '#baa67d';
      ctx.stroke(line);
    }
    ctx.setLineDash([]);
  }
  ctx.lineWidth = .8 / scale;
  ctx.strokeStyle = '#4b7178';
  for (const [height, outline] of blocks) {
    ctx.beginPath();
    path(ctx, outline);
    ctx.fillStyle = height > 100 ? '#567781' : '#89a5a4';
    ctx.fill();
    ctx.stroke();
  }
}

export function createTiles(district, streets) {
  const [left, top, right, bottom] = district.bounds;
  const coast = coastline(district.land);
  const blocks = spatialIndex(district.blocks, row => row[1], 0, 2);
  const parks = spatialIndex(district.parks, row => row);
  const tiles = new Map();
  const pixels = 384;

  function draw(ctx, view, radar) {
    const {width, height, scale} = view;
    ctx.fillStyle = '#143644';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    view.transform(ctx);
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    const visible = new Set();
    if (scale * MAP_SCALE < .26) {
      ctx.drawImage(district.chart, left, top, right - left, bottom - top);
      ctx.save();
      ctx.clip(coast, 'evenodd');
      ctx.fillStyle = '#42888422';
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.restore();
      shores(ctx, coast, scale);
    } else {
      // Quantized resolution keeps a pinch or a small camera turn from rebaking every tile.
      const density = Math.min(4, 2 ** Math.ceil(Math.log2(scale)));
      const size = pixels / density;
      const [x0, z0, x1, z1] = visibleBounds(view);
      for (let x = Math.floor(Math.max(x0, left) / size) * size; x < Math.min(x1, right); x += size) {
        for (let z = Math.floor(Math.max(z0, top) / size) * size; z < Math.min(z1, bottom); z += size) {
          const key = `${x}/${z}/${size}`;
          visible.add(key);
          if (!tiles.has(key)) {
            const tile = document.createElement('canvas');
            tile.width = tile.height = pixels + 2;
            const paint = tile.getContext('2d', {alpha: false});
            paint.fillStyle = '#19677e';
            paint.fillRect(0, 0, tile.width, tile.height);
            paint.setTransform(density, 0, 0, density, 1 - x * density, 1 - z * density);
            const box = [x - 3, z - 3, x + size + 3, z + size + 3];
            detail(paint, coast, district.piers, streets(...box), blocks(...box), parks(...box), density);
            tiles.set(key, tile);
          }
          // One-pixel bleed prevents hairlines at fractional translations and rotations.
          ctx.drawImage(tiles.get(key), x - 1 / density, z - 1 / density, size + 2 / density, size + 2 / density);
        }
      }
    }
    for (const key of tiles.keys()) if (!visible.has(key)) tiles.delete(key);
    ctx.beginPath();
    for (const route of district.routes) {
      ctx.moveTo(route[0], route[1]);
      for (let i = 2; i < route.length; i += 2) ctx.lineTo(route[i], route[i + 1]);
    }
    ctx.strokeStyle = '#b7f1f0ba';
    ctx.lineWidth = (radar ? 2 : 1.5) / scale;
    ctx.setLineDash([5 / scale, 5 / scale]);
    ctx.stroke();
    ctx.restore();
  }
  return draw;
}
