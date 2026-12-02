import { resetCamera } from './state.js';

export function setupInteractions(canvas, state, renderer, objects, onSelect, onRefresh) {
  let pointer = null;
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointer) return;
    const dx = event.clientX - pointer.lastX, dy = event.clientY - pointer.lastY;
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 4) pointer.moved = true;
    if (pointer.moved) {
      state.camera.theta -= dx * 0.006;
      state.camera.phi = Math.max(0.08, Math.min(1.35, state.camera.phi + dy * 0.005));
    }
    pointer.lastX = event.clientX; pointer.lastY = event.clientY;
  });
  canvas.addEventListener('pointerup', event => {
    if (!pointer) return;
    if (!pointer.moved) {
      const rect = canvas.getBoundingClientRect();
      onSelect(renderer.pick(event.clientX - rect.left, event.clientY - rect.top));
    }
    pointer = null;
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    state.camera.radius = Math.max(5.5, Math.min(30, state.camera.radius * Math.exp(event.deltaY * 0.001)));
  }, { passive: false });

  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    const key = event.key.toLowerCase();
    if (key === 'a') state.ambientEnabled = !state.ambientEnabled;
    else if (key === 'd') state.diffuseEnabled = !state.diffuseEnabled;
    else if (key === 's') state.specularEnabled = !state.specularEnabled;
    else if (key === 'n') state.normalMapEnabled = !state.normalMapEnabled;
    else if (key === 'g') state.glassEnabled = !state.glassEnabled;
    else if (key === 'b') state.compareBlinn = !state.compareBlinn;
    else if (key === 'r') resetCamera(state);
    else if (key === 'escape') onSelect(null);
    else if (/^[1-7]$/.test(key)) {
      const object = objects.filter(item => item.selectable)[Number(key) - 1];
      if (object) onSelect(object.id);
    } else return;
    onRefresh();
  });
}
