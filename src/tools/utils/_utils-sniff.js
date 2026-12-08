// Detect a file's real type from its leading bytes ("magic numbers").

const T = (name, ext, mime, exts = [ext], kind = 'other') => ({ name, ext, mime, exts, kind });

const ascii = (b, off, len) => String.fromCharCode(...b.subarray(off, off + len));
const starts = (b, sig, off = 0) => sig.every((v, i) => v == null || b[off + i] === v);
const u32be = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u32le = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

const ODF = {
  'application/vnd.oasis.opendocument.text': T('OpenDocument Text', 'odt', 'application/vnd.oasis.opendocument.text', ['odt'], 'document'),
  'application/vnd.oasis.opendocument.spreadsheet': T('OpenDocument Spreadsheet', 'ods', 'application/vnd.oasis.opendocument.spreadsheet', ['ods'], 'document'),
  'application/vnd.oasis.opendocument.presentation': T('OpenDocument Presentation', 'odp', 'application/vnd.oasis.opendocument.presentation', ['odp'], 'document'),
  'application/vnd.oasis.opendocument.graphics': T('OpenDocument Drawing', 'odg', 'application/vnd.oasis.opendocument.graphics', ['odg'], 'document'),
  'application/epub+zip': T('EPUB e-book', 'epub', 'application/epub+zip', ['epub'], 'document'),
};

