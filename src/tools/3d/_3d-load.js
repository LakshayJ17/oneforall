// Shared 3D model loading + measurement for the 3D viewer and converter (three.js).
// Loaders are imported lazily per format. Companion files (MTL, BIN, textures) dropped together
// with a model are resolved through a LoadingManager URL modifier - nothing is fetched from the network.
import * as THREE from 'three';

export const MODEL_EXTS = ['stl', 'obj', 'glb', 'gltf', 'ply', 'fbx', '3mf', 'dae', '3ds'];
export const AUX_EXTS = ['mtl', 'bin', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tga'];
export const MODEL_ACCEPT = [...MODEL_EXTS, ...AUX_EXTS].map((e) => `.${e}`).join(',');
export const FORMAT_LABEL = { stl: 'STL', obj: 'OBJ', glb: 'GLB', gltf: 'glTF', ply: 'PLY', fbx: 'FBX', '3mf': '3MF', dae: 'Collada (DAE)', '3ds': '3DS' };

// 1×1 transparent PNG used for textures that were referenced but not provided (avoids network requests).
const BLANK_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export const extOf = (name) => {
  const m = /\.([^.]+)$/.exec(name || '');
  return m ? m[1].toLowerCase() : '';
};

/** Split dropped files into model files and companion files. */
export function splitFiles(files) {
  const models = [];
  const aux = [];
  for (const f of files) {
    const e = extOf(f.name);
    if (MODEL_EXTS.includes(e)) models.push(f);
    else aux.push(f);
  }
  return { models, aux };
}

const baseOf = (u) => {
  let s = String(u).split(/[?#]/)[0];
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  return s.split(/[\\/]/).pop().toLowerCase();
};

/**
 * Build a LoadingManager that maps referenced file names to the dropped companion files.
 * Returns { manager, missing:Set, revoke() }.
 */
function makeManager(files) {
  const urls = new Map();
  const made = [];
  for (const f of files) {
    const u = URL.createObjectURL(f);
    made.push(u);
    urls.set(f.name.toLowerCase(), u);
    urls.set(baseOf(f.name), u);
  }
  const missing = new Set();
  const st = { total: 0, loaded: 0, waiters: [] };
  const flush = () => { if (st.loaded >= st.total) { const w = st.waiters; st.waiters = []; w.forEach((r) => r()); } };
  const manager = new THREE.LoadingManager(
    () => flush(),
    (url, loaded, total) => { st.loaded = loaded; st.total = Math.max(st.total, total); flush(); },
  );
  manager.onError = () => {};
  manager.itemStart = ((orig) => (url) => { st.total++; orig.call(manager, url); })(manager.itemStart);
  manager.setURLModifier((url) => {
    if (/^(data|blob):/i.test(url)) return url;
    const hit = urls.get(baseOf(url));
    if (hit) return hit;
    missing.add(baseOf(url));
    // Never reach out to the network or our own server for model resources.
    return /\.(png|jpe?g|gif|webp|bmp|tga|ktx2?|dds|tiff?)$/i.test(baseOf(url)) ? BLANK_PNG : 'data:application/octet-stream;base64,';
  });
  /** Resolves when every resource requested so far has finished (or after a timeout). */
  const idle = () => new Promise((resolve) => {
    setTimeout(() => { if (st.loaded >= st.total) resolve(); else { st.waiters.push(resolve); setTimeout(resolve, 15000); } }, 30);
  });
  return { manager, missing, idle, revoke: () => made.forEach((u) => URL.revokeObjectURL(u)) };
}

const defaultMaterial = (opts = {}) => new THREE.MeshStandardMaterial({ color: 0x8aa4c8, metalness: 0.1, roughness: 0.65, side: THREE.DoubleSide, ...opts });

function meshFromGeometry(geometry, name, { pointCloud = false } = {}) {
  if (!geometry.attributes.position || !geometry.attributes.position.count) throw new Error('The file contains no geometry.');
  const hasFaces = !pointCloud && (geometry.index ? geometry.index.count >= 3 : geometry.attributes.position.count >= 3);
  if (!geometry.attributes.normal && hasFaces) geometry.computeVertexNormals();
  const vc = !!geometry.attributes.color;
  const obj = hasFaces
    ? new THREE.Mesh(geometry, defaultMaterial(vc ? { vertexColors: true, color: 0xffffff } : {}))
    : new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.01, vertexColors: vc, color: vc ? 0xffffff : 0x4f46e5, sizeAttenuation: true }));
  obj.name = name;
  return obj;
}

