import {
  createElement, Building2, CarFront, Cloud, CloudFog, CloudLightning, CloudRain, Compass,
  Gem, House, Landmark, Layers, List, LocateFixed, LockKeyhole, MapPin, Minus, Moon,
  Navigation, PartyPopper, Plus, Puzzle, Shield, Store, Sun, Waves, X
} from 'lucide';
import {district, isWater, passable} from '../../districts.js';
import {MAP_SCALE, mapPoint} from '../../map-scale.js';
import {venues} from '../../inventory.js';
import {eggs} from '../../activities.js';
import {streetIndex} from './geometry.js';
import {createTiles} from './tiles.js';
import {createRouter} from './routes.js';
import {distance, projection, withinMap, worldPoint} from './projection.js';
import {displayLocations, filters, filterNames, liveMarkers, legend, mapText, playerPoint} from './markers.js';
import {drawRim, drawScene, symbol} from './draw.js';
import {bindGestures} from './gestures.js';

const charts = new WeakMap();
const harbourCenter = mapPoint([-350, 0]);
const [chartWidth, chartHeight] = mapPoint([2320, 1490]);
const weather = {clear: [Sun, 'Clear'], cloud: [Cloud, 'Cloudy'], rain: [CloudRain, 'Rain'],
  storm: [CloudLightning, 'Thunderstorm'], fog: [CloudFog, 'Fog']};

function element(tag, className, parent) {
  const el = document.createElement(tag);
  el.className = className;
  parent?.append(el);
  return el;
}

