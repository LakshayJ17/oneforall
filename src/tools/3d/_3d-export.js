// 3D export helpers: transform (scale/units/up-axis/center/merge) and writers for STL, OBJ+MTL, PLY, GLB, glTF.
import * as THREE from 'three';

export const OUT_FORMATS = [
  ['stl', 'STL (3D printing)'],
  ['obj', 'OBJ + MTL'],
  ['glb', 'GLB (binary glTF)'],
  ['gltf', 'glTF (JSON, embedded)'],
  ['ply', 'PLY'],
];

/**
 * Wrap the model in a root group and apply the requested transform.
 * opts: { scale, fromUnit, toUnit, up: 'keep'|'z-up'|'y-up', center: 'none'|'center'|'floor', merge }
 */
export async function prepare(object, { scale = 1, unitFactor = 1, up = 'keep', center = 'none', merge = false } = {}) {
  let content = object;
  if (merge) content = await mergeMeshes(object);
  const root = new THREE.Group();
  root.name = object.name || 'model';
  const inner = new THREE.Group();
  inner.add(content);
  if (up === 'z-up') inner.rotation.x = Math.PI / 2; // Y-up source → Z-up
  else if (up === 'y-up') inner.rotation.x = -Math.PI / 2; // Z-up source → Y-up
  const s = (Number(scale) || 1) * (Number(unitFactor) || 1);
  inner.scale.setScalar(s);
  root.add(inner);
  root.updateMatrixWorld(true);
  if (center !== 'none') {
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      // "floor" puts the model on the build plate of the output's up axis.
      const floorAxis = up === 'z-up' ? 'z' : 'y';
      const off = c.clone().negate();
      if (center === 'floor') off[floorAxis] = -box.min[floorAxis];
      inner.position.add(off);
      root.updateMatrixWorld(true);
    }
  }
  return root;
}

/** Merge every mesh into one (world transforms baked). Keeps position/normal (+uv when all have it). */
async function mergeMeshes(object) {
  const { mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
  object.updateMatrixWorld(true);
  const geos = [];
  let allUv = true;
  object.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) allUv = false;
    geos.push(g);
  });
  if (!geos.length) throw new Error('There are no meshes to merge.');
  const keep = allUv ? ['position', 'normal', 'uv'] : ['position', 'normal'];
  for (const g of geos) {
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    g.clearGroups();
  }
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error('These meshes could not be merged.');
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0xb8bcc8, roughness: 0.7 }));
  mesh.name = object.name || 'merged';
  return mesh;
}

function hasFaces(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; });
  return n >= 3;
}

/** Export the prepared root. Returns [{ name, blob }]. */
export async function exportModel(root, to, base, { binary = true } = {}) {
  switch (to) {
    case 'stl': {
      if (!hasFaces(root)) throw new Error('This model has no surfaces (it is a point cloud), so it cannot be saved as STL.');
      const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js');
      const out = new STLExporter().parse(root, { binary });
      const blob = binary ? new Blob([out.buffer ? new Uint8Array(out.buffer, out.byteOffset, out.byteLength) : out], { type: 'model/stl' }) : new Blob([out], { type: 'model/stl' });
      return [{ name: `${base}.stl`, blob }];
    }
    case 'ply': {
      const { PLYExporter } = await import('three/examples/jsm/exporters/PLYExporter.js');
      // parse() returns the result synchronously; its onDone callback waits for requestAnimationFrame,
      // which never fires in a background tab, so don't rely on it.
      const out = new PLYExporter().parse(root, null, { binary });
      if (!out || (out.byteLength === 0 && !out.length)) throw new Error('Nothing to export.');
      return [{ name: `${base}.ply`, blob: new Blob([out], { type: 'application/octet-stream' }) }];
    }
    case 'glb':
    case 'gltf': {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const out = await new GLTFExporter().parseAsync(root, { binary: to === 'glb', embedImages: true, onlyVisible: false });
      if (to === 'glb') return [{ name: `${base}.glb`, blob: new Blob([out], { type: 'model/gltf-binary' }) }];
      return [{ name: `${base}.gltf`, blob: new Blob([JSON.stringify(out)], { type: 'model/gltf+json' }) }];
    }
    case 'obj':
      return writeObj(root, base);
    default:
      throw new Error(`Unknown output format "${to}".`);
  }
}

/* ------------------------------------------------------------------ */
/* OBJ + MTL writer (with materials, groups and exportable textures)  */
/* ------------------------------------------------------------------ */

const safeName = (s, fallback) => (String(s || '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || fallback);

async function textureToPng(tex) {
  const img = tex && tex.image;
  if (!img) return null;
  const w = img.width || img.naturalWidth || img.videoWidth;
  const hgt = img.height || img.naturalHeight || img.videoHeight;
  if (!w || !hgt) return null;
  try {
    const c = document.createElement('canvas');
    c.width = w; c.height = hgt;
    const ctx = c.getContext('2d');
    if (img.data && !(img instanceof ImageBitmap) && !(img instanceof HTMLImageElement) && !(img instanceof HTMLCanvasElement)) {
      // DataTexture: raw RGBA bytes.
      if (img.data.length !== w * hgt * 4) return null;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer.slice(0)), w, hgt), 0, 0);
    } else {
      ctx.drawImage(img, 0, 0);
    }
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  } catch { return null; }
}

