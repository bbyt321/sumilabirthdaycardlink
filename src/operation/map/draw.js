import {venues} from '../../inventory.js';
import {MAP_SCALE, mapPoint} from '../../map-scale.js';
import {mapText, playerPoint} from './markers.js';
import {clamp, distance} from './projection.js';

const tau = Math.PI * 2;
const ink = '#092431', gold = '#ffcf56', cyan = '#37f5ff';
const colors = {
  mission: gold, done: '#92ebc5', objective: '#fff587', buoy: '#fff081', home: '#78ffd6',
  screen: '#e5b3ff', car: '#fffbe4', boat: '#a5f2ff', ferry: '#c0ffea', van: '#ffa046',
  foot: '#ff777c', patrolCar: '#ff777c', swim: '#83bdff', patrolBoat: '#83bdff',
  gift: '#ffb1ce', holiday: '#ff96cb', firework: gold, waypoint: cyan, person: '#fff', venue: '#fff6bc'
};
const shapes = {
  home: 'M-7 0L0-6 7 0M-5-1V6H-2V1H2V6H5V-1',
  screen: 'M-7-5H7V3H-7ZM0 4V6M-4 6H4',
  car: 'M-6 4V-1L-4-5H4L6-1V4ZM-6-1H6M-4 4V6M4 4V6M-4 1h1M3 1h1',
  boat: 'M-7 0H7L3 5H-4ZM-3 0V-5H2L5 0',
  ferry: 'M-7 1L0-1 7 1 4 5H-4ZM-5 0V-4H5V0M0-4V-7',
  van: 'M-7 4V-5H2V4ZM2-2H5L7 1V4H2M-4 4v2M5 4v2',
  foot: 'M0-6L6-3V1Q5 5 0 7Q-5 5-6 1V-3ZM-2 0H2M0-2V2',
  swim: 'M-6 1L0-4 3-2M-6 5Q-4 3-2 5T2 5T6 5M5 0h.5',
  gift: 'M-6-2H6V6H-6ZM0 6V-2C-7-7-2-9 0-2C7-7 2-9 0-2M-6 1H6',
  holiday: 'M0-7L2-2 7-2 3 1 4 6 0 3-4 6-3 1-7-2-2-2Z',
  firework: 'M0-7V-3M0 3V7M-7 0H-3M3 0H7M-5-5L-2-2M5 5L2 2M-5 5L-2 2M5-5L2-2',
  buoy: 'M-5 3L-2-4H2L5 3ZM-6 6H6M0-4V-7',
  venue: 'M-6 6H6M-5 3V-3H5V3M-2 3V-3M2 3V-3M-6-4L0-7 6-4',
  objective: 'M0-7L7 0 0 7-7 0ZM-1 0H1'
};
const paths = new Map();
const kowloon = mapPoint([400, -2800]);
const hongKongIsland = mapPoint([400, 1660]);
const victoriaHarbour = mapPoint([-365, 65]);
const tstPromenade = mapPoint([344, -366]);

function circle(ctx, x, y, r, fill, stroke = ink, width = 1.8) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

export function symbol(ctx, marker, x, y, size) {
  const {kind, pin, type} = marker;
  const color = venues[type]?.color ?? colors[kind];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  ctx.lineJoin = ctx.lineCap = 'round';
  if (kind === 'waypoint') {
    ctx.fillStyle = color;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-3, -5, -10, -11, -9, -16);
    ctx.arc(0, -15, 9, Math.PI, tau);
    ctx.quadraticCurveTo(9, -11, 0, 0);
    ctx.fill();
    ctx.stroke();
    circle(ctx, 0, -15, 3.4, ink, ink, .5);
  } else if (kind === 'person' || kind === 'door') {
    circle(ctx, 0, 0, 8, color, ink, 4);
  } else {
    circle(ctx, 0, 0, 10, marker.visited ? '#a9bab1' : color);
    if (pin || kind === 'mission' || kind === 'done') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 14px Barlow, sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(pin?.number ?? '1', 0, 0);
      if (kind === 'done') {
        circle(ctx, 7, -7, 5, ink, color, 1);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();ctx.moveTo(4.5, -7);ctx.lineTo(6.5, -5);ctx.lineTo(10, -9);ctx.stroke();
      }
    } else {
      const shape = {patrolCar: 'car', patrolBoat: 'boat'}[kind] ?? kind;
      if (!paths.has(shape)) paths.set(shape, new Path2D(shapes[shape]));
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.stroke(paths.get(shape));
    }
  }
  ctx.restore();
}

