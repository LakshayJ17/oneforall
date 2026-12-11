// Which file types each tool accepts - powers "drop any file" suggestions and "Continue with another tool".
// '*' = works with any file. Tools that take no input file (generators, recorders) are omitted.

const IMG = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'svg', 'ico'];
const RASTER = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'];
const VID = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', '3gp', 'flv', 'wmv', 'mpeg', 'mpg', 'ts', 'mts', 'ogv'];
const AUD = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wma', 'aiff', 'aif', 'amr', 'weba'];
const XLS = ['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv'];
const TXT = ['txt', 'md', 'markdown', 'csv', 'log'];
const ARC = ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'iso', 'cab', 'cpio'];
const M3D = ['stl', 'obj', 'glb', 'gltf', 'ply', 'fbx', '3mf', 'dae', '3ds'];
const PDF = ['pdf'];

export const TOOL_INPUTS = {
  // PDF
  'merge-pdf': PDF, 'split-pdf': PDF, 'organize-pdf': PDF, 'remove-pages': PDF, 'extract-pages': PDF, 'rotate-pdf': PDF,
  'compress-pdf': PDF, 'pdf-to-image': PDF, 'image-to-pdf': [...RASTER, 'svg'], 'pdf-page-numbers': PDF, 'watermark-pdf': PDF, 'sign-pdf': PDF,
  'protect-pdf': PDF, 'unlock-pdf': PDF, 'crop-pdf': PDF, 'grayscale-pdf': PDF, 'pdf-to-text': PDF, 'pdf-to-word': PDF,
  'pdf-to-ppt': PDF, 'pdf-metadata': PDF, 'edit-pdf': PDF, 'fill-pdf-form': PDF, 'redact-pdf': PDF, 'compare-pdf': PDF,
  'ocr-pdf': PDF, 'scan-to-pdf': RASTER, 'html-to-pdf': ['html', 'htm'], 'pdf-header-footer': PDF, 'flatten-pdf': PDF,
  'pdf-to-excel': PDF, 'pdf-to-html': PDF, 'extract-pdf-images': PDF, 'n-up-pdf': PDF, 'resize-pdf': PDF,
  'alternate-mix-pdf': PDF, 'remove-blank-pages': PDF, 'repair-pdf': PDF, 'pdf-to-tiff': PDF, 'pdf-bookmarks': PDF,
  'pdf-to-pdfa': PDF, 'digital-signature': PDF, 'verify-signature': PDF,
  // Image
  'compress-image': IMG, 'resize-image': IMG, 'crop-image': IMG, 'rotate-image': IMG, 'convert-image': IMG,
  'heic-to-jpg': ['heic', 'heif'], 'watermark-image': IMG, 'image-editor': IMG, 'remove-exif': ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'tif', 'tiff'],
  'combine-images': IMG, 'gif-maker': IMG, 'favicon-generator': IMG, 'svg-to-png': ['svg'], 'image-to-base64': IMG,
  'color-picker': IMG, 'remove-background': RASTER, 'blur-face': RASTER, 'upscale-image': RASTER, 'meme-generator': RASTER,
  'add-text-image': RASTER, 'image-splitter': RASTER, 'drawing-reference-grid': RASTER, 'image-border': RASTER, 'image-compare': RASTER, 'image-to-svg': RASTER,
  'exif-viewer': ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'tif', 'tiff'], 'change-dpi': ['jpg', 'jpeg', 'png', 'heic', 'heif'],
  'passport-photo': RASTER, 'image-to-ascii': RASTER, 'tiff-psd-converter': ['tif', 'tiff', 'psd', 'tga', ...RASTER],
  // Video
  'convert-video': VID, 'compress-video': VID, 'trim-video': VID, 'video-to-gif': VID, 'video-to-audio': VID, 'mute-video': VID,
  'resize-video': VID, 'rotate-video': VID, 'video-speed': VID, 'merge-videos': VID, 'video-to-images': VID, 'crop-video': VID,
  'watermark-video': VID, 'add-audio-to-video': VID, 'loop-video': VID, 'reverse-video': VID, 'video-volume': VID,
  'gif-to-mp4': ['gif'], 'images-to-video': RASTER, 'gif-editor': ['gif'], 'add-subtitles': VID, 'remove-logo': VID,
  'media-info': [...VID, ...AUD, 'gif'],
  // Audio
  'convert-audio': [...AUD, ...VID], 'trim-audio': AUD, 'audio-volume': AUD, 'audio-speed': AUD, 'merge-audio': AUD,
  'audio-pitch': AUD, 'reverse-audio': AUD, 'audio-equalizer': AUD, 'noise-reduction': AUD, 'remove-silence': AUD,
  'vocal-remover': AUD, 'audio-channels': AUD, 'ringtone-maker': AUD, 'audio-to-video': AUD, 'waveform-image': AUD,
  'bpm-detector': AUD, 'transcribe-audio': [...AUD, ...VID], 'stem-splitter': AUD, 'ai-voice': ['txt'],
  // Docs
  'word-to-pdf': ['docx'], 'word-to-html': ['docx'], 'excel-to-pdf': XLS, 'excel-to-csv': XLS, 'csv-to-excel': ['csv', 'tsv', 'json', 'txt'],
  'ppt-extract': ['pptx'], 'images-to-ppt': RASTER, 'markdown-converter': ['md', 'markdown', 'txt'], 'text-to-pdf': ['txt', 'md', 'log', 'csv'],
  'ppt-to-pdf': ['pptx'], 'markdown-to-word': ['md', 'markdown', 'txt', 'html', 'htm'], 'odt-converter': ['odt'], 'rtf-converter': ['rtf', 'txt'],
  'epub-converter': ['epub'], 'create-epub': ['docx', 'md', 'markdown', 'txt', 'html', 'htm'], 'merge-excel': XLS, 'split-excel': XLS,
  'file-viewer': '*', 'subtitle-converter': ['srt', 'vtt', 'ass', 'ssa', 'sbv', 'sub'], 'font-converter': ['ttf', 'otf', 'woff', 'woff2'],
  'sqlite-viewer': ['db', 'sqlite', 'sqlite3', 'db3'], 'spreadsheet-editor': XLS, 'markdown-editor': ['md', 'markdown', 'txt'],
  // Archive
  'create-zip': '*', 'extract-zip': ['zip'], 'extract-archive': ARC, 'create-tar': '*', 'convert-archive': ARC.filter((e) => e !== 'zip'),
  // 3D
  '3d-viewer': M3D, '3d-converter': M3D,
  // Utilities & developer
  'ocr': [...RASTER, 'pdf', 'tif', 'tiff'], 'qr-scanner': RASTER, 'qr-file-transfer': '*', 'hash-generator': '*', 'base64': '*', 'json-formatter': ['json'],
  'csv-json': ['csv', 'tsv', 'json'], 'word-counter': TXT, 'sql-insert-generator': ['json', 'ndjson', 'jsonl', 'csv', 'tsv', 'txt'], 'json-tools': ['json', 'txt'], 'thread-splitter': TXT, 'social-character-counter': TXT, 'caption-formatter': TXT, 'repeated-phrase-finder': TXT, 'markdown-toc-generator': ['md', 'markdown', 'mdx', 'txt'], 'text-diff': TXT, 'case-converter': ['txt'], 'file-info': '*',
  'text-cleaner': TXT, 'text-to-speech': ['txt'], 'data-converter': ['json', 'yaml', 'yml', 'xml', 'toml', 'csv'],
  'code-formatter': ['js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'css', 'scss', 'less', 'html', 'htm', 'json', 'md', 'yaml', 'yml', 'graphql'],
  'xml-formatter': ['xml', 'svg'], 'barcode-scanner': RASTER,
  'collage-maker': RASTER, 'social-image-resizer': RASTER, 'screenshot-beautifier': RASTER, 'profile-picture-maker': RASTER,
  'pixelate-image': RASTER, 'color-palette': RASTER, 'round-corners': RASTER, 'sprite-sheet': RASTER, 'photo-filters': RASTER,
  'image-histogram': RASTER, 'contact-sheet': RASTER, 'animated-image-converter': ['gif', 'webp', 'png', 'apng'],
  'file-encryption': '*', 'certificate-decoder': ['pem', 'crt', 'cer', 'der', 'csr'], 'steganography': ['png', 'jpg', 'jpeg', 'webp', 'bmp'],
  'office-metadata-remover': ['docx', 'xlsx', 'pptx', 'pdf'],
  'minifier': ['js', 'mjs', 'css', 'html', 'htm', 'json', 'svg'], 'sql-formatter': ['sql'], 'json-to-code': ['json'],
  'json-viewer': ['json', 'ndjson', 'jsonl'], 'hex-viewer': '*', 'csv-sql': [...XLS, 'json'],
  'parquet-viewer': ['parquet', 'avro', 'arrow', 'feather', 'ndjson', 'jsonl'], 'html-to-markdown': ['html', 'htm', 'md'],
  'diagram-maker': ['mmd', 'mermaid'], 'sitemap-generator': ['xml'], 'html-preview': ['html', 'htm'],
  'sort-lines': TXT, 'find-replace': TXT, 'word-frequency': TXT, 'text-extractor': TXT, 'notepad': ['txt', 'md'],
  'email-viewer': ['eml', 'msg'], 'mbox-viewer': ['mbox'], 'vcard-converter': ['vcf', 'csv', 'xlsx'], 'ics-calendar': ['ics', 'csv', 'xlsx'],
  'gps-converter': ['gpx', 'kml', 'kmz', 'geojson'], 'notebook-viewer': ['ipynb'],
  'resume-checker': ['pdf', 'docx', 'txt', 'md'], 'latex-editor': ['tex', 'ltx'], 'latex-table-generator': XLS, 'readme-generator': ['md', 'markdown', 'json'], 'email-header-analyzer': ['eml', 'txt'], 'email-list-cleaner': ['csv', 'txt', 'xlsx'], 'comic-converter': ['cbz', 'cbr', 'cb7', 'pdf'],
  'font-viewer': ['ttf', 'otf', 'woff', 'woff2'], 'subtitle-editor': ['srt', 'vtt', 'ass', 'ssa', 'sbv', 'sub'],
  'batch-rename': '*', 'duplicate-finder': '*', 'file-splitter': '*',
  'ebook-reader': ['epub', 'mobi', 'azw3', 'azw', 'fb2'], 'ebook-converter': ['mobi', 'azw3', 'azw', 'fb2'],
  'audio-tag-editor': ['mp3', 'm4a', 'flac', 'ogg', 'opus', 'wav'], 'audio-fade': AUD, 'audio-normalizer': AUD, 'spectrogram': AUD,
  'voice-changer': AUD, 'video-filters': VID, 'video-collage': VID, 'extract-subtitles': VID, 'video-thumbnail': VID, 'video-fps': VID,
  'video-fade': VID, 'auto-subtitles': [...VID, ...AUD], 'video-metadata': VID,
  'chart-maker': [...XLS, 'json'], 'flashcard-maker': ['csv', 'tsv', 'txt'], 'text-to-handwriting': ['txt'],
};

