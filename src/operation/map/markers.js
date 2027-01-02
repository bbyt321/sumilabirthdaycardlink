import anchors from '../../../planning/operation-16-1/anchors.json' with {type: 'json'};
import {translate} from '../locale.js';
import {distance, mapPoint} from './projection.js';

export const filters = ['all', 'missions', 'vehicles', 'police', 'home', 'holiday'];
export const filterNames = ['All', 'Missions', 'Vehicles', 'Police', 'Home & Screens', 'Holiday Spots'];
export const legend = {
  mission: 'Mission & fragment', done: 'Collected', objective: 'Objective', buoy: 'Treasure buoy',
  van: 'VIP cake van', car: 'Car', boat: 'Boat', ferry: 'Star Ferry', person: 'Pedestrian',
  foot: 'Foot patrol', swim: 'Swimmer', patrolCar: 'Patrol car', patrolBoat: 'Patrol boat',
  home: 'Harbourview Home', screen: 'LED screen', venue: 'Building', gift: 'Gift',
  holiday: 'Holiday spot', firework: 'Fireworks', waypoint: 'Waypoint'
};

const zh = {
  'Victoria Harbour': '維多利亞港', 'Open map and fast travel': '打開地圖及快速移動',
  'North locked': '鎖定北方', 'Rotate with camera': '跟隨鏡頭旋轉', 'Lock north': '鎖定北方',
  'All': '全部', 'Vehicles': '載具', 'Police': '河童警察', 'Home & Screens': '屋企與螢幕', 'Holiday Spots': '節慶地點',
  'Mission & fragment': '任務與碎片', 'Objective': '目標', 'Treasure buoy': '尋寶浮標', 'VIP cake van': '神秘蛋糕車',
  'Car': '汽車', 'Boat': '快艇', 'Star Ferry': '天星小輪', 'Pedestrian': '行人', 'Foot patrol': '徒步巡邏',
  'Swimmer': '水中巡邏', 'Patrol car': '警車', 'Patrol boat': '巡邏艇', 'LED screen': '大型螢幕',
  'Building': '建築物', 'Gift': '禮物', 'Holiday spot': '節慶地點', 'Fireworks': '煙花', 'Waypoint': '標記點',
  'Map layers': '地圖圖層', 'Legend': '圖例', 'Destinations': '目的地', 'Zoom in': '放大', 'Zoom out': '縮小',
  'Center on me': '回到我的位置', 'Clear waypoint': '移除標記點', 'No route': '無法到達', 'Harbour map': '維港地圖',
  'Central Star Ferry Pier': '中環天星碼頭', 'TST Star Ferry Pier': '尖沙咀天星碼頭', 'TST Promenade': '尖沙咀海濱',
  'Kowloon': '九龍', 'Hong Kong Island': '香港島', 'Two International Finance Centre': '國際金融中心二期',
  'One International Finance Centre': '國際金融中心一期', 'International Commerce Centre': '環球貿易廣場',
  'Bank of China Tower': '中銀大廈', 'New Wing': '會展新翼', 'Central Plaza': '中環廣場',
  'Tsim Sha Tsui Clock Tower': '尖沙咀鐘樓', 'Hong Kong Cultural Centre': '香港文化中心',
  'Ocean Terminal': '海運大廈', 'The Center': '中環中心', 'Xiqu Centre': '戲曲中心', 'Pier': '碼頭',
  'You': '你的位置', 'Sight cone': '視野', 'Escape radius': '逃離範圍', 'Cancel': '取消'
};

export function mapText(text, language) {
  if (language !== 'zh-Hant') return text;
  return zh[text] ?? translate(text, language);
}

// The batched LED geometry contains one indexed quad per display in world metres.
export function displayLocations(scene) {
  const screens = [];
  for (const mesh of scene?.children ?? []) {
    if (mesh.material?.name !== 'Harbour_media') continue;
    const {index, attributes: {position}} = mesh.geometry;
    for (let i = 0; i < index.count; i += 6) {
      let x = 0, z = 0;
      for (let j = i; j < i + 6; j++) {
        const vertex = index.getX(j);
        x += position.getX(vertex);
        z += position.getZ(vertex);
      }
      screens.push([x / 6, z / 6]);
    }
  }
  return screens;
}

export function playerPoint(game) {
  const door = game.buildings.room?.door;
  if (door) return [door.x + 1.55 * (door.nx ?? 0), door.z + 1.55 * (door.nz ?? 0)];
  return mapPoint(game.player.position);
}

export function liveMarkers(game, filter, screens, eggs) {
  const {quests, buildings, festivals, state} = game;
  const all = filter === 'all';
  const markers = [];
  function add(kind, value, data) {
    const point = mapPoint(value);
    if (point) markers.push({kind, point, ...data});
  }
  if (all || filter === 'missions') {
    const target = !buildings.room && quests?.objective()?.target;
    if (target) add('objective', target);
    for (const pin of quests?.pins() ?? []) {
      const done = pin.done || state.operation.fragments.includes(pin.id);
      add(done ? 'done' : 'mission', pin.id === 'van' ? quests.van?.position ?? pin : pin, {pin});
    }
    for (const [index, point] of anchors.swim.buoys.entries()) {
      add('buoy', point, {visited: quests?.visited?.has(index)});
    }
    for (const gift of game.markers ?? []) if (gift.visible) add('gift', gift.position);
  }
  if (all || filter === 'home') {
    add('home', buildings.doors.get(anchors.home.tower));
    for (const screen of screens) add('screen', screen);
    for (const door of buildings.doors.destinations) add('venue', door, {type: door.type});
    for (const door of buildings.doors.nearby) add('door', door, {type: door.type});
  }
  if (all || filter === 'vehicles') {
    if (quests) add('van', quests.van?.position ?? anchors.van.loop[0]);
    for (const ride of game.vehicles) {
      if (!ride.userData.mounted) add(ride.userData.isBoat ? 'boat' : 'car', ride.position);
    }
    for (const boat of game.boats) add('ferry', boat.position);
  }
  if (all || filter === 'police') {
    for (const officer of game.kappas) {
      const data = officer.userData;
      if (data.hp <= 0 || data.returnAt > game.time) continue;
      const kind = {foot: 'foot', swim: 'swim', car: 'patrolCar', boat: 'patrolBoat'}[data.mode] ?? 'foot';
      add(kind, officer.position, {officer});
    }
  }
  if (all) {
    const player = playerPoint(game);
    for (const person of game.crowd?.visible ?? []) {
      if (person.hp > 0 && distance(player, mapPoint(person.position)) < 60) add('person', person.position);
    }
  }
  const date = festivals.clock;
  if ((all || filter === 'holiday') && !(date.month === 10 && date.day >= 24)) {
    if (festivals.target) add('holiday', festivals.target, {active: true});
    if (game.cake?.visible) add('holiday', game.cake.position);
    if (festivals.hunt) {
      for (const egg of eggs) if (!(state.eggMask & (1 << egg.index))) add('holiday', egg);
    }
    if (festivals.fireworks || festivals.celebrating || game.time < festivals.replayEnd) add('firework', anchors.finale.launch);
  }
  return markers;
}
