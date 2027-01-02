import * as THREE from 'three';
import {createElement, Repeat2} from 'lucide';
import {disposeTree} from '../festival-art.js';
import {photoMode} from '../panel.js';
import {bounds, furniture, napSpot, stations, walls, windowZ, words} from './home/layout.js';
import {furnish} from './home/furnishings.js';
import {Roommate} from './home/roommate.js';
import {Vista} from './home/vista.js';
import {CardFrame} from './home/card.js';
import {Decorations} from './home/decor.js';
import {drawFloorplan} from './home/radar.js';
import {Radio} from './home/radio.js';

const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);

export class HomeFlat {
  isHome = true;
  scene = new THREE.Scene();
  interior = new THREE.Group();
  obstacles = [...furniture, ...walls];
  stations = stations;

  constructor(game, door) {
    this.game = game;
    this.door = door;
    this.scene.add(this.interior);
    this.scene.background = game.scene.background;
    this.furnishings = furnish(this.interior);
    this.vista = new Vista(this.interior,game,door);
    this.frame = new CardFrame(this.interior);
    this.decorations = new Decorations(this.interior);
    this.radio = new Radio(game);
    this.roommate = new Roommate(this.scene,game);
    if (game.state.wanted) {
      game.state.wanted = 0;
      game.saveState();
    }
    this.refresh();
  }

  clear(x,z,r=.25,y=0) {
    if (x < bounds.left+r || x > bounds.right-r || z < bounds.front+r || z > bounds.back-r || y > bounds.ceiling-.12) return false;
    for (const o of this.obstacles) {
      if (y < o.h+.06 && Math.abs(x-o.x) < o.w/2+r && Math.abs(z-o.z) < o.d/2+r) return false;
    }
    return true;
  }

  stopCamera = (target,eye) => {
    const steps = Math.ceil(eye.distanceTo(target)*10);
    for (let i=1; i<=steps; i++) {
      const t = i/steps;
      if (!this.clear(target.x+(eye.x-target.x)*t, target.z+(eye.z-target.z)*t, .1, target.y+(eye.y-target.y)*t)) {
        eye.lerp(target,1-Math.max(.01,(i-1)/steps));
        return true;
      }
    }
    return false;
  };

  station() {
    const p = this.game.player.position;
    let closest = null, best = Infinity;
    for (const s of stations) {
      if ((s.id==='scope') !== (p.z < windowZ)) continue;
      const d = distance(s,p);
      if (d < best && d <= s.range) {
        closest = s;
        best = d;
      }
    }
    if (this.roommate.dog && p.z>windowZ && distance(p,napSpot)<1.35) return stations.find(s=>s.id==='lounge');
    return closest;
  }

  prompt() {
    const {operation,character} = this.game.state;
    const text = words[operation.language];
    switch (this.station()?.id) {
      case 'desk': return operation.card==='framed' ? text.readCard : text.viewFragments;
      case 'lounge': return character==='dog' ? text.greetShark : text.greetDog;
      case 'mirror': return text.dress;
      case 'bed': return operation.home ? text.restOff : text.restOn;
      case 'speaker': return operation.speaker ? text.radioOff : text.radioOn;
      case 'scope': return text.scopeIn;
      default: return '';
    }
  }

  interact() {
    const g = this.game, op = g.state.operation, text = words[op.language];
    if (g.paused || document.body.classList.contains('photo-mode')) return false;
    switch (this.station()?.id) {
      case 'desk':
        if (op.card==='framed') g.openCard();
        else g.openFragments();
        break;
      case 'lounge':
        this.roommate.greetedAt = g.time;
        g.showToast(g.state.character==='dog' ? text.sharkToast : text.dogToast);
        break;
      case 'mirror':
        this.addSwapButton();
        g.toggleModal('pause-menu',true);
        document.querySelector('[data-panel=wardrobe]').click();
        break;
      case 'bed':
        g.combat.health = g.state.resource = 100;
        g.recovering = false;
        if (g.combat.playerBar) {
          g.combat.playerBar.style.transform = 'scaleX(1)';
          g.combat.playerBar.parentElement.setAttribute('aria-valuenow','100');
          g.combat.healthText.textContent = '100';
        }
        op.home = !op.home;
        g.saveState();
        g.showToast(op.home ? text.savedOn : text.savedOff);
        break;
      case 'speaker':
        op.speaker = !op.speaker;
        g.saveState();
        g.showToast(!op.speaker ? text.radioQuiet : this.radio.muted ? text.radioMuted : text.radioPlaying);
        break;
      case 'scope':
        this.previousYaw = g.cameraYaw;
        this.furnishings.scope.visible = false;
        photoMode(g,true);
        g.cameraYaw = 0;
        g.cameraPitch = -.024;
        g.photoZoom = 2.6;
        g.updateCamera(1);
        break;
      default: return false;
    }
    this.refresh();
    return true;
  }

  addSwapButton() {
    if (this.swap) return;
    this.swap = document.createElement('button');
    this.swap.className = 'menu-row';
    this.swap.type = 'button';
    this.swap.onclick = () => {
      this.game.toggleModal('pause-menu',false);
      this.game.switchCharacter();
      this.refresh();
    };
    document.getElementById('wardrobe-panel').prepend(this.swap);
  }

  refresh() {
    const op = this.game.state.operation;
    this.roommate.refresh();
    this.frame.refresh(op);
    this.decorations.set(this.game.festivals.active);
    this.furnishings.led.visible = op.speaker;
    this.radio.sync();
    if (this.swap) this.swap.replaceChildren(createElement(Repeat2),words[op.language].swap);
    this.game.hudTime = 0;
  }

  update(pack,time) {
    const g = this.game;
    this.scene.background = g.scene.background;
    this.vista.update(g,time,this.furnishings);
    this.radio.sync();
    this.decorations.set(g.festivals.active);
    if (this.roommate.dog !== (g.state.character==='shark')) this.refresh();
    this.roommate.update(time);
    if (this.previousYaw!==undefined && !document.body.classList.contains('photo-mode')) {
      g.cameraYaw = this.previousYaw;
      this.previousYaw = undefined;
      this.furnishings.scope.visible = true;
    }
  }

  drawRoom() {
    drawFloorplan(this);
  }

  dispose() {
    if (this.previousYaw!==undefined) photoMode(this.game,false);
    this.swap?.remove();
    this.frame.dispose();
    this.vista.dispose();
    this.radio.dispose();
    this.roommate.dispose();
    disposeTree(this.interior);
  }
}