function cone(ctx, [x, y], heading, angle, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color + 'b0');
  light.addColorStop(1, color + '28');
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, heading - Math.PI / 2 - angle / 2, heading - Math.PI / 2 + angle / 2);
  ctx.closePath();
  ctx.fillStyle = light;
  ctx.fill();
  ctx.strokeStyle = color + 'cc';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function player(ctx, [x, y], heading, shark, radar) {
  ctx.save();
  ctx.translate(x, y);
  const scale = radar ? 1.35 : 1;
  ctx.scale(scale, scale);
  ctx.save();
  ctx.rotate(heading);
  ctx.beginPath();ctx.moveTo(0, -20);ctx.lineTo(10, 2);ctx.lineTo(0, -1);ctx.lineTo(-10, 2);ctx.closePath();
  ctx.fillStyle = '#fff';ctx.strokeStyle = ink;ctx.lineWidth = 3;ctx.stroke();ctx.fill();
  ctx.restore();
  circle(ctx, 0, 0, 10, shark ? '#92ebff' : '#fff6db', ink, 2.3);
  if (shark) {
    ctx.fillStyle = ink;
    ctx.beginPath();ctx.moveTo(-7, 4);ctx.quadraticCurveTo(-5, -3, 4, -7);
    ctx.quadraticCurveTo(2, -1, 7, 4);ctx.closePath();ctx.fill();
  } else {
    for (const [u, v, r] of [[-5, -1, 1.6], [-2, -4, 1.7], [2, -4, 1.7], [5, -1, 1.6], [0, 2.6, 3.6]]) {
      circle(ctx, u, v, r, ink, ink, .3);
    }
  }
  ctx.restore();
}

function label(ctx, text, x, y, size, color = '#fffdf4') {
  ctx.font = `800 ${size}px Barlow, system-ui, sans-serif`;
  ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0d293bee';ctx.fillStyle = color;ctx.lineWidth = size / 4;
  ctx.strokeText(text, x, y);ctx.fillText(text, x, y);
}

function names(ctx, view, district, layout, language, occupied) {
  const t = text => mapText(text, language);
  const zoom = view.scale * MAP_SCALE;
  function place(text, x, z, size, offset = 0, color) {
    const [u, v] = view.project(x, z);
    ctx.font = `800 ${size}px Barlow, system-ui, sans-serif`;
    const half = ctx.measureText(text).width / 2 + 4;
    if (u < half || u + half > view.width - 6) return;
    for (const delta of [offset, -offset, offset + 18, -offset - 18]) {
      const y = v + delta;
      if (y < 13 || y > view.height - 12) continue;
      if (occupied.some(([a, b, w, h]) => Math.abs(a - u) < w + half && Math.abs(b - y) < h + size / 2)) continue;
      label(ctx, text, u, y, size, color);
      occupied.push([u, y, half, size / 2 + 3]);
      break;
    }
  }
  if (zoom < .11) {
    place(t('Kowloon'), ...kowloon, 17);
    place(t('Hong Kong Island'), ...hongKongIsland, 17);
  }
  for (const [name, x, z] of layout.points.travel) place(t(name), x, z, 15, z < 0 ? -38 : 38);
  if (zoom < .62) place(t('Victoria Harbour'), ...victoriaHarbour, 16, 0, '#b9f3ff');
  if (zoom < .12) return;
  const route = district.routes[0];
  place(t('Central Star Ferry Pier'), route[0], route[1], 12, -18);
  place(t('TST Star Ferry Pier'), route.at(-2), route.at(-1), 12, 20);
  place(t('TST Promenade'), ...tstPromenade, 12, 23);
  if (zoom < .27) return;
  for (const [name, [x, z]] of Object.entries(district.landmarks)) place(t(name), x, z, 12, 17);
  if (zoom > .65) {
    for (const [name, poly] of district.piers) {
      const number = name.match(/\d+$/)?.[0];
      if (number) place(language === 'zh-Hant' ? `${number}號碼頭` : `Pier ${number}`, poly[0], poly[1], 11, 12);
    }
  }
}