/** Synchronous header check. `b` = first bytes (≥ 4 KB recommended). Returns a type or null. */
export function sniffBytes(b) {
  if (b.length < 2) return null;
  // --- documents
  if (starts(b, [0x25, 0x50, 0x44, 0x46])) return T('PDF document', 'pdf', 'application/pdf', ['pdf'], 'pdf');
  if (ascii(b, 0, 5) === '{\\rtf') return T('Rich Text Format', 'rtf', 'application/rtf', ['rtf'], 'document');
  if (starts(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return T('Microsoft Office 97–2003 (DOC/XLS/PPT/MSG)', 'doc', 'application/x-ole-storage', ['doc', 'xls', 'ppt', 'msg', 'dot', 'xlt', 'pot', 'msi', 'vsd', 'pub'], 'document');
  if (ascii(b, 0, 4) === '%!PS') return T('PostScript', 'ps', 'application/postscript', ['ps', 'eps', 'ai'], 'document');
  // --- images
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return T('PNG image', 'png', 'image/png', ['png', 'apng'], 'image');
  if (starts(b, [0xff, 0xd8, 0xff])) return T('JPEG image', 'jpg', 'image/jpeg', ['jpg', 'jpeg', 'jpe', 'jfif'], 'image');
  if (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a') return T('GIF image', 'gif', 'image/gif', ['gif'], 'image');
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return T('WebP image', 'webp', 'image/webp', ['webp'], 'image');
  if (ascii(b, 0, 2) === 'BM' && b.length > 14 && u32le(b, 2) > 0) return T('BMP image', 'bmp', 'image/bmp', ['bmp', 'dib'], 'image');
  if (starts(b, [0x00, 0x00, 0x01, 0x00]) && b[4] > 0) return T('Windows icon', 'ico', 'image/x-icon', ['ico'], 'image');
  if (starts(b, [0x00, 0x00, 0x02, 0x00]) && b[4] > 0) return T('Windows cursor', 'cur', 'image/x-icon', ['cur'], 'image');
  if (ascii(b, 0, 4) === 'II*\0' || ascii(b, 0, 4) === 'MM\0*') return T('TIFF image (or camera RAW)', 'tiff', 'image/tiff', ['tif', 'tiff', 'dng', 'cr2', 'nef', 'arw', 'orf', 'rw2', 'pef', 'srw'], 'image');
  if (ascii(b, 0, 4) === '8BPS') return T('Photoshop document', 'psd', 'image/vnd.adobe.photoshop', ['psd', 'psb'], 'image');
  if (starts(b, [0xff, 0x0a]) || (starts(b, [0, 0, 0, 0x0c]) && ascii(b, 4, 4) === 'JXL ')) return T('JPEG XL image', 'jxl', 'image/jxl', ['jxl'], 'image');
  if (starts(b, [0, 0, 0, 0x0c]) && ascii(b, 4, 4) === 'jP  ') return T('JPEG 2000 image', 'jp2', 'image/jp2', ['jp2', 'j2k', 'jpf', 'jpx'], 'image');
  if (ascii(b, 0, 4) === 'qoif') return T('QOI image', 'qoi', 'image/qoi', ['qoi'], 'image');
  // --- ISO base media (MP4 / MOV / HEIC / AVIF / M4A / 3GP)
  if (ascii(b, 4, 4) === 'ftyp') {
    const brands = [ascii(b, 8, 4)];
    const size = Math.min(u32be(b, 0), b.length);
    for (let o = 16; o + 4 <= size; o += 4) brands.push(ascii(b, o, 4));
    const has = (...xs) => brands.some((x) => xs.includes(x));
    const major = brands[0];
    if (['avif', 'avis'].includes(major) || (major === 'mif1' && has('avif'))) return T('AVIF image', 'avif', 'image/avif', ['avif'], 'image');
    if (['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'].includes(major) || (['mif1', 'msf1'].includes(major) && has('heic', 'heix', 'hevc'))) return T('HEIC image', 'heic', 'image/heic', ['heic', 'heif', 'hif'], 'image');
    if (['mif1', 'msf1'].includes(major)) return T('HEIF image', 'heif', 'image/heif', ['heif', 'heic', 'hif'], 'image');
    if (major === 'qt  ') return T('QuickTime movie', 'mov', 'video/quicktime', ['mov', 'qt'], 'video');
    if (['M4A ', 'M4B ', 'M4P '].includes(major)) return T('MPEG-4 audio', 'm4a', 'audio/mp4', ['m4a', 'm4b', 'm4p', 'mp4', 'aac'], 'audio');
    if (major === 'M4V ' || major === 'M4VH' || major === 'M4VP') return T('MPEG-4 video', 'm4v', 'video/x-m4v', ['m4v', 'mp4'], 'video');
    if (major.startsWith('3g')) return T('3GPP video', '3gp', 'video/3gpp', ['3gp', '3g2', '3gpp'], 'video');
    if (major === 'crx ') return T('Canon RAW (CR3)', 'cr3', 'image/x-canon-cr3', ['cr3'], 'image');
    return T('MPEG-4 video', 'mp4', 'video/mp4', ['mp4', 'm4v', 'mov', 'm4a'], 'video');
  }
  // --- audio / video
  if (starts(b, [0x1a, 0x45, 0xdf, 0xa3])) {
    const head = ascii(b, 0, Math.min(b.length, 64));
    return head.includes('webm') ? T('WebM video', 'webm', 'video/webm', ['webm', 'weba'], 'video') : T('Matroska video', 'mkv', 'video/x-matroska', ['mkv', 'mka', 'mk3d'], 'video');
  }
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return T('WAV audio', 'wav', 'audio/wav', ['wav', 'wave'], 'audio');
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'AVI ') return T('AVI video', 'avi', 'video/x-msvideo', ['avi'], 'video');
  if (ascii(b, 0, 4) === 'FORM' && ['AIFF', 'AIFC'].includes(ascii(b, 8, 4))) return T('AIFF audio', 'aiff', 'audio/aiff', ['aiff', 'aif', 'aifc'], 'audio');
  if (ascii(b, 0, 4) === 'fLaC') return T('FLAC audio', 'flac', 'audio/flac', ['flac'], 'audio');
  if (ascii(b, 0, 4) === 'OggS') {
    const head = ascii(b, 0, Math.min(b.length, 128));
    if (head.includes('OpusHead')) return T('Opus audio (Ogg)', 'opus', 'audio/ogg', ['opus', 'ogg', 'oga'], 'audio');
    if (head.includes('theora')) return T('Ogg video', 'ogv', 'video/ogg', ['ogv', 'ogg'], 'video');
    if (head.includes('FLAC')) return T('FLAC audio (Ogg)', 'oga', 'audio/ogg', ['oga', 'ogg'], 'audio');
    return T('Ogg Vorbis audio', 'ogg', 'audio/ogg', ['ogg', 'oga'], 'audio');
  }
  if (ascii(b, 0, 4) === 'MThd') return T('MIDI audio', 'mid', 'audio/midi', ['mid', 'midi'], 'audio');
  if (ascii(b, 0, 3) === 'FLV') return T('Flash video', 'flv', 'video/x-flv', ['flv'], 'video');
  if (b[0] === 0x47 && b.length > 376 && b[188] === 0x47 && b[376] === 0x47) return T('MPEG transport stream', 'ts', 'video/mp2t', ['ts', 'mts', 'm2ts'], 'video');
  if (starts(b, [0, 0, 1, 0xba])) return T('MPEG program stream', 'mpg', 'video/mpeg', ['mpg', 'mpeg', 'vob'], 'video');
  if (ascii(b, 0, 4) === '#!AM') return T('AMR audio', 'amr', 'audio/amr', ['amr'], 'audio');
  if (ascii(b, 0, 3) === 'ID3') return T('MP3 audio', 'mp3', 'audio/mpeg', ['mp3'], 'audio');
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return T('AAC audio (ADTS)', 'aac', 'audio/aac', ['aac'], 'audio');
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && ((b[1] >> 1) & 3) !== 0 && (b[2] >> 4) !== 0xf) return T('MP3 audio', 'mp3', 'audio/mpeg', ['mp3', 'mp2', 'mpga'], 'audio');
  // --- archives
  if (starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x50, 0x4b, 0x05, 0x06]) || starts(b, [0x50, 0x4b, 0x07, 0x08])) {
    // ODF / EPUB store an uncompressed "mimetype" entry first.
    if (ascii(b, 30, 8) === 'mimetype') {
      const mt = ascii(b, 38, 60).replace(/[^\x20-\x7e].*$/s, '');
      for (const k of Object.keys(ODF)) if (mt.startsWith(k)) return ODF[k];
    }
    return T('ZIP archive', 'zip', 'application/zip', ['zip'], 'archive');
  }
  if (ascii(b, 0, 6) === 'Rar!\x1a\x07') return T('RAR archive', 'rar', 'application/vnd.rar', ['rar'], 'archive');
  if (starts(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return T('7-Zip archive', '7z', 'application/x-7z-compressed', ['7z'], 'archive');
  if (starts(b, [0x1f, 0x8b])) return T('Gzip archive', 'gz', 'application/gzip', ['gz', 'tgz', 'gzip'], 'archive');
  if (ascii(b, 0, 3) === 'BZh') return T('Bzip2 archive', 'bz2', 'application/x-bzip2', ['bz2', 'tbz2', 'tbz'], 'archive');
  if (starts(b, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return T('XZ archive', 'xz', 'application/x-xz', ['xz', 'txz'], 'archive');
  if (starts(b, [0x28, 0xb5, 0x2f, 0xfd])) return T('Zstandard archive', 'zst', 'application/zstd', ['zst', 'zstd'], 'archive');
  if (b.length > 262 && ascii(b, 257, 5) === 'ustar') return T('TAR archive', 'tar', 'application/x-tar', ['tar'], 'archive');
  if (ascii(b, 0, 8) === '!<arch>\n') return ascii(b, 8, 13) === 'debian-binary' ? T('Debian package', 'deb', 'application/vnd.debian.binary-package', ['deb'], 'archive') : T('Unix archive', 'a', 'application/x-archive', ['a', 'lib', 'ar'], 'archive');
  if (starts(b, [0xed, 0xab, 0xee, 0xdb])) return T('RPM package', 'rpm', 'application/x-rpm', ['rpm'], 'archive');
  if (ascii(b, 0, 4) === 'MSCF') return T('Windows cabinet', 'cab', 'application/vnd.ms-cab-compressed', ['cab'], 'archive');
  if (b.length > 0x8006 && ascii(b, 0x8001, 5) === 'CD001') return T('ISO disc image', 'iso', 'application/x-iso9660-image', ['iso'], 'archive');
  // --- executables / binaries
  if (ascii(b, 0, 2) === 'MZ') {
    const pe = b.length > 0x40 ? u32le(b, 0x3c) : 0;
    if (pe && pe + 24 < b.length && ascii(b, pe, 4) === 'PE\0\0') {
      const chars = b[pe + 22] | (b[pe + 23] << 8);
      if (chars & 0x2000) return T('Windows library (DLL)', 'dll', 'application/x-msdownload', ['dll', 'sys', 'ocx', 'cpl'], 'executable');
    }
    return T('Windows executable', 'exe', 'application/vnd.microsoft.portable-executable', ['exe', 'com', 'scr', 'dll', 'sys', 'efi'], 'executable');
  }
  if (starts(b, [0x7f, 0x45, 0x4c, 0x46])) return T('ELF executable (Linux/Unix)', 'elf', 'application/x-elf', ['', 'elf', 'so', 'o', 'bin', 'out'], 'executable');
  if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe].includes(u32be(b, 0))) return T('Mach-O executable (macOS)', 'macho', 'application/x-mach-binary', ['', 'dylib', 'bundle', 'o'], 'executable');
  if (u32be(b, 0) === 0xcafebabe) {
    // Java class files have a major version ≥ 45 here; universal Mach-O binaries have a small arch count.
    const v = (b[6] << 8) | b[7];
    if (v >= 45) return T('Java class file', 'class', 'application/java-vm', ['class'], 'executable');
    return T('Universal Mach-O binary (macOS)', 'macho', 'application/x-mach-binary', ['', 'dylib', 'bundle'], 'executable');
  }
  if (starts(b, [0x00, 0x61, 0x73, 0x6d])) return T('WebAssembly module', 'wasm', 'application/wasm', ['wasm'], 'executable');
  if (starts(b, [0x64, 0x65, 0x78, 0x0a])) return T('Android DEX', 'dex', 'application/octet-stream', ['dex'], 'executable');
  // --- data / fonts
  if (ascii(b, 0, 16) === 'SQLite format 3\0') return T('SQLite database', 'sqlite', 'application/vnd.sqlite3', ['sqlite', 'sqlite3', 'db', 'db3'], 'data');
  if (ascii(b, 0, 4) === 'wOFF') return T('WOFF font', 'woff', 'font/woff', ['woff'], 'font');
  if (ascii(b, 0, 4) === 'wOF2') return T('WOFF2 font', 'woff2', 'font/woff2', ['woff2'], 'font');
  if (ascii(b, 0, 4) === 'OTTO') return T('OpenType font', 'otf', 'font/otf', ['otf'], 'font');
  if (starts(b, [0x00, 0x01, 0x00, 0x00, 0x00])) return T('TrueType font', 'ttf', 'font/ttf', ['ttf', 'ttc'], 'font');
  if (ascii(b, 0, 4) === 'ttcf') return T('TrueType collection', 'ttc', 'font/collection', ['ttc'], 'font');
  if (ascii(b, 0, 4) === 'PAR1') return T('Apache Parquet', 'parquet', 'application/vnd.apache.parquet', ['parquet'], 'data');
  return sniffText(b);
}

function sniffText(b) {
  const len = Math.min(b.length, 4096);
  if (!len) return null;
  let start = 0;
  if (starts(b, [0xef, 0xbb, 0xbf])) start = 3;
  else if (starts(b, [0xff, 0xfe]) || starts(b, [0xfe, 0xff])) return T('Text (UTF-16)', 'txt', 'text/plain', ['txt', 'csv', 'md', 'log', 'xml', 'html', 'json'], 'text');
  let text;
  try {
    // Allow a multi-byte char to be cut at the end of the sample.
    text = new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(start, len), { stream: true });
  } catch {
    return null;
  }
  if (/[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(text)) return null;
  const t = text.trimStart();
  const low = t.slice(0, 1024).toLowerCase();
  if (low.startsWith('<?xml') || low.startsWith('<svg') || low.startsWith('<!doctype svg')) {
    if (low.includes('<svg')) return T('SVG image', 'svg', 'image/svg+xml', ['svg', 'svgz'], 'image');
    return T('XML document', 'xml', 'application/xml', ['xml', 'xsl', 'xslt', 'rss', 'atom', 'plist', 'kml', 'gpx', 'xhtml', 'xaml', 'csproj', 'resx'], 'text');
  }
  if (low.startsWith('<!doctype html') || low.startsWith('<html') || /^<(head|body|meta|div|title)\b/.test(low)) return T('HTML document', 'html', 'text/html', ['html', 'htm', 'xhtml', 'php', 'vue', 'svelte'], 'text');
  if (t.startsWith('#!')) return T('Script', 'sh', 'text/x-shellscript', ['sh', 'bash', 'zsh', 'py', 'pl', 'rb', 'js', 'mjs', '', 'command'], 'text');
  if (/^[{[]/.test(t)) {
    if (b.length <= 4096) { try { JSON.parse(text); return T('JSON data', 'json', 'application/json', ['json', 'geojson', 'map', 'webmanifest', 'jsonld', 'ipynb'], 'text'); } catch { /* not json */ } }
    else if (/^[{[]\s*("|\{|\[|\]|\}|-?\d|true|false|null)/.test(t)) return T('JSON data (probably)', 'json', 'application/json', ['json', 'geojson', 'map', 'webmanifest', 'jsonld', 'ipynb'], 'text');
  }
  if (low.startsWith('begin:vcard')) return T('vCard contact', 'vcf', 'text/vcard', ['vcf', 'vcard'], 'text');
  if (low.startsWith('begin:vcalendar')) return T('iCalendar', 'ics', 'text/calendar', ['ics', 'ical'], 'text');
  return T('Plain text', 'txt', 'text/plain', ['txt', 'text', 'csv', 'tsv', 'md', 'markdown', 'log', 'ini', 'cfg', 'conf', 'yml', 'yaml', 'toml', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'scss', 'less', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'sh', 'bat', 'ps1', 'sql', 'srt', 'vtt', 'json', 'xml', 'html', 'htm', 'svg', 'tex', 'rtf', 'env', 'gitignore', 'dockerfile', 'makefile', 'r', 'swift', 'dart', 'lua', 'pl', 'vue', 'svelte', 'properties', 'lock', 'gradle', ''], 'text');
}

const OOXML = {
  word: T('Word document (DOCX)', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ['docx', 'docm', 'dotx', 'dotm'], 'document'),
  xl: T('Excel workbook (XLSX)', 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ['xlsx', 'xlsm', 'xltx', 'xltm'], 'document'),
  ppt: T('PowerPoint presentation (PPTX)', 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ['pptx', 'pptm', 'potx', 'ppsx'], 'document'),
  visio: T('Visio drawing (VSDX)', 'vsdx', 'application/vnd.ms-visio.drawing', ['vsdx'], 'document'),
};

/**
 * Detect the type of a Blob. For ZIP containers, looks inside to tell DOCX/XLSX/PPTX/JAR/APK/etc. apart.
 * Returns { type, zipEntries? }.
 */
export async function sniffBlob(blob) {
  let head = new Uint8Array(await blob.slice(0, 4096).arrayBuffer());
  // ISO images keep their signature at 32 KB.
  if (blob.size > 0x8006 && head.length === 4096) {
    const iso = new Uint8Array(await blob.slice(0x8001, 0x8006).arrayBuffer());
    if (String.fromCharCode(...iso) === 'CD001') return { type: T('ISO disc image', 'iso', 'application/x-iso9660-image', ['iso'], 'archive') };
  }
  const type = sniffBytes(head);
  if (type && type.ext === 'zip') {
    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(blob);
      const names = Object.keys(zip.files);
      const has = (p) => names.some((n) => n.startsWith(p));
      let t = type;
      if (names.includes('[Content_Types].xml')) {
        if (has('word/')) t = OOXML.word; else if (has('xl/')) t = OOXML.xl; else if (has('ppt/')) t = OOXML.ppt; else if (has('visio/')) t = OOXML.visio;
        else t = T('Office Open XML package', 'zip', 'application/zip', ['zip', 'nupkg', 'xps', 'oxps', '3mf'], 'archive');
      } else if (names.includes('mimetype')) {
        const mt = (await zip.file('mimetype').async('string')).trim();
        if (ODF[mt]) t = ODF[mt];
      } else if (names.includes('AndroidManifest.xml')) t = T('Android app (APK)', 'apk', 'application/vnd.android.package-archive', ['apk', 'aab'], 'archive');
      else if (names.includes('META-INF/MANIFEST.MF')) t = T('Java archive (JAR)', 'jar', 'application/java-archive', ['jar', 'war', 'ear'], 'archive');
      else if (names.some((n) => /^Payload\/[^/]+\.app\//.test(n))) t = T('iOS app (IPA)', 'ipa', 'application/octet-stream', ['ipa'], 'archive');
      else if (names.some((n) => /(^|\/)manifest\.json$/.test(n)) && blob.name && /\.(crx|xpi)$/i.test(blob.name)) t = T('Browser extension', 'xpi', 'application/x-xpinstall', ['xpi', 'crx'], 'archive');
      return { type: t, zipEntries: names.filter((n) => !zip.files[n].dir).map((n) => ({ name: n, size: zip.files[n]._data ? zip.files[n]._data.uncompressedSize : undefined })) };
    } catch {
      return { type };
    }
  }
  return { type };
}

/** Hex dump: offset | 16 hex bytes | ASCII */
export function hexDump(bytes, base = 0) {
  const lines = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const row = bytes.subarray(i, i + 16);
    const hexs = [...row].map((x) => x.toString(16).padStart(2, '0'));
    const hexPart = (hexs.slice(0, 8).join(' ') + '  ' + hexs.slice(8).join(' ')).padEnd(49, ' ');
    const asc = [...row].map((x) => (x >= 0x20 && x < 0x7f ? String.fromCharCode(x) : '.')).join('');
    lines.push(`${(base + i).toString(16).padStart(8, '0')}  ${hexPart} |${asc}|`);
  }
  return lines.join('\n');
}