/**
 * Load a model file (plus companion files) into a THREE.Object3D.
 * Returns { object, format, warnings: string[] }.
 */
export async function loadModel(file, aux = []) {
  const ext = extOf(file.name);
  const name = file.name.replace(/\.[^.]+$/, '');
  const warnings = [];
  const { manager, missing, idle, revoke } = makeManager([file, ...aux]);
  let object;
  try {
    switch (ext) {
      case 'stl': {
        const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
        const geo = new STLLoader(manager).parse(await file.arrayBuffer());
        object = meshFromGeometry(geo, name);
        break;
      }
      case 'ply': {
        const { PLYLoader } = await import('three/examples/jsm/loaders/PLYLoader.js');
        const geo = new PLYLoader(manager).parse(await file.arrayBuffer());
        // PLYLoader only builds an index when the file has a face element; without it this is a point cloud.
        object = meshFromGeometry(geo, name, { pointCloud: !geo.index });
        if (object.isPoints) warnings.push('This PLY file is a point cloud (no faces).');
        break;
      }
      case 'obj': {
        const text = await file.text();
        const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
        const loader = new OBJLoader(manager);
        const libs = [...text.matchAll(/^\s*mtllib\s+(.+?)\s*$/gm)].map((m) => m[1]);
        if (libs.length) {
          const mtlFile = aux.find((f) => libs.some((l) => baseOf(l) === f.name.toLowerCase())) || aux.find((f) => extOf(f.name) === 'mtl');
          if (mtlFile) {
            const { MTLLoader } = await import('three/examples/jsm/loaders/MTLLoader.js');
            const mtl = new MTLLoader(manager).parse(await mtlFile.text(), '');
            mtl.preload();
            loader.setMaterials(mtl);
          } else {
            warnings.push(`Materials file "${libs[0]}" was not included; drop it together with the OBJ to see colors and textures.`);
          }
        }
        object = loader.parse(text);
        object.name = name;
        // OBJ without MTL gets a flat white material by default; use our nicer default.
        object.traverse((o) => {
          if (o.isMesh && !libs.length) o.material = defaultMaterial();
          if (o.isMesh && o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        });
        break;
      }
      case 'glb':
      case 'gltf': {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const loader = new GLTFLoader(manager);
        try {
          const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
          loader.setMeshoptDecoder(MeshoptDecoder);
        } catch { /* optional */ }
        const data = ext === 'glb' ? await file.arrayBuffer() : await file.text();
        if (ext === 'gltf' && /KHR_draco_mesh_compression/.test(data)) throw new Error('This glTF uses Draco compression, which is not supported here.');
        let gltf;
        try {
          gltf = await loader.parseAsync(data, '');
        } catch (e) {
          if (/draco/i.test(String(e && e.message))) throw new Error('This model uses Draco compression, which is not supported here.');
          throw e;
        }
        object = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!object) throw new Error('The glTF file has no scene.');
        object.name = object.name || name;
        break;
      }
      case 'fbx': {
        const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
        object = new FBXLoader(manager).parse(await file.arrayBuffer(), '');
        object.name = object.name || name;
        break;
      }
      case '3mf': {
        const { ThreeMFLoader } = await import('three/examples/jsm/loaders/3MFLoader.js');
        object = new ThreeMFLoader(manager).parse(await file.arrayBuffer());
        object.name = object.name || name;
        break;
      }
      case 'dae': {
        const { ColladaLoader } = await import('three/examples/jsm/loaders/ColladaLoader.js');
        const res = new ColladaLoader(manager).parse(await file.text(), '');
        if (!res || !res.scene) throw new Error('The Collada file could not be read.');
        object = res.scene;
        object.name = object.name || name;
        break;
      }
      case '3ds': {
        const { TDSLoader } = await import('three/examples/jsm/loaders/TDSLoader.js');
        object = new TDSLoader(manager).parse(await file.arrayBuffer(), '');
        object.name = object.name || name;
        break;
      }
      default:
        throw new Error(`"${file.name}" is not a supported 3D format.`);
    }
  } catch (e) {
    revoke();
    const m = (e && e.message) || String(e);
    if (/not a supported|Draco|no geometry|no scene|could not be read/i.test(m)) throw e;
    throw new Error(`Could not read "${file.name}" as ${FORMAT_LABEL[ext] || ext.toUpperCase()}: ${m}`);
  }
  // Give textures time to decode before we revoke their blob URLs.
  await idle();
  setTimeout(revoke, 30000);
  if (missing.size) {
    const list = [...missing].filter(Boolean).slice(0, 5);
    if (list.length) warnings.push(`Missing companion file${list.length > 1 ? 's' : ''}: ${list.join(', ')}. Drop ${list.length > 1 ? 'them' : 'it'} together with the model.`);
  }
  let meshes = 0;
  object.traverse((o) => { if (o.isMesh || o.isPoints) meshes++; });
  if (!meshes) throw new Error(`"${file.name}" contains no meshes.`);
  object.updateMatrixWorld(true);
  return { object, format: ext, warnings };
}

