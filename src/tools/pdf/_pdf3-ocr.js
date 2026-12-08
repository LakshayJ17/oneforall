// Tesseract worker for pdf3 (OCR PDF). Worker + engine are served from our bundle; language data comes from the CDN.
// (Mirrors utils/ocr.js, which does not export its worker factory.)
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import coreLstm from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import coreSimdLstm from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import coreRelaxedLstm from 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js?url';

export const LANGS = [
  ['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'],
  ['nld', 'Dutch'], ['pol', 'Polish'], ['tur', 'Turkish'], ['swe', 'Swedish'], ['dan', 'Danish'], ['nor', 'Norwegian'], ['fin', 'Finnish'],
  ['ces', 'Czech'], ['ron', 'Romanian'], ['hun', 'Hungarian'], ['ell', 'Greek'], ['rus', 'Russian'], ['ukr', 'Ukrainian'],
  ['ara', 'Arabic'], ['heb', 'Hebrew'], ['fas', 'Persian'], ['hin', 'Hindi'], ['ben', 'Bengali'], ['tam', 'Tamil'], ['tel', 'Telugu'],
  ['mar', 'Marathi'], ['guj', 'Gujarati'], ['pan', 'Punjabi'], ['urd', 'Urdu'], ['tha', 'Thai'], ['vie', 'Vietnamese'], ['ind', 'Indonesian'],
  ['msa', 'Malay'], ['chi_sim', 'Chinese (Simplified)'], ['chi_tra', 'Chinese (Traditional)'], ['jpn', 'Japanese'], ['kor', 'Korean'],
];

/** Languages whose text the standard PDF fonts (WinAnsi) can encode. */
export const LATIN = new Set(['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'nld', 'swe', 'dan', 'nor', 'fin', 'ind', 'msa']);

const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const RELAXED = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]);
const abs = (u) => new URL(u, location.href).href;

function pickCore() {
  const v = (b) => { try { return WebAssembly.validate(b); } catch { return false; } };
  return abs(v(RELAXED) ? coreRelaxedLstm : v(SIMD) ? coreSimdLstm : coreLstm);
}

export async function createOcrWorker(langs, logger) {
  const { createWorker } = await import('tesseract.js');
  return createWorker(langs, 1, { workerPath: abs(workerUrl), corePath: pickCore(), logger });
}
