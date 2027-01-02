import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GAME_CONFIG } from '../config.js';
import { MAP_SCALE, mapPoint, mapStop } from './map-scale.js';
import { InputManager } from './input.js';
import { FollowCamera, views, clampPitch } from './camera.js';
import { loadHarbour, passable, stopCamera, isWater, layout, groundAt, district } from './harbour.js';
import { loadCompanions, animateCompanion } from './companions.js';
import { batchActor, Effects, contact } from './effects.js';
import { prepareControls, drawMap, bindChart } from './hud.js';
import { AppUpdates } from './app-updates.js';
import { collection,names,wardrobe } from './collection.js';
import { Festivals } from './festivals.js';
import { cakeIsland } from './scenery.js';
import { bindFestivals,photoMode } from './panel.js';
import { bindReminders } from './reminders.js';
import { Crowd,Combat } from './crowd.js';
import { loadPack } from './inventory.js';
import { Buildings } from './buildings.js';
import { operationSave, presets, readSave, writeSave } from './operation/progress.js';
import { bindLanguage } from './operation/locale.js';
import { Environment } from './operation/environment.js';
import { Pursuit } from './operation/pursuit.js';
import { Missions } from './operation/missions.js';
import { bindBirthday } from './operation/birthday.js';
import './style.css';
import './hud.css';
import './operation/ui.css';

const TAU = Math.PI * 2;
const places=layout.points;
const point=([x,z])=>({x,z});
const SPAWN = new THREE.Vector3(places.spawn[0],0,places.spawn[1]);
const THEME_ORDER = ['day', 'sunset', 'night'];
const THEME_COLORS = {
  day: { sky:0x347ac4, fog:0xbcdceb, water:0x126677, sun:0xffefd6, hemi:0xc3e0ff, bounce:0xbba890,
    direction:[.48,.92,-.86], intensity:3.32, fill:1.79 },
  sunset: { sky:0x475a9c, fog:0xffbb91, water:0x144758, sun:0xffab62, hemi:0xc7d5ff, bounce:0xc49582,
    direction:[.48,.19,-.86], intensity:3.72, fill:1.68 },
  night: { sky:0x081434, fog:0x243860, water:0x06283a, sun:0xc4dbff, hemi:0xaac9ff, bounce:0x94777f,
    direction:[.48,.49,-.86], intensity:1.03, fill:1.04 }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const formatStars = (level) => Array.from({ length: 3 }, (_, index) => `<span class="${index < level ? 'active' : ''}">★</span>`).join('');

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

function rounded(w,h,d,r,mat,x,y,z=0){
  const mesh=new THREE.Mesh(new RoundedBoxGeometry(w,h,d,1,r),mat);
  mesh.position.set(x,y,z);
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

  birthday(short=false) {
    // M. J. Hill, Good-Morning to All, Song Stories for the Kindergarten (1893).
    const bells=[0,0,2,0,5,4,0,0,2,0,7,5,0,0,12,9,5,4,2,10,10,9,5,7,5];
    const beats=[.75,.25,1,1,1,2,.75,.25,1,1,1,2,.75,.25,1,1,1,1,1,.75,.25,1,1,1,2];
    let at=0;
    for(let i=0;i<(short?6:bells.length);i++){
      const hz=784*2**(bells[i]/12);
      this.tone(hz,.84,'sine',.16,at);this.tone(hz*2.01,.29,'sine',.038,at);
      at+=beats[i]*.46;
    }
  }

  ferryHorns(){
    for(const at of [0,1.12,2.3])for(const hz of [146,220,293])this.tone(hz,1.24,'sawtooth',.076,at);
  }

  drum(strong){
    this.tone(strong?86:112,.24,'sine',.49);this.tone(179,.078,'triangle',.16);
  }

  showBeat(i){
    const root=[110,146.83,130.81,164.81,98,130.81,146.83,123.47][Math.floor(i/4)%8];
    if(i%4===0){
      for(const ratio of [1,2,3,4.5])this.tone(root*ratio,2.38,'triangle',.11);
    }
    this.drum(i%4===0);
    this.tone(root*[4,6,5,3,6,4,9,5][i%8],.65,'sine',.14);
    this.tone(root*(i%3===0?8:6),.24,'triangle',.067,.25);
  }
}

function createKappa(position, role = 'land') {
  const group = new THREE.Group();
  const skin = material(0x78a36c, { roughness: 0.9 });
  const shell = material(0x456f61, { roughness: 0.88 });
  const vest = material(0x253e4a, { roughness: 0.7 });
  const hiVis = material(0xe4bd55, { roughness: 0.48 });
  const brass = material(0xe6bf61, { roughness:.24,metalness:.62 });
  const dark = material(0x1d272b, { roughness: 0.72 });
  group.position.set(position.x, 0, position.z);
  group.add(sphere(0.55, skin, [0.8, 1.15, 0.8], 0, 1.55, 0));
  group.add(sphere(0.55, skin, [0.86, 0.88, 0.86], 0, 2.45, -0.05));
  const shellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, TAU, 0, Math.PI / 2), shell);
  shellMesh.position.set(0, 1.75, 0.5);
  group.add(shellMesh);
  group.add(rounded(.91,.79,.48,.09,vest,0,1.49,-.35));
  for(const side of [-1,1]){
    group.add(box(.105,.64,.05,hiVis,side*.316,1.53,-.6));
    group.add(box(.24,.18,.053,dark,side*.19,1.37,-.61));
    group.add(box(.19,.038,.059,hiVis,side*.19,1.411,-.62));
  }
  group.add(box(0.12, 0.55, 0.48, hiVis, -0.44, 1.52, -0.36));
  group.add(box(0.12, 0.55, 0.48, hiVis, 0.44, 1.52, -0.36));
  group.add(rounded(.91,.15,.88,.07,dark,0,1.22),box(.19,.14,.064,brass,0,1.22,-.465));
  group.add(box(.2,.28,.1,dark,.35,1.56,-.586),box(.035,.21,.04,dark,.41,1.78,-.6));
  group.add(sphere(.119,brass,[.94,1.15,.28],-.145,1.694,-.628));
  for(let i=0;i<4;i++)group.add(box(.12,.014,.012,vest,.35,1.53+i*.031,-.641));
  group.add(cylinder(.51,.5,.17,vest,0,2.946,0,18),box(.79,.052,.39,vest,0,2.87,-.42));
  group.add(sphere(.085,brass,[.9,1,.26],0,2.975,-.505));
  group.add(box(.78,.097,.045,dark,0,2.771,-.438));
  group.add(box(.22,.092,.049,hiVis,0,2.774,-.462));
  const dish = cylinder(0.42, 0.5, 0.08, material(0x91aa7a, { roughness: 0.5 }), 0, 3.08, 0, 16);
  group.add(dish);
  const dishWater = cylinder(0.34, 0.34, 0.025, material(0x62c5c0, { transparent: true, opacity: 0.84, roughness: 0.22, metalness: 0.2 }), 0, 3.132, 0, 16);
  group.add(dishWater);
  const iris=material(0x132528,{roughness:.17}),glint=basicMaterial(0xffffe5);
  for(const side of [-1,1]){
    const x=.209*side;
    group.add(sphere(.106,skin,[1.16,1.27,.75],x,2.478,-.441),
      sphere(.085,iris,[1,1.12,.62],x,2.46,-.498),sphere(.022,glint,[1,1,.55],x-.02,2.49,-.548));
  }
  group.add(sphere(.18,hiVis,[1.17,.47,1.12],0,2.338,-.549),
    sphere(.16,dark,[1.1,.16,1.01],0,2.291,-.57),sphere(.16,hiVis,[1.1,.34,.97],0,2.26,-.551));
  [-0.28, 0.28].forEach((x) => {
    const leg = sphere(0.18, skin, [0.8, 2.76, 0.8], x, 0.64, 0);
    group.add(leg);
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), basicMaterial(role === 'sea' ? 0x4bc9ed : 0xf05f5d));
  beacon.position.set(0.48, 3.05, -0.08);
  group.add(beacon);
  group.userData = { role, shore: position.z >= 0 ? 1 : -1, dizzy: 0, distracted: 0, distractTarget: null, baseY: 0, beacon, dishWater, speed: role === 'sea' ? 5.5 : 4.2 };
  const rest=new THREE.Group(),arms=new THREE.Group();
  for(const sign of [-1,1]) {
    rest.add(sphere(.25,skin,[.76,1.67,.9],sign*.56,1.55,0));
    const arm=sphere(.24,skin,[.84,.94,1.92],sign*.37,1.73,-.6);
    arm.rotation.y=sign*.4;arms.add(arm);
    group.add(sphere(.24,skin,[.94,.62,1.45],sign*.28,.151,-.11));
  }
  if(role==='sea') {
    group.add(box(2.15,.6,4.4,vest,0,.04,0));
    group.add(box(2.2,.12,4.45,hiVis,0,.26,0));
    group.add(box(1.85,.43,1.18,material(0x71bed4),0,.66,-1.11));
  }
  group.add(batchActor(rest),arms);
  Object.assign(group.userData,{rest,arms,nextThrow:0,hp:100,returnAt:0,home:group.position.clone()});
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
  return new THREE.Mesh(geo,material(color,{roughness:.46,metalness:.23}));
}

