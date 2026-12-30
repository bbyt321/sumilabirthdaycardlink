import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { InputManager } from './input.js';
import './style.css';

const TAU = Math.PI * 2;
const WORLD = { width: 900, depth: 700, xMin: -440, xMax: 440, zMin: -330, zMax: 330, waterHalf: 205 };
const THEME_ORDER = ['day', 'sunset', 'night'];
const THEME_LABELS = { day: 'DAY', sunset: 'SUNSET', night: 'NIGHT' };
const THEME_COLORS = {
  day: { sky: 0x98c8d2, fog: 0x86b9c4, water: 0x1c7287, sun: 0xfff2c7, hemi: 0xbde6ee, intensity: 1.65 },
  sunset: { sky: 0x7b5c58, fog: 0x5e5253, water: 0x214f61, sun: 0xffb565, hemi: 0xf5bf98, intensity: 1.35 },
  night: { sky: 0x07131f, fog: 0x0b2230, water: 0x0a3444, sun: 0x8fb9ce, hemi: 0x1c4356, intensity: 0.72 }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const isWater = (x, z) => Math.abs(z) < WORLD.waterHalf;
const formatStars = (level) => Array.from({ length: 5 }, (_, index) => `<span class="${index < level ? 'active' : ''}">★</span>`).join('');

function setVectorFromXZ(target, x, z, y = 0) {
  target.set(x, y, z);
  return target;
}

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06, ...options });
}

function basicMaterial(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}

function box(width, height, depth, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function sphere(radius, mat, scale = [1, 1, 1], x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 12), mat);
  mesh.scale.set(...scale);
  mesh.position.set(x, y, z);
  return mesh;
}

