import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { InputManager } from './input.js';
import { loadHarbour, passable, stopCamera, isWater, layout } from './harbour.js';
import { batchActor, Effects, contact } from './effects.js';
import { prepareControls, drawMap } from './hud.js';
import './style.css';

const TAU = Math.PI * 2;
const WORLD = { xMin: -440, xMax: 440, zMin: -330, zMax: 330 };
const SPAWN = new THREE.Vector3(-108,0,143);
const THEME_ORDER = ['day', 'sunset', 'night'];
const THEME_LABELS = { day: 'DAY', sunset: 'SUNSET', night: 'NIGHT' };
const THEME_COLORS = {
  day: { sky: 0x448ddb, fog: 0xc0e4f7, water: 0x157789, sun: 0xfff0cd, hemi: 0xe1f4ff, intensity: 2.55 },
  sunset: { sky: 0x596eb6, fog: 0xffbb90, water: 0x17536b, sun: 0xffb35c, hemi: 0xffe5d0, intensity: 3.15 },
  night: { sky: 0x07102d, fog: 0x223356, water: 0x05253c, sun: 0xb8d2ff, hemi: 0x9dbbeb, intensity: 1.05 }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const formatStars = (level) => Array.from({ length: 5 }, (_, index) => `<span class="${index < level ? 'active' : ''}">★</span>`).join('');

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06, ...options });
}

function basicMaterial(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}

function makeSurfaceTexture(base, flecks, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = base;
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 1100; index += 1) {
    context.globalAlpha = 0.08 + Math.random() * 0.16;
    context.fillStyle = flecks[index % flecks.length];
    const size = 1 + Math.random() * 3;
    context.fillRect(Math.random() * 256, Math.random() * 256, size, size);
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function box(width, height, depth, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function sphere(radius, mat, scale = [1, 1, 1], x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, radius>.65 ? 16:10, radius>.65 ? 11:7), mat);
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

function createPomeranian() {
  const group = new THREE.Group();
  group.name = 'Pomeranian';
  const fur = material(0xfffdf7, { roughness: 0.86 });
  const warmFur = material(0xe9dfcd, { roughness: 0.94 });
  const dark = material(0x182228, { roughness: 0.35 });
  const pink = material(0xe99e9e, { roughness: 0.55 });
  const collarMat = material(0xd56557, { roughness: 0.62 });
  group.add(sphere(1.0, fur, [1.2, 0.95, 1.15], 0, 1.45, 0));
  group.add(sphere(0.9, fur, [1.05, 1.08, 1.0], 0, 2.55, -0.22));
  group.add(sphere(0.5, warmFur, [1.35, 0.75, 0.6], 0, 2.1, 0.82));
  group.add(sphere(0.19, dark, [1.1, 0.8, 0.7], 0, 2.18, 1.33));
  [-0.64, 0.64].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.47, 1.02, 5), fur);
    ear.position.set(x, 3.32, -0.18);
    ear.rotation.z=-x*.4;
    ear.rotation.y = Math.PI / 4;
    group.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.215, 0.61, 4), pink);
    inner.position.set(x, 3.32, 0.015);
    inner.rotation.z=-x*.4;
    inner.rotation.y = Math.PI / 4;
    group.add(inner);
  });
  [-0.38, 0.38].forEach((x) => {
    group.add(sphere(0.14, material(0xfffdf7, { roughness: 0.3 }), [1, 1.05, 0.65], x, 2.72, 0.66));
    group.add(sphere(0.095, dark, [1, 0.95, 0.7], x, 2.72, 0.75));
    group.add(sphere(0.028, basicMaterial(0xffffff), [1, 1, 0.7], x - 0.025, 2.755, 0.81));
  });
  [-0.64, -0.34, 0, 0.34, 0.64].forEach((x, index) => {
    const tuft = sphere(0.31, index % 2 ? fur : warmFur, [0.9, 0.86, 0.72], x, 2.28 + (index % 2) * 0.05, 0.86);
    tuft.rotation.z = x * -0.34;
    group.add(tuft);
  });
  [-0.84, -0.42, 0.42, 0.84].forEach((x) => {
    const shoulderFluff = sphere(0.38, fur, [0.92, 0.82, 0.9], x, 1.55, 0.05);
    shoulderFluff.rotation.z = x * 0.22;
    group.add(shoulderFluff);
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 18), collarMat);
  collar.position.set(0, 2.1, 0);
  group.add(collar);
  const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), material(0xf4c76d, { metalness: 0.35, roughness: 0.3, emissive: 0x7b4814, emissiveIntensity: 0.25 }));
  charm.position.set(0, 1.94, 0.67);
  group.add(charm);
  const legs = [];
  [-0.56, 0.56].forEach((x) => [-0.46, 0.46].forEach((z) => {
    const leg = sphere(0.3, fur, [0.72, 1.38, 0.76], x, 0.62, z);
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
  for(let i=0;i<3;i++){
    const r=.408-i*.104;
    group.add(cylinder(r-.024,r+.017,.068,material(0xffd469),0,3.4+i*.21,-.2,14));
  }
  group.add(sphere(.11,material(0xffd378),[1,1,1],.06,4.2,-.2));
  for (let i=0;i<20;i++) {
    const a=i*TAU/20;
    const tuft=sphere(.31,i%3===0 ? warmFur : fur,[.94,1.32,.9],.93*Math.cos(a),1.87+.12*Math.sin(i*1.3),.89*Math.sin(a));
    tuft.rotation.z=.32*Math.cos(a);
    group.add(tuft);
  }
  for(let j=0;j<7;j++) tail.add(sphere(.305,warmFur,[1,.95,.95],Math.cos(j*.43)*.36,.37+.41*Math.sin(j*.43),-.3));
  group.userData = { legs, tail, hat, baseScale: 1 };
  batchActor(tail);
  return batchActor(group,[...legs,hat]);
}

function createBlahaj() {
  const group = new THREE.Group();
  group.name = 'BLÅHAJ';
  const blue = material(0x6d9eb1, { map: makeSurfaceTexture('#6d9eb1', ['#91b7be', '#4e7e90', '#78a8b5'], 2, 2), roughness: 0.92 });
  const belly = material(0xf4f0df, { roughness: 0.98 });
  const mouth = material(0xd66d76, { roughness: 0.8 });
  const dark = material(0x10242d, { roughness: 0.5 });
  group.add(sphere(1.0, blue, [1.38, 0.78, 1.7], 0, 1.05, 0));
  group.add(sphere(0.74, belly, [1.22, 0.48, 1.13], 0, 0.82, 0.78));
  group.add(sphere(.88, blue, [1.31,.77,1.15], 0, 1.12,.96));
  group.add(sphere(.85, belly, [1.21,.54,1.18],0,.84,.99));
  group.add(sphere(.5, mouth, [1.35,.49,.32],0,1.0,1.93));
  group.add(sphere(.45, material(0x863044), [1.24,.38,.32],0,.99,1.98));
  [-.77,.77].forEach((x) => {
    group.add(sphere(.13,dark,[1,1,.84], x,1.31,1.65));
    group.add(sphere(.04, basicMaterial(0xffffff), [1,1,.7],x-.024,1.35,1.752));
  });
  [-.34,-.17,0,.17,.34].forEach((x) => {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(.085,.135,4), belly);
    tooth.position.set(x,1.095,2.114-x*x*.28);
    tooth.rotation.x = Math.PI;
    group.add(tooth);
  });
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.34, 8), blue);
  dorsal.position.set(0, 1.92,-.13);
  dorsal.scale.x=.57;
  dorsal.rotation.x = -.34;
  group.add(dorsal);
  [-1, 1].forEach((side) => {
    const fin = sphere(0.8, blue, [0.95, 0.24, 0.48], side * 1.25, 0.97, 0.06);
    fin.rotation.z = side * -0.32;
    fin.rotation.y = side * 0.2;
    group.add(fin);
  });
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, -1.55);
  const tailStem = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.35, 8), blue);
  tailStem.rotation.x = -Math.PI / 2;
  tailStem.position.z = -0.58;
  tail.add(tailStem);
  [-1, 1].forEach((side) => {
    const fin = sphere(.54,blue,[.35,1.31,.58],0,side*.45,-1.13);
    fin.rotation.x = -side*.63;
    tail.add(fin);
  });
  group.add(tail);
  const seamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.02, 0.9, -0.85), new THREE.Vector3(-1.24, 1.0, -0.35),
    new THREE.Vector3(-1.3, 1.0, 0.4), new THREE.Vector3(-1.05, 0.9, 1.0)
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 16, 0.025, 5, false), material(0xa9c1bc, { roughness: 1 })));
  group.userData = { tail, fins: group.children.filter((child) => child.geometry instanceof THREE.ConeGeometry), baseScale: 1 };
  batchActor(tail);
  return batchActor(group);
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
  const dishWater = cylinder(0.34, 0.34, 0.025, material(0x62c5c0, { transparent: true, opacity: 0.84, roughness: 0.22, metalness: 0.2 }), 0, 3.132, 0, 16);
  group.add(dishWater);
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
  group.userData = { role, shore: position.z >= 0 ? 1 : -1, dizzy: 0, distracted: 0, distractTarget: null, baseY: 0, beacon, dishWater, speed: role === 'sea' ? 5.5 : 4.2 };
  for(const sign of [-1,1]) {
    group.add(sphere(.25,skin,[.76,1.67,.9],sign*.56,1.55,0));
    group.add(sphere(.24,skin,[.94,.56,1.45],sign*.28,.31,-.11));
  }
  if(role==='sea') {
    group.add(box(2.15,.6,4.4,vest,0,.04,0));
    group.add(box(2.2,.12,4.45,hiVis,0,.26,0));
    group.add(box(1.85,.43,1.18,material(0x71bed4),0,.66,-1.11));
  }
  group.scale.setScalar(.72);
  return batchActor(group,[beacon,dishWater]);
}

