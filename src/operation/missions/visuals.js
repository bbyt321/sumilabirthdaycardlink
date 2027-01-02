import * as THREE from 'three';
import { Ornament, canvasMap } from '../../festival-art.js';

const gold = 0xffca55;
const cream = 0xfff1c6;
const ink = 0x182737;
const cyan = 0x59f1e6;
const rose = 0xff639e;

function numberSign(number, size, y) {
  if (typeof document === 'undefined') return null;
  const map = canvasMap(96, 96, (ctx, width, height) => {
    ctx.beginPath();
    ctx.moveTo(48, 3);
    ctx.lineTo(93, 48);
    ctx.lineTo(48, 93);
    ctx.lineTo(3, 48);
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.fillStyle = '#172736';
    ctx.strokeStyle = '#ffca55';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff1c6';
    ctx.font = 'bold 50px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, width / 2, height / 2 + 2);
  });
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, toneMapped: false, depthWrite: false }));
  sign.scale.set(size, size, 1);
  sign.position.y = y;
  return sign;
}

export function beacon(number, radius = 1.25, height = 3.4) {
  const group = new THREE.Group();
  const metal = new Ornament();
  metal.drum(ink, 0, .09, 0, radius * .84, radius * .93, .16, 8);
  metal.drum(0x6c5a41, 0, .18, 0, radius * .52, radius * .57, .07, 8);
  metal.mesh(group);

  const lights = new Ornament();
  lights.ring(gold, 0, .17, 0, radius, .072);
  lights.ring(cream, 0, .226, 0, radius * .49, .027);
  lights.drum(gold, 0, height * .44, 0, .022, .042, height * .82, 6);
  lights.mesh(group, 0, 0, 0, true);

  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(radius * .26),
    new THREE.MeshBasicMaterial({ color: gold, toneMapped: false }));
  diamond.position.y = height * .73;
  group.add(diamond);
  const sign = numberSign(number, Math.max(.68, radius * 1.25), height + .25);
  if (sign) group.add(sign);
  return group;
}

export function buoy(number) {
  const group = new THREE.Group();
  const body = new Ornament();
  body.drum(0xed7b37, 0, -.04, 0, 1.08, .76, .58, 12);
  body.drum(cream, 0, .28, 0, .91, 1.08, .19, 12);
  body.drum(0xed7b37, 0, .65, 0, .38, .95, .67, 12);
  body.drum(ink, 0, 1.19, 0, .1, .29, .65, 8);
  body.mesh(group);
  const lights = new Ornament();
  lights.ring(gold, 0, .37, 0, .92, .065);
  lights.ball(cyan, 0, 1.56, 0, .23);
  lights.mesh(group, 0, 0, 0, true);
  const sign = numberSign(number, .98, 2.23);
  if (sign) group.add(sign);
  return group;
}

export function parcel(parent, x, y, z, waterproof = false) {
  const body = new Ornament();
  if (waterproof) {
    body.drum(0x556c83, 0, 0, 0, .4, .4, 1.42, 12, 0, Math.PI / 2);
    for (const end of [-1, 1]) {
      body.drum(cream, 0, 0, end * .64, .45, .45, .26, 12, 0, Math.PI / 2);
      body.drum(ink, 0, 0, end * .39, .43, .43, .13, 12, 0, Math.PI / 2);
    }
    body.box(cyan, 0, .388, 0, .34, .053, .55);
  } else {
    body.box(rose, 0, .26, 0, .76, .52, .67);
    body.box(0xc64271, 0, .52, 0, .82, .14, .72);
    body.box(gold, 0, .3, 0, .115, .602, .741);
    body.box(gold, 0, .3, 0, .842, .602, .115);
    for (const side of [-1, 1]) body.ball(cream, side * .095, .646, 0, .11, .064, .048, side * .4);
  }
  return body.mesh(parent, x, y, z);
}

export function checkpoint() {
  const group = new THREE.Group();
  const frame = new Ornament();
  const lights = new Ornament();
  for (const side of [-1, 1]) {
    frame.box(ink, side * 4.5, 1.75, 0, .42, 3.5, .52);
    frame.box(ink, side * 4.5, .13, 0, .96, .26, .91);
    lights.box(cyan, side * 4.5, 1.82, 0, .47, 3.3, .22);
    lights.box(cream, side * 4.5, .47, 0, .56, .18, .56);
  }
  frame.box(ink, 0, 3.52, 0, 9.43, .31, .52);
  lights.box(cyan, 0, 3.52, 0, 9.22, .12, .54);
  for (const side of [-1, 1]) lights.box(gold, side * .31, 3.25, 0, .72, .13, .35, -side * .52);
  frame.mesh(group);
  const glow = lights.mesh(group, 0, 0, 0, true);
  glow.material = glow.material.clone();
  return { group, glow };
}

export function courseTurn() {
  const stripes = new Ornament();
  for (const side of [-1, 1]) stripes.box(cyan, side * .47, .08, 0, 1.1, .065, .24, 0, 0, -side * .5);
  return stripes.mesh(new THREE.Group(), 0, 0, 0, true);
}

export function dressVan(van) {
  const body = new Ornament();
  body.box(0xf9dba1, -.78, 1.52, 0, 2.72, 1.77, 1.91);
  body.box(0xf9dba1, .92, 1.35, 0, .79, 1.41, 1.83);
  body.box(0x294456, 1.329, 1.57, 0, .036, .65, 1.59);
  body.box(rose, -.75, 2.408, 0, 2.69, .12, 1.94);
  body.box(rose, -.36, .78, 0, 3.59, .19, 1.96);
  for (const side of [-1, 1]) {
    body.box(0x294456, .951, 1.57, side * .924, .65, .62, .025);
    body.box(0xcd8f54, -2.147, 1.5, side * .45, .045, 1.56, .89);
    body.box(0xf9dba1, -2.177, 1.51, side * .45, .018, 1.45, .79);
    body.box(ink, -2.19, 1.3, side * .18, .02, .05, .18);
    body.box(cream, -.76, 1.59, side * .966, 1.38, .94, .021);
    body.box(rose, -.76, 1.55, side * .982, .96, .32, .034);
    body.box(0xc64271, -.76, 1.81, side * .982, .71, .21, .031);
    for (const x of [-.97, -.76, -.55]) body.box(gold, x, 1.99, side * .993, .047, .145, .032);
  }
  body.mesh(van);
  const lights = new Ornament();
  lights.box(gold, -.74, .932, 0, 2.74, .052, 1.94);
  lights.box(rose, -2.193, .867, 0, .02, .11, 1.67);
  lights.mesh(van, 0, 0, 0, true);
  const box = new THREE.Group();
  parcel(box, -.68, 2.49, 0);
  van.add(box);
  const marker = numberSign(5, 1.65, 3.88);
  if (marker) van.add(marker);
  return marker;
}
