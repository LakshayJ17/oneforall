import './_3d.css';
import { h, button, select, checkbox, colorInput, dropzone, createStatus, errorMessage, download, baseName, icon } from '../../ui.js';
import { MODEL_ACCEPT, MODEL_EXTS, FORMAT_LABEL, splitFiles, loadModel, measure, disposeObject, UNITS, fmtNum, extOf } from './_3d-load.js';

const LIGHTING = [
  ['studio', 'Studio'],
  ['soft', 'Soft'],
  ['dramatic', 'Dramatic'],
  ['normals', 'Surface normals'],
  ['clay', 'Clay (no textures)'],
];

export async function mount(root) {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

  const status = createStatus();
  const state = { unit: 'mm', lighting: 'studio', wire: false, grid: true, axes: false, bg: '#eef0f6', color: '#8aa4c8', flat: false };
  let renderer = null, scene = null, camera = null, controls = null, ro = null;
  let model = null, modelName = 'model', stats = null;
  let gridHelper = null, axesHelper = null;
  const lights = [];
  const originalMaterials = new Map();
  let overrideMat = null;
  let raf = 0;

  const canvasWrap = h('div', { class: 't3-stage' });
  const infoBox = h('div', { class: 't3-info' });
  const warnBox = h('div', { class: 'note warn', hidden: true });
  const nameEl = h('div', { class: 't3-name' });
  const hint = h('div', { class: 't3-hint' }, 'Drag to rotate · Right-drag or Shift-drag to pan · Scroll to zoom');

  const start = dropzone({
    accept: MODEL_ACCEPT, multiple: true, label: 'Choose a 3D model',
    hint: 'STL, OBJ (+MTL & textures), GLB/glTF (+BIN & textures), PLY, FBX, 3MF, DAE, 3DS. Select companion files together with the model.',
    onFiles: open,
  });
  const again = dropzone({ accept: MODEL_ACCEPT, multiple: true, compact: true, label: 'Open another model', onFiles: open });

  const unitSel = select(Object.entries(UNITS).map(([k, u]) => [k, u.label]), state.unit, (v) => { state.unit = v; renderInfo(); });
  const lightSel = select(LIGHTING, state.lighting, (v) => { state.lighting = v; applyLook(); });
  const bgInput = colorInput(state.bg, (v) => { state.bg = v; if (scene) { scene.background = new THREE.Color(v); requestRender(); } });
  const colorIn = colorInput(state.color, (v) => { state.color = v; applyLook(); });

  const toolbar = h('div', { class: 't3-toolbar' },
    nameEl,
    h('div', { class: 't3-tools' },
      button('Reset view', () => fitCamera(), { variant: 'ghost', iconName: 'Focus', class: 'btn btn-ghost btn-sm' }),
      checkbox('Wireframe', state.wire, (v) => { state.wire = v; applyLook(); }),
      checkbox('Flat shading', state.flat, (v) => { state.flat = v; applyLook(); }),
      checkbox('Grid', state.grid, (v) => { state.grid = v; if (gridHelper) gridHelper.visible = v; requestRender(); }),
      checkbox('Axes', state.axes, (v) => { state.axes = v; if (axesHelper) axesHelper.visible = v; requestRender(); }),
      button('Screenshot', screenshot, { variant: 'secondary', iconName: 'Camera', class: 'btn btn-secondary btn-sm' })));

  const side = h('div', { class: 't3-side' },
    h('div', { class: 't3-panel' },
      h('h4', {}, 'Display'),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Lighting'), lightSel),
      h('div', { class: 'row' },
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Background'), bgInput),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Model color'), colorIn)),
      h('p', { class: 'field-hint' }, 'Model color applies to parts without their own colors or textures, and to Clay mode.')),
    h('div', { class: 't3-panel' },
      h('div', { class: 't3-panel-head' }, h('h4', {}, 'Model info'), h('label', { class: 't3-unit' }, 'Units', unitSel)),
      infoBox),
    warnBox);

  const view = h('div', { class: 't3-view', hidden: true },
    toolbar,
    h('div', { class: 't3-main' }, h('div', { class: 't3-stage-wrap' }, canvasWrap, hint), side),
    again);

  root.append(h('div', { class: 'tool-work t3-root' }, start, status.el, view));

  function requestRender() {
    if (!renderer || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; renderer.render(scene, camera); });
  }

  function ensureRenderer() {
    if (renderer) return;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch (e) {
      throw new Error('3D graphics (WebGL) are not available in this browser, so the model can\'t be displayed.');
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasWrap.append(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(state.bg);
    camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change', requestRender);
    controls.screenSpacePanning = true;
    ro = new ResizeObserver(resize);
    ro.observe(canvasWrap);
  }

  function resize() {
    if (!renderer) return;
    const w = Math.max(1, canvasWrap.clientWidth);
    const hgt = Math.max(1, canvasWrap.clientHeight);
    renderer.setSize(w, hgt, false);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
    requestRender();
  }

  function setLights() {
    for (const l of lights) { scene.remove(l); if (l.dispose) l.dispose(); }
    lights.length = 0;
    const add = (l) => { lights.push(l); scene.add(l); return l; };
    const r = stats ? Math.max(stats.size.x, stats.size.y, stats.size.z) || 1 : 1;
    const dir = (color, intensity, x, y, z) => { const l = add(new THREE.DirectionalLight(color, intensity)); l.position.set(x * r, y * r, z * r); return l; };
    switch (state.lighting) {
      case 'soft':
        add(new THREE.HemisphereLight(0xffffff, 0xb0b4c0, 2.2));
        dir(0xffffff, 0.8, 1, 2, 1.5);
        break;
      case 'dramatic':
        add(new THREE.AmbientLight(0xffffff, 0.15));
        dir(0xfff1dc, 3.2, 2, 3, 1);
        dir(0x7aa2ff, 1.0, -2, 0.5, -1.5);
        break;
      default: // studio, clay
        add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.4));
        dir(0xffffff, 1.8, 1.5, 2.5, 2);
        dir(0xffffff, 0.6, -2, 1, -1.5);
        dir(0xffffff, 0.35, 0, -2, 0);
    }
  }

  function applyLook() {
    if (!model) return;
    if (overrideMat) { overrideMat.dispose(); overrideMat = null; }
    const normalMat = state.lighting === 'normals' ? new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, flatShading: state.flat, wireframe: state.wire }) : null;
    const clayMat = state.lighting === 'clay' ? new THREE.MeshStandardMaterial({ color: state.color, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, flatShading: state.flat, wireframe: state.wire }) : null;
    overrideMat = normalMat || clayMat;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (!originalMaterials.has(o)) originalMaterials.set(o, o.material);
      const orig = originalMaterials.get(o);
      if (normalMat) { o.material = normalMat; return; }
      if (clayMat) { o.material = clayMat; return; }
      o.material = orig;
      for (const m of Array.isArray(orig) ? orig : [orig]) {
        m.wireframe = state.wire;
        if ('flatShading' in m && m.flatShading !== state.flat) { m.flatShading = state.flat; m.needsUpdate = true; }
        if (m.userData.t3Default) m.color.set(state.color);
      }
    });
    setLights();
    requestRender();
  }

  function fitCamera() {
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = sphere.radius || 1;
    const fov = (camera.fov * Math.PI) / 180;
    const dist = (r / Math.sin(fov / 2)) * 1.15;
    const dirv = new THREE.Vector3(1, 0.75, 1.2).normalize();
    camera.position.copy(sphere.center).addScaledVector(dirv, dist);
    camera.near = Math.max(dist / 1000, r / 1000);
    camera.far = dist * 100;
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    controls.update();
    requestRender();
  }

  function placeHelpers() {
    if (gridHelper) { scene.remove(gridHelper); gridHelper.geometry.dispose(); gridHelper.material.dispose(); }
    if (axesHelper) { scene.remove(axesHelper); axesHelper.geometry.dispose(); axesHelper.material.dispose(); }
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, size.y) || 1;
    const step = Math.pow(10, Math.floor(Math.log10(span)));
    const gsize = Math.ceil((span * 2) / step) * step;
    gridHelper = new THREE.GridHelper(gsize, Math.min(200, Math.round(gsize / step) * 2), 0x9aa0b4, 0xc9cdd9);
    const c = box.getCenter(new THREE.Vector3());
    gridHelper.position.set(c.x, box.min.y, c.z);
    gridHelper.visible = state.grid;
    axesHelper = new THREE.AxesHelper(span * 0.75);
    axesHelper.position.copy(box.min);
    axesHelper.visible = state.axes;
    scene.add(gridHelper, axesHelper);
  }

  function clearModel() {
    if (model) {
      // Restore real materials first so disposeObject frees them (not just the shared override).
      model.traverse((o) => { if (o.isMesh && originalMaterials.has(o)) o.material = originalMaterials.get(o); });
      scene.remove(model);
      disposeObject(model);
    }
    if (overrideMat) { overrideMat.dispose(); overrideMat = null; }
    originalMaterials.clear();
    model = null;
  }

  async function open(files) {
    const { models, aux } = splitFiles(files);
    if (!models.length) {
      status.error(`None of these files is a 3D model. Supported: ${MODEL_EXTS.map((e) => e.toUpperCase()).join(', ')}.`);
      return;
    }
    const file = models[0];
    status.busy(`Loading ${file.name}...`);
    try {
      view.hidden = false;
      ensureRenderer();
      const res = await loadModel(file, aux);
      clearModel();
      model = res.object;
      model.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          // Materials we created for colorless formats follow the "Model color" picker.
          if (m && m.isMeshStandardMaterial && !m.map && !m.vertexColors && m.color && m.color.getHex() === 0x8aa4c8) m.userData.t3Default = true;
        }
      });
      scene.add(model);
      modelName = baseName(file.name);
      stats = measure(model);
      nameEl.replaceChildren(icon('Box', 18), h('span', { class: 't3-fname', title: file.name }, file.name),
        h('span', { class: 'pill' }, FORMAT_LABEL[extOf(file.name)] || extOf(file.name).toUpperCase()));
      const warn = [...res.warnings];
      if (models.length > 1) warn.push(`Showing ${file.name}. Open the other models one at a time.`);
      warnBox.hidden = !warn.length;
      warnBox.replaceChildren(...warn.map((w) => h('div', {}, w)));
      placeHelpers();
      applyLook();
      start.hidden = true;
      resize();
      fitCamera();
      renderInfo();
      status.clear();
    } catch (e) {
      console.warn(e);
      if (!model) view.hidden = true;
      status.error(errorMessage(e));
    }
  }

  function renderInfo() {
    if (!stats) return;
    const u = UNITS[state.unit].label;
    const rows = [
      ['Dimensions', `${fmtNum(stats.size.x)} × ${fmtNum(stats.size.y)} × ${fmtNum(stats.size.z)} ${u}`],
      ['Width (X)', `${fmtNum(stats.size.x)} ${u}`],
      ['Height (Y)', `${fmtNum(stats.size.y)} ${u}`],
      ['Depth (Z)', `${fmtNum(stats.size.z)} ${u}`],
      ['Triangles', stats.triangles.toLocaleString()],
      ['Vertices', stats.vertices.toLocaleString()],
    ];
    if (stats.points) rows.push(['Points', stats.points.toLocaleString()]);
    if (stats.triangles) {
      rows.push(['Surface area', `${fmtNum(stats.area)} ${u}²`]);
      if (stats.closed) {
        const mm3 = stats.volume * UNITS[state.unit].toMm ** 3;
        rows.push(['Volume', `${fmtNum(stats.volume)} ${u}³ (${fmtNum(mm3 / 1000)} cm³)`]);
        rows.push(['Watertight', 'Yes']);
      } else {
        rows.push(['Volume', stats.closedKnown ? 'Not available: the mesh is not closed' : 'Not computed for very large meshes']);
        rows.push(['Watertight', stats.closedKnown ? 'No (has open edges)' : 'Unknown']);
      }
    }
    infoBox.replaceChildren(h('table', { class: 't3-table' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v))))),
      h('p', { class: 'field-hint' }, 'Sizes are in the model\'s own units. Pick the unit the file was made in; most STL files use millimeters.'));
  }

  async function screenshot() {
    if (!renderer || !model) return;
    renderer.render(scene, camera);
    const blob = await new Promise((r) => renderer.domElement.toBlob(r, 'image/png'));
    if (blob) download(blob, `${modelName}-3d.png`);
  }

  return () => {
    if (raf) cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    clearModel();
    if (gridHelper) { gridHelper.geometry.dispose(); gridHelper.material.dispose(); }
    if (axesHelper) { axesHelper.geometry.dispose(); axesHelper.material.dispose(); }
    if (controls) controls.dispose();
    if (renderer) { renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); renderer.domElement.remove(); }
    renderer = null;
  };
}