function hull(length,width,height,color) {
  const shape = new THREE.Shape();
  shape.moveTo(-.5,0);
  shape.bezierCurveTo(-.44,.57,-.21,.5,0,.5);
  shape.bezierCurveTo(.3,.5,.46,.28,.5,0);
  shape.bezierCurveTo(.46,-.28,.3,-.5,0,-.5);
  shape.bezierCurveTo(-.21,-.5,-.44,-.57,-.5,0);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:4});
  geo.rotateX(-Math.PI/2);
  geo.scale(length,height,width);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++) {
    if(pos.getY(i)<.01)pos.setXYZ(i,pos.getX(i)*.79,0,pos.getZ(i)*.78);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,material(color));
}

function createFerry(name, color = 0xfff2db) {
  const group = new THREE.Group();
  group.name = name;
  const white=material(color),green=material(0x146453),glass=material(0x193941);
  group.add(hull(22,5.7,1.45,0x214842));
  for(const y of [1.48,3.06]){
    group.add(box(18.5,.23,4.8,white,0,y));
    group.add(box(15.8,1.36,3.9,glass,0,y+.75));
    group.add(box(16.4,.53,4.3,y===1.48?green:white,0,y+.31));
    for(let i=-7;i<=7;i++)group.add(box(.13,1.33,4.16,white,i,y+.84));
  }
  group.add(box(18.2,.19,4.9,green,0,4.53));
  group.add(box(4.8,.76,3,white,0,4.95));
  group.add(cylinder(.53,.6,2,green,0,5.57,0,12));
  group.add(cylinder(.55,.55,.28,white,0,6.41,0,12));
  for(const side of [-1,1]){
    group.add(cylinder(.06,.06,3.4,white,5*side,6,0,8));
    for(let i=0;i<3;i++)group.add(new THREE.Mesh(new THREE.TorusGeometry(.26,.08,6,12),material(0xd6532d)).translateX(i*5-5).translateY(3.4).translateZ(side*2.22));
  }
  group.userData = { velocity: 0.12, route: 'ferry' };
  return group;
}

