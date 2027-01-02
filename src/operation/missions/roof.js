import * as THREE from 'three';
import { district } from '../../districts.js';
import { Ornament, disposeTree, gold, mint, rose, cream } from '../../festival-art.js';

const steel = 0x365163;
const deck = 0x597283;
const dark = 0x142638;
const scanRadius = 1.85;

function platform(scene) {
  const structure = new Ornament();
  const lights = new Ornament();
  structure.box(deck, 0, -.2, 0, 12, .4, 14);
  for (let i = -5; i <= 5; i++) structure.box(steel, i, .006, 0, .022, .01, 14);
  for (const side of [-1, 1]) {
    structure.box(steel, 5.85 * side, .09, 0, .28, .18, 14);
    structure.box(steel, 0, .09, 6.85 * side, 12, .18, .28);
    for (let i = -6; i <= 6; i += 2) structure.box(steel, 5.84 * side, .56, i, .09, 1.12, .09);
    for (let i = -5; i <= 5; i += 2) structure.box(steel, i, .56, 6.84 * side, .09, 1.12, .09);
    for (const y of [.49, 1.08]) {
      structure.box(steel, 5.84 * side, y, 0, .085, .08, 14);
      structure.box(steel, 0, y, 6.84 * side, 12, .08, .085);
    }
    lights.box(mint, side * 5.84, 1.13, 0, .05, .03, 14);
    for (const z of [-6.84, 6.84]) lights.ball(rose, side * 5.84, 1.21, z, .11);
    for (let i = -3; i <= 3; i++) lights.box(gold, 1.5 * side, .025, i, .085, .02, .6);
    structure.box(steel, side * .6, 1.22, 6.8, 1.18, 2.44, .24);
  }
  lights.box(mint, 0, 2.46, 6.63, 2.46, .09, .11);
  // Transmitter and recessed control panel at the far end of the deck.
  structure.box(dark, 0, .53, -6.33, 1.56, 1.06, .64);
  structure.drum(steel, 0, 2.56, -6.58, .045, .15, 3.1);
  structure.box(steel, 0, 1.24, -6.1, 1.45, .81, .17);
  lights.box(mint, 0, 1.24, -6, 1.31, .68, .035);
  for (let i = -2; i <= 2; i++) lights.box(dark, i * .2, 1.24, -5.97, .09, .19 + .13 * (2 - Math.abs(i)), .03);
  lights.ring(gold, 0, .04, -5.35, 1.22, .046);
  lights.ball(rose, 0, 4.14, -6.58, .14);
  structure.mesh(scene);
  lights.mesh(scene, 0, 0, 0, true);
}

function patrol(scene) {
  const drone = new THREE.Group();
  const body = new Ornament();
  const lamps = new Ornament();
  body.ball(dark, 0, 0, 0, .45, .2, .36);
  body.box(steel, 0, 0, 0, 1.65, .09, .16);
  for (const side of [-1, 1]) {
    body.ring(steel, side * .81, .1, 0, .39, .044);
    body.drum(steel, side * .81, .1, 0, .29, .29, .02);
    lamps.ball(side === 1 ? rose : cream, side * .81, .04, 0, .09);
  }
  lamps.ball(rose, 0, -.18, 0, .14);
  body.mesh(drone);
  lamps.mesh(drone, 0, 0, 0, true);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(scanRadius, 3.08, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: rose, transparent: true, opacity: .16, depthWrite: false, toneMapped: false }));
  beam.position.y = -1.65;
  drone.add(beam);
  const warning = new Ornament();
  warning.ring(rose, 0, -3.16, 0, scanRadius, .055);
  warning.mesh(drone, 0, 0, 0, true);
  scene.add(drone);
  return drone;
}

export class Rooftop {
  isRoof = true;
  scene = new THREE.Scene();
  slots = [];
  obstacles = [];
  skyline = new THREE.Group();
  scanning = false;
  time = 0;

  constructor(game, door, landmark) {
    this.door = door;
    const [x, z, height] = district.landmarks[landmark];
    // Translate the harbour's shared static meshes into room coordinates. Only
    // this scene renders upstairs, and the city retains ownership of its assets.
    this.skyline.position.set(-x, -height - .5, -z);
    for (const obj of game.scene.children) {
      if (obj.isMesh && !obj.matrixAutoUpdate && obj.visible && !obj.isInstancedMesh) {
        const shared = new THREE.Mesh(obj.geometry, obj.material);
        shared.matrix.copy(obj.matrix);
        shared.matrixAutoUpdate = false;
        this.skyline.add(shared);
      }
    }
    this.scene.background = game.scene.background;
    this.scene.fog = game.scene.fog;
    const sun = new THREE.DirectionalLight(0xffedcf, 2);
    sun.position.set(4, 8, 5);
    this.scene.add(this.skyline, sun, new THREE.HemisphereLight(0xddeeff, 0xf5bd91, 1.5));
    platform(this.scene);
    this.drone = patrol(this.scene);
  }

  clear(x, z) { return Math.abs(x) <= 5.47 && z >= -5.72 && z <= 6.1; }

  stopCamera = (target, eye) => {
    if (eye.z < 6.5 || Math.abs(eye.x) > 1.4 || eye.y > 2.6) return false;
    eye.lerp(target, (eye.z - 6.5) / (eye.z - target.z));
    return true;
  };

  advance(dt, player) {
    this.time += dt;
    const phase = this.time * Math.PI / 4;
    const x = 4.2 * Math.cos(phase), z = -2.3 + 2.7 * Math.sin(phase);
    this.drone.position.set(x, 3.2, z);
    this.drone.rotation.y = -.2 * Math.sin(phase);
    this.scanning = Math.hypot(player.x - x, player.z - z) < scanRadius;
  }

  update() {} // Buildings updates inventory here. The patrol runs on mission time.

  dispose() {
    this.skyline.removeFromParent();
    disposeTree(this.scene);
  }
}