function createFerry(name, color = 0xfff2db) {
  const group = new THREE.Group();
  group.name = name;
  const white=material(color,{roughness:.5,metalness:.17}),green=material(0x146453,{roughness:.4,metalness:.27}),glass=material(0x102630,{roughness:.16,metalness:.025});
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
    group.add(box(19,.17,.12,green,0,1.25,side*2.57));
    for(const y of [1.54,3.12]){
      for(const h of [.32,.64])group.add(box(18.25,.047,.047,white,0,y+h,side*2.33));
      for(let i=-9;i<=9;i+=2)group.add(box(.056,.7,.056,white,i,y+.34,side*2.33));
    }
    group.add(sphere(.105,basicMaterial(side<0?0xff3321:0x34eeb4),[1,1,1],7.62,4.74,side*2.14));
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

function coachwork(group,taxi,paint,glass,chrome,rubber){
  const white=basicMaterial(0xfff1c6),red=basicMaterial(0xe22418);
  const rim=material(0x53606b,{roughness:.35,metalness:.48});
  group.add(rounded(4.27,.59,1.74,.16,paint,0,.652),
    rounded(4.04,.16,1.69,.06,rubber,0,.349),rounded(2.38,.095,1.63,.042,chrome,-.134,.95));
  // Glass narrows at the roof and rakes back from the hood.
  if(taxi){
    const cabin=new THREE.BoxGeometry(2.55,.54,1.57);
    const pos=cabin.attributes.position;
    for(let i=0;i<pos.count;i++)if(pos.getY(i)>0)pos.setXYZ(i,pos.getX(i)*.61-.13,pos.getY(i),pos.getZ(i)*.86);
    cabin.computeVertexNormals();
    const windows=new THREE.Mesh(cabin,glass);windows.position.set(-.155,1.207,0);
    group.add(windows,rounded(1.76,.112,1.44,.054,chrome,-.285,1.473),
      rounded(.32,.16,.62,.043,white,-.23,1.608));
  }else{
    // Open cabin, separate seats and windscreen for the convertible.
    group.add(rounded(1.75,.115,1.45,.055,rubber,-.21,.971));
    const windscreen=box(.042,.64,1.48,glass,.9,1.181);
    windscreen.rotation.z=.74;group.add(windscreen);
    for(const s of [-1,1])group.add(rounded(.19,.36,.54,.08,rubber,-.33,1.127,s*.335),
      rounded(.145,.19,.33,.05,rubber,-.36,1.36,s*.335));
  }
  for(const side of [-1,1]){
    if(taxi){
      for(const [base,top] of [[-1.43,-1.063],[-.23,-.23],[1.12,.493]]){
        const axis=new THREE.Vector3(top-base,.54,-side*.11);
        const post=box(.081,axis.length(),.062,paint,(base+top)/2,1.207,.732*side);
        post.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());group.add(post);
      }
    }
    group.add(box(3.94,.037,.027,chrome,0,.724,.871*side),
      box(.018,.44,.018,rubber,-.17,.676,.872*side),
      rounded(.235,.127,.19,.05,paint,.85,1.08,.932*side),box(.015,.083,.135,glass,.726,1.08,.935*side),
      rounded(.095,.158,.45,.046,white,2.108,.737,.56*side),
      rounded(.089,.175,.448,.037,red,-2.112,.722,.56*side),
      box(.035,.058,.32,white,-2.159,.688,.564*side));
    for(const x of taxi?[-.9,.056]:[.056])group.add(rounded(.186,.035,.032,.012,chrome,x,.812,.87*side));
    for(const x of [-1.35,1.35]){
      const arch=new THREE.Mesh(new THREE.TorusGeometry(.343,.043,6,16,Math.PI),rubber);
      arch.position.set(x,.338,.865*side);group.add(arch);
      for(const [r,depth,offset,mat] of [[.212,.026,.952,rim],[.08,.046,.973,chrome],[.046,.022,.997,rubber]]){
        const hub=cylinder(r,r,depth,mat,x,.331,side*offset,18);hub.rotation.x=Math.PI/2;group.add(hub);
      }
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        const spoke=box(.153,.045,.021,chrome,x+.13*Math.cos(a),.331+.13*Math.sin(a),.97*side);
        spoke.rotation.z=a;group.add(spoke);
      }
    }
  }
  group.add(rounded(.067,.222,.715,.03,rubber,2.124,.724),box(.041,.132,.456,material(0xffb520),-2.135,.68),
    box(.05,.126,.457,chrome,2.145,.49));
  for(let i=0;i<4;i++)group.add(box(.018,.012,.674,chrome,2.162,.652+i*.049));
}