function routeLine(ctx, view, navigation) {
  const points = navigation?.route?.points;
  if (!points?.length) return;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(...view.project(...navigation.origin));
  for (let i = 1; i < points.length; i++) ctx.lineTo(...view.project(...points[i]));
  ctx.strokeStyle = '#07354bc9';ctx.lineWidth = 5;ctx.stroke();
  ctx.lineWidth = 2.8;ctx.setLineDash([7, 6]);ctx.strokeStyle = cyan;ctx.stroke();
  ctx.restore();
}

const priority = ['mission', 'done', 'home', 'van', 'firework', 'holiday', 'buoy', 'patrolCar', 'patrolBoat',
  'foot', 'swim', 'car', 'boat', 'ferry', 'screen', 'venue', 'gift', 'door', 'person'];

export function drawScene(ctx, view, game, data, radar) {
  const {district, layout, markers, navigation, tiles} = data;
  const {width, height, rotation, scale} = view;
  const me = view.project(...playerPoint(game)), heading = rotation - game.cameraYaw;
  tiles(ctx, view, radar);
  ctx.save();
  if (game.state.wanted) {
    for (const {officer, point} of markers) {
      if (!officer || officer.userData.dizzy > 0 || officer.userData.distracted > 0) continue;
      const {visionRange = 60, visionAngle = Math.PI * .7} = officer.userData;
      const pos = view.project(...point);
      if (pos[0] < -visionRange * scale || pos[0] > width + visionRange * scale ||
          pos[1] < -visionRange * scale || pos[1] > height + visionRange * scale) continue;
      const radius = visionRange * scale;
      if (radius >= 16) {
        ctx.setLineDash([6, 5]);
        circle(ctx, ...pos, radius, '#ff51510c', '#ffb4ad', 1.5);
        ctx.setLineDash([]);
      }
      cone(ctx, pos, rotation - officer.rotation.y, visionAngle, Math.max(5, radius), '#ff3948');
    }
  }
  const fov = Math.atan(Math.tan((game.camera?.fov ?? 66) * Math.PI / 360) * (game.camera?.aspect ?? 1.8)) * 2;
  cone(ctx, me, heading, fov, radar ? 82 : 47, '#ffffff');
  routeLine(ctx, view, navigation);
  const occupied = [[...me, 15, 17]], hits = [];
  const target = markers.find(marker => marker.kind === 'objective');
  const point = (p, edge) => {
    const [x, y] = view.project(...p);
    if (!radar || !edge) return [x, y];
    const dx = x - me[0], dy = y - me[1];
    const k = Math.min(1, 84 / Math.max(Math.abs(dx), Math.abs(dy)));
    return [me[0] + dx * k, me[1] + dy * k];
  };
  const waypoint = navigation && point(navigation.target, true);
  if (waypoint) occupied.push([waypoint[0], waypoint[1] - 12, 11, 13]);
  const ordered = markers.filter(m => m !== target).sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind));
  let objectivePlaced = false;
  for (const marker of ordered) {
    const {kind, pin} = marker;
    if (kind === 'door' && scale < 1 || kind === 'person' && scale < .45) continue;
    const selected = target && distance(marker.point, target.point) < 2;
    const [u, v] = point(marker.point, selected || marker.active || (pin && !pin.done));
    if (u < -8 || v < -8 || u > width + 8 || v > height + 8) continue;
    const size = pin ? (radar ? 13 : 12) : kind === 'person' ? 2.8 : kind === 'door' ? 3.6 :
      kind === 'home' || kind === 'van' || marker.active ? 11 : radar ? 9 : 8;
    const overlaps = (x, y) => occupied.some(([a, b, w, h]) => Math.abs(a - x) < w + size && Math.abs(b - y) < h + size);
    let x = u, y = v;
    if (overlaps(x, y)) {
      if (!pin && !selected && !['home', 'van', 'buoy', 'firework'].includes(kind)) continue;
      let placed = false;
      for (let i = 0; i < 24; i++) {
        const radius = (2 + Math.floor(i / 8)) * (size + 1);
        const angle = (i - 2) * Math.PI / 4;
        x = u + Math.cos(angle) * radius;y = v + Math.sin(angle) * radius;
        const margin = size + (radar ? 9 : 0);
        if (x < margin || y < margin || x > width - margin || y > height - margin || overlaps(x, y)) continue;
        placed = true;
        break;
      }
      if (!placed) continue;
      ctx.beginPath();ctx.moveTo(u, v);ctx.lineTo(x, y);ctx.strokeStyle = ink;ctx.lineWidth = 1.4;ctx.stroke();
    }
    if (selected && !objectivePlaced) {
      circle(ctx, x, y, size + 4, '#fff08c66', '#fff7a6', 2);
      objectivePlaced = true;
    }
    symbol(ctx, marker, x, y, size);
    occupied.push([x, y, size, size]);
    if (pin) hits.push({x, y, pin});
  }
  if (target && !objectivePlaced) symbol(ctx, target, ...point(target.point, true), 11);
  if (!radar) names(ctx, view, district, layout, game.state.operation.language, occupied);
  if (waypoint) symbol(ctx, {kind: 'waypoint'}, ...waypoint, radar ? 12 : 10);
  player(ctx, me, heading, game.state.character === 'shark', radar);
  ctx.restore();
  return hits;
}

