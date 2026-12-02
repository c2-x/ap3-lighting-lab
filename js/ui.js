export function createUI(state, objects, materials, callbacks) {
  const $ = id => document.getElementById(id);
  const defaults = structuredClone(materials);
  const refreshers = [];
  let toastTimer;
  const notify = text => {
    $('toast').textContent = text; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1800);
  };
  const selectedObject = () => objects.find(object => object.id === state.selectedId && object.selectable);
  const selectedMaterial = () => {
    const object = selectedObject();
    return object ? materials[object.primaryMaterial] : null;
  };

  const nav = $('object-nav');
  objects.filter(object => object.selectable).forEach(object => {
    const button = document.createElement('button');
    button.dataset.object = object.id;
    button.style.setProperty('--swatch', materials[object.primaryMaterial].diffuse);
    button.innerHTML = `<i></i>${object.name}`;
    button.addEventListener('click', () => select(object.id));
    nav.appendChild(button);
  });

  function bindRange(id, read, write, format = value => value.toFixed(2)) {
    const input = $(id), output = $(`${id}-value`);
    const update = () => { const value = read(); input.value = value; output.textContent = format(value); };
    input.addEventListener('input', () => { write(Number(input.value)); output.textContent = format(Number(input.value)); callbacks.onChange(); });
    refreshers.push(update); update();
  }
  function bindCheck(id, read, write) {
    const input = $(id);
    input.addEventListener('change', () => { write(input.checked); callbacks.onChange(); });
    refreshers.push(() => { input.checked = read(); });
  }

  bindRange('material-specular', () => selectedMaterial()?.specularStrength ?? 0, value => { const m = selectedMaterial(); if (m) m.specularStrength = value; });
  bindRange('material-shininess', () => selectedMaterial()?.shininess ?? 2, value => { const m = selectedMaterial(); if (m) m.shininess = value; }, value => Math.round(value));
  bindRange('material-opacity', () => materials.glass.opacity, value => { materials.glass.opacity = value; });
  bindRange('ambient-strength', () => state.ambientStrength, value => { state.ambientStrength = value; });
  bindRange('dir-intensity', () => state.dirIntensity, value => { state.dirIntensity = value; });
  bindRange('dir-azimuth', () => state.dirAzimuth, value => { state.dirAzimuth = value; }, value => `${Math.round(value)}°`);
  bindRange('dir-elevation', () => state.dirElevation, value => { state.dirElevation = value; }, value => `${Math.round(value)}°`);
  bindRange('point-intensity', () => state.pointIntensity, value => { state.pointIntensity = value; }, value => value.toFixed(1));
  bindRange('shadow-bias', () => state.shadow.bias, value => { state.shadow.bias = value; }, value => value.toFixed(4));
  bindRange('shadow-ortho', () => state.shadow.orthoSize, value => { state.shadow.orthoSize = value; }, value => `${value.toFixed(1)} m`);
  bindRange('shadow-near', () => state.shadow.near, value => { state.shadow.near = Math.min(value, state.shadow.far - 1); }, value => value.toFixed(1));
  bindRange('shadow-far', () => state.shadow.far, value => { state.shadow.far = Math.max(value, state.shadow.near + 1); }, value => `${Math.round(value)} m`);
  bindRange('normal-strength', () => state.normalStrength, value => { state.normalStrength = value; });
  bindCheck('ambient-enabled', () => state.ambientEnabled, value => { state.ambientEnabled = value; });
  bindCheck('diffuse-enabled', () => state.diffuseEnabled, value => { state.diffuseEnabled = value; });
  bindCheck('specular-enabled', () => state.specularEnabled, value => { state.specularEnabled = value; });
  bindCheck('shadows-enabled', () => state.shadowsEnabled, value => { state.shadowsEnabled = value; });
  bindCheck('shadow-pcf', () => state.shadow.pcf, value => { state.shadow.pcf = value; });
  bindCheck('normal-enabled', () => state.normalMapEnabled, value => { state.normalMapEnabled = value; });
  bindCheck('glass-enabled', () => state.glassEnabled, value => { state.glassEnabled = value; });
  bindCheck('compare-blinn', () => state.compareBlinn, value => { state.compareBlinn = value; });

  $('material-diffuse').addEventListener('input', event => {
    const material = selectedMaterial(); if (material) material.diffuse = event.target.value;
    $('material-diffuse-value').textContent = event.target.value.toUpperCase();
    $('selected-swatch').style.background = event.target.value;
    callbacks.onChange();
  });
  $('shadow-resolution').addEventListener('change', event => { state.shadow.resolution = Number(event.target.value); callbacks.onChange(); });
  $('reset-material').addEventListener('click', () => {
    const object = selectedObject(); if (!object) return;
    Object.assign(materials[object.primaryMaterial], structuredClone(defaults[object.primaryMaterial]));
    refresh(); notify(`已恢复${object.name}的默认材质`);
  });
  $('reset-camera').addEventListener('click', () => { callbacks.onResetCamera(); notify('已恢复默认全景视角'); });
  $('reset-all').addEventListener('click', () => { callbacks.onResetAll(); notify('场景、材质与相机均已恢复默认设置'); });

  document.querySelectorAll('.tabs button').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(item => item.classList.toggle('active', item === button));
    document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.toggle('active', panel.dataset.panel === button.dataset.tab));
  }));
  const openHelp = () => $('help').showModal();
  $('help-button').addEventListener('click', openHelp); $('footer-help').addEventListener('click', openHelp);
  $('close-help').addEventListener('click', () => $('help').close());
  $('help').addEventListener('click', event => { if (event.target === $('help')) $('help').close(); });

  function select(id) { state.selectedId = id; refresh(); callbacks.onSelect(id); }
  function refresh() {
    const object = selectedObject(), material = selectedMaterial();
    document.querySelectorAll('#object-nav button').forEach(button => button.classList.toggle('active', button.dataset.object === state.selectedId));
    $('selected-index').textContent = object ? String(object.pickId).padStart(2, '0') : '—';
    $('selected-english').textContent = object?.english || 'NO SELECTION';
    $('selected-name').textContent = object?.name || '未选择物体';
    $('selected-description').textContent = object?.description || '单击场景中的展品或底部对象栏，即可拾取并调整它的材质。';
    $('selected-swatch').style.background = material?.diffuse || '#aaaaaa';
    $('material-diffuse').value = material?.diffuse || '#aaaaaa';
    $('material-diffuse-value').textContent = (material?.diffuse || '#AAAAAA').toUpperCase();
    $('material-opacity-group').hidden = object?.id !== 'glass';
    $('shadow-resolution').value = state.shadow.resolution;
    $('compare-labels').hidden = !state.compareBlinn;
    refreshers.forEach(update => update());
    for (const id of ['material-diffuse', 'material-specular', 'material-shininess', 'reset-material']) $(id).disabled = !material;
  }
  refresh();
  return { refresh, select, notify };
}