function createVehicle(type, position) {
  const group = new THREE.Group();
  group.position.set(position.x, 0, position.z);
  const isBoat = type === 'boat' || type === 'police-boat';
  const bodyMaterial = material(type === 'taxi' ? 0xd72924 : type === 'convertible' ? 0x247d91 : type === 'police-boat' ? 0x274a56 : 0x87908f, { roughness:.31,metalness:.24 });
  const black=material(0x2a3034,{roughness:.81,metalness:0}),chrome=material(0xc9d7db,{roughness:.23,metalness:.7}),glass=material(0x10202c,{roughness:.14,metalness:.04});
  const scooter=type==='scooter';
  if (!isBoat) {
    if(scooter){
      group.add(rounded(1.43,.28,.55,.127,bodyMaterial,0,.44),rounded(.4,.7,.5,.15,bodyMaterial,.61,.86),rounded(.94,.18,.53,.08,black,-.22,.83));
      group.add(box(.18,.095,.87,black,.64,1.26),rounded(.57,.54,.6,.079,material(0xf99e39),-.79,1.01),
        sphere(.125,basicMaterial(0xffebcb),[.58,1,1],.793,1.074,0));
    }else{
      coachwork(group,type==='taxi',bodyMaterial,glass,chrome,black);
    }
    for(const x of [-1,1]) for(const side of scooter?[0]:[-1,1]) {
      for(const hub of scooter?[false,true]:[false]) {
        const r=hub?.18:.33;
        const wheel=cylinder(r,r,hub?.254:.25,hub?chrome:black,x*(scooter?.72:1.35),.33,side*.82,20);
        wheel.rotation.x=Math.PI/2;
        group.add(wheel);
      }
    }
  } else {
    const body=hull(5.9,2.3,1.16,type==='boat'?0xf1eae1:0x225575);
    body.position.y=-.78;
    group.add(body,rounded(4.2,.19,2.06,.086,bodyMaterial,-.24,.38),rounded(1.8,.72,1.53,.105,glass,-.22,.79));
    group.add(rounded(2.14,.13,1.73,.061,chrome,-.22,1.18));
    for(const s of [-1,1]){
      group.add(box(3.78,.04,.045,chrome,-.24,.788,s*.979));
      for(const x of [-2,-1.12,-.27,.59,1.56])group.add(box(.044,.335,.044,chrome,x,.62,s*.979));
      for(const x of [-1.07,-.22,.63])group.add(box(.075,.69,.045,bodyMaterial,x,.787,s*.765));
    }
    group.add(box(0.18, 1.8, 0.18, material(0x1d3840), 0, 1.8, 0));
    group.add(box(1.6, 0.1, 0.1, basicMaterial(type === 'police-boat' ? 0xf26a63 : 0xf4d36c), 0, 2.55, 0));
  }
  group.userData = { type, speed: isBoat ? 25 : scooter?13:19, mounted: false, isBoat };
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
    this.camera = new THREE.PerspectiveCamera(views.wide.fov, window.innerWidth / window.innerHeight, .055, 5600);
    this.renderer = null;
    this.sun = null;
    this.hemi = null;
    this.direction = new THREE.Vector3();
    this.follow = new FollowCamera();
    this.velocity = new THREE.Vector3();
    this.patrolDirection = new THREE.Vector3();
    this.actionOrigin = new THREE.Vector3();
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
    this.cameraYaw = places.travel[0][3];
    this.cameraPitch = .055;
    this.photoZoom = 1;
    this.paused = false;
    this.theme = GAME_CONFIG.startTimeOfDay in THEME_COLORS ? GAME_CONFIG.startTimeOfDay : 'sunset';
    this.time = 0;
    this.lastToast = 0;
    this.audioEnabled = true;
    this.graphicsHigh = false;
    this.state = this.loadState();
    this.audioEnabled=this.state.operation.audio;
    this.audio.muted=!this.audioEnabled;
    this.quality=presets[this.state.operation.quality];
    this.graphicsHigh=this.state.operation.quality==='high';
    this.weather='clear';this.bustedUntil=0;
    this.makeVehicle=createVehicle;
    bindLanguage(this);
    this.cameraDistance = views[this.state.cameraView].distance;
    this.theme = this.state.theme;
    this.missionData = this.createMissionData();
    this.controls=prepareControls();
    this.updates=new AppUpdates(this);
    this.boot().catch(error=>{
      console.error(error);
      this.loadingStatus.textContent='Could not load the harbour. Tap to retry.';
      this.loading.onclick=()=>location.reload();
    });
  }

  loadState() {
    try {
      const parsed = readSave(localStorage);
      const inventory=collection(parsed);
      return {
        character: parsed.character === 'shark' ? 'shark' : 'dog',
        pack: loadPack(parsed.pack),
        cameraView: Object.hasOwn(views, parsed.cameraView) ? parsed.cameraView : 'wide',
        wanted: clamp(Math.floor(Number(parsed.wanted) || 0), 0, 3),
        operation:operationSave(parsed.operation,navigator.language),
        missions: [0,1,2].map(i=>!!parsed.missions?.[i]).concat(inventory.giftIds.length===GAME_CONFIG.gifts.length),
        ...inventory,
        rallyProgress: Number(parsed.rallyProgress) || 0,
        finale: Boolean(parsed.finale),
        theme: parsed.theme in THEME_COLORS ? parsed.theme : this.theme
      };
    } catch {
      return { character: 'dog', pack:loadPack(), cameraView:'wide', wanted: 0, missions: [false, false, false, false], ...collection(), operation:operationSave(null,navigator.language), rallyProgress: 0, finale: false, theme: this.theme };
    }
  }

  saveState() {
    if(this.festivals?.override!=null||this.previewState)return false;
    const ok=writeSave(localStorage,{
      operation:this.state.operation,
      character: this.state.character,
      pack: this.state.pack,
      cameraView: this.state.cameraView,
      wanted: this.state.wanted,
      missions: this.state.missions,
      giftProgress: this.state.giftProgress,
      giftIds:this.state.giftIds,unlocked:this.state.unlocked,equipped:this.state.equipped,
      eggMask:this.state.eggMask,eggYear:this.state.eggYear,treats:this.state.treats,
      rallyProgress: this.state.rallyProgress,
      finale: this.state.finale,
      theme:this.state.theme
    });
    if(!ok)this.showToast('Save unavailable');
    return ok;
  }

  enterPreview(){
    if(this.previewState)return;
    this.previewState=structuredClone(this.state);
    this.previewHP=this.combat.health;
    this.quests?.cancel();
  }

  leavePreview(){
    if(!this.previewState)return;
    const {pack,operation}=this.state;
    const saved=this.previewState;
    this.previewState=null;
    Object.assign(pack,saved.pack);
    // UI bindings retain the live references to these two objects.
    Object.assign(operation,saved.operation);
    Object.assign(this.state,saved,{pack,operation});
    this.combat.health=this.previewHP;
    this.audioEnabled=operation.audio;
    this.audio.muted=!this.audioEnabled;
    document.getElementById('audio-value').textContent=this.audioEnabled?'ON':'MUTED';
    document.getElementById('snow-toggle').checked=operation.snow;
    document.getElementById('camera-view').value=this.state.cameraView;
    this.cameraDistance=views[this.state.cameraView].distance;
    document.getElementById('environment').value=operation.environment;
    this.dog.visible=this.state.character==='dog';this.shark.visible=!this.dog.visible;
    this.combat.select(pack.equipped);
    this.gifts.forEach((gift,i)=>{gift.visible=!this.state.giftIds.includes(GAME_CONFIG.gifts[i].id);});
    this.rallyMarkers.forEach((marker,i)=>{marker.visible=!this.state.missions[2]&&i>=this.state.rallyProgress;});
    this.cakeMarker.visible=!this.state.missions[1];this.ferryMarker.visible=!this.state.missions[0];
    this.previewWeather='';
    this.setQuality(operation.quality);
    this.refreshLanguage?.();
    this.refreshMap?.();this.refreshFragments?.();
    this.buildings?.room?.refresh?.();
    this.quests?.cancel();
  }

  createMissionData() {
    return [
      { key: 'ferry', title: 'Star Ferry Heist', description: 'Reach Tsim Sha Tsui by water or boat.', position: point(places.ferry) },
      { key: 'cake', title: 'Central Cake Rescue', description: 'Grab the glowing cake topper at Central.', position: point(places.cake) },
      { key: 'rally', title: 'Avenue of Stars Bork Rally', description: 'Bork at five harbour lanterns.', position: point(places.rally[0]) },
      { key: 'gifts', title: 'Harbour Gift Hunt', description: 'Collect the wrapped birthday gifts.', position: point(mapPoint(GAME_CONFIG.gifts[0].at)) }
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
    this.renderer.toneMappingExposure = 1.;
    this.renderer.shadowMap.enabled = !!this.quality.shadows;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.FogExp2(0x86b9c4, 0.0015);
    this.setLoadProgress(28, 'Placing the two shores');
    [this.world,[this.dog,this.shark]]=await Promise.all([loadHarbour(this.scene),loadCompanions()]);
    const [x0,z0,x1,z1]=district.bounds;
    this.bounds={xMin:x0+12,zMin:z0+12,xMax:x1-12,zMax:z1-12};
    this.effects=new Effects(this.scene);
    this.contact=contact(this.scene);
    this.hemi = new THREE.HemisphereLight(0xbde6ee, 0x938899, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2c7, 1.6);
    this.sun.position.set(-120, 180, 80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,far:260});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias=-.00018;
    this.sun.shadow.normalBias=.012;
    this.scene.add(this.sun,this.sun.target);

    this.setLoadProgress(46, 'Waking up the birthday crew');
    this.player = new THREE.Group();
    this.player.add(this.dog, this.shark);
    this.player.position.copy(SPAWN);
    this.player.rotation.y = this.cameraYaw + Math.PI;
    this.player.userData = { vertical: 0, verticalVelocity: 0, jumpCount: 0, actionCooldown: 0, promptCooldown: 0, mounted: null, morphModel: null, lastDirection: new THREE.Vector3(0, 0, -1) };
    this.scene.add(this.player);
    this.shark.visible = this.state.character === 'shark';
    this.dog.visible = !this.shark.visible;

    this.setLoadProgress(59, 'Charting Kappa patrol routes');
    const extraPatrols=[['land',-853,399],['land',-888,390],['land',-1180,-1172],['land',-1027,-1203],
      ['land',401,635],['land',3070,-351],['land',4417,-1774],['sea',-475,-46],['sea',-841,289],['sea',-1300,-920]];
    [...places.patrols,...extraPatrols.map(mapStop)].forEach(([role,x,z]) => {
      const kappa = createKappa({ x, z }, role);
      this.kappas.push(kappa);
      this.scene.add(kappa);
    });
    for(const [type,x,z] of places.rides){
      const vehicle=createVehicle(type,{x,z});
      vehicle.position.y=groundAt(x,z);
      this.vehicles.push(vehicle);
    }
    this.vehicles.forEach((vehicle) => this.scene.add(vehicle));

    this.setLoadProgress(72, 'Lighting mission markers');
    this.createMarkers();
    this.cake=cakeIsland(this.scene);
    const ferry = createFerry('Star Ferry');
    ferry.scale.setScalar(1.62);
    this.scene.add(ferry);
    const ferry2 = createFerry('Star Ferry 2', 0xebe0c4);
    ferry2.scale.setScalar(1.62);
    this.scene.add(ferry2);
    const junk = createJunkBoat();
    this.scene.add(junk);
    this.boats = [ferry, ferry2, junk].map(boat=>batchActor(boat));
    this.routes=district.routes.map(path=>{
      const route=new THREE.CurvePath();
      for(let i=2;i<path.length;i+=2)route.add(new THREE.LineCurve(new THREE.Vector2(path[i-2],path[i-1]),new THREE.Vector2(path[i],path[i+1])));
      route.getLength();
      return route;
    });

    this.setLoadProgress(84, 'Compiling local shaders');
    this.applyTheme(this.theme);
    this.festivals=new Festivals(this);
    this.crowd=new Crowd(this.scene);
    this.combat=new Combat(this);
    this.buildings=new Buildings(this);
    this.environment=new Environment(this,THEME_COLORS);
    this.environment.update(0,true);
    this.pursuit=new Pursuit(this);
    this.quests=new Missions(this);
    bindBirthday(this);
    this.bindUI();
    bindFestivals(this);
    this.refreshReminders=bindReminders((festival,title)=>this.festivals.notify(festival,title),
      ()=>this.previewState?.operation.language??this.state.operation.language);
    bindChart(this,layout);
    this.bindCamera();
    this.setQuality(this.state.operation.quality);
    if(this.state.operation.home&&this.state.operation.card!=='pending')this.buildings.enterHome();
    this.updateCamera(1);
    this.updateWorld(0);
    this.world.update(this.player.position,this.camera,0,this.graphicsHigh);
    this.updateSun();
    const initialScene=this.buildings.room?.scene??this.scene;
    this.renderer.compile(initialScene, this.camera);
    this.renderer.render(initialScene,this.camera);
    this.setLoadProgress(100, 'Harbour ready');
    window.setTimeout(() => {
      this.loading.classList.add('is-ready');
      this.hud.classList.remove('hidden');
      this.updateHud();
      this.updates.check();
      if(this.state.operation.card==='pending')this.startBirthday();
      this.animate();
    }, 380);
  }

  createMarkers() {
    const missionMarkers = [
      createMarker(this.missionData[0].position, 'Tsim Sha Tsui'),
      createMarker(this.missionData[1].position, 'Central'),
      ...places.rally.map((p,index)=>createMarker(point(p),`BORK ${index+1}`,0x83e5d4,.85)),
      ...GAME_CONFIG.gifts.map(({at},i)=>createGift(point(mapPoint(at)),i))
    ];
    missionMarkers.forEach((marker) => {
      this.markers.push(marker);
      this.scene.add(marker);
    });
    this.rallyMarkers = this.markers.slice(2, 7);
    this.ferryMarker = this.markers[0];
    this.cakeMarker = this.markers[1];
    this.gifts = this.markers.slice(7);
    this.giftBuoy = this.gifts[2];
    this.gifts.forEach(gift=>batchActor(gift));
    this.rallyMarkers.forEach((marker, index) => { marker.visible = !this.state.missions[2] && index >= this.state.rallyProgress; });
    this.gifts.forEach((gift, index) => { gift.visible = !this.state.giftIds.includes(GAME_CONFIG.gifts[index].id); });
    this.ferryMarker.visible = !this.state.missions[0];
    this.cakeMarker.visible = !this.state.missions[1];
  }

  bindUI() {
    window.addEventListener('resize', () => this.onResize());
    document.querySelector('#switch-button').addEventListener('click', event=>{
      if(event.detail===0)this.switchCharacter(); // Keyboard and assistive clicks have no pointerdown.
    });
    document.querySelector('#theme-button').addEventListener('click', () => this.cycleTheme());
    document.querySelector('#photo-button').addEventListener('click', () => photoMode(this,true));
    document.addEventListener('pointerdown',()=>this.audio.ensure(),{once:true});
    document.addEventListener('keydown',()=>this.audio.ensure(),{once:true});
    document.querySelector('#pause-button').addEventListener('click', () => this.toggleModal('pause-menu', true));
    const view = document.querySelector('#camera-view');
    view.value = this.state.cameraView;
    view.onchange = () => {
      this.state.cameraView = view.value;
      this.cameraDistance = views[view.value].distance;
      this.saveState();
    };
    document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => this.toggleModal(button.dataset.close, false)));
    document.querySelector('#graphics-button').addEventListener('click', () => {
      const keys=Object.keys(presets);
      this.setQuality(keys[(keys.indexOf(this.state.operation.quality)+1)%keys.length]);
      this.saveState();
    });
    const env=document.getElementById('environment');
    env.value=this.state.operation.environment;
    env.onchange=()=>{this.previewWeather='';this.state.operation.environment=env.value;this.environment.update(0,true);this.saveState();};
    document.querySelector('#audio-value').textContent=this.audioEnabled?'ON':'MUTED';
    document.querySelector('#audio-button').addEventListener('click', () => {
      this.audioEnabled = !this.audioEnabled;
      this.audio.muted = !this.audioEnabled;
      this.state.operation.audio=this.audioEnabled;this.saveState();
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
      if (event.key.toLowerCase() === 'escape') {
        if(document.body.classList.contains('photo-mode'))return photoMode(this,false);
        const menu=document.querySelector('#update-modal:not(.hidden)') || document.querySelector('.modal-shell:not(.hidden)');
        this.toggleModal(menu?.id||'pause-menu');
      }
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.input.reset();this.saveState();}
      else {this.clock.getDelta();this.onResize();this.festivals.refresh();this.environment.climate.refresh();this.environment.update(0,true);this.updates.check();}
    });
    this.canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
    this.canvas.addEventListener('webglcontextrestored',()=>location.reload());
  }

  bindCamera() {
    const pointers=new Map();
    const photo=()=>document.body.classList.contains('photo-mode');
    const pinch=()=>{
      const [a,b]=pointers.values();
      return Math.max(8,Math.hypot(a.x-b.x,a.y-b.y));
    };
    let tap=null;
    this.canvas.addEventListener('pointerdown', (event) => {
      if ((event.pointerType==='touch'&&!photo())||pointers.size>=2) return;
      const point={x:event.clientX,y:event.clientY};
      pointers.set(event.pointerId,point);
      tap=photo()&&pointers.size===1?{...point}:null;
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const point=pointers.get(event.pointerId);
      if(!point)return;
      const dx=event.clientX-point.x,dy=event.clientY-point.y;
      const before=pointers.size===2&&photo()?pinch():0;
      point.x=event.clientX;point.y=event.clientY;
      if(tap&&Math.hypot(point.x-tap.x,point.y-tap.y)>=6)tap=null;
      if(before){
        this.photoZoom=clamp(this.photoZoom*pinch()/before,1,8);
        return;
      }
      this.cameraYaw-=dx*.008/this.photoZoom;
      this.cameraPitch=clampPitch(this.cameraPitch-dy*.004/this.photoZoom);
    });
    const release=event=>{
      if(!pointers.delete(event.pointerId))return;
      if(tap&&photo()&&event.type==='pointerup'&&Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<6)photoMode(this,false);
      tap=null;
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(type,release);
    this.canvas.addEventListener('wheel',event=>{
      if(photo())this.photoZoom=clamp(this.photoZoom*Math.exp(-event.deltaY*.002),1,8);
      else this.cameraDistance=clamp(this.cameraDistance+event.deltaY*.003,.88,9);
    },{passive:true});
  }

  toggleModal(id, force) {
    const element = document.querySelector(`#${id}`);
    if (!element) return;
    const visible = force ?? element.classList.contains('hidden');
    if(id==='pause-menu'&&visible)this.refreshPanel();
    if(id==='letter-modal'&&!visible){this.state.finale=true;this.saveState();}
    if(id==='birthday-modal'&&!visible)this.closeCard();
    element.classList.toggle('hidden', !visible);
    element.setAttribute('aria-hidden', String(!visible));
    if (id === 'update-modal') {
      for (const layer of document.querySelectorAll('#hud, .modal-shell:not(#update-modal)')) layer.inert = visible;
      if (!visible && !document.querySelector('#pause-menu').classList.contains('hidden')) {
        document.querySelector('#update-check-button').focus();
      }
    }
    this.paused=Boolean(document.querySelector('.modal-shell:not(.hidden)'));
    this.holdInteraction=this.quests.holding=false;
    this.input.reset();
  }

  resetPlayerAtPier(stop=places.travel[0]) {
    this.quests?.cancel();
    this.pursuit?.clear();
    this.bustedUntil=0;document.getElementById('busted').hidden=true;
    this.buildings.leave();
    const mounted = this.player.userData.mounted;
    if (mounted) mounted.userData.mounted = false;
    this.player.userData.mounted = null;
    this.player.userData.vertical = 0;
    this.player.userData.verticalVelocity = 0;
    this.player.userData.jumpCount = 0;
    this.player.userData.actionCooldown = 0;
    this.player.userData.morphModel = null;
    this.player.userData.lastDirection.set(0, 0, -1);
    this.player.position.set(stop[1],groundAt(stop[1],stop[2]),stop[2]);
    this.cameraYaw=stop[3];
    this.cameraPitch=.055;
    this.velocity.setScalar(0);
    this.player.visible=true;
    this.updateCamera(1);
    this.player.rotation.y = this.cameraYaw + Math.PI;
    this.dog.scale.setScalar(1);
    this.shark.scale.set(1, 1, 1);
    this.state.wanted = 0;
    this.state.resource = 100;
    this.combat.health=100;
  }

  onResize() {
    if (!this.renderer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    const cap=Math.min(this.quality.cap,this.graphicsHigh?1.5:this.pixelCap);
    this.renderer.setDrawingBufferSize(innerWidth,innerHeight,Math.min(devicePixelRatio,cap));
    this.renderer.shadowMap.needsUpdate=true;
  }

  setQuality(key){
    this.state.operation.quality=key;this.quality=presets[key];this.graphicsHigh=key==='high';
    this.pixelCap=Math.min(1.25,this.quality.cap);
    this.renderer.shadowMap.enabled=!!this.quality.shadows;
    this.nextShadow=0;
    document.querySelector('#graphics-value').textContent=key[0].toUpperCase()+key.slice(1);
    this.onResize();this.environment.update(0,true);
  }

  applyTheme(theme,palette=THEME_COLORS[theme]) {
    const changed=this.theme!==theme;
    this.theme = theme;
    this.sunDirection=palette.direction;
    if(!this.scene.background)this.scene.background=new THREE.Color();
    this.scene.background.setHex(palette.sky);
    this.scene.fog.color.setHex(palette.fog);
    this.scene.fog.density = palette.density??(theme === 'night' ? .00030 : theme === 'sunset' ? .00036 : .00032);
    this.sun.color.setHex(palette.sun);
    this.sun.intensity = palette.intensity;
    this.hemi.color.setHex(palette.hemi);
    this.hemi.groundColor.setHex(palette.bounce);
    this.hemi.intensity = palette.fill;
    this.world.setTheme(theme,palette);
    if(changed||palette===THEME_COLORS[theme]){this.updateSun();this.controls.theme(theme);}
  }

  cycleTheme() {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(this.theme) + 1) % THEME_ORDER.length];
    this.state.operation.environment=next;
    document.getElementById('environment').value=next;
    this.environment.update(0,true);this.saveState();
    this.showToast(next[0].toUpperCase()+next.slice(1));
  }

  switchCharacter() {
    if (this.paused || this.bustedUntil) return;
    this.state.character = this.state.character === 'dog' ? 'shark' : 'dog';
    this.dog.visible = this.state.character === 'dog';
    this.shark.visible = !this.dog.visible;
    const active = this.dog.visible ? this.dog : this.shark;
    active.scale.setScalar(0.12);
    this.player.userData.morphModel = active;
    this.buildings.room?.refresh?.();
    this.effects.emit(this.player.position, this.state.character === 'dog' ? 0xf4f0de : 0x83e5d4, 16, 2.5);
    this.audio.splash();
    this.showToast(names[this.state.character]);
    this.saveState();
    this.hudTime=0;
    this.updateHud();
  }

  performAction() {
    if (this.player.userData.actionCooldown > 0) return;
    if (this.player.userData.mounted) { this.audio.horn(); return; }
    const isDog = this.state.character === 'dog';
    const origin = this.actionOrigin.copy(this.player.position);
    origin.y += 0.8;
    this.player.userData.actionCooldown = isDog ? 0.9 : 1.15;
    this.effects.emit(origin, isDog ? 0xf8eee0 : 0x8bd9e4, 22, isDog ? 4.5 : 5.5);
    this.effects.shock(this.player.position, isDog ? 0xf4c76d : 0x83e5d4, isDog ? 15 : 18);
    if (isDog) { this.audio.bark();this.pursuit.bark();this.radarPing?.('bark',origin); } else this.audio.splash();
    let impacted = false;
    this.kappas.forEach((kappa) => {
      if (!this.festivals.celebrating && flatDistance(this.player.position, kappa.position) < 18) {
        kappa.userData.dizzy = 2.6;
        kappa.userData.dishWater.visible = false;
        kappa.userData.distracted = 0;
        kappa.rotation.z = 0.32;
        impacted = true;
      }
    });
    if(impacted&&isDog)this.raiseWanted(1);
    if (impacted) this.showToast(isDog ? 'Bork shockwave soaked a Kappa' : 'Tail slap sent a Kappa boat sideways');
    this.festivals.hunt?.crack(isDog?15:18);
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

  nearbyRide(){
    if(this.buildings.room)return null;
    let nearest=null,best=7;
    for(const vehicle of this.vehicles){
      const distance=flatDistance(vehicle.position,this.player.position);
      if(distance<=best){best=distance;nearest=vehicle;}
    }
    return nearest;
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
    const nearest=this.nearbyRide();
    if (!nearest) {
      this.showToast('Move closer to a ride');
      return;
    }
    this.player.userData.mounted = nearest;
    nearest.userData.mounted = true;
    this.velocity.setScalar(0);
    this.player.position.copy(nearest.position);
    this.player.userData.vertical=this.player.userData.verticalVelocity=0;
    this.player.visible=true;
    this.audio.horn();
    this.showToast(nearest.userData.isBoat ? 'Harbour boat boarded' : 'Ride boarded');
  }

  jump() {
    const {x,z}=this.player.position;
    const inSea = isWater(x,z)&&this.festivals.floor(x,z)===null;
    const jumpLimit = this.state.character === 'dog' && !inSea ? 2 : 1;
    if (this.player.userData.jumpCount >= jumpLimit) return;
    this.player.userData.jumpCount += 1;
    this.player.userData.verticalVelocity = this.state.character === 'shark' && inSea ? 13 : 10;
    this.audio.splash();
    if (this.state.character === 'shark' && inSea) this.showToast('Sea breach');
  }

  catchPlayer() {
    if(this.bustedUntil||this.festivals.celebrating||this.buildings.room?.isHome)return;
    this.effects.emit(this.player.position, 0xb7e4de, 28, 5);
    this.bustedUntil=this.time+3;this.input.reset();this.quests.cancel();this.pursuit.clear();
    this.audio.splash();this.saveState();
    document.getElementById('busted').hidden=false;
  }

  raiseWanted(stars){this.pursuit.raise(stars);}

  recover(){
    const distance=stop=>Math.hypot(this.player.position.x-stop[1],this.player.position.z-stop[2]);
    const stops=[...places.travel,mapStop(['Central Pier',-908,390,-.62])];
    const nearest=stops.sort((a,b)=>distance(a)-distance(b))[0];
    this.resetPlayerAtPier(nearest);this.input.reset();this.saveState();this.updateHud();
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
    this.saveState();
    this.updateHud();
  }

  deferGiftHere() {
    this.deferredGift=this.gifts.find(g=>g.visible&&flatDistance(this.player.position,g.position)<5);
  }

  checkMissionTriggers() {
    const position = this.player.position;
    if(this.quests.active||this.quests.tracked||this.bustedUntil||this.festivals.celebrating||this.state.wanted){
      this.deferGiftHere();
      return;
    }
    if(this.deferredGift&&flatDistance(position,this.deferredGift.position)>=5)this.deferredGift=null;
    if (!this.state.missions[0] && flatDistance(position, this.ferryMarker.position) < 18 && (this.state.character === 'shark' || this.player.userData.mounted?.userData.isBoat) && isWater(position.x,position.z)) this.completeMission(0);
    if (!this.state.missions[1] && !this.player.userData.mounted && this.state.character === 'dog' && flatDistance(position, this.cakeMarker.position) < 5) this.completeMission(1);
    if (!this.state.missions[3]) {
      const gift = this.gifts.find(g=>g!==this.deferredGift&&g.visible&&flatDistance(position,g.position)<5);
      if (gift && !document.body.classList.contains('photo-mode')) {
        const item=GAME_CONFIG.gifts[gift.userData.index];
        gift.visible = false;
        this.state.giftIds.push(item.id);
        this.state.giftProgress=this.state.giftIds.length;
        if(!this.state.unlocked.includes(item.unlock))this.state.unlocked.push(item.unlock);
        const english=this.state.operation.language==='en';
        document.querySelector('#gift-title').textContent=english?item.place:item.title;
        document.querySelector('#gift-message').textContent=english?GAME_CONFIG.giftMessagesEN[gift.userData.index]:item.message;
        document.querySelector('#gift-unlock').textContent=`${wardrobe[item.unlock]} · ${this.state.giftProgress} / 5`;
        this.effects.confetti(position,28);this.audio.chirp();
        this.toggleModal('gift-modal',true);
        if (this.state.giftProgress >= this.gifts.length) this.completeMission(3);
        this.cake.visible=this.festivals.cakeAvailable;
        this.saveState();
      }
    }
  }

  openLetter() {
    const letter=this.state.operation.language==='en'?GAME_CONFIG.letterEN:GAME_CONFIG.letter;
    document.querySelector('#letter-title').textContent = letter.title;
    document.querySelector('#letter-date').textContent=letter.date;
    document.querySelector('#letter-message').textContent = letter.paragraphs.join('\n\n');
    document.querySelector('#letter-notes').textContent = letter.signature;
    photoMode(this,false);
    this.toggleModal('letter-modal', true);
  }

  updatePlayer(dt) {
    if (this.input.consume('switch')) this.switchCharacter();
    const input = this.input.getMoveVector();
    const mounted = this.player.userData.mounted;
    const moveAmount = input.magnitude;
    const p=this.player.position, data=this.player.userData;
    const room=this.buildings.room;
    let inSea = !room&&isWater(p.x,p.z)&&this.festivals.floor(p.x,p.z)===null;
    const isDog = this.state.character === 'dog';
    const currentResource = this.state.resource ?? 100;
    if(currentResource<=.01) this.recovering=true;
    if(currentResource>=28) this.recovering=false;
    const sprinting = this.input.isDown('sprint') && moveAmount > 0.1 && !this.recovering;
    let speed = isDog ? 6.4 : 5.8;
    if(inSea)speed=7.4*(isDog?(this.weather==='storm'?.84:1):1.5);
    if(room)speed=3.6;
    if (mounted) speed = mounted.userData.speed * (mounted.userData.isBoat ? 1.2 : 1);
    const wantsBoost = sprinting;
    if (wantsBoost) speed *= 1.55;
    if(!mounted&&!isDog&&inSea&&this.festivals.race?.boostUntil>this.time)speed*=1.48;
    if (!mounted && isDog && inSea && this.player.userData.promptCooldown <= 0) {
      this.showToast('Deep water · Swap to Ikea shark');
      this.player.userData.promptCooldown = 5;
    }
    this.player.userData.promptCooldown -= dt;
    const diving=inSea&&!mounted&&this.input.isDown('dive')&&!this.recovering;
    const drain=(sprinting?20:0)+(diving?20:0);
    this.state.resource=clamp(currentResource+dt*(drain?-drain:15),0,100);

    const c=Math.cos(this.cameraYaw),s=Math.sin(this.cameraYaw);
    const dir=this.direction.set(input.x*c+input.y*s,0,input.y*c-input.x*s);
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
    const WORLD=this.bounds;
    for(let i=0;i<slices;i++) {
      const x=clamp(p.x+dx/slices,WORLD.xMin,WORLD.xMax), z=clamp(p.z+dz/slices,WORLD.zMin,WORLD.zMax);
      if(room){
        if(room.clear(x,p.z))p.x=x;
        if(room.clear(p.x,z))p.z=z;
        continue;
      }
      if(passable(x,p.z,data.vertical,mode)&&(!mounted||this.festivals.floor(x,p.z)===null)) p.x=x;
      if(passable(p.x,z,data.vertical,mode)&&(!mounted||this.festivals.floor(p.x,z)===null)) p.z=z;
    }
    const cake=room?0:this.festivals.floor(p.x,p.z);
    const ground=cake??groundAt(p.x,p.z);
    if (mounted) {mounted.position.set(p.x,ground,p.z);this.player.rotation.y=mounted.rotation.y+Math.PI/2;}
    inSea = cake===null&&isWater(p.x,p.z);
    if(this.input.consume('jump') && !mounted && !room) this.jump();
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
    const canDive=inSea&&!mounted&&!room;
    data.dive=canDive?damp(data.dive||0,diving?.65:0,7,dt):0;
    this.player.position.y = data.vertical+(canDive ? (isDog?-.573:-.474)+Math.sin(this.time*3)*.012-data.dive : ground+.003);
    this.contact.position.set(p.x,ground+.009,p.z);
    this.contact.visible=!inSea&&!mounted;
    this.contact.material.opacity=Math.max(.08,1-data.vertical*.34);
    this.contact.scale.setScalar(isDog?.258:.395);
    const radius=mounted?.userData.isBoat?1.9:isDog?.36:.49;
    if(!room)this.world.wake(p,inSea&&data.vertical<.1?radius:0,.11+.34*moveAmount);
    this.player.userData.actionCooldown = Math.max(0, this.player.userData.actionCooldown - dt);
    if(this.input.consume('weapon'))this.combat.cycle();
    if(!room&&(this.input.consume('fire')||this.input.isDown('fire')))this.combat.fire();
    if (!room&&this.input.consume('action')) this.performAction();
    if (!room&&this.input.consume('cucumber')) this.tossCucumber();
    this.quests.holding=this.holdInteraction||this.input.isDown('ride');
    if (this.input.consume('ride')&&!this.buildings.interact()&&!room) this.tryRide();
    const activeModel = isDog ? this.dog : this.shark;
    let modelScale = 1;
    if (this.player.userData.morphModel === activeModel) {
      modelScale = damp(activeModel.scale.x, 1, 8, dt);
      if (modelScale > 0.985) {
        modelScale = 1;
        this.player.userData.morphModel = null;
      }
    }
    activeModel.scale.setScalar(modelScale);
    animateCompanion(activeModel,isDog,inSea,moveAmount,dt,this.time,data.vertical>.08,data.actionCooldown,this.player.userData.mounted);
  }

  updateWorld(dt) {
    this.boats?.forEach((boat, index) => {
      if (boat.userData.route === 'ferry') {
        const route=this.routes[index];
        const phase=(this.time*8.4/route.getLength()+(index?.51:.067))%2;
        const t=phase<1?phase:2-phase;
        const p=route.getPoint(t),a=route.getPoint(Math.max(0,t-.019)),b=route.getPoint(Math.min(1,t+.019));
        boat.position.x=p.x;boat.position.z=p.y;
        boat.rotation.y=Math.atan2(a.y-b.y,b.x-a.x);
      } else {
        const phase=this.time*.017-1.12;
        boat.position.x=(-454+Math.sin(phase)*318)*MAP_SCALE;
        boat.position.z=(97+Math.cos(phase)*139)*MAP_SCALE;
        boat.rotation.y=Math.atan2(139*Math.sin(phase),318*Math.cos(phase));
      }
      boat.position.y = -1.1+Math.sin(this.time * 1.4 + index) * 0.083;
    });
    for(const vehicle of this.vehicles)vehicle.visible=flatDistance(vehicle.position,this.player.position)<265;
    this.markers.forEach((marker) => {
      if (!marker.visible) return;
      const close=flatDistance(this.player.position,marker.position)<82;
      for(const child of marker.children) child.visible=close&&!(child.isSprite&&document.body.classList.contains('photo-mode'));
      if(!close) return;
      marker.position.y = marker.userData.baseY + Math.sin(this.time * 2 + marker.userData.phase) * 0.075;
      marker.rotation.y += dt * .7;
    });
  }

  updateKappas(dt) {this.pursuit.update(dt);}

  updateCamera(dt) {
    this.follow.update(this, dt, this.buildings.room?.stopCamera ?? stopCamera);
  }

  updateHud() {
    const isDog = this.state.character === 'dog';
    const countBadge=document.querySelector('#bag-count');
    countBadge.hidden=!this.state.pack.items.length;
    countBadge.textContent=this.state.pack.items.length;
    this.controls.status(isDog,this.player.userData.mounted?.userData,this.state.resource??100,this.nearbyRide());
    if(this.lastWanted!==this.state.wanted){
      this.lastWanted=this.state.wanted;
      const stars=document.querySelector('#wanted-stars');
      stars.hidden=!this.state.wanted;
      stars.setAttribute('aria-label',`Wanted level ${this.state.wanted} of 3`);
      stars.innerHTML=formatStars(this.state.wanted);
    }
    const swimming=!this.buildings.room&&!this.player.userData.mounted&&isWater(this.player.position.x,this.player.position.z);
    document.querySelector('[data-control=dive]').hidden=!swimming;
    document.querySelector('[data-control=cucumber]').hidden=swimming;
    this.refreshFragments?.();
    if(this.buildings.room)return this.buildings.drawRoom();
    const count = this.state.missions.filter(Boolean).length;
    const nextIndex = this.state.missions.findIndex((complete) => !complete);
    const f=this.festivals;
    const nextGift=this.gifts.find(g=>g.visible);
    let objective=nextIndex<0?'Cake Island':this.missionData[nextIndex].title;
    let progress=`${count} / 4`;
    let target=[this.ferryMarker,this.cakeMarker,this.rallyMarkers?.[this.state.rallyProgress],nextGift][nextIndex];
    if(f.target){
      target={position:f.target,visible:true};objective=f.label;
      if(f.hunt){objective='Easter Egg Hunt';progress=`${8-f.hunt.mesh.count} / 8`;}
      else if(f.race){objective=f.race.gate?'Race east':'Dragon Boat Race';progress=`${f.race.gate} / 9`;}
      else if(f.active==='nye')progress=f.clock.midnight>0?`${f.clock.midnight}s`:'00:00';
      else progress='';
    }else if(f.hunt){objective='Egg hunt complete';progress=`${this.state.treats} treats`;target=null;}
    else if(this.cake.visible&&!this.state.finale){target=this.cake;objective='Cake Island';progress='';}
    else if(this.state.finale&&nextIndex<0){objective='Sandbox Mode';progress='';}
    const quest=this.quests?.objective();
    if(quest){
      objective=quest.label;progress=quest.progress||'';
      target=quest.target?{visible:true,position:quest.target}:null;
    }else if(!f.hunt&&!f.race&&!f.pin){
      objective=this.state.operation.card==='framed'?'Free Roam':'Choose a mission';progress='';target=null;
    }
    if(this.lastObjective!==objective+progress){
      this.lastObjective=objective+progress;
      document.querySelector('#mission-count').textContent = progress;
      document.querySelector('#objective-text').textContent = objective;
    }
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
      arrowElement.style.transform = 'none';
    }
  }

  updateSun() {
    const p=this.player.position;
    this.sun.target.position.set(Math.round(p.x*4)/4,p.y,Math.round(p.z*4)/4);
    this.sun.position.fromArray(this.sunDirection||THEME_COLORS[this.theme].direction).normalize().multiplyScalar(135).add(this.sun.target.position);
    this.renderer.shadowMap.needsUpdate=!!this.quality.shadows;
    this.nextShadow=this.time+1/(this.quality.shadows||2);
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
        const next=clamp(this.pixelCap+(fps<47?-.125:fps>58?.125:0),.875,this.quality.cap);
        if(next!==this.pixelCap){this.pixelCap=next;this.onResize();}
        this.frames=0;
        this.frameTime=0;
      }
    }
    this.time += dt;
    this.delta=dt;
    if(this.bustedUntil){
      if(this.time<this.bustedUntil){
        document.getElementById('busted').textContent=this.t('BUSTED BY KAPPA!')+' · '+Math.ceil(this.bustedUntil-this.time);
        this.input.endFrame();return;
      }
      this.recover();
    }
    if(this.festivals.celebrating)this.input.reset();
    const look = this.input.consumeLook();
    this.cameraYaw -= look.x;
    this.cameraPitch = clampPitch(this.cameraPitch - look.y);
    this.environment.update(dt);
    if(!this.buildings.room)this.crowd.update(dt,this.time,this.player.position,this);
    this.updatePlayer(dt);
    this.quests.update(dt);
    this.festivals.update(dt);
    this.buildings.update();
    const room=this.buildings.room;
    if(!room){
      this.updateWorld(dt);
      this.updateKappas(dt);
      this.contact.updateNearby(this);
      this.effects.update(dt,this);
    }
    this.updateCamera(dt);
    if(!room){
      this.combat.update();
      this.world.update(this.festivals.celebrating?this.camera.position:this.player.position,this.camera,this.time,this.graphicsHigh);
      if(this.time>=this.nextShadow) this.updateSun();
      this.checkMissionTriggers();
    }else if(this.time>=this.nextShadow){
      this.renderer.shadowMap.needsUpdate=true;
      this.nextShadow=this.time+.08;
    }
    if (this.time - this.lastToast > 3.2) this.toastElement.classList.remove('show');
    if (this.time>=this.hudTime) {
      this.hudTime=this.time+.083;
      this.updateHud();
      if(!room)drawMap(this,layout);
    }
    this.renderer.render(room?.scene??this.scene, this.camera);
    this.input.endFrame();
  }
}

const game = new HarbourGame();
if (import.meta.env.DEV) window.harbour=game;