function cylinder(radiusTop, radiusBottom, height, mat, x = 0, y = 0, z = 0, radialSegments = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function makeLabelTexture(label, color = '#f4c76d', background = 'rgba(8,19,25,0.9)') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = color;
  context.font = '700 28px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.letterSpacing = '2px';
  context.fillText(label, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

class AudioDirector {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
  }

  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.18;
    this.master.connect(this.context.destination);
  }

  tone(frequency, duration = 0.12, type = 'sine', volume = 0.18, offset = 0) {
    if (this.muted) return;
    this.ensure();
    if (!this.context || !this.master) return;
    const start = this.context.currentTime + offset;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  bark() { this.tone(420, 0.08, 'square', 0.12); this.tone(690, 0.1, 'triangle', 0.08, 0.06); }
  splash() { this.tone(160, 0.18, 'sine', 0.14); this.tone(260, 0.14, 'triangle', 0.09, 0.05); }
  flop() { this.tone(130, 0.13, 'sine', 0.13); this.tone(90, 0.16, 'triangle', 0.08, 0.09); }
  horn() { this.tone(210, 0.24, 'sawtooth', 0.08); }
  chirp() { this.tone(860, 0.08, 'triangle', 0.09); this.tone(560, 0.12, 'triangle', 0.08, 0.07); }
  firework() { this.tone(360, 0.14, 'triangle', 0.08); this.tone(740, 0.26, 'sine', 0.07, 0.08); }

  birthday() {
    [392, 392, 440, 392, 523, 494, 392, 392, 440, 392, 587, 523].forEach((note, index) => this.tone(note, 0.24, 'sine', 0.08, index * 0.26));
  }
}

function createWater() {
  const geometry = new THREE.PlaneGeometry(WORLD.width, WORLD.waterHalf * 2, 80, 48);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(THEME_COLORS.day.water) }, uDeep: { value: new THREE.Color(0x062733) } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 transformed = position;
        float wave = sin(position.x * 0.035 + uTime * 0.8) * 0.28 + cos(position.z * 0.045 - uTime * 0.65) * 0.18;
        transformed.y += wave;
        vWave = wave;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uDeep;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        float fresnel = pow(1.0 - abs(vUv.y - 0.5) * 1.25, 1.8);
        vec3 color = mix(uDeep, uColor, 0.55 + fresnel * 0.36 + vWave * 0.06);
        float glint = smoothstep(0.76, 0.94, sin(vUv.x * 180.0 + vUv.y * 46.0) * 0.5 + 0.5);
        color += vec3(0.34, 0.7, 0.72) * glint * 0.08;
        gl_FragColor = vec4(color, 0.98);
      }
    `
  });
  const water = new THREE.Mesh(geometry, material);
  water.position.y = -0.18;
  water.userData.shader = material;
  return water;
}

function addWaterFoam(parent, x, z, width = 14) {
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.7), new THREE.MeshBasicMaterial({ color: 0xe6fbf5, transparent: true, opacity: 0.22, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(x, 0.05, z);
  parent.add(foam);
  return foam;
}

function addTower(scene, x, z, width, depth, height, color, label, options = {}) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const bodyMat = material(color, { roughness: 0.45, metalness: 0.18 });
  group.add(box(width, height, depth, bodyMat, 0, height / 2, 0));
  if (options.taper) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.12, width * 0.38, height * 0.22, 4), bodyMat);
    cap.position.y = height * 0.99;
    cap.rotation.y = Math.PI / 4;
    group.add(cap);
  }
  if (options.bamboo) {
    const edgeMat = basicMaterial(0x6eb7a9, { transparent: true, opacity: 0.5 });
    for (let index = -2; index <= 2; index += 1) {
      const edge = box(0.32, height * 0.96, 0.32, edgeMat, index * width * 0.17, height / 2, depth * 0.52);
      group.add(edge);
    }
  }
  const windowMat = basicMaterial(0xf4d78f, { transparent: true, opacity: 0.75 });
  const windowGeometry = new THREE.BoxGeometry(Math.max(0.7, width * 0.035), 1.1, 0.06);
  const columns = Math.max(4, Math.floor(width / 2.4));
  const rows = Math.max(4, Math.floor(height / 4));
  const windowMesh = new THREE.InstancedMesh(windowGeometry, windowMat, columns * rows);
  const matrix = new THREE.Matrix4();
  let index = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const wx = (column / Math.max(1, columns - 1) - 0.5) * width * 0.78;
      const wy = 3 + row * Math.max(2.4, (height - 6) / rows);
      matrix.makeTranslation(wx, wy, depth * 0.51);
      windowMesh.setMatrixAt(index, matrix);
      index += 1;
    }
  }
  windowMesh.instanceMatrix.needsUpdate = true;
  group.add(windowMesh);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabelTexture(label, '#eef6ed', 'rgba(9,22,28,0.78)'), transparent: true, depthWrite: false }));
  sign.scale.set(Math.max(10, width * 0.9), 2.2, 1);
  sign.position.set(0, Math.min(height * 0.56, 42), depth * 0.54);
  group.add(sign);
  scene.add(group);
  return group;
}

function createTree() {
  const group = new THREE.Group();
  group.add(cylinder(0.15, 0.18, 2.6, material(0x5e4636), 0, 1.3, 0, 8));
  group.add(sphere(1.15, material(0x2b6b59, { roughness: 0.95 }), [1, 1.25, 1], 0, 3.0, 0));
  group.add(sphere(0.74, material(0x4c8c68, { roughness: 0.95 }), [1.1, 1.1, 1], 0.65, 3.4, 0.1));
  return group;
}

function createStreetLamp() {
  const group = new THREE.Group();
  group.add(cylinder(0.05, 0.08, 3.8, material(0x25343b, { metalness: 0.65, roughness: 0.28 }), 0, 1.9, 0, 8));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), basicMaterial(0xffd88a));
  glow.position.set(0, 3.88, 0);
  group.add(glow);
  return group;
}

function createWorld(scene) {
  const world = new THREE.Group();
  const landMat = material(0x35444a, { roughness: 0.96 });
  const promenadeMat = material(0x79868a, { roughness: 0.82 });
  const roadMat = material(0x202b30, { roughness: 0.92 });
  const laneMat = basicMaterial(0xd3c782, { transparent: true, opacity: 0.6 });

  world.add(box(WORLD.width, 0.8, WORLD.depth, landMat, 0, -0.6, 0));
  world.add(box(WORLD.width, 0.16, 195, promenadeMat, 0, 0, 264));
  world.add(box(WORLD.width, 0.16, 195, promenadeMat, 0, 0, -264));
  world.add(box(WORLD.width, 0.12, 34, roadMat, 0, 0.08, 316));
  world.add(box(WORLD.width, 0.12, 34, roadMat, 0, 0.08, -316));
  for (let x = -420; x <= 420; x += 28) {
    world.add(box(12, 0.025, 0.6, laneMat, x, 0.16, 316));
    world.add(box(12, 0.025, 0.6, laneMat, x, 0.16, -316));
  }
  world.add(createWater());

  const pierMat = material(0x665449, { roughness: 0.8 });
  [-220, -120, -18, 84].forEach((x) => {
    world.add(box(30, 0.16, 88, pierMat, x, 0.02, 225));
    addWaterFoam(world, x, 184, 25);
  });
  [140, 250].forEach((x) => {
    world.add(box(28, 0.16, 74, pierMat, x, 0.02, -225));
    addWaterFoam(world, x, -184, 24);
  });
  const seawallMat = material(0x9ba3a0, { roughness: 0.8 });
  world.add(box(WORLD.width, 1.2, 6, seawallMat, 0, 0.35, 205));
  world.add(box(WORLD.width, 1.2, 6, seawallMat, 0, 0.35, -205));

  addTower(scene, -150, 320, 42, 30, 115, 0x5f777d, 'TWO IFC', { bamboo: true });
  addTower(scene, -24, 324, 32, 32, 100, 0x43545d, 'BOC', { taper: true, bamboo: true });
  addTower(scene, 74, 320, 36, 34, 86, 0x5c666b, 'THE CENTER');
  addTower(scene, 235, 327, 30, 28, 56, 0x6d7472, 'WAN CHAI');
  addTower(scene, 116, -320, 56, 36, 138, 0x384d57, 'ICC', { bamboo: true });
  addTower(scene, 244, -316, 44, 28, 55, 0x4c6268, 'M+');
  addTower(scene, 332, -307, 38, 30, 45, 0xa26050, 'XIQU');
  addTower(scene, -328, -312, 44, 32, 58, 0x6c5d55, 'OCEAN TERMINAL');

  const clock = new THREE.Group();
  clock.position.set(-280, 0, -232);
  clock.add(box(9, 25, 9, material(0x8f6b51), 0, 12.5, 0));
  clock.add(cylinder(3.8, 3.8, 0.8, material(0xf0e3bb), 0, 26, 0, 16));
  clock.add(cylinder(0.08, 0.08, 2.6, material(0x7f5444), 0, 27, 0, 8));
  world.add(clock);

  const wheel = new THREE.Group();
  wheel.position.set(-356, 0, 260);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(18, 1.05, 12, 36), material(0x93adb0, { metalness: 0.45 }));
  wheelRing.rotation.x = Math.PI / 2;
  wheelRing.position.y = 20;
  wheel.add(wheelRing);
  for (let index = 0; index < 12; index += 1) {
    const spoke = box(0.28, 36, 0.28, material(0xb7cbc8, { metalness: 0.4 }), 0, 20, 0);
    spoke.rotation.z = index * Math.PI / 6;
    wheel.add(spoke);
  }
  wheel.add(box(34, 1.5, 1.5, material(0x46565e), 0, 1, 0));
  world.add(wheel);

  const bauhinia = new THREE.Group();
  bauhinia.position.set(300, 0, 252);
  bauhinia.add(cylinder(1.6, 1.6, 7, material(0xb4b8ab), 0, 3.5, 0));
  bauhinia.add(sphere(4.1, material(0xc7a74c, { metalness: 0.55, roughness: 0.36 }), [1.4, 0.5, 1.2], 0, 9, 0));
  world.add(bauhinia);

  const treePositions = [];
  for (let x = -410; x <= 410; x += 32) {
    treePositions.push([x, 280 + Math.sin(x * 0.09) * 22]);
    treePositions.push([x + 14, -280 + Math.cos(x * 0.07) * 20]);
  }
  const tree = createTree();
  const treeGroup = new THREE.Group();
  treePositions.forEach(([x, z]) => {
    const clone = tree.clone(true);
    clone.position.set(x, 0, z);
    clone.scale.setScalar(0.8 + ((Math.abs(x) % 4) * 0.07));
    treeGroup.add(clone);
  });
  world.add(treeGroup);
  for (let x = -410; x <= 410; x += 42) {
    const lamp = createStreetLamp();
    lamp.position.set(x, 0, 250);
    world.add(lamp);
    const secondLamp = lamp.clone(true);
    secondLamp.position.z = -250;
    world.add(secondLamp);
  }

  scene.add(world);
  return { world, water: world.children.find((child) => child.userData.shader) };
}

function createPomeranian() {
  const group = new THREE.Group();
  group.name = 'Pomeranian';
  const fur = material(0xfffdf7, { roughness: 0.86 });
  const warmFur = material(0xe7d8c6, { roughness: 0.94 });
  const dark = material(0x182228, { roughness: 0.35 });
  const pink = material(0xe99e9e, { roughness: 0.55 });
  const collarMat = material(0xd56557, { roughness: 0.62 });
  group.add(sphere(1.0, fur, [1.2, 0.95, 1.15], 0, 1.45, 0));
  group.add(sphere(0.9, fur, [1.05, 1.08, 1.0], 0, 2.55, -0.22));
  group.add(sphere(0.55, warmFur, [1.35, 0.75, 0.6], 0, 2.1, 0.82));
  group.add(sphere(0.18, dark, [1.1, 0.8, 0.7], 0, 2.18, 1.33));
  [-0.34, 0.34].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.76, 4), fur);
    ear.position.set(x, 3.32, -0.18);
    ear.rotation.y = Math.PI / 4;
    group.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 4), pink);
    inner.position.set(x, 3.27, 0.08);
    inner.rotation.y = Math.PI / 4;
    group.add(inner);
  });
  [-0.38, 0.38].forEach((x) => {
    group.add(sphere(0.1, dark, [1, 0.9, 0.65], x, 2.7, 0.68));
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 18), collarMat);
  collar.position.set(0, 2.1, 0);
  group.add(collar);
  const legs = [];
  [-0.56, 0.56].forEach((x) => [-0.46, 0.46].forEach((z) => {
    const leg = sphere(0.35, fur, [0.72, 1.3, 0.72], x, 0.66, z);
    group.add(leg);
    legs.push(leg);
  }));
  const tail = new THREE.Group();
  tail.position.set(0, 1.95, -0.98);
  tail.add(sphere(0.53, fur, [1.1, 1.15, 1.0], 0, 0.2, -0.18));
  tail.add(sphere(0.4, fur, [1, 1.15, 1], 0, 0.55, -0.22));
  tail.rotation.x = -0.5;
  group.add(tail);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 12), material(0xd95d56));
  hat.position.set(0, 3.75, -0.2);
  hat.rotation.z = -0.12;
  group.add(hat);
  group.userData = { legs, tail, hat, baseScale: 1 };
  return group;
}

function createBlahaj() {
  const group = new THREE.Group();
  group.name = 'BLÅHAJ';
  const blue = material(0x6d9eb1, { roughness: 0.9 });
  const belly = material(0xf4f0df, { roughness: 0.98 });
  const mouth = material(0xd66d76, { roughness: 0.8 });
  const dark = material(0x10242d, { roughness: 0.5 });
  group.add(sphere(1.0, blue, [1.45, 0.78, 1.7], 0, 1.05, 0));
  group.add(sphere(0.74, belly, [1.28, 0.45, 1.15], 0, 0.83, -0.86));
  group.add(sphere(0.55, blue, [1.1, 0.8, 1.1], 0, 1.16, -1.45));
  const mouthMesh = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 8, 18, Math.PI * 1.45), mouth);
  mouthMesh.position.set(0, 1.1, -1.94);
  group.add(mouthMesh);
  [-0.38, 0.38].forEach((x) => group.add(sphere(0.11, dark, [1, 1, 0.55], x, 1.52, -1.86)));
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.15, 4), blue);
  dorsal.position.set(0, 1.7, 0.18);
  dorsal.rotation.z = Math.PI;
  group.add(dorsal);
  [-1, 1].forEach((side) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.25, 4), blue);
    fin.position.set(side * 1.05, 1.0, -0.12);
    fin.rotation.z = side * -0.85;
    fin.rotation.x = -0.25;
    group.add(fin);
  });
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, 1.55);
  const tailStem = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.35, 8), blue);
  tailStem.rotation.x = -Math.PI / 2;
  tailStem.position.z = 0.58;
  tail.add(tailStem);
  [-1, 1].forEach((side) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 4), blue);
    fin.position.set(side * 0.27, 0.2, 1.1);
    fin.rotation.z = side * 0.72;
    tail.add(fin);
  });
  group.add(tail);
  group.userData = { tail, fins: group.children.filter((child) => child.geometry instanceof THREE.ConeGeometry), baseScale: 1 };
  return group;
}

function createKappa(position, role = 'land') {
  const group = new THREE.Group();
  const skin = material(0x78a36c, { roughness: 0.9 });
  const shell = material(0x456f61, { roughness: 0.88 });
  const vest = material(0x253e4a, { roughness: 0.7 });
  const hiVis = material(0xe4bd55, { roughness: 0.66 });
  const dark = material(0x1d272b, { roughness: 0.72 });
  group.position.set(position.x, 0, position.z);
  group.add(sphere(0.55, skin, [0.8, 1.15, 0.8], 0, 1.55, 0));
  group.add(sphere(0.55, skin, [0.86, 0.88, 0.86], 0, 2.45, -0.05));
  const shellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, TAU, 0, Math.PI / 2), shell);
  shellMesh.position.set(0, 1.75, 0.5);
  group.add(shellMesh);
  group.add(box(0.85, 0.65, 0.45, vest, 0, 1.48, -0.34));
  group.add(box(0.12, 0.55, 0.48, hiVis, -0.44, 1.52, -0.36));
  group.add(box(0.12, 0.55, 0.48, hiVis, 0.44, 1.52, -0.36));
  const dish = cylinder(0.42, 0.5, 0.08, material(0x91aa7a, { roughness: 0.5 }), 0, 3.08, 0, 16);
  group.add(dish);
  [-0.25, 0.25].forEach((x) => group.add(sphere(0.09, dark, [1, 1, 0.5], x, 2.46, -0.49)));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), hiVis);
  beak.position.set(0, 2.38, -0.58);
  beak.rotation.x = -Math.PI / 2;
  group.add(beak);
  [-0.28, 0.28].forEach((x) => {
    const leg = sphere(0.18, skin, [0.8, 1.5, 0.8], x, 0.66, 0);
    group.add(leg);
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), basicMaterial(role === 'sea' ? 0x4bc9ed : 0xf05f5d));
  beacon.position.set(0.48, 3.05, -0.08);
  group.add(beacon);
  group.userData = { role, dizzy: 0, baseY: 0, beacon, speed: role === 'sea' ? 5.5 : 4.2 };
  return group;
}

function createFerry(name, color = 0xd9e4de) {
  const group = new THREE.Group();
  group.name = name;
  group.add(box(12, 1.1, 4.4, material(0x38585d, { roughness: 0.64 }), 0, 0.55, 0));
  group.add(box(8.5, 1.5, 3.1, material(color, { roughness: 0.55 }), 0, 1.55, 0));
  group.add(box(9.5, 0.18, 3.35, material(0x61baab, { roughness: 0.48 }), 0, 1.0, 0));
  group.add(cylinder(0.08, 0.08, 4, material(0x233e43), 0, 3.5, 0, 8));
  group.add(box(0.18, 2.2, 0.18, basicMaterial(0xffffff), 0, 4.2, 0));
  group.userData = { velocity: 0.12, route: 'ferry' };
  return group;
}

function createJunkBoat() {
  const group = createFerry('Aqualuna', 0xbd6d52);
  group.scale.set(0.85, 0.85, 0.85);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5), material(0x8f443c, { side: THREE.DoubleSide, roughness: 0.9 }));
  sail.position.set(0, 4.15, 0);
  sail.rotation.y = Math.PI / 2;
  group.add(sail);
  return group;
}

function createVehicle(type, position) {
  const group = new THREE.Group();
  group.position.set(position.x, 0, position.z);
  const isBoat = type === 'boat' || type === 'police-boat';
  const bodyMaterial = material(type === 'taxi' ? 0xd65045 : type === 'convertible' ? 0x4d8e9d : type === 'police-boat' ? 0x274a56 : 0x87908f, { roughness: 0.6, metalness: 0.15 });
  group.add(box(isBoat ? 5.6 : 3.3, 0.6, isBoat ? 2.1 : 1.6, bodyMaterial, 0, 0.7, 0));
  group.add(box(isBoat ? 2.4 : 1.45, 0.5, isBoat ? 1.2 : 1.2, material(0xb9d0d0, { roughness: 0.3, metalness: 0.2 }), 0, 1.2, 0));
  if (!isBoat) {
    [-1, 1].forEach((side) => [-1, 1].forEach((front) => group.add(cylinder(0.28, 0.28, 0.22, material(0x171e20, { roughness: 0.8 }), side * 1.08, 0.45, front * 0.62, 10))));
  } else {
    group.add(box(0.18, 1.8, 0.18, material(0x1d3840), 0, 1.8, 0));
    group.add(box(1.6, 0.1, 0.1, basicMaterial(type === 'police-boat' ? 0xf26a63 : 0xf4d36c), 0, 2.55, 0));
  }
  if (type === 'taxi') group.add(box(0.22, 0.18, 0.22, basicMaterial(0xf5d46d), 0, 1.68, 0));
  group.userData = { type, speed: isBoat ? 10 : 8, mounted: false, isBoat };
  return group;
}

function createMarker(position, label, color = 0xf4c76d, size = 1.15) {
  const group = new THREE.Group();
  group.position.set(position.x, position.y ?? 0, position.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(size, 0.08, 8, 24), basicMaterial(color));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  group.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, depthWrite: false }));
  beam.position.y = 1.4;
  group.add(beam);
  const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabelTexture(label, '#f4f7f2', 'rgba(8,19,25,0.72)'), transparent: true, depthWrite: false }));
  labelSprite.scale.set(7.4, 1.4, 1);
  labelSprite.position.y = 3.25;
  group.add(labelSprite);
  group.userData = { label, baseY: group.position.y, phase: Math.random() * TAU, active: true };
  return group;
}

function createGift(position, index) {
  const group = new THREE.Group();
  group.position.set(position.x, 0.6, position.z);
  const wrap = material([0xd6655e, 0x79bca9, 0x6d8fd0, 0xd6a34d, 0xb76b9f][index % 5], { roughness: 0.78 });
  group.add(box(1.1, 0.85, 1.1, wrap, 0, 0.45, 0));
  group.add(box(0.18, 0.96, 1.15, material(0xf8e8a4), 0, 0.45, 0));
  group.add(box(1.15, 0.18, 0.18, material(0xf8e8a4), 0, 0.45, 0));
  group.userData = { type: 'gift', index, collected: false, baseY: group.position.y, phase: Math.random() * TAU };
  return group;
}

function createCake() {
  const group = new THREE.Group();
  group.position.set(0, 0, 0);
  group.visible = false;
  group.add(cylinder(3.7, 3.7, 1.5, material(0xf2d9c1, { roughness: 0.88 }), 0, 0.75, 0, 32));
  group.add(cylinder(3.1, 3.1, 1.1, material(0xe69f8f, { roughness: 0.86 }), 0, 1.95, 0, 32));
  group.add(cylinder(2.5, 2.5, 0.9, material(0xf5c76f, { roughness: 0.86 }), 0, 2.95, 0, 32));
  for (let index = 0; index < 7; index += 1) {
    const candle = cylinder(0.12, 0.12, 1.4, material(0xf4f7f2), (index - 3) * 0.55, 4.05, 0, 8);
    group.add(candle);
    const flame = sphere(0.16, basicMaterial(0xffd26e), [0.75, 1.3, 0.75], (index - 3) * 0.55, 4.85, 0);
    group.add(flame);
  }
  return group;
}

function createParticle(color, size = 0.12) {
  return new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), basicMaterial(color, { transparent: true, opacity: 0.9 }));
}

class HarbourGame {
  constructor() {
    this.canvas = document.querySelector('#game-canvas');
    this.loading = document.querySelector('#loading-screen');
    this.loadingBar = document.querySelector('#loading-bar');
    this.loadingStatus = document.querySelector('#loading-status');
    this.hud = document.querySelector('#hud');
    this.toastElement = document.querySelector('#toast');
    this.minimap = document.querySelector('#minimap');
    this.minimapContext = this.minimap.getContext('2d');
    this.input = new InputManager(document);
    this.audio = new AudioDirector();
    this.clock = new THREE.Clock();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 1600);
    this.renderer = null;
    this.sun = null;
    this.hemi = null;
    this.water = null;
    this.player = null;
    this.dog = null;
    this.shark = null;
    this.kappas = [];
    this.vehicles = [];
    this.markers = [];
    this.gifts = [];
    this.particles = [];
    this.fireworks = [];
    this.cake = null;
    this.cameraYaw = 0;
    this.cameraPitch = 0.46;
    this.cameraDistance = 18;
    this.cameraDrag = null;
    this.theme = GAME_CONFIG.startTimeOfDay in THEME_COLORS ? GAME_CONFIG.startTimeOfDay : 'sunset';
    this.time = 0;
    this.lastToast = 0;
    this.audioEnabled = true;
    this.graphicsHigh = false;
    this.state = this.loadState();
    this.missionData = this.createMissionData();
    this.boot();
  }

  loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem('vhc-save') || '{}');
      return {
        character: parsed.character === 'shark' ? 'shark' : 'dog',
        wanted: clamp(Number(parsed.wanted) || 0, 0, 5),
        missions: Array.isArray(parsed.missions) ? parsed.missions : [false, false, false, false],
        giftProgress: Number(parsed.giftProgress) || 0,
        rallyProgress: Number(parsed.rallyProgress) || 0,
        finale: Boolean(parsed.finale),
        theme: parsed.theme in THEME_COLORS ? parsed.theme : this.theme
      };
    } catch {
      return { character: 'dog', wanted: 0, missions: [false, false, false, false], giftProgress: 0, rallyProgress: 0, finale: false, theme: this.theme };
    }
  }

  saveState() {
    localStorage.setItem('vhc-save', JSON.stringify({
      character: this.state.character,
      wanted: this.state.wanted,
      missions: this.state.missions,
      giftProgress: this.state.giftProgress,
      rallyProgress: this.state.rallyProgress,
      finale: this.state.finale,
      theme: this.theme
    }));
  }

  createMissionData() {
    return [
      { key: 'ferry', title: 'Star Ferry Heist', description: 'Reach Tsim Sha Tsui by water or boat.', position: { x: 140, z: -250 } },
      { key: 'cake', title: 'Central Cake Rescue', description: 'Grab the glowing cake topper at Central.', position: { x: -80, z: 274 } },
      { key: 'rally', title: 'Avenue of Stars Bork Rally', description: 'Bork at five harbour lanterns.', position: { x: 0, z: -254 } },
      { key: 'gifts', title: 'Harbour Gift Hunt', description: 'Collect four wrapped birthday gifts.', position: { x: 0, z: 0 } }
    ];
  }

  setLoadProgress(value, status) {
    this.loadingBar.style.width = `${value}%`;
    this.loadingStatus.textContent = status;
  }

  async boot() {
    this.setLoadProgress(12, 'Building the harbour grid');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (error) {
      this.loadingStatus.textContent = 'WebGL could not start in this browser';
      console.error(error);
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.FogExp2(0x86b9c4, 0.0015);
    this.setLoadProgress(28, 'Placing the two shores');
    const world = createWorld(this.scene);
    this.water = world.water;
    this.hemi = new THREE.HemisphereLight(0xbde6ee, 0x203039, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2c7, 1.6);
    this.sun.position.set(-120, 180, 80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -120;
    this.sun.shadow.camera.right = 120;
    this.sun.shadow.camera.top = 120;
    this.sun.shadow.camera.bottom = -120;
    this.scene.add(this.sun);

    this.setLoadProgress(46, 'Waking up the birthday crew');
    this.dog = createPomeranian();
    this.shark = createBlahaj();
    this.player = new THREE.Group();
    this.player.add(this.dog, this.shark);
    this.player.position.set(-120, 0, 255);
    this.player.userData = { vertical: 0, verticalVelocity: 0, actionCooldown: 0, promptCooldown: 0, mounted: null, lastDirection: new THREE.Vector3(0, 0, -1) };
    this.scene.add(this.player);
    this.shark.visible = this.state.character === 'shark';
    this.dog.visible = !this.shark.visible;

    this.setLoadProgress(59, 'Charting Kappa patrol routes');
    const kappaPositions = [
      { x: -40, z: 284, role: 'land' }, { x: 220, z: 288, role: 'land' }, { x: -262, z: -244, role: 'land' },
      { x: -150, z: 34, role: 'sea' }, { x: 180, z: -42, role: 'sea' }
    ];
    kappaPositions.forEach(({ x, z, role }) => {
      const kappa = createKappa({ x, z }, role);
      this.kappas.push(kappa);
      this.scene.add(kappa);
    });
    this.vehicles.push(createVehicle('taxi', { x: 132, z: 316 }));
    this.vehicles.push(createVehicle('convertible', { x: -48, z: -316 }));
    this.vehicles.push(createVehicle('scooter', { x: 248, z: 316 }));
    this.vehicles.push(createVehicle('boat', { x: -70, z: 120 }));
    this.vehicles.push(createVehicle('police-boat', { x: 210, z: -78 }));
    this.vehicles.forEach((vehicle) => this.scene.add(vehicle));

    this.setLoadProgress(72, 'Lighting mission markers');
    this.createMarkers();
    this.cake = createCake();
    this.scene.add(this.cake);
    const ferry = createFerry('Star Ferry');
    ferry.position.set(-230, 0, -20);
    this.scene.add(ferry);
    const ferry2 = createFerry('Star Ferry 2', 0xebe0c4);
    ferry2.position.set(230, 0, 54);
    ferry2.rotation.y = Math.PI;
    this.scene.add(ferry2);
    const junk = createJunkBoat();
    junk.position.set(40, 0, -120);
    this.scene.add(junk);
    this.boats = [ferry, ferry2, junk];

    this.setLoadProgress(84, 'Compiling local shaders');
    this.applyTheme(this.theme);
    this.bindUI();
    this.bindCamera();
    this.renderer.compile(this.scene, this.camera);
    this.setLoadProgress(100, 'Harbour ready');
    window.setTimeout(() => {
      this.loading.classList.add('is-ready');
      this.hud.classList.remove('hidden');
      this.updateHud();
      this.animate();
    }, 380);
  }

  createMarkers() {
    const missionMarkers = [
      createMarker({ x: 140, z: -250 }, 'FERRY / TST'),
      createMarker({ x: -80, z: 274 }, 'CAKE / CENTRAL'),
      ...[-170, -85, 0, 85, 170].map((x, index) => createMarker({ x, z: -252 + Math.sin(index * 0.8) * 8 }, `BORK ${index + 1}`, 0x83e5d4, 0.85)),
      createGift({ x: -270, z: 286 }, 0), createGift({ x: -10, z: -274 }, 1), createGift({ x: 280, z: 284 }, 2), createGift({ x: 20, z: 36 }, 3)
    ];
    missionMarkers.forEach((marker) => {
      this.markers.push(marker);
      this.scene.add(marker);
    });
    this.rallyMarkers = this.markers.slice(2, 7);
    this.ferryMarker = this.markers[0];
    this.cakeMarker = this.markers[1];
    this.gifts = this.markers.slice(7);
    this.giftBuoy = createGift({ x: -122, z: -32 }, 4);
    this.scene.add(this.giftBuoy);
    this.gifts.push(this.giftBuoy);
    this.rallyMarkers.forEach((marker, index) => { marker.visible = !this.state.missions[2] && index >= this.state.rallyProgress; });
    this.gifts.forEach((gift, index) => { gift.visible = !this.state.missions[3] && index >= this.state.giftProgress; });
    this.ferryMarker.visible = !this.state.missions[0];
    this.cakeMarker.visible = !this.state.missions[1];
  }

  bindUI() {
    window.addEventListener('resize', () => this.onResize());
    document.querySelector('#switch-button').addEventListener('click', () => this.switchCharacter());
    document.querySelector('#theme-button').addEventListener('click', () => this.cycleTheme());
    document.querySelector('#photo-button').addEventListener('click', () => document.body.classList.toggle('photo-mode'));
    document.querySelector('#pause-button').addEventListener('click', () => this.toggleModal('pause-menu', true));
    document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => this.toggleModal(button.dataset.close, false)));
    document.querySelector('#graphics-button').addEventListener('click', () => {
      this.graphicsHigh = !this.graphicsHigh;
      document.querySelector('#graphics-value').textContent = this.graphicsHigh ? 'HIGH DETAIL' : 'BALANCED / 60 FPS';
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.graphicsHigh ? 2 : 1.5));
      this.showToast(this.graphicsHigh ? 'High detail enabled' : 'Balanced mode enabled');
    });
    document.querySelector('#audio-button').addEventListener('click', () => {
      this.audioEnabled = !this.audioEnabled;
      this.audio.muted = !this.audioEnabled;
      document.querySelector('#audio-value').textContent = this.audioEnabled ? 'ON' : 'MUTED';
      if (this.audioEnabled) this.audio.chirp();
    });
    document.querySelector('#unstuck-button').addEventListener('click', () => {
      this.player.position.set(-120, 0, 255);
      this.state.wanted = 0;
      this.state.mounted = null;
      this.showToast('Back at Central Pier');
      this.toggleModal('pause-menu', false);
    });
    window.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() === 'escape') this.toggleModal('pause-menu');
    });
  }

  bindCamera() {
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') return;
      this.cameraDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.cameraDrag || this.cameraDrag.id !== event.pointerId) return;
      this.cameraYaw -= (event.clientX - this.cameraDrag.x) * 0.008;
      this.cameraPitch = clamp(this.cameraPitch - (event.clientY - this.cameraDrag.y) * 0.004, 0.2, 0.82);
      this.cameraDrag.x = event.clientX;
      this.cameraDrag.y = event.clientY;
    });
    const release = () => { this.cameraDrag = null; };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('wheel', (event) => { this.cameraDistance = clamp(this.cameraDistance + event.deltaY * 0.01, 11, 28); }, { passive: true });
  }

  toggleModal(id, force) {
    const element = document.querySelector(`#${id}`);
    if (!element) return;
    const visible = force ?? element.classList.contains('hidden');
    element.classList.toggle('hidden', !visible);
    element.setAttribute('aria-hidden', String(!visible));
  }

  onResize() {
    if (!this.renderer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
  }

  applyTheme(theme) {
    this.theme = theme;
    const palette = THEME_COLORS[theme];
    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog.color.setHex(palette.fog);
    this.scene.fog.density = theme === 'night' ? 0.00225 : theme === 'sunset' ? 0.0018 : 0.0015;
    this.sun.color.setHex(palette.sun);
    this.sun.intensity = palette.intensity;
    this.hemi.color.setHex(palette.hemi);
    this.hemi.intensity = theme === 'night' ? 0.62 : 1.2;
    if (this.water?.userData.shader) this.water.userData.shader.uniforms.uColor.value.setHex(palette.water);
    document.querySelector('#theme-button').textContent = THEME_LABELS[theme];
    this.saveState();
  }

  cycleTheme() {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(this.theme) + 1) % THEME_ORDER.length];
    this.applyTheme(next);
    this.showToast(`${THEME_LABELS[next]} harbour lighting`);
  }

  switchCharacter() {
    if (this.player.userData.actionCooldown > 0) return;
    this.state.character = this.state.character === 'dog' ? 'shark' : 'dog';
    this.dog.visible = this.state.character === 'dog';
    this.shark.visible = !this.dog.visible;
    this.player.userData.actionCooldown = 0.55;
    this.spawnBurst(this.player.position, this.state.character === 'dog' ? 0xf4f0de : 0x83e5d4, 16, 2.5);
    this.audio.splash();
    this.showToast(this.state.character === 'dog' ? 'Pomeranian deployed' : 'BLÅHAJ deployed');
    this.saveState();
    this.updateHud();
  }

  performAction() {
    if (this.player.userData.actionCooldown > 0) return;
    const isDog = this.state.character === 'dog';
    const origin = this.player.position.clone();
    origin.y += 0.8;
    this.player.userData.actionCooldown = isDog ? 0.9 : 1.15;
    this.spawnBurst(origin, isDog ? 0xf8eee0 : 0x8bd9e4, 22, isDog ? 4.5 : 5.5);
    if (isDog) this.audio.bark(); else this.audio.splash();
    let impacted = false;
    this.kappas.forEach((kappa) => {
      if (flatDistance(this.player.position, kappa.position) < 18) {
        kappa.userData.dizzy = 2.6;
        kappa.rotation.z = 0.32;
        impacted = true;
        this.state.wanted = clamp(this.state.wanted + (isDog ? 1 : 0), 0, 5);
      }
    });
    if (impacted) this.showToast(isDog ? 'Bork shockwave soaked a Kappa' : 'Tail slap sent a Kappa boat sideways');
    if (this.state.missions[2] === false) {
      const marker = this.rallyMarkers[this.state.rallyProgress];
      if (marker && flatDistance(this.player.position, marker.position) < 18) {
        marker.visible = false;
        this.state.rallyProgress += 1;
        this.showToast(`Lantern bork ${this.state.rallyProgress} / 5`);
        if (this.state.rallyProgress >= 5) this.completeMission(2);
      }
    }
    this.updateHud();
  }

  tossCucumber() {
    if (this.player.userData.actionCooldown > 0) return;
    this.player.userData.actionCooldown = 0.45;
    const cucumber = createParticle(0x77a86a, 0.16);
    cucumber.scale.set(1.8, 0.7, 0.7);
    cucumber.position.copy(this.player.position).add(new THREE.Vector3(0, 1.4, 0));
    this.scene.add(cucumber);
    const direction = this.player.userData.lastDirection.clone().normalize();
    this.particles.push({ mesh: cucumber, velocity: direction.multiplyScalar(14).add(new THREE.Vector3(0, 4.5, 0)), life: 1.4, type: 'cucumber' });
    this.audio.chirp();
    this.showToast('Cucumber distraction deployed');
  }

  tryRide() {
    const current = this.player.userData.mounted;
    if (current) {
      current.userData.mounted = false;
      this.player.userData.mounted = null;
      this.showToast('Vehicle parked');
      return;
    }
    const nearest = this.vehicles.reduce((best, vehicle) => {
      const distance = flatDistance(vehicle.position, this.player.position);
      return distance < best.distance ? { vehicle, distance } : best;
    }, { vehicle: null, distance: 999 });
    if (!nearest.vehicle || nearest.distance > 7) {
      this.showToast('Move closer to a ride');
      return;
    }
    if (nearest.vehicle.userData.isBoat && !isWater(this.player.position.x, this.player.position.z)) {
      this.showToast('Boats launch from the harbour ramps');
      return;
    }
    this.player.userData.mounted = nearest.vehicle;
    nearest.vehicle.userData.mounted = true;
    this.audio.horn();
    this.showToast(nearest.vehicle.userData.isBoat ? 'Harbour boat boarded' : 'Ride boarded');
  }

  jump() {
    if (this.player.userData.vertical > 0.05 || this.player.userData.verticalVelocity > 0.1) return;
    const inSea = isWater(this.player.position.x, this.player.position.z);
    this.player.userData.verticalVelocity = this.state.character === 'shark' && inSea ? 13 : 10;
    this.audio.splash();
    if (this.state.character === 'shark' && inSea) this.showToast('Sea breach');
  }

  catchPlayer() {
    this.spawnBurst(this.player.position, 0xb7e4de, 28, 5);
    this.player.position.set(-120, 0, 255);
    this.player.userData.vertical = 0;
    this.player.userData.verticalVelocity = 0;
    this.player.userData.mounted = null;
    this.state.wanted = 0;
    this.audio.splash();
    this.showToast('Splash & detain. Back to Central Pier.');
    this.saveState();
    this.updateHud();
  }

  completeMission(index) {
    if (this.state.missions[index]) return;
    this.state.missions[index] = true;
    this.spawnBurst(this.missionData[index].position, 0xf4c76d, 28, 6);
    this.audio.chirp();
    this.showToast(`${this.missionData[index].title} complete`);
    if (index === 0) this.ferryMarker.visible = false;
    if (index === 1) this.cakeMarker.visible = false;
    if (index === 2) this.rallyMarkers.forEach((marker) => { marker.visible = false; });
    if (index === 3) this.gifts.forEach((gift) => { gift.visible = false; });
    if (this.state.missions.every(Boolean)) this.startFinale();
    this.saveState();
    this.updateHud();
  }

  checkMissionTriggers() {
    const position = this.player.position;
    if (!this.state.missions[0] && flatDistance(position, this.ferryMarker.position) < 18 && (this.state.character === 'shark' || this.player.userData.mounted?.userData.isBoat)) this.completeMission(0);
    if (!this.state.missions[1] && this.state.character === 'dog' && flatDistance(position, this.cakeMarker.position) < 16) this.completeMission(1);
    if (!this.state.missions[3]) {
      const gift = this.gifts[this.state.giftProgress];
      if (gift && flatDistance(position, gift.position) < 8) {
        gift.visible = false;
        this.state.giftProgress += 1;
        this.showToast(`Gift found ${this.state.giftProgress} / 5`);
        if (this.state.giftProgress >= this.gifts.length) this.completeMission(3);
        this.saveState();
      }
    }
  }

  startFinale() {
    if (this.state.finale) return;
    this.state.finale = true;
    this.cake.visible = true;
    this.showToast('Birthday finale unlocked over Victoria Harbour');
    this.audio.birthday();
    for (let index = 0; index < 5; index += 1) window.setTimeout(() => this.launchFirework(), index * 480);
    window.setTimeout(() => this.openLetter(), 3000);
    this.saveState();
  }

  openLetter() {
    document.querySelector('#letter-title').textContent = `For ${GAME_CONFIG.playerName}`;
    document.querySelector('#letter-message').textContent = GAME_CONFIG.birthdayMessage;
    document.querySelector('#letter-notes').textContent = GAME_CONFIG.giftNotes;
    this.toggleModal('letter-modal', true);
  }

  launchFirework() {
    const origin = new THREE.Vector3((Math.random() - 0.5) * 260, 2, (Math.random() - 0.5) * 160);
    const colors = [0xf4c76d, 0x83e5d4, 0xf26761, 0xf4f0de];
    const color = pick(colors);
    for (let index = 0; index < 22; index += 1) {
      const particle = createParticle(color, 0.1);
      particle.position.copy(origin);
      this.scene.add(particle);
      const angle = (index / 22) * TAU;
      const speed = 6 + Math.random() * 5;
      this.fireworks.push({ mesh: particle, velocity: new THREE.Vector3(Math.cos(angle) * speed, 4 + Math.random() * 6, Math.sin(angle) * speed), life: 2.7 });
    }
    this.audio.firework();
  }

  spawnBurst(position, color, count = 16, radius = 3) {
    const origin = position instanceof THREE.Vector3 ? position : new THREE.Vector3(position.x, position.y ?? 0, position.z);
    for (let index = 0; index < count; index += 1) {
      const particle = createParticle(color, 0.06 + Math.random() * 0.09);
      particle.position.copy(origin);
      this.scene.add(particle);
      const angle = Math.random() * TAU;
      const speed = Math.random() * radius + 1;
      this.particles.push({ mesh: particle, velocity: new THREE.Vector3(Math.cos(angle) * speed, Math.random() * 4 + 2, Math.sin(angle) * speed), life: 0.9 + Math.random() * 0.5, type: 'burst' });
    }
  }

  updatePlayer(dt) {
    const input = this.input.getMoveVector();
    const mounted = this.player.userData.mounted;
    const moveAmount = input.magnitude;
    const inSea = isWater(this.player.position.x, this.player.position.z);
    const isDog = this.state.character === 'dog';
    const sprinting = this.input.isDown('sprint') && moveAmount > 0.1;
    let speed = isDog ? 11 : 14;
    if (inSea && isDog) speed = 2.8;
    if (!inSea && !isDog) speed = 5.4;
    if (mounted) speed = mounted.userData.speed * (mounted.userData.isBoat ? 1.2 : 1);
    const wantsBoost = sprinting && (isDog || !inSea);
    if (wantsBoost) speed *= 1.55;
    if (this.state.character === 'dog' && inSea && this.player.userData.promptCooldown <= 0) {
      this.showToast('Deep water is slow. Press C to call BLÅHAJ.');
      this.player.userData.promptCooldown = 5;
    }
    this.player.userData.promptCooldown -= dt;
    if (sprinting && moveAmount > 0.1) this.state.resource = clamp((this.state.resource ?? 100) - dt * 20, 0, 100);
    else this.state.resource = clamp((this.state.resource ?? 100) + dt * 15, 0, 100);

    if (moveAmount > 0.05) {
      const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
      const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
      const direction = forward.multiplyScalar(-input.y).add(right.multiplyScalar(input.x)).normalize();
      this.player.userData.lastDirection.copy(direction);
      const step = speed * input.magnitude * dt;
      if (mounted) {
        mounted.position.addScaledVector(direction, step);
        mounted.rotation.y = damp(mounted.rotation.y, Math.atan2(direction.x, direction.z), 8, dt);
        this.player.position.copy(mounted.position);
        this.player.rotation.y = mounted.rotation.y;
      } else {
        this.player.position.addScaledVector(direction, step);
        this.player.rotation.y = damp(this.player.rotation.y, Math.atan2(direction.x, direction.z), 8, dt);
      }
    }
    this.player.position.x = clamp(this.player.position.x, WORLD.xMin, WORLD.xMax);
    this.player.position.z = clamp(this.player.position.z, WORLD.zMin, WORLD.zMax);
    if (mounted && !isWater(this.player.position.x, this.player.position.z) && mounted.userData.isBoat) {
      mounted.position.z = clamp(mounted.position.z, -180, 180);
      this.player.position.copy(mounted.position);
    }
    if (this.input.consume('jump')) this.jump();
    this.player.userData.verticalVelocity -= 26 * dt;
    this.player.userData.vertical += this.player.userData.verticalVelocity * dt;
    if (this.player.userData.vertical < 0) { this.player.userData.vertical = 0; this.player.userData.verticalVelocity = 0; }
    this.player.position.y = this.player.userData.vertical;
    this.player.userData.actionCooldown = Math.max(0, this.player.userData.actionCooldown - dt);
    if (this.input.consume('action')) this.performAction();
    if (this.input.consume('switch')) this.switchCharacter();
    if (this.input.consume('cucumber')) this.tossCucumber();
    if (this.input.consume('ride')) this.tryRide();
    const activeModel = isDog ? this.dog : this.shark;
    activeModel.position.y = inSea && !isDog ? 0.1 : 0;
    activeModel.rotation.z = damp(activeModel.rotation.z, moveAmount > 0.1 ? Math.sin(this.time * 10) * (isDog ? 0.04 : 0.06) : 0, 7, dt);
    if (isDog) {
      this.dog.userData.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(this.time * 11 + index * Math.PI) * moveAmount * 0.55; });
      this.dog.userData.tail.rotation.z = Math.sin(this.time * 5) * 0.24;
    } else {
      this.shark.userData.tail.rotation.y = Math.sin(this.time * 6) * 0.25;
      this.shark.scale.y = 1 + Math.sin(this.time * 4.5) * 0.025;
    }
  }

  updateWorld(dt) {
    if (this.water?.userData.shader) this.water.userData.shader.uniforms.uTime.value = this.time;
    this.boats?.forEach((boat, index) => {
      if (boat.userData.route === 'ferry') {
        boat.position.x += boat.userData.velocity * (index % 2 ? -1 : 1) * dt * 16;
        if (boat.position.x > 360) boat.position.x = -360;
        if (boat.position.x < -360) boat.position.x = 360;
        boat.position.z = Math.sin(this.time * 0.16 + index) * 140;
        boat.rotation.y = index % 2 ? Math.PI : 0;
      } else {
        boat.position.x += Math.sin(this.time * 0.25) * dt * 4;
        boat.rotation.y = Math.sin(this.time * 0.2) * 0.08;
      }
      boat.position.y = Math.sin(this.time * 1.4 + index) * 0.1;
    });
    this.markers.forEach((marker) => {
      if (!marker.visible) return;
      marker.position.y = marker.userData.baseY + Math.sin(this.time * 2 + marker.userData.phase) * 0.18;
      marker.rotation.y += dt * 0.5;
    });
    this.gifts.forEach((gift) => {
      if (!gift.visible) return;
      gift.position.y = gift.userData.baseY + Math.sin(this.time * 2.4 + gift.userData.phase) * 0.22;
      gift.rotation.y += dt * 0.7;
    });
    if (this.cake.visible) this.cake.rotation.y += dt * 0.25;
  }

  updateKappas(dt) {
    this.kappas.forEach((kappa) => {
      const data = kappa.userData;
      if (data.dizzy > 0) {
        data.dizzy -= dt;
        kappa.rotation.z = Math.sin(this.time * 12) * 0.28;
        if (data.dizzy <= 0) kappa.rotation.z = 0;
        return;
      }
      const distance = flatDistance(kappa.position, this.player.position);
      if (this.state.wanted > 0 && distance < 175) {
        const direction = new THREE.Vector3(this.player.position.x - kappa.position.x, 0, this.player.position.z - kappa.position.z).normalize();
        const speed = data.speed * (1 + this.state.wanted * 0.08);
        kappa.position.addScaledVector(direction, speed * dt);
        kappa.rotation.y = Math.atan2(direction.x, direction.z);
        if (distance < 4.8 && this.player.userData.vertical < 0.8) this.catchPlayer();
      } else {
        kappa.position.x += Math.sin(this.time * 0.55 + kappa.position.z) * dt * 0.8;
        kappa.position.z += Math.cos(this.time * 0.46 + kappa.position.x) * dt * 0.55;
      }
      if (data.role === 'land') kappa.position.z = clamp(kappa.position.z, 218, 325);
      else kappa.position.z = clamp(kappa.position.z, -180, 180);
      data.beacon.material.color.setHex(Math.sin(this.time * 8) > 0 ? (data.role === 'sea' ? 0x4bc9ed : 0xf05f5d) : 0xf4d36c);
    });
  }

  updateParticles(dt) {
    const updateCollection = (collection, gravity) => {
      for (let index = collection.length - 1; index >= 0; index -= 1) {
        const item = collection[index];
        item.life -= dt;
        item.velocity.y -= gravity * dt;
        item.mesh.position.addScaledVector(item.velocity, dt);
        item.mesh.material.opacity = clamp(item.life, 0, 1);
        if (item.life <= 0) {
          this.scene.remove(item.mesh);
          item.mesh.geometry.dispose();
          item.mesh.material.dispose();
          collection.splice(index, 1);
        }
      }
    };
    updateCollection(this.particles, 12);
    updateCollection(this.fireworks, 4.8);
  }

  updateCamera(dt) {
    const look = this.input.consumeLook();
    this.cameraYaw -= look.x;
    this.cameraPitch = clamp(this.cameraPitch - look.y, 0.2, 0.82);
    const target = this.player.position.clone().add(new THREE.Vector3(0, 3.4, 0));
    const horizontal = Math.cos(this.cameraPitch) * this.cameraDistance;
    const desired = new THREE.Vector3(Math.sin(this.cameraYaw) * horizontal, Math.sin(this.cameraPitch) * this.cameraDistance + 2.5, Math.cos(this.cameraYaw) * horizontal).add(target);
    this.camera.position.lerp(desired, 1 - Math.exp(-7 * dt));
    this.camera.lookAt(target);
  }

  updateHud() {
    const isDog = this.state.character === 'dog';
    document.querySelector('#character-avatar').textContent = isDog ? 'POM' : 'BLA';
    document.querySelector('#character-avatar').className = `character-avatar ${isDog ? 'dog-avatar' : 'shark-avatar'}`;
    document.querySelector('#character-name').textContent = isDog ? 'POMERANIAN' : 'BLÅHAJ';
    document.querySelector('#character-state').textContent = isDog ? 'LAND SPECIALIST' : 'SEA SPECIALIST';
    document.querySelector('#wanted-stars').innerHTML = formatStars(this.state.wanted);
    document.querySelector('#resource-label').textContent = isDog ? 'STAMINA' : 'BOOST';
    document.querySelector('#resource-value').textContent = `${Math.round(this.state.resource ?? 100)}`;
    document.querySelector('#resource-bar').style.width = `${this.state.resource ?? 100}%`;
    const count = this.state.missions.filter(Boolean).length;
    document.querySelector('#mission-count').textContent = `${count} / 4`;
    const nextIndex = this.state.missions.findIndex((complete) => !complete);
    const objective = nextIndex < 0 ? 'Free-roam sandbox unlocked' : this.missionData[nextIndex].title;
    document.querySelector('#objective-text').textContent = objective;
  }

  updateMinimap() {
    const context = this.minimapContext;
    const width = this.minimap.width;
    const height = this.minimap.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#07141c';
    context.fillRect(0, 0, width, height);
    const mapX = (x) => ((x - WORLD.xMin) / (WORLD.xMax - WORLD.xMin)) * width;
    const mapY = (z) => ((z - WORLD.zMin) / (WORLD.zMax - WORLD.zMin)) * height;
    context.fillStyle = '#35464c';
    context.fillRect(0, mapY(205), width, mapY(WORLD.zMax) - mapY(205));
    context.fillRect(0, 0, width, mapY(-205));
    context.fillStyle = '#0d566a';
    context.fillRect(0, mapY(-205), width, mapY(205) - mapY(-205));
    context.strokeStyle = 'rgba(131,229,212,0.24)';
    context.strokeRect(1, 1, width - 2, height - 2);
    context.strokeStyle = 'rgba(255,255,255,0.16)';
    [205, -205].forEach((z) => { context.beginPath(); context.moveTo(0, mapY(z)); context.lineTo(width, mapY(z)); context.stroke(); });
    this.markers.forEach((marker) => {
      if (!marker.visible) return;
      const label = marker.userData.label || 'GIFT';
      context.fillStyle = label.startsWith('BORK') ? '#83e5d4' : '#f4c76d';
      context.beginPath();
      context.arc(mapX(marker.position.x), mapY(marker.position.z), 3.2, 0, TAU);
      context.fill();
    });
    this.kappas.forEach((kappa) => {
      context.fillStyle = '#f26761';
      context.fillRect(mapX(kappa.position.x) - 2, mapY(kappa.position.z) - 2, 4, 4);
    });
    this.vehicles.forEach((vehicle) => {
      context.fillStyle = vehicle.userData.isBoat ? '#6bc5d1' : '#e1e6d4';
      context.fillRect(mapX(vehicle.position.x) - 1.5, mapY(vehicle.position.z) - 1.5, 3, 3);
    });
    context.fillStyle = '#f4f7f2';
    context.beginPath();
    context.arc(mapX(this.player.position.x), mapY(this.player.position.z), 4, 0, TAU);
    context.fill();
    context.strokeStyle = '#f4f7f2';
    context.beginPath();
    context.moveTo(mapX(this.player.position.x), mapY(this.player.position.z));
    context.lineTo(mapX(this.player.position.x + this.player.userData.lastDirection.x * 12), mapY(this.player.position.z + this.player.userData.lastDirection.z * 12));
    context.stroke();
  }

  showToast(message) {
    this.toastElement.textContent = message;
    this.toastElement.classList.add('show');
    this.lastToast = this.time;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;
    this.updatePlayer(dt);
    this.updateWorld(dt);
    this.updateKappas(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.checkMissionTriggers();
    if (this.time - this.lastToast > 3.2) this.toastElement.classList.remove('show');
    this.updateHud();
    this.updateMinimap();
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }
}

new HarbourGame();