/* ------------------------------------------------------------------ */
/* Measurements                                                        */
/* ------------------------------------------------------------------ */

/**
 * Compute stats in world space: vertices, triangles, bounding box, surface area,
 * volume (signed tetrahedra) and whether every mesh is closed (each edge shared by exactly two faces).
 */
export function measure(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  let vertices = 0, triangles = 0, area = 0, volume = 0, points = 0;
  let hasPoints = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cr = new THREE.Vector3();
  const meshes = [];
  object.traverse((o) => {
    if (o.isPoints && o.geometry?.attributes.position) { points += o.geometry.attributes.position.count; hasPoints = true; return; }
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry;
    const tc = g.index ? Math.floor(g.index.count / 3) : Math.floor(g.attributes.position.count / 3);
    meshes.push([o, tc]);
    triangles += tc;
    vertices += g.attributes.position.count;
  });
  // Edge-manifold check on positions welded across the whole model (parts split by material still count
  // as one surface). Skipped for huge meshes to keep the UI responsive.
  const doEdges = triangles > 0 && triangles <= 1_500_000;
  const diag = box.isEmpty() ? 1 : box.getSize(new THREE.Vector3()).length() || 1;
  const eps = diag * 1e-7;
  const weld = doEdges ? new Map() : null;
  const edges = doEdges ? new Map() : null;
  let nextId = 0;
  const idOf = (v) => {
    const k = `${Math.round(v.x / eps)},${Math.round(v.y / eps)},${Math.round(v.z / eps)}`;
    let id = weld.get(k);
    if (id === undefined) { id = nextId++; weld.set(k, id); }
    return id;
  };
  for (const [o, triCount] of meshes) {
    const g = o.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const m = o.matrixWorld;
    const ids = doEdges ? new Int32Array(pos.count) : null;
    if (doEdges) for (let i = 0; i < pos.count; i++) ids[i] = idOf(a.fromBufferAttribute(pos, i).applyMatrix4(m));
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      ab.subVectors(b, a); ac.subVectors(c, a);
      area += cr.crossVectors(ab, ac).length() / 2;
      volume += a.dot(cr.crossVectors(b, c)) / 6;
      if (doEdges) {
        const p0 = ids[i0], p1 = ids[i1], p2 = ids[i2];
        if (p0 === p1 || p1 === p2 || p0 === p2) continue; // degenerate
        for (const [p, q] of [[p0, p1], [p1, p2], [p2, p0]]) {
          const key = p < q ? p * 4294967296 + q : q * 4294967296 + p;
          edges.set(key, (edges.get(key) || 0) + 1);
        }
      }
    }
  }
  let closed = doEdges && !hasPoints;
  if (closed) for (const n of edges.values()) if (n !== 2) { closed = false; break; }
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return {
    vertices, triangles, points, area, volume: Math.abs(volume),
    closed,
    closedKnown: triangles === 0 || doEdges,
    box, size,
  };
}

/** Dispose all GPU resources of an object tree. */
export function disposeObject(object) {
  if (!object) return;
  object.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of Object.keys(m)) {
        const v = m[k];
        if (v && v.isTexture) v.dispose();
      }
      m.dispose();
    }
  });
}

export const UNITS = { mm: { label: 'mm', toMm: 1 }, cm: { label: 'cm', toMm: 10 }, m: { label: 'm', toMm: 1000 }, in: { label: 'in', toMm: 25.4 } };

export function fmtNum(n, digits = 2) {
  if (!Number.isFinite(n)) return '-';
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e7 || abs < 1e-3)) return n.toExponential(3);
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}