function icon(shape) {
  const svg = createElement(shape);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function name(el, text) {
  el.title = text;
  el.setAttribute('aria-label', text);
}

function text(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

function button(parent, id, shape, click) {
  const el = element('button', '', parent);
  el.type = 'button';
  if (id) el.id = id;
  el.append(icon(shape));
  el.onclick = click;
  return el;
}

export function drawMap(game, layout) {
  if (!charts.has(game)) bindChart(game, layout);
  charts.get(game).draw();
}

export function bindChart(game, layout) {
  if (charts.has(game)) return game.refreshMap();
  const {minimap, minimapContext, state} = game;
  const t = key => mapText(key, state.operation.language);
  const streets = streetIndex(district.roads);
  const tiles = createTiles(district, streets);
  const screens = displayLocations(game.scene);
  const route = createRouter(district, {isWater, passable,
    waterObstacle: (x, z) => game.festivals.floor?.(x, z) != null}, streets);
  let filter = 'all', language, north, sky, navigation, hits = [], selectedId, pending, nextPulse = 0;
  const pings = [];
  const panel = document.querySelector('#travel-menu');
  const dialog = panel.querySelector('.chart-panel');
  const canvas = dialog.querySelector('canvas');
  canvas.id = 'map-canvas';
  canvas.tabIndex = 0;
  const ctx = canvas.getContext('2d', {alpha: false});
  const side = dialog.querySelector('.chart-side');
  const head = side.querySelector('.modal-head');
  const close = head.querySelector('[data-close]');
  close.replaceChildren(icon(X));
  const tabs = side.querySelector('#map-tabs');
  const [districtTab, venueTab] = tabs.querySelectorAll('button');
  const stations = side.querySelector('.stations'), buildings = side.querySelector('#venues');
  const keys = element('div', 'map-keys', side);
  const stage = element('div', 'map-stage');
  dialog.prepend(stage);
  stage.append(canvas);
  const title = element('div', 'map-title', stage);
  title.append(icon(Waves));
  const heading = element('strong', '', title);
  const tools = element('div', 'map-tools', stage);
  const center = button(tools, 'map-center', LocateFixed, () => gestures.set(playerPoint(game), Math.max(.45 / MAP_SCALE, gestures.view.scale)));
  const zoomIn = button(tools, 'map-zoom-in', Plus, () => gestures.zoom(1.65));
  const zoomOut = button(tools, 'map-zoom-out', Minus, () => gestures.zoom(1 / 1.65));
  const scale = element('span', 'map-scale', stage);
  const status = element('div', 'map-status', stage);
  status.setAttribute('role', 'status');
  const info = element('span', '', status);
  const clear = button(status, 'map-clear', X, () => {
    if (selectedId) selectedId = null;
    else setWaypoint(null);
    redraw();
  });
  const layers = element('nav', 'map-layers', dialog);
  const filterButtons = filters.map((key, index) => {
    const control = button(layers, '', [Layers, Puzzle, CarFront, Shield, House, PartyPopper][index], () => {
      filter = key;
      selectedId = null;
      refresh();
    });
    control.dataset.mapFilter = key;
    element('span', '', control);
    return control;
  });
  const legendButton = button(layers, 'map-legend', List, () => showSide(venueTab.getAttribute('aria-pressed') === 'true', keys.hidden));
  const legendLabel = element('span', '', legendButton);
  const rows = Object.entries(legend).map(([kind, label]) => {
    const row = element('div', 'map-key', keys);
    const swatch = element('canvas', '', row);
    swatch.width = swatch.height = 52;
    swatch.setAttribute('aria-hidden', 'true');
    symbol(swatch.getContext('2d'), {kind}, 26, kind === 'waypoint' ? 49 : 26, kind === 'done' ? 16 : 18);
    return [element('span', '', row), label];
  });
  const venueIcons = {bank: Landmark, office: Building2, gallery: Gem, shop: Store};
  for (const door of game.buildings.doors.destinations) {
    const item = button(buildings, '', venueIcons[door.type], () => game.buildings.travel(door));
    item.dataset.venue = door.type;
    item.firstChild.style.color = venues[door.type].color;
    rows.push([element('span', '', item), venues[door.type].name]);
  }
  for (const stop of layout.points.travel) {
    const item = button(stations, '', MapPin, () => {
      game.resetPlayerAtPier(stop);
      game.toggleModal('travel-menu', false);
      game.showToast(t(stop[0]));
      game.saveState();
    });
    rows.push([element('span', '', item), stop[0]]);
  }
  function showSide(venuesActive, showLegend = false) {
    keys.hidden = !showLegend;
    legendButton.setAttribute('aria-pressed', String(showLegend));
    text(head.querySelector('strong'), t(showLegend ? 'Legend' : 'Fast travel'));
    tabs.hidden = showLegend;
    venueTab.setAttribute('aria-pressed', String(venuesActive));
    districtTab.setAttribute('aria-pressed', String(!venuesActive));
    stations.hidden = showLegend || venuesActive;
    buildings.hidden = showLegend || !venuesActive;
  }
  districtTab.onclick = () => showSide(false);
  venueTab.onclick = () => showSide(true);

  const radar = element('div', 'harbour-radar');
  minimap.before(radar);
  radar.append(minimap);
  const northButton = button(radar, 'radar-north', Compass, () => {
    state.operation.north = !state.operation.north;
    game.saveState();
    refresh();
  });
  const conditions = element('span', 'radar-conditions', northButton);
  const clock = element('time', '', conditions);
  const weatherIcon = element('span', 'radar-weather', conditions);
  const radarDistance = element('span', 'radar-distance', radar);
  radarDistance.id = 'radar-distance';
  radarDistance.append(icon(Navigation));
  const meters = element('span', '', radarDistance);
  const gestures = bindGestures(canvas, district.bounds, redraw, (point, world) => {
    const nearest = hits.map(hit => ({...hit, d: distance(point, [hit.x, hit.y])})).sort((a, b) => a.d - b.d)[0];
    if (nearest?.d <= 15) {
      selectedId = nearest.pin.id;
      if (!nearest.pin.done) game.quests.focus(selectedId);
      redraw();
    } else if (withinMap(world, district.bounds)) {
      selectedId = null;
      setWaypoint(world);
    }
  });
  function setWaypoint(point) {
    state.operation.waypoint = point;
    navigation = null;
    game.saveState();
    redraw();
  }

  function updateNavigation(origin) {
    const target = worldPoint(state.operation.waypoint);
    if (!target || !withinMap(target, district.bounds)) { navigation = null; return; }
    const ride = game.player.userData.mounted;
    const mode = ride ? ride.userData.isBoat ? 'boat' : 'car' : 'foot';
    const wet = isWater(...origin);
    if (!navigation || distance(navigation.target, target) > .01 || mode !== navigation.mode || wet !== navigation.wet ||
        distance(navigation.start, origin) > 12 && game.time - navigation.time > .8) {
      navigation = {target: [...target], mode, wet, time: game.time, start: origin, route: route(origin, target, mode)};
    }
    navigation.origin = origin;
    navigation.distance = `${Math.round(distance(origin, target))} m`;
  }
  function updateConditions() {
    const seconds = game.festivals.clock.seconds;
    const two = n => String(Math.floor(n) % 60).padStart(2, '0');
    text(clock, `${two(seconds / 3600)}:${two(seconds / 60)}`);
    const night = seconds < 21600 || seconds >= 68400;
    const currentSky = `${game.weather}/${night}/${language}`;
    if (sky !== currentSky) {
      sky = currentSky;
      const [shape, label] = weather[game.weather] ?? weather.clear;
      weatherIcon.replaceChildren(icon(night && shape === Sun ? Moon : shape));
      name(weatherIcon, t(label));
    }
    if (north !== state.operation.north) {
      north = state.operation.north;
      northButton.firstChild.replaceWith(icon(north ? LockKeyhole : Compass));
      northButton.setAttribute('aria-pressed', String(north));
      name(northButton, t(north ? 'Rotate with camera' : 'Lock north'));
    }
    radar.classList.toggle('in-pursuit', !!state.wanted);
    radarDistance.hidden = !navigation;
    if (navigation) {
      text(meters, navigation.distance);
      radarDistance.classList.toggle('unreachable', !navigation.route);
      const [x, z] = navigation.target;
      const bearing = Math.atan2(x - navigation.origin[0], navigation.origin[1] - z);
      radarDistance.firstChild.style.transform = `rotate(${bearing + (north ? 0 : game.cameraYaw) - Math.PI / 4}rad)`;
    }
  }
  function data() {
    return {district, layout, tiles, markers: liveMarkers(game, filter, screens, eggs), navigation};
  }
  function draw() {
    if (language !== state.operation.language) return refresh();
    const origin = playerPoint(game);
    updateNavigation(origin);
    updateConditions();
    if (!panel.classList.contains('hidden')) return redraw();
    if (game.buildings.room) return;
    const far = game.player.userData.mounted || isWater(...origin);
    const view = projection(220, 220, origin, (far ? .235 : .68) / MAP_SCALE, north ? 0 : game.cameraYaw);
    minimapContext.setTransform(1, 0, 0, 1, 0, 0);
    const scene = data();
    drawScene(minimapContext, view, game, scene, true);
    if (game.time >= nextPulse) {
      for (const marker of scene.markers) {
        if (marker.kind === 'van' && !game.quests.stopped && distance(origin, marker.point) < 140) {
          game.radarPing('car', marker.point);
        }
        if (marker.kind === 'buoy' && !marker.visited && distance(origin, marker.point) < 95) {
          game.radarPing('splash', marker.point);
        }
      }
      nextPulse = game.time + 2.2;
    }
    while (pings.length && game.time - pings[0].time >= 2) pings.shift();
    drawRim(minimapContext, view, game, pings);
  }
  function redraw() {
    if (pending || panel.classList.contains('hidden')) return;
    pending = requestAnimationFrame(() => {
      pending = null;
      const view = gestures.view;
      if (!view || panel.classList.contains('hidden')) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1, 2048 / view.width);
      const w = Math.round(view.width * ratio), h = Math.round(view.height * ratio);
      if (canvas.width !== w || canvas.height !== h) {canvas.width = w;canvas.height = h;}
      ctx.setTransform(w / view.width, 0, 0, h / view.height, 0, 0);
      const origin = playerPoint(game);
      updateNavigation(origin);
      updateConditions();
      hits = drawScene(ctx, view, game, data(), false);
      const selected = hits.find(hit => hit.pin.id === selectedId)?.pin;
      if (!selected) selectedId = null;
      status.hidden = !selected && !navigation;
      if (selected) {
        text(info, `${selected.number} · ${selected.label}`);
        name(clear, t('Close'));
      } else if (navigation) {
        text(info, `${t(navigation.route ? 'Waypoint' : 'No route')} · ${navigation.distance}`);
        name(clear, t('Clear waypoint'));
      }
      const interval = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter(m => m * view.scale <= 78).at(-1) ?? 5;
      scale.style.width = `${interval * view.scale}px`;
      text(scale, interval >= 1000 ? `${interval / 1000} km` : `${interval} m`);
    });
  }
  function refresh() {
    language = state.operation.language;
    north = null;
    name(dialog, t('Harbour map'));
    name(minimap, t('Open map and fast travel'));
    name(close, t('Close map'));
    name(canvas, t('Victoria Harbour'));
    name(center, t('Center on me'));
    name(zoomIn, t('Zoom in'));
    name(zoomOut, t('Zoom out'));
    name(tabs, t('Destinations'));
    name(layers, t('Map layers'));
    text(heading, t('Victoria Harbour'));
    text(districtTab, t('Districts'));
    text(venueTab, t('Buildings'));
    text(legendLabel, t('Legend'));
    for (const [el, label] of rows) text(el, t(label));
    filterButtons.forEach((control, i) => {
      text(control.lastChild, t(filterNames[i]));
      control.setAttribute('aria-pressed', String(filters[i] === filter));
    });
    showSide(venueTab.getAttribute('aria-pressed') === 'true', !keys.hidden);
    draw();
  }
  game.openMap = (showVenues = false) => {
    if (game.paused) return;
    selectedId = null;
    hits = [];
    gestures.reset();
    showSide(showVenues);
    game.toggleModal('travel-menu', true);
    const origin = playerPoint(game);
    const central = Math.abs(origin[0] - harbourCenter[0]) < 1000 * MAP_SCALE && Math.abs(origin[1]) < 660 * MAP_SCALE;
    gestures.set(central ? harbourCenter : origin, Math.min(canvas.clientWidth / chartWidth, canvas.clientHeight / chartHeight));
    canvas.focus({preventScroll: true});
  };
  minimap.onclick = () => game.openMap();
  minimap.onkeydown = event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();event.stopPropagation();game.openMap();
  };
  game.radarPing = (kind, origin) => {
    const point = worldPoint(origin);
    if (!point || !['bark','siren','splash','car','firework'].includes(kind)) return;
    if (kind !== 'firework' && distance(point, playerPoint(game)) > 320) return;
    if (pings.length >= 12) pings.shift();
    pings.push({kind, point: [...point], time: game.time});
  };
  game.refreshMap = refresh;
  charts.set(game, {draw});
  keys.hidden = true;
  refresh();
}