export function extOfName(name) {
  const n = (name || '').toLowerCase();
  if (n.endsWith('.tar.gz')) return 'tgz';
  if (n.endsWith('.tar.bz2')) return 'tbz2';
  if (n.endsWith('.tar.xz')) return 'txz';
  const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1) : '';
}

/** Tools that accept this file, specific ones first, then "any file" tools. */
export function toolsForFile(file, tools, preferCat) {
  const ext = extOfName(file.name);
  const specific = [];
  const generic = [];
  for (const t of tools) {
    const acc = TOOL_INPUTS[t.id];
    if (!acc) continue;
    if (acc === '*') generic.push(t);
    else if (ext && acc.includes(ext)) specific.push(t);
  }
  // Rank: tools in the file's "home" category first (e.g. PDF tools for a .pdf).
  const home = preferCat || homeCategory(ext);
  specific.sort((a, b) => (b.cat === home) - (a.cat === home));
  return { ext, specific, generic };
}

export function homeCategory(ext) {
  if (PDF.includes(ext)) return 'pdf';
  if (IMG.includes(ext) || ['psd', 'tga'].includes(ext)) return 'image';
  if (VID.includes(ext)) return 'video';
  if (AUD.includes(ext)) return 'audio';
  if (ARC.includes(ext)) return 'archive';
  if (M3D.includes(ext)) return '3d';
  if (['docx', 'pptx', 'odt', 'rtf', 'tex', 'ltx', 'epub', 'srt', 'vtt', 'ttf', 'otf', 'woff', 'woff2', 'db', 'sqlite', 'eml', 'msg', 'mbox', 'vcf', 'ics', 'gpx', 'kml', 'kmz', 'geojson', 'ipynb', 'cbz', 'cbr', 'cb7', 'mobi', 'azw3', 'azw', 'fb2', ...XLS].includes(ext)) return 'docs';
  if (['json', 'yaml', 'yml', 'xml', 'toml', 'js', 'ts', 'css', 'html', 'sql', 'parquet', 'avro', 'arrow', 'ndjson', 'jsonl'].includes(ext)) return 'dev';
  return 'utils';
}