const arcColors = {bark: '#87ffd5', car: '#ff9021', siren: '#ff455f', splash: '#fff372', firework: '#ffc352'};

export function drawRim(ctx, view, game, pings) {
  ctx.save();
  ctx.translate(110, 110);
  const rim = (angle, radius) => {
    const x = Math.sin(angle), y = -Math.cos(angle);
    const k = radius / Math.max(Math.abs(x), Math.abs(y));
    return [x * k, y * k];
  };
  for (let i = 0; i < 4; i++) {
    const [x, y] = rim(view.rotation + i * Math.PI / 2, 98);
    label(ctx, 'NESW'[i], clamp(x, -90, 90), clamp(y, -97, 97), 19, i ? '#fff' : gold);
  }
  if (game.state.wanted) {
    const progress = clamp((game.pursuit?.unseen ?? 0) / 20, 0, 1);
    ctx.beginPath();ctx.arc(0, 0, 23, -Math.PI / 2, tau * progress - Math.PI / 2);
    ctx.lineWidth = 4;ctx.strokeStyle = '#72ffcc';ctx.stroke();
  }
  ctx.lineCap = 'round';
  for (const {kind, point, time} of pings) {
    const [x, y] = view.project(...point);
    const age = game.time - time;
    const angle = Math.hypot(x - 110, y - 110) < 1 ? view.rotation - game.cameraYaw : Math.atan2(x - 110, 110 - y);
    ctx.globalAlpha = clamp(1 - age / 2, 0, 1) * (.78 + .22 * Math.cos(age * 12));
    ctx.beginPath();
    for (let i = -6; i <= 6; i++) {
      const [a, b] = rim(angle + i * .028, 104);
      ctx.lineTo(clamp(a, -102, 102), clamp(b, -102, 102));
    }
    ctx.lineWidth = 10;ctx.strokeStyle = ink;ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = kind === 'siren' && Math.sin(age * 10) < 0 ? '#569bff' : arcColors[kind];
    ctx.stroke();
  }
  ctx.restore();
}
