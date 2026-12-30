const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class InputManager {
  constructor(root = document) {
    this.root = root;
    this.keys = new Set();
    this.justPressed = new Set();
    this.axes = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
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
      const key = event.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
      if (!this.keys.has(key)) this.justPressed.add(key);
      this.keys.add(key);
    }, { passive: false });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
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
      const normalizedDistance = distance < deadZone ? 0 : (distance - deadZone) / (radius - deadZone);
      this.axes.x = clamp((dx * scale / radius) * normalizedDistance, -1, 1);
      this.axes.y = clamp((dy * scale / radius) * normalizedDistance, -1, 1);
      const knob = document.querySelector('#stick-knob');
      if (knob) knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    };
    const resetStick = () => {
      this.stickPointerId = null;
      this.axes.x = 0;
      this.axes.y = 0;
      const knob = document.querySelector('#stick-knob');
      if (knob) knob.style.transform = 'translate(0, 0)';
    };
    stickZone.addEventListener('pointerdown', (event) => {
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
    stickZone.addEventListener('pointercancel', resetStick);

    cameraZone.addEventListener('pointerdown', (event) => {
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
    cameraZone.addEventListener('pointerup', () => { this.cameraPointerId = null; });
    cameraZone.addEventListener('pointercancel', () => { this.cameraPointerId = null; });
  }

  bindMobileButtons() {
    document.querySelectorAll('[data-control]').forEach((button) => {
      const control = button.dataset.control;
      const press = (event) => {
        event.preventDefault();
        this.buttonState.add(control);
        this.justPressed.add(control);
      };
      const release = () => this.buttonState.delete(control);
      button.addEventListener('pointerdown', press, { passive: false });
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
    });
  }

  isDown(action) {
    const map = {
      forward: ['w', 'arrowup'], backward: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'],
      sprint: ['shift'], jump: [' ', 'spacebar', 'jump'], action: ['b', 'action'], switch: ['c', 'switch'], ride: ['e', 'f', 'ride'], cucumber: ['g', 'cucumber']
    };
    if (this.buttonState.has(action)) return true;
    return (map[action] || [action]).some((key) => this.keys.has(key));
  }

  consume(action) {
    const map = { jump: [' ', 'spacebar', 'jump'], action: ['b', 'action'], switch: ['c', 'switch'], ride: ['e', 'f', 'ride'], cucumber: ['g', 'cucumber'] };
    const keys = map[action] || [action];
    const pressed = keys.some((key) => this.justPressed.has(key));
    keys.forEach((key) => this.justPressed.delete(key));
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
    return { x, y, magnitude: Math.min(1, length) };
  }

  consumeLook() {
    const look = { ...this.look };
    this.look.x = 0;
    this.look.y = 0;
    return look;
  }

  endFrame() {
    this.justPressed.clear();
  }
}