async function writeObj(root, base) {
  root.updateMatrixWorld(true);
  const lines = [`# Exported by OneForAll`, `mtllib ${base}.mtl`];
  const mtl = ['# Exported by OneForAll'];
  const files = [];
  const matNames = new Map(); // material → name
  const used = new Set();
  const texNames = new Map();
  let vOff = 0, vtOff = 0, vnOff = 0;
  let objCount = 0;
  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();

  async function materialName(m) {
    if (!m) return null;
    if (matNames.has(m)) return matNames.get(m);
    let n = safeName(m.name, `material_${matNames.size + 1}`);
    while (used.has(n)) n += '_';
    used.add(n);
    matNames.set(m, n);
    const col = m.color ? m.color.clone() : new THREE.Color(0xcccccc);
    const rgb = { r: 0, g: 0, b: 0 };
    col.getRGB(rgb, THREE.SRGBColorSpace);
    mtl.push('', `newmtl ${n}`, `Kd ${rgb.r.toFixed(4)} ${rgb.g.toFixed(4)} ${rgb.b.toFixed(4)}`, 'Ka 0.0000 0.0000 0.0000', 'Ks 0.1000 0.1000 0.1000', 'Ns 10', 'illum 2');
    const opacity = m.transparent ? m.opacity : 1;
    if (opacity < 1) mtl.push(`d ${opacity.toFixed(4)}`);
    if (m.map) {
      let tn = texNames.get(m.map);
      if (!tn) {
        const png = await textureToPng(m.map);
        if (png) {
          tn = `${base}_texture${texNames.size + 1}.png`;
          texNames.set(m.map, tn);
          files.push({ name: tn, blob: png });
        }
      }
      if (tn) mtl.push(`map_Kd ${tn}`);
    }
    return n;
  }

  const meshes = [];
  root.traverse((o) => { if ((o.isMesh || o.isPoints) && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry;
    const pos = g.attributes.position;
    const nor = o.isMesh ? g.attributes.normal : null;
    const uv = g.attributes.uv;
    const idx = g.index;
    objCount++;
    lines.push(`o ${safeName(o.name, `object_${objCount}`)}`);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      lines.push(`v ${fmt(v.x)} ${fmt(v.y)} ${fmt(v.z)}`);
    }
    if (uv) for (let i = 0; i < uv.count; i++) lines.push(`vt ${fmt(uv.getX(i))} ${fmt(uv.getY(i))}`);
    if (nor) {
      normalMatrix.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < nor.count; i++) {
        nrm.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize();
        lines.push(`vn ${fmt(nrm.x)} ${fmt(nrm.y)} ${fmt(nrm.z)}`);
      }
    }
    if (o.isPoints) {
      const ids = [];
      for (let i = 0; i < pos.count; i++) ids.push(vOff + i + 1);
      for (let i = 0; i < ids.length; i += 64) lines.push(`p ${ids.slice(i, i + 64).join(' ')}`);
    } else {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const total = idx ? idx.count : pos.count;
      const groups = g.groups && g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
      // A det<0 transform (mirroring) flips winding; keep faces outward.
      const flip = o.matrixWorld.determinant() < 0;
      for (const grp of groups) {
        const mName = await materialName(mats[grp.materialIndex] || mats[0]);
        if (mName) lines.push(`usemtl ${mName}`);
        const end = Math.min(total, grp.start + grp.count);
        for (let t = grp.start; t + 2 < end; t += 3) {
          const a = idx ? idx.getX(t) : t;
          const b = idx ? idx.getX(t + 1) : t + 1;
          const c = idx ? idx.getX(t + 2) : t + 2;
          const tri = flip ? [a, c, b] : [a, b, c];
          lines.push('f ' + tri.map((k) => {
            const vi = vOff + k + 1;
            const ti = uv ? vtOff + k + 1 : '';
            const ni = nor ? vnOff + k + 1 : '';
            return nor ? `${vi}/${ti}/${ni}` : uv ? `${vi}/${ti}` : `${vi}`;
          }).join(' '));
        }
      }
    }
    vOff += pos.count;
    if (uv) vtOff += uv.count;
    if (nor) vnOff += nor.count;
  }
  if (!meshes.length) throw new Error('Nothing to export.');
  return [
    { name: `${base}.obj`, blob: new Blob([lines.join('\n') + '\n'], { type: 'text/plain' }) },
    { name: `${base}.mtl`, blob: new Blob([mtl.join('\n') + '\n'], { type: 'text/plain' }) },
    ...files,
  ];
}

const fmt = (n) => {
  if (!Number.isFinite(n)) return '0';
  const s = n.toFixed(6);
  return s.indexOf('.') >= 0 ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
};
