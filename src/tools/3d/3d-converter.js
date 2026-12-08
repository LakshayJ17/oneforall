import './_3d.css';
import { simpleTool, h, field, select, checkbox, numberInput, baseName } from '../../ui.js';
import { MODEL_ACCEPT, FORMAT_LABEL, splitFiles, loadModel, measure, disposeObject, UNITS, extOf, fmtNum } from './_3d-load.js';
import { OUT_FORMATS, prepare, exportModel } from './_3d-export.js';

const UNIT_OPTS = [['', 'No conversion'], ...Object.entries(UNITS).map(([k, u]) => [k, u.label])];

export async function mount(root) {
  simpleTool(root, {
    accept: MODEL_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose 3D models',
    dropHint: 'STL, OBJ, GLB/glTF, PLY, FBX, 3MF, DAE, 3DS. Add MTL, BIN and texture files together with their model.',
    describe: (f) => FORMAT_LABEL[extOf(f.name)] || 'companion file',
    actionLabel: 'Convert models',
    // `to` is preset by conversion landing pages (e.g. stl-to-obj); keep the key name.
    defaults: { to: 'stl', binary: true, scale: 1, fromUnit: '', toUnit: '', up: 'keep', center: 'none', merge: false },
    options(state) {
      const o = state.opts;
      const binBox = checkbox('Binary file (smaller; recommended)', o.binary, (v) => { o.binary = v; });
      const binWrap = h('div', {}, binBox);
      const sync = () => { binWrap.hidden = !['stl', 'ply'].includes(o.to); };
      sync();
      return h('div', {},
        field('Convert to', select(OUT_FORMATS, o.to, (v) => { o.to = v; sync(); })),
        binWrap,
        h('div', { class: 'row' },
          field('Scale', numberInput(o.scale, { min: 0.000001, step: 'any', onChange: (v) => { o.scale = Number.isFinite(v) && v > 0 ? v : 1; } })),
          field('Units: from', select(UNIT_OPTS, o.fromUnit, (v) => { o.fromUnit = v; })),
          field('to', select(UNIT_OPTS, o.toUnit, (v) => { o.toUnit = v; }))),
        h('div', { class: 'row' },
          field('Up axis', select([['keep', 'Keep as is'], ['z-up', 'Y-up → Z-up (for 3D printing / CAD)'], ['y-up', 'Z-up → Y-up (for games / web)']], o.up, (v) => { o.up = v; })),
          field('Position', select([['none', 'Keep'], ['center', 'Center at origin'], ['floor', 'Center and place on floor']], o.center, (v) => { o.center = v; }))),
        checkbox('Merge all parts into one mesh', o.merge, (v) => { o.merge = v; }),
        h('p', { class: 'field-hint' }, 'Unit conversion rescales the model, e.g. from inches to millimeters multiplies sizes by 25.4. STL and PLY keep geometry only; OBJ, GLB and glTF also keep colors and textures where possible.'));
    },
    async run(state, status) {
      const o = state.opts;
      const { models, aux } = splitFiles(state.files);
      if (!models.length) throw new Error('Add at least one 3D model (STL, OBJ, GLB, glTF, PLY, FBX, 3MF, DAE or 3DS). MTL, BIN and image files are only companions.');
      if ((o.fromUnit && !o.toUnit) || (!o.fromUnit && o.toUnit)) throw new Error('Choose both units for unit conversion, or set both to "No conversion".');
      const unitFactor = o.fromUnit && o.toUnit ? UNITS[o.fromUnit].toMm / UNITS[o.toUnit].toMm : 1;
      const items = [];
      for (let i = 0; i < models.length; i++) {
        const f = models[i];
        status.busy(`Converting ${f.name} (${i + 1}/${models.length})...`, i / models.length);
        let loaded;
        try {
          loaded = await loadModel(f, aux);
        } catch (e) { throw new Error(models.length > 1 ? `${f.name}: ${e.message}` : e.message); }
        try {
          const rootObj = await prepare(loaded.object, { scale: o.scale, unitFactor, up: o.up, center: o.center, merge: o.merge });
          const m = measure(rootObj);
          const base = baseName(f.name);
          const out = await exportModel(rootObj, o.to, base, { binary: o.binary });
          const note = `${m.triangles.toLocaleString()} triangles · ${fmtNum(m.size.x)} × ${fmtNum(m.size.y)} × ${fmtNum(m.size.z)}${o.toUnit ? ` ${UNITS[o.toUnit].label}` : ''}`;
          out.forEach((it, k) => items.push({ ...it, note: k === 0 ? note : (it.name.endsWith('.mtl') ? 'materials' : 'texture'), preview: false }));
          if (loaded.warnings.length) items[items.length - out.length].note += ` · ${loaded.warnings[0]}`;
          if (o.merge) disposeObject(rootObj);
        } finally {
          disposeObject(loaded.object);
        }
      }
      return { items, zipName: 'converted-models.zip' };
    },
  });
}