function createJunkBoat() {
  const group = new THREE.Group();
  const wood=material(0x642b21), trim=material(0xffba50);
  group.userData.route='junk';
  group.add(hull(22,5.7,1.54,0x5b2d20));
  group.add(box(16,.55,4.6,wood,0,1.72),box(16.2,.15,4.63,trim,0,1.88));
  for(const [x,h,w] of [[-5.7,10,4.35],[1.2,14,6.4],[6.8,9,4.55]]){
    group.add(cylinder(.09,.14,h+1,wood,x,2+h/2));
    for(let i=0;i<8;i++){
      const t=i/8;
      const edge=b=>[-w*(.9+.15*Math.sin(b*3.5)-.28*b),h*(b-.08)+.75];
      const a=edge(t),b=edge(t+.125);
      const shape=new THREE.Shape();
      shape.moveTo(.15,h*t);
      shape.lineTo(...a);
      shape.lineTo(...b);
      shape.lineTo(.15,h*(t+.125));
      const sail=new THREE.Mesh(new THREE.ShapeGeometry(shape),material(i%2?0xd93922:0xc22a1d));
      sail.position.set(x,2.35,0);
      group.add(sail);
      const rib=box(Math.hypot(a[0],a[1]-h*t),.072,.14,wood,x+a[0]/2,2.36+(a[1]+h*t)/2);
      rib.rotation.z=Math.atan2(a[1]-h*t,a[0]);
      group.add(rib);
    }
  }
  return group;
}

function createVehicle(type, position) {
  const group = new THREE.Group();
  group.position.set(position.x, 0, position.z);
  const isBoat = type === 'boat' || type === 'police-boat';
  const bodyMaterial = material(type === 'taxi' ? 0xd65045 : type === 'convertible' ? 0x4d8e9d : type === 'police-boat' ? 0x274a56 : 0x87908f, { roughness: 0.6, metalness: 0.15 });
  const black=material(0x16202a),chrome=material(0xc9d7db),glass=material(0x376071);
  const scooter=type==='scooter';
  if (!isBoat) {
    if(scooter){
      group.add(box(1.43,.28,.55,bodyMaterial,0,.44),box(.4,.7,.5,bodyMaterial,.61,.86),box(.94,.18,.53,black,-.22,.83));
      group.add(box(.18,.095,.87,black,.64,1.26),box(.57,.54,.6,material(0xf99e39),-.79,1.01));
    }else{
      group.add(box(4.24,.62,1.76,bodyMaterial,0,.67));
      group.add(box(2.45,.52,1.54,glass,-.13,1.18));
      group.add(box(2.12,.105,1.59,type==='taxi'?chrome:bodyMaterial,-.19,1.49));
      for (const x of [-1.29,-.08,1.02])group.add(box(.1,.52,1.6,bodyMaterial,x,1.2));
      for (const side of [-1,1]){
        group.add(box(4.21,.08,1.79,chrome,0,.63),box(.11,.17,.45,chrome,2.1,.78,.56*side));
        group.add(box(.09,.22,.45,material(0xdd1c1b),-2.13,.76,.59*side));
        group.add(box(.23,.13,.19,black,.91,1.13,.94*side));
      }
      group.add(box(.08,.24,.76,black,2.13,.74));
      group.add(box(.13,.17,.48,material(0xffca53),-2.1,.71));
    }
    for(const x of [-1,1]) for(const side of scooter?[0]:[-1,1]) {
      for(const hub of [false,true]) {
        const r=hub?.18:.31;
        const wheel=cylinder(r,r,hub?.254:.25,hub?chrome:black,x*(scooter?.72:1.35),.33,side*.82,14);
        wheel.rotation.x=Math.PI/2;
        group.add(wheel);
      }
    }
  } else {
    const body=hull(5.9,2.3,1.16,type==='boat'?0xf1eae1:0x225575);
    body.position.y=-.78;
    group.add(body,box(4.2,.19,2.06,bodyMaterial,-.24,.38),box(1.8,.72,1.53,glass,-.22,.79));
    group.add(box(2.14,.13,1.73,chrome,-.22,1.18));
    group.add(box(0.18, 1.8, 0.18, material(0x1d3840), 0, 1.8, 0));
    group.add(box(1.6, 0.1, 0.1, basicMaterial(type === 'police-boat' ? 0xf26a63 : 0xf4d36c), 0, 2.55, 0));
  }
  if (type === 'taxi') group.add(box(0.29, 0.18, 0.63, basicMaterial(0xffefbd), 0, 1.64, 0));
  group.userData = { type, speed: isBoat ? 15 : scooter?12:17, mounted: false, isBoat };
  return batchActor(group);
}

