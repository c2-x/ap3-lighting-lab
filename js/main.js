import { createState, resetCamera } from './state.js';
import { createMaterials, createSceneObjects } from './scene.js';
import { Renderer } from './renderer.js';
import { setupInteractions } from './interaction.js';
import { createUI } from './ui.js';
import { multiply, transformPoint } from '../Common/MV.js';

const canvas = document.getElementById('scene');
const state = createState();
const materials = createMaterials();
const objects = createSceneObjects();
const materialDefaults = structuredClone(materials);
let renderer, ui;

function resetAll() {
  Object.assign(state, createState());
  for (const key of Object.keys(materials)) Object.assign(materials[key], structuredClone(materialDefaults[key]));
  ui.refresh();
}

async function start() {
  try {
    renderer = new Renderer(canvas, objects, materials, state);
    await renderer.loadResources();
    let dirty = false, scheduled = 0;
    function invalidate() {
      dirty = true;
      if (!scheduled) scheduled = requestAnimationFrame(frame);
    }
    function frame() {
      scheduled = 0;
      if (!dirty) return;
      dirty = false;
      renderer.render();
      document.getElementById('fps').textContent = `${(renderer.getStats().triangles / 1000).toFixed(1)}K TRIANGLES`;
      document.getElementById('render-status').textContent = state.compareBlinn ? 'LIVE · SPLIT VIEW' : 'LIVE · PHONG';
    }
    ui = createUI(state, objects, materials, {
      onChange: invalidate,
      onSelect(id) { invalidate(); if (id) ui.notify(`已拾取：${objects.find(object => object.id === id)?.name}`); },
      onResetCamera() { resetCamera(state); invalidate(); },
      onResetAll: resetAll
    });
    setupInteractions(canvas, state, renderer, objects, id => ui.select(id), () => { ui.refresh(); invalidate(); });
    canvas.addEventListener('pointermove', invalidate);
    canvas.addEventListener('pointerdown', invalidate);
    canvas.addEventListener('wheel', invalidate, { passive: true });
    window.addEventListener('resize', invalidate);
    // resetAll 已通过 UI 回调调用；这里显式安排一次重绘。
    document.getElementById('reset-all').addEventListener('click', invalidate);
    const preset = new URLSearchParams(location.search).get('preset');
    if (['ambient', 'diffuse', 'specular', 'full'].includes(preset)) {
      state.selectedId = 'clay';
      state.ambientEnabled = preset === 'ambient' || preset === 'full';
      state.diffuseEnabled = preset === 'diffuse' || preset === 'full';
      state.specularEnabled = preset === 'specular' || preset === 'full';
    } else if (preset === 'compare') {
      state.selectedId = 'vase'; state.compareBlinn = true;
    } else if (preset === 'shadow') {
      state.selectedId = 'clay';
      document.querySelector('[data-tab="lighting"]').click();
    } else if (preset === 'normal-off') {
      state.selectedId = 'pedestal'; state.normalMapEnabled = false;
      document.querySelector('[data-tab="extensions"]').click();
    }
    ui.refresh();
    renderer.render();
    document.getElementById('render-status').textContent = 'LIVE · PHONG';
    document.getElementById('fps').textContent = `${(renderer.getStats().triangles / 1000).toFixed(1)}K TRIANGLES`;
    document.getElementById('loading').classList.add('done');

    window.__AP3__ = {
      ready: true, state, materials, objects, renderer,
      select: id => ui.select(id), refresh: () => ui.refresh(), resetAll: () => { resetAll(); invalidate(); }, invalidate,
      getStats: () => renderer.getStats(),
      getObjectScreenPosition(id) {
        const object = objects.find(item => item.id === id);
        if (!object?.center) return null;
        const camera = renderer.getCamera(canvas.clientWidth / canvas.clientHeight);
        const ndc = transformPoint(multiply(camera.projection, camera.view), object.center);
        return { x: (ndc[0] + 1) * 0.5 * canvas.clientWidth, y: (1 - ndc[1]) * 0.5 * canvas.clientHeight, visible: ndc[2] >= -1 && ndc[2] <= 1 };
      },
      pickAt: (x, y) => renderer.pick(x, y)
    };
  } catch (error) {
    console.error(error);
    const loading = document.getElementById('loading');
    loading.innerHTML = `<b>场景初始化失败</b><small>${error.message}</small>`;
    document.getElementById('render-status').textContent = 'ERROR';
  }
}

start();
