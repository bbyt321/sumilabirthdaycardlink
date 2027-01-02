const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const keysByAction = {
  weapon:['q','weapon'],fire:['r','fire'],dive:['v','dive'],
  forward: ['w', 'arrowup'], backward: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'],
  sprint: ['shift'], jump: [' ', 'spacebar', 'jump'], action: ['b', 'action'], switch: ['c', 'switch'], ride: ['e', 'f', 'ride'], cucumber: ['g', 'cucumber']
};

export class InputManager {
  constructor(root = document) {
    this.root = root;
    this.keys = new Set();
    this.justPressed = new Set();
    this.axes = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.movement = {x:0,y:0,magnitude:0};
    this.lookDelta = {x:0,y:0};
    this.knob = root.querySelector('#stick-knob');
    this.pointer = { id: null, x: 0, y: 0, active: false };
    this.stickPointerId = null;
    this.cameraPointerId = null;
    this.touchDevice = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.buttonState = new Set();
    this.bindKeyboard();
    this.bindPointerControls();
    this.bindMobileButtons();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      if(event.target.closest?.('.modal-shell'))return;
      const key = event.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
      if (!this.keys.has(key)) this.justPressed.add(key);
      this.keys.add(key);
    }, { passive: false });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.reset());
  }

  reset() {
    this.keys.clear();
    this.buttonState.clear();
    this.justPressed.clear();
    this.look.x=this.look.y=this.axes.x=this.axes.y=0;
    this.stickPointerId=this.cameraPointerId=null;
    this.knob.style.transform='none';
  }

  bindPointerControls() {
    const stickZone = document.querySelector('#stick-zone');
    const cameraZone = document.querySelector('#camera-zone');
    if (!stickZone || !cameraZone) return;
    const updateStick = (event) => {
      const rect = stickZone.getBoundingClientRect();
      const radius = Math.min(rect.width, rect.height) * 0.5;
      const dx = event.clientX - (rect.left + rect.width * 0.5);
      const dy = event.clientY - (rect.top + rect.height * 0.5);
      const distance = Math.hypot(dx, dy);
      const scale = distance > radius ? radius / distance : 1;
      const deadZone = radius * 0.12;
      const strength = clamp((distance-deadZone)/(radius-deadZone),0,1)/Math.max(distance,1);
      this.axes.x = dx*strength;
      this.axes.y = dy*strength;
      this.knob.style.transform = `translate(${dx * scale*.72}px, ${dy * scale*.72}px)`;
    };
    const resetStick = () => {
      this.stickPointerId = null;
      this.axes.x = 0;
      this.axes.y = 0;
      const knob = document.querySelector('#stick-knob');
      if (knob) knob.style.transform = 'translate(0, 0)';
    };
    stickZone.addEventListener('pointerdown', (event) => {
      if(this.stickPointerId!==null) return;
      this.stickPointerId = event.pointerId;
      stickZone.setPointerCapture(event.pointerId);
      updateStick(event);
    });
    stickZone.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.stickPointerId) updateStick(event);
    });
    stickZone.addEventListener('pointerup', (event) => {
      if (event.pointerId === this.stickPointerId) resetStick();
    });
    stickZone.addEventListener('lostpointercapture', event=>{if(this.stickPointerId===event.pointerId) resetStick();});

    cameraZone.addEventListener('pointerdown', (event) => {
      if(this.cameraPointerId!==null) return;
      this.cameraPointerId = event.pointerId;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      cameraZone.setPointerCapture(event.pointerId);
    });
    cameraZone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.cameraPointerId) return;
      this.look.x += (event.clientX - this.pointer.x) * 0.008;
      this.look.y += (event.clientY - this.pointer.y) * 0.006;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
    });
    cameraZone.addEventListener('lostpointercapture', event=>{if(event.pointerId===this.cameraPointerId) this.cameraPointerId=null;});
  }

  bindMobileButtons() {
    document.querySelectorAll('[data-control]').forEach((button) => {
      const control = button.dataset.control;
      const press = (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.buttonState.add(control);
        this.justPressed.add(control);
      };
      const release = () => this.buttonState.delete(control);
      button.addEventListener('pointerdown', press, { passive: false });
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
  }

  isDown(action) {
    if (this.buttonState.has(action)) return true;
    if (action === 'sprint' && this.touchDevice && Math.hypot(this.axes.x, this.axes.y) > 0.85) return true;
    for(const key of keysByAction[action]) if(this.keys.has(key)) return true;
    return false;
  }

  consume(action) {
    let pressed=false;
    for(const key of keysByAction[action]) if(this.justPressed.delete(key)) pressed=true;
    return pressed;
  }

  getMoveVector() {
    let x = this.axes.x;
    let y = this.axes.y;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('forward')) y -= 1;
    if (this.isDown('backward')) y += 1;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    this.movement.x=x;
    this.movement.y=y;
    this.movement.magnitude=Math.min(1,length);
    return this.movement;
  }

  consumeLook() {
    const look = this.lookDelta;
    look.x=this.look.x;
    look.y=this.look.y;
    this.look.x = 0;
    this.look.y = 0;
    return look;
  }

  endFrame() {
    this.justPressed.clear();
  }
}