function createMarker(position, label, color = 0xf4c76d, size = 1.15) {
  const group = new THREE.Group();
  group.position.set(position.x, position.y ?? 0, position.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(size, 0.07, 8, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  group.add(ring);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(size * 0.55, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 }));
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.14;
  group.add(innerRing);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
  beam.position.y = 1.05;
  group.add(beam);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.28, 0), material(color, { emissive: color, emissiveIntensity: 0.48, metalness: 0.16, roughness: 0.34 }));
  core.position.y = 1.8;
  group.add(core);
  const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabelTexture(label, '#f4f7f2', 'rgba(8,19,25,0.72)'), transparent: true, depthWrite: false }));
  labelSprite.scale.set(7.4, 1.4, 1);
  labelSprite.position.y = 2.8;
  group.add(labelSprite);
  group.userData = { label, baseY: group.position.y, phase: Math.random() * TAU, active: true, ring, innerRing, core };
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
    this.direction = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.patrolDirection = new THREE.Vector3();
    this.frame = this.animate.bind(this);
    this.pixelCap=1.25;
    this.frames=0;
    this.frameTime=0;
    this.hudTime=0;
    this.wakeAt=0;
    this.player = null;
    this.dog = null;
    this.shark = null;
    this.kappas = [];
    this.vehicles = [];
    this.markers = [];
    this.gifts = [];
    this.cake = null;
    this.cameraYaw = -.37;
    this.cameraPitch = .102;
    this.cameraDistance = 6.9;
    this.cameraDrag = null;
    this.paused = false;
    this.theme = GAME_CONFIG.startTimeOfDay in THEME_COLORS ? GAME_CONFIG.startTimeOfDay : 'sunset';
    this.time = 0;
    this.lastToast = 0;
    this.audioEnabled = true;
    this.graphicsHigh = false;
    this.state = this.loadState();
    this.theme = this.state.theme;
    this.missionData = this.createMissionData();
    this.controls=prepareControls();
    this.boot().catch(error=>{
      console.error(error);
      this.loadingStatus.textContent='Could not load the harbour. Tap to retry.';
      this.loading.onclick=()=>location.reload();
    });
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
      { key: 'ferry', title: 'Star Ferry Heist', description: 'Reach Tsim Sha Tsui by water or boat.', position: { x: 140, z: -97 } },
      { key: 'cake', title: 'Central Cake Rescue', description: 'Grab the glowing cake topper at Central.', position: { x: -72, z: 142 } },
      { key: 'rally', title: 'Avenue of Stars Bork Rally', description: 'Bork at five harbour lanterns.', position: { x: 0, z: -144 } },
      { key: 'gifts', title: 'Harbour Gift Hunt', description: 'Collect the wrapped birthday gifts.', position: { x: 0, z: 0 } }
    ];
  }

  setLoadProgress(value, status) {
    this.loadingBar.style.width = `${value}%`;
    this.loadingStatus.textContent = status;
  }

  async boot() {
    this.setLoadProgress(12, 'Building the harbour grid');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.input.touchDevice, powerPreference: 'high-performance' });
    } catch (error) {
      this.loadingStatus.textContent = 'WebGL could not start in this browser';
      console.error(error);
      return;
    }
    this.onResize();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.FogExp2(0x86b9c4, 0.0015);
    this.setLoadProgress(28, 'Placing the two shores');
    this.world = await loadHarbour(this.scene);
    this.effects=new Effects(this.scene);
    this.contact=contact(this.scene);
    this.hemi = new THREE.HemisphereLight(0xbde6ee, 0x938899, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2c7, 1.6);
    this.sun.position.set(-120, 180, 80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,far:260});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias=-.00018;
    this.sun.shadow.normalBias=.05;
    this.scene.add(this.sun,this.sun.target);

    this.setLoadProgress(46, 'Waking up the birthday crew');
    this.dog = createPomeranian();
    this.shark = createBlahaj();
    this.player = new THREE.Group();
    this.player.add(this.dog, this.shark);
    this.player.position.copy(SPAWN);
    this.player.scale.setScalar(.49);
    this.player.rotation.y = Math.PI;
    this.player.userData = { vertical: 0, verticalVelocity: 0, jumpCount: 0, actionCooldown: 0, promptCooldown: 0, mounted: null, morphModel: null, lastDirection: new THREE.Vector3(0, 0, -1) };
    this.scene.add(this.player);
    this.shark.visible = this.state.character === 'shark';
    this.dog.visible = !this.shark.visible;

    this.setLoadProgress(59, 'Charting Kappa patrol routes');
    const kappaPositions = [
      { x: -58, z: 144, role: 'land' }, { x: 220, z: 143, role: 'land' }, { x: -151, z: -145, role: 'land' },
      { x: -150, z: 34, role: 'sea' }, { x: 180, z: -42, role: 'sea' }
    ];
    kappaPositions.forEach(({ x, z, role }) => {
      const kappa = createKappa({ x, z }, role);
      this.kappas.push(kappa);
      this.scene.add(kappa);
    });
    this.vehicles.push(createVehicle('taxi', { x: -103, z: 174 }));
    this.vehicles.push(createVehicle('convertible', { x: -48, z: -174 }));
    this.vehicles.push(createVehicle('scooter', { x: 248, z: 174 }));
    this.vehicles.push(createVehicle('taxi', { x: 146, z: -174 }));
    this.vehicles.push(createVehicle('boat', { x: -104, z: 118 }));
    this.vehicles.push(createVehicle('police-boat', { x: 210, z: -78 }));
    this.vehicles.forEach((vehicle) => this.scene.add(vehicle));

    this.setLoadProgress(72, 'Lighting mission markers');
    this.createMarkers();
    this.cake = batchActor(createCake());
    this.cake.visible = this.state.finale;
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
    this.boats = [ferry, ferry2, junk].map(boat=>batchActor(boat));

    this.setLoadProgress(84, 'Compiling local shaders');
    this.applyTheme(this.theme);
    this.bindUI();
    this.bindCamera();
    this.updateCamera(1);
    this.updateWorld(0);
    this.world.update(this.player.position,this.camera,0,this.graphicsHigh);
    this.updateSun();
    this.renderer.compile(this.scene, this.camera);
    this.renderer.render(this.scene,this.camera);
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
      createMarker(this.missionData[0].position, 'Tsim Sha Tsui'),
      createMarker(this.missionData[1].position, 'Central'),
      ...[-170, -85, 0, 85, 170].map((x, index) => createMarker({ x, z: -144 }, `BORK ${index + 1}`, 0x83e5d4, 0.85)),
      createGift({ x: -270, z: 145 }, 0), createGift({ x: -10, z: -172 }, 1), createGift({ x: 280, z: 145 }, 2), createGift({ x: 20, z: 36 }, 3)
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
    this.markers.push(this.giftBuoy);
    this.gifts.forEach(gift=>batchActor(gift));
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
      document.querySelector('#graphics-value').textContent = this.graphicsHigh ? 'HIGH DETAIL' : 'BALANCED';
      this.pixelCap=1.25;
      this.onResize();
      this.showToast(this.graphicsHigh ? 'High detail enabled' : 'Balanced mode enabled');
    });
    document.querySelector('#audio-button').addEventListener('click', () => {
      this.audioEnabled = !this.audioEnabled;
      this.audio.muted = !this.audioEnabled;
      document.querySelector('#audio-value').textContent = this.audioEnabled ? 'ON' : 'MUTED';
      if (this.audioEnabled) this.audio.chirp();
    });
    document.querySelector('#unstuck-button').addEventListener('click', () => {
      this.resetPlayerAtPier();
      this.showToast('Back at Central Pier');
      this.saveState();
      this.toggleModal('pause-menu', false);
    });
    window.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() === 'escape') this.toggleModal('pause-menu');
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.input.reset();this.saveState();}
      else {this.clock.getDelta(); this.onResize();}
    });
    this.canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
    this.canvas.addEventListener('webglcontextrestored',()=>location.reload());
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
      this.cameraPitch = clamp(this.cameraPitch - (event.clientY - this.cameraDrag.y) * 0.004, -.035, .88);
      this.cameraDrag.x = event.clientX;
      this.cameraDrag.y = event.clientY;
    });
    const release = () => { this.cameraDrag = null; };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('wheel', (event) => { this.cameraDistance = clamp(this.cameraDistance + event.deltaY * 0.01, 4, 14); }, { passive: true });
  }

  toggleModal(id, force) {
    const element = document.querySelector(`#${id}`);
    if (!element) return;
    const visible = force ?? element.classList.contains('hidden');
    element.classList.toggle('hidden', !visible);
    element.setAttribute('aria-hidden', String(!visible));
    this.paused=Boolean(document.querySelector('.modal-shell:not(.hidden)'));
    this.input.reset();
  }

  resetPlayerAtPier() {
    const mounted = this.player.userData.mounted;
    if (mounted) mounted.userData.mounted = false;
    this.player.userData.mounted = null;
    this.player.userData.vertical = 0;
    this.player.userData.verticalVelocity = 0;
    this.player.userData.jumpCount = 0;
    this.player.userData.actionCooldown = 0;
    this.player.userData.morphModel = null;
    this.player.userData.lastDirection.set(0, 0, -1);
    this.player.position.copy(SPAWN);
    this.cameraYaw=-.37;
    this.cameraPitch=.102;
    this.velocity.setScalar(0);
    this.player.visible=true;
    this.updateCamera(1);
    this.player.rotation.y = Math.PI;
    this.dog.scale.setScalar(1);
    this.shark.scale.set(1, 1, 1);
    this.state.wanted = 0;
    this.state.resource = 100;
  }

  onResize() {
    if (!this.renderer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    const cap=this.input.touchDevice ? (this.graphicsHigh?1.5:this.pixelCap) : (this.graphicsHigh?2:1.5);
    this.renderer.setDrawingBufferSize(innerWidth,innerHeight,Math.min(devicePixelRatio,cap));
    this.renderer.shadowMap.needsUpdate=true;
  }

  applyTheme(theme) {
    this.theme = theme;
    const palette = THEME_COLORS[theme];
    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog.color.setHex(palette.fog);
    this.scene.fog.density = theme === 'night' ? .0018 : theme === 'sunset' ? .00205 : .00185;
    this.sun.color.setHex(palette.sun);
    this.sun.intensity = palette.intensity;
    this.hemi.color.setHex(palette.hemi);
    this.hemi.intensity = theme === 'night' ? 1.25 : 2.12;
    this.world.setTheme(theme,palette);
    this.renderer.shadowMap.needsUpdate=true;
    this.controls.theme(theme);
    this.saveState();
  }

  cycleTheme() {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(this.theme) + 1) % THEME_ORDER.length];
    this.applyTheme(next);
    this.showToast(`${THEME_LABELS[next]} harbour lighting`);
  }

  switchCharacter() {
    if (this.player.userData.actionCooldown > 0 || this.paused) return;
    if (this.player.userData.mounted) this.tryRide();
    this.state.character = this.state.character === 'dog' ? 'shark' : 'dog';
    this.dog.visible = this.state.character === 'dog';
    this.shark.visible = !this.dog.visible;
    const active = this.dog.visible ? this.dog : this.shark;
    active.scale.setScalar(0.12);
    this.player.userData.morphModel = active;
    this.player.userData.actionCooldown = 0.55;
    this.effects.emit(this.player.position, this.state.character === 'dog' ? 0xf4f0de : 0x83e5d4, 16, 2.5);
    this.audio.splash();
    this.showToast(this.state.character === 'dog' ? 'Pomeranian deployed' : 'BLÅHAJ deployed');
    this.saveState();
    this.updateHud();
  }

  performAction() {
    if (this.player.userData.actionCooldown > 0) return;
    if (this.player.userData.mounted) { this.audio.horn(); return; }
    const isDog = this.state.character === 'dog';
    const origin = this.player.position.clone();
    origin.y += 0.8;
    this.player.userData.actionCooldown = isDog ? 0.9 : 1.15;
    this.effects.emit(origin, isDog ? 0xf8eee0 : 0x8bd9e4, 22, isDog ? 4.5 : 5.5);
    this.effects.shock(this.player.position, isDog ? 0xf4c76d : 0x83e5d4, isDog ? 15 : 18);
    if (isDog) this.audio.bark(); else this.audio.splash();
    let impacted = false;
    this.kappas.forEach((kappa) => {
      if (flatDistance(this.player.position, kappa.position) < 18) {
        kappa.userData.dizzy = 2.6;
        kappa.userData.dishWater.visible = false;
        kappa.userData.distracted = 0;
        kappa.rotation.z = 0.32;
        impacted = true;
        this.state.wanted = clamp(this.state.wanted + (isDog ? 1 : 0), 0, 5);
      }
    });
    if (impacted) this.showToast(isDog ? 'Bork shockwave soaked a Kappa' : 'Tail slap sent a Kappa boat sideways');
    if (isDog && !this.state.missions[2]) {
      const marker = this.rallyMarkers[this.state.rallyProgress];
      if (marker && flatDistance(this.player.position, marker.position) < 18) {
        marker.visible = false;
        this.state.rallyProgress += 1;
        this.saveState();
        this.showToast(`Lantern bork ${this.state.rallyProgress} / 5`);
        if (this.state.rallyProgress >= 5) this.completeMission(2);
      }
    }
    this.updateHud();
  }

  tossCucumber() {
    if (this.player.userData.actionCooldown > 0) return;
    this.player.userData.actionCooldown = 0.45;
    this.effects.emit(this.player.position,0x77a86a,1,1,'cucumber',this.player.userData.lastDirection);
    this.audio.chirp();
    this.showToast('Cucumber distraction deployed');
  }

  tryRide() {
    const current = this.player.userData.mounted;
    if (current) {
      current.userData.mounted = false;
      this.player.userData.mounted = null;
      this.player.visible=true;
      this.velocity.setScalar(0);
      for (const side of [-1,1]) {
        const x=current.position.x+side*2.3*Math.sin(current.rotation.y);
        const z=current.position.z+side*2.3*Math.cos(current.rotation.y);
        if (passable(x,z)) {this.player.position.set(x,0,z);break;}
      }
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
    this.player.userData.mounted = nearest.vehicle;
    nearest.vehicle.userData.mounted = true;
    this.velocity.setScalar(0);
    this.player.position.copy(nearest.vehicle.position);
    this.player.userData.vertical=this.player.userData.verticalVelocity=0;
    this.player.visible=false;
    this.audio.horn();
    this.showToast(nearest.vehicle.userData.isBoat ? 'Harbour boat boarded' : 'Ride boarded');
  }

  jump() {
    const inSea = isWater(this.player.position.x, this.player.position.z);
    const jumpLimit = this.state.character === 'dog' && !inSea ? 2 : 1;
    if (this.player.userData.jumpCount >= jumpLimit) return;
    this.player.userData.jumpCount += 1;
    this.player.userData.verticalVelocity = this.state.character === 'shark' && inSea ? 13 : 10;
    this.audio.splash();
    if (this.state.character === 'shark' && inSea) this.showToast('Sea breach');
  }

  catchPlayer() {
    this.effects.emit(this.player.position, 0xb7e4de, 28, 5);
    this.resetPlayerAtPier();
    this.audio.splash();
    this.showToast('Splash & detain. Back to Central Pier.');
    this.saveState();
    this.updateHud();
  }

  completeMission(index) {
    if (this.state.missions[index]) return;
    this.state.missions[index] = true;
    this.effects.emit(this.player.position, 0xf4c76d, 28, 6);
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
    if (!this.state.missions[0] && flatDistance(position, this.ferryMarker.position) < 18 && (this.state.character === 'shark' || this.player.userData.mounted?.userData.isBoat) && isWater(position.x,position.z)) this.completeMission(0);
    if (!this.state.missions[1] && !this.player.userData.mounted && this.state.character === 'dog' && flatDistance(position, this.cakeMarker.position) < 5) this.completeMission(1);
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
    const p=this.player.position;
    const angle=this.cameraYaw+(Math.random()-.5)*1.15;
    const origin = new THREE.Vector3(p.x-43*Math.sin(angle),9+Math.random()*5,p.z-43*Math.cos(angle));
    this.effects.emit(origin,pick([0xffbe4e,0x83e5d4,0xfd6459,0xf4f0de]),42,10,'firework');
    this.audio.firework();
  }

  updatePlayer(dt) {
    const input = this.input.getMoveVector();
    const mounted = this.player.userData.mounted;
    const moveAmount = input.magnitude;
    let inSea = isWater(this.player.position.x, this.player.position.z);
    const isDog = this.state.character === 'dog';
    const currentResource = this.state.resource ?? 100;
    if(currentResource<=.01) this.recovering=true;
    if(currentResource>=28) this.recovering=false;
    const sprinting = this.input.isDown('sprint') && moveAmount > 0.1 && !this.recovering;
    let speed = isDog ? 8.5 : 12;
    if (inSea && isDog) speed = 2.8;
    if (!inSea && !isDog) speed = 5.4;
    if (mounted) speed = mounted.userData.speed * (mounted.userData.isBoat ? 1.2 : 1);
    const wantsBoost = sprinting;
    if (wantsBoost) speed *= 1.55;
    if (!mounted && isDog && inSea && this.player.userData.promptCooldown <= 0) {
      this.showToast('Deep water · Swap to BLÅHAJ');
      this.player.userData.promptCooldown = 5;
    }
    this.player.userData.promptCooldown -= dt;
    if (sprinting && moveAmount > 0.1) this.state.resource = clamp((this.state.resource ?? 100) - dt * 20, 0, 100);
    else this.state.resource = clamp((this.state.resource ?? 100) + dt * 15, 0, 100);

    const c=Math.cos(this.cameraYaw),s=Math.sin(this.cameraYaw);
    const dir=this.direction.set(input.x*c+input.y*s,0,input.y*c-input.x*s);
    const p=this.player.position, data=this.player.userData;
    if (moveAmount>.05) {
      data.lastDirection.copy(dir).normalize();
      const rot=(mounted||this.player).rotation;
      const delta=Math.atan2(dir.x,dir.z)-(mounted?Math.PI/2:0)-rot.y;
      rot.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-(mounted?6:14)*dt));
    }
    this.velocity.lerp(dir.multiplyScalar(speed),1-Math.exp(-(mounted?5.7:15)*dt));
    const mode=mounted ? (mounted.userData.isBoat?'boat':'car'):'foot';
    const dx=this.velocity.x*dt,dz=this.velocity.z*dt;
    const slices=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.4));
    for(let i=0;i<slices;i++) {
      const x=clamp(p.x+dx/slices,WORLD.xMin,WORLD.xMax), z=clamp(p.z+dz/slices,WORLD.zMin,WORLD.zMax);
      if(passable(x,p.z,data.vertical,mode)) p.x=x;
      if(passable(p.x,z,data.vertical,mode)) p.z=z;
    }
    if (mounted) mounted.position.set(p.x,0,p.z);
    inSea = isWater(p.x,p.z);
    if(this.input.consume('jump') && !mounted) this.jump();
    if(inSea && moveAmount>.3 && this.time>this.wakeAt) {
      this.effects.emit(p,0xbceff5,5,2,'wake');
      this.wakeAt=this.time+.065;
    }
    this.player.userData.verticalVelocity -= 26 * dt;
    this.player.userData.vertical += this.player.userData.verticalVelocity * dt;
    if (this.player.userData.vertical < 0) {
      this.player.userData.vertical = 0;
      this.player.userData.verticalVelocity = 0;
      this.player.userData.jumpCount = 0;
    }
    this.player.position.y = data.vertical+(inSea && !mounted ? (isDog?-.98:-.72)+Math.sin(this.time*3)*.04 : -.058);
    this.contact.position.set(p.x,.064,p.z);
    this.contact.visible=!inSea;
    this.contact.material.opacity=Math.max(.08,1-data.vertical*.34);
    this.contact.scale.setScalar(mounted ? 1.68 : .87);
    this.player.userData.actionCooldown = Math.max(0, this.player.userData.actionCooldown - dt);
    if (this.input.consume('action')) this.performAction();
    if (this.input.consume('switch')) this.switchCharacter();
    if (this.input.consume('cucumber')) this.tossCucumber();
    if (this.input.consume('ride')) this.tryRide();
    const activeModel = isDog ? this.dog : this.shark;
    let modelScale = 1;
    if (this.player.userData.morphModel === activeModel) {
      modelScale = damp(activeModel.scale.x, 1, 8, dt);
      if (modelScale > 0.985) {
        modelScale = 1;
        this.player.userData.morphModel = null;
      }
    }
    activeModel.position.y = !inSea && !isDog ? -.31+Math.abs(Math.sin(this.time*7))*.38*moveAmount : 0;
    activeModel.rotation.z = damp(activeModel.rotation.z, moveAmount > 0.1 ? Math.sin(this.time * 10) * (isDog ? 0.04 : 0.06) : 0, 7, dt);
    if (isDog) {
      this.dog.scale.setScalar(modelScale);
      this.dog.userData.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(this.time * 11 + index * Math.PI) * moveAmount * 0.55; });
      this.dog.userData.tail.rotation.z = Math.sin(this.time * 5) * 0.24;
    } else {
      this.shark.userData.tail.rotation.y = Math.sin(this.time * 6) * 0.25;
      this.shark.scale.set(modelScale, modelScale * (1 + Math.sin(this.time * 4.5) * 0.025), modelScale);
    }
  }

  updateWorld(dt) {
    this.boats?.forEach((boat, index) => {
      if (boat.userData.route === 'ferry') {
        const phase=this.time*.047+index*3.8;
        boat.position.x=(index ? 134 : -68)+Math.cos(phase)*48;
        boat.position.z=Math.sin(phase)*79;
        boat.rotation.y=Math.atan2(-79*Math.cos(phase),-48*Math.sin(phase));
      } else {
        boat.position.x=-67+Math.sin(this.time*.037)*158;
        boat.position.z=54+Math.cos(this.time*.037)*24;
        boat.rotation.y=Math.atan2(24*Math.sin(this.time*.037),158*Math.cos(this.time*.037));
      }
      boat.position.y = -.92+Math.sin(this.time * 1.4 + index) * 0.083;
    });
    this.markers.forEach((marker) => {
      if (!marker.visible) return;
      const close=flatDistance(this.player.position,marker.position)<82;
      for(const child of marker.children) child.visible=close;
      if(!close) return;
      marker.position.y = marker.userData.baseY + Math.sin(this.time * 2 + marker.userData.phase) * 0.075;
      marker.rotation.y += dt * .7;
    });
    if (this.cake.visible) this.cake.rotation.y += dt * 0.25;
  }

  updateKappas(dt) {
    this.kappas.forEach((kappa) => {
      const data = kappa.userData;
      const distance = flatDistance(kappa.position,this.player.position);
      kappa.visible=distance<148;
      if(distance>180 && !data.dizzy && !data.distracted) return;
      if (data.dizzy > 0) {
        data.dizzy -= dt;
        kappa.rotation.z = Math.sin(this.time * 12) * 0.28;
        if (data.dizzy <= 0) {
          kappa.rotation.z = 0;
          data.dishWater.visible = true;
          data.distractTarget = null;
        }
        return;
      }
      const direction=this.patrolDirection;
      if (data.distracted > 0 && data.distractTarget) {
        data.distracted -= dt;
        direction.set(data.distractTarget.x-kappa.position.x,0,data.distractTarget.z-kappa.position.z);
        if(direction.lengthSq()<4) direction.setScalar(0);
        else direction.normalize().multiplyScalar(data.speed*.85);
        if (data.distracted <= 0) data.distractTarget = null;
      } else if (this.state.wanted > 0 && distance < 175) {
        direction.subVectors(this.player.position,kappa.position).setY(0).normalize().multiplyScalar(data.speed*(1+this.state.wanted*.08));
        if (distance < 2.75 && this.player.userData.vertical < 0.8) this.catchPlayer();
      } else {
        direction.set(Math.sin(this.time * .55+kappa.position.z)*.8,0,Math.cos(this.time*.46+kappa.position.x)*.55);
      }
      const mode=data.role==='land'?'car':'boat', p=kappa.position;
      if(passable(p.x+direction.x*dt,p.z,0,mode)) p.x+=direction.x*dt;
      if(passable(p.x,p.z+direction.z*dt,0,mode)) p.z+=direction.z*dt;
      kappa.rotation.y=Math.atan2(-direction.x,-direction.z);
      if(data.role==='sea') p.y=-.26+Math.sin(this.time*2)*.05;
      data.beacon.material.color.setHex(Math.sin(this.time * 8) > 0 ? (data.role === 'sea' ? 0x4bc9ed : 0xf05f5d) : 0xf4d36c);
    });
  }

  updateCamera(dt) {
    const look = this.input.consumeLook();
    this.cameraYaw -= look.x;
    this.cameraPitch = clamp(this.cameraPitch - look.y,-.035,.88);
    const riding=this.player.userData.mounted;
    const target=this.lookTarget.copy(this.player.position);
    target.y=Math.max(1.15,target.y+1.78)+(riding?.userData.isBoat ? .75 : 0);
    const distance=this.cameraDistance+(riding?3.1:0);
    const horizontal = Math.cos(this.cameraPitch) * distance;
    const desired = this.desired.set(Math.sin(this.cameraYaw)*horizontal,Math.sin(this.cameraPitch)*distance+.3,Math.cos(this.cameraYaw)*horizontal).add(target);
    const clipped=stopCamera(target,desired);
    this.camera.position.lerp(desired,clipped?1:1-Math.exp(-13*dt));
    stopCamera(target,this.camera.position);
    this.camera.lookAt(target);
  }

  updateHud() {
    const isDog = this.state.character === 'dog';
    this.controls.status(isDog,this.player.userData.mounted?.userData,this.state.resource??100);
    if(this.lastWanted!==this.state.wanted){
      this.lastWanted=this.state.wanted;
      document.querySelector('#wanted-stars').innerHTML = formatStars(this.state.wanted);
    }
    const count = this.state.missions.filter(Boolean).length;
    const nextIndex = this.state.missions.findIndex((complete) => !complete);
    const objective = nextIndex < 0 ? 'Free-roam sandbox unlocked' : this.missionData[nextIndex].title;
    if(this.lastCount!==count){
      this.lastCount=count;
      document.querySelector('#mission-count').textContent = `${count} / 4`;
      document.querySelector('#objective-text').textContent = objective;
    }
    const targets = [
      this.ferryMarker,
      this.cakeMarker,
      this.rallyMarkers?.[this.state.rallyProgress],
      this.gifts?.[this.state.giftProgress]
    ];
    const target = nextIndex < 0 ? null : targets[nextIndex];
    const distanceElement = document.querySelector('#objective-distance');
    const arrowElement = document.querySelector('#objective-arrow');
    if (target?.visible) {
      const dx = target.position.x - this.player.position.x;
      const dz = target.position.z - this.player.position.z;
      const label=`${Math.round(Math.hypot(dx, dz))} m`;
      if(distanceElement.textContent!==label) distanceElement.textContent = label;
      arrowElement.style.transform = `rotate(${Math.atan2(dx, -dz)+this.cameraYaw}rad)`;
    } else {
      distanceElement.textContent = 'Explore the harbour freely';
      arrowElement.textContent = '✦';
      arrowElement.style.transform = 'none';
    }
  }

  updateSun() {
    const p=this.player.position;
    this.sun.target.position.set(Math.round(p.x*4)/4,0,Math.round(p.z*4)/4);
    this.sun.position.copy(this.sun.target.position);
    this.sun.position.x+=47;
    this.sun.position.y=this.theme==='sunset'?58:110;
    this.sun.position.z-=74;
    this.renderer.shadowMap.needsUpdate=true;
    this.nextShadow=this.time+(this.graphicsHigh ? 0 : .08);
  }

  showToast(message) {
    this.toastElement.textContent = message;
    this.toastElement.classList.add('show');
    this.lastToast = this.time;
  }

  animate() {
    requestAnimationFrame(this.frame);
    const raw=this.clock.getDelta();
    const dt = Math.min(raw, .067);
    if (this.paused || document.hidden) {
      this.input.endFrame();
      return;
    }
    if (this.input.touchDevice && !this.graphicsHigh && raw<.24 && this.time>1) {
      this.frames++;
      this.frameTime+=raw;
      if (this.frameTime>=2) {
        const fps=this.frames/this.frameTime;
        const next=clamp(this.pixelCap+(fps<47?-.125:fps>58?.125:0),.875,1.375);
        if(next!==this.pixelCap){this.pixelCap=next;this.onResize();}
        this.frames=0;
        this.frameTime=0;
      }
    }
    this.time += dt;
    this.updatePlayer(dt);
    this.updateWorld(dt);
    this.updateKappas(dt);
    this.effects.update(dt,this);
    this.updateCamera(dt);
    this.world.update(this.player.position,this.camera,this.time,this.graphicsHigh);
    if(this.time>=this.nextShadow) this.updateSun();
    this.checkMissionTriggers();
    if (this.time - this.lastToast > 3.2) this.toastElement.classList.remove('show');
    if (this.time>=this.hudTime) {
      this.hudTime=this.time+.083;
      this.updateHud();
      drawMap(this,layout);
    }
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }
}

const game = new HarbourGame();
if (import.meta.env.DEV) window.harbour=game;
