import { defineConfig } from 'vite';
import sitePlugin from './build/site-plugin.js';

// BASE_PATH: set when deploying under a sub-path (e.g. BASE_PATH=/tools/). SITE_URL: public origin for sitemap/canonical URLs.
// On Vercel, SITE_URL falls back to the project's production domain, which Vercel provides at build time.
const base = process.env.BASE_PATH || '/';
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.SITE_URL || (vercelUrl ? `https://${vercelUrl}` : '');

export default defineConfig({
  base,
  plugins: [sitePlugin({ siteUrl })],
  optimizeDeps: {
    include: ['jszip', 'pptxgenjs', 'xlsx', 'jspdf', 'jspdf-autotable', 'mammoth/mammoth.browser.js', 'marked', 'dompurify', 'docx', 'pdfjs-dist', '@cantoo/pdf-lib', 'lucide', 'qrcode', 'jsqr', 'spark-md5', 'gifenc', 'heic2any', 'html2canvas', 'tesseract.js', 'js-yaml', 'fast-xml-parser', 'smol-toml', 'utif', 'ag-psd', 'jsbarcode', '@zxing/browser', '@zxing/library', 'imagetracerjs', 'opentype.js', 'three', 'pkijs', 'asn1js', 'node-forge', 'fast-formula-parser', 'upng-js', '@cantoo/fontkit', 'latex.js'],
    // ffmpeg.wasm spawns its own worker; pre-bundling breaks the worker URL.
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
});
