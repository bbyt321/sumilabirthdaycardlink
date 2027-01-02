import {clamp, distance, projection, zoomAt} from './projection.js';

function gesture(pointers) {
  const [first, second] = pointers.values();
  if (!second) return {center: first, span: 1};
  return {
    center: [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2],
    span: Math.max(10, distance(first, second))
  };
}

export function bindGestures(canvas, bounds, redraw, tap) {
  const [left, top, right, bottom] = bounds;
  const pointers = new Map();
  let view, start;
  function set(center, scale) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const min = Math.min(width / (right - left), height / (bottom - top));
    const [x, z] = center;
    view = projection(width, height, [clamp(x, left, right), clamp(z, top, bottom)], clamp(scale, min, 5));
    redraw();
  }
  function change(from, to, factor) {
    const min = Math.min(view.width / (right - left), view.height / (bottom - top));
    const scale = clamp(view.scale * factor, min, 5);
    set(zoomAt(view, from, to, scale), scale);
  }
  function zoom(factor, focus = [view.width / 2, view.height / 2]) {
    change(focus, focus, factor);
  }
  function local(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !view) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const point = local(event);
    pointers.set(event.pointerId, point);
    start = pointers.size === 1 ? point : null;
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const point = local(event);
    if (start && distance(start, point) < 6) return;
    start = null;
    const before = gesture(pointers);
    pointers.set(event.pointerId, point);
    const after = gesture(pointers);
    change(before.center, after.center, after.span / before.span);
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (start && event.type === 'pointerup') {
      const point = local(event);
      if (distance(start, point) < 6) tap(point, view.unproject(...point));
    }
    start = null;
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, release);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-clamp(event.deltaY, -240, 240) * .003), local(event));
  }, {passive: false});
  canvas.addEventListener('keydown', event => {
    const step = {ArrowUp: [0, -50], ArrowDown: [0, 50], ArrowLeft: [-50, 0], ArrowRight: [50, 0]}[event.key];
    if (step) change(step, [0, 0], 1);
    else if (event.key === '+' || event.key === '=') zoom(1.5);
    else if (event.key === '-') zoom(1 / 1.5);
    else if (event.key === 'Enter') tap([view.width / 2, view.height / 2], view.center);
    else return;
    event.preventDefault();
  });
  new ResizeObserver(() => {
    if (view && canvas.clientWidth) set(view.center, view.scale);
  }).observe(canvas);
  return {
    get view() { return view; }, set, zoom,
    reset() { pointers.clear(); start = null; }
  };
}
