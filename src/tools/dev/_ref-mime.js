// File extension <-> MIME type table and magic-byte sniffing. Pure data and functions, no DOM.
// Types follow the IANA registry where one exists, otherwise the value browsers and servers commonly send.

export const MIME_CATS = [['web', 'Web'], ['image', 'Images'], ['audio', 'Audio'], ['video', 'Video'], ['font', 'Fonts'], ['doc', 'Documents'], ['archive', 'Archives'], ['code', 'Code'], ['data', 'Data'], ['other', 'Other']];

const RAW = {
  web: `html text/html; htm text/html; xhtml application/xhtml+xml; css text/css; js text/javascript; mjs text/javascript; cjs text/javascript;
    json application/json; jsonld application/ld+json; map application/json; webmanifest application/manifest+json; xml application/xml;
    rss application/rss+xml; atom application/atom+xml; wasm application/wasm; svg image/svg+xml; ics text/calendar; vcf text/vcard;
    php application/x-httpd-php; asp text/asp; jsp application/jsp; txt text/plain; vtt text/vtt; srt application/x-subrip`,
  image: `png image/png; apng image/apng; jpg image/jpeg; jpeg image/jpeg; jfif image/jpeg; gif image/gif; webp image/webp; avif image/avif;
    heic image/heic; heif image/heif; bmp image/bmp; ico image/vnd.microsoft.icon; cur image/x-icon; tif image/tiff; tiff image/tiff;
    jxl image/jxl; jp2 image/jp2; psd image/vnd.adobe.photoshop; dng image/x-adobe-dng; cr2 image/x-canon-cr2; nef image/x-nikon-nef;
    arw image/x-sony-arw; raw image/x-raw; tga image/x-tga; qoi image/qoi; xcf image/x-xcf; eps application/postscript; ai application/postscript`,
  audio: `mp3 audio/mpeg; wav audio/wav; ogg audio/ogg; oga audio/ogg; opus audio/opus; flac audio/flac; aac audio/aac; m4a audio/mp4;
    weba audio/webm; mid audio/midi; midi audio/midi; aif audio/aiff; aiff audio/aiff; amr audio/amr; wma audio/x-ms-wma; caf audio/x-caf; ac3 audio/ac3`,
  video: `mp4 video/mp4; m4v video/x-m4v; webm video/webm; ogv video/ogg; mov video/quicktime; avi video/x-msvideo; mkv video/x-matroska;
    wmv video/x-ms-wmv; flv video/x-flv; 3gp video/3gpp; 3g2 video/3gpp2; mpeg video/mpeg; mpg video/mpeg; ts video/mp2t; m3u8 application/vnd.apple.mpegurl; mpd application/dash+xml`,
  font: `woff font/woff; woff2 font/woff2; ttf font/ttf; otf font/otf; eot application/vnd.ms-fontobject; ttc font/collection`,
  doc: `pdf application/pdf; doc application/msword; docx application/vnd.openxmlformats-officedocument.wordprocessingml.document;
    xls application/vnd.ms-excel; xlsx application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;
    ppt application/vnd.ms-powerpoint; pptx application/vnd.openxmlformats-officedocument.presentationml.presentation;
    odt application/vnd.oasis.opendocument.text; ods application/vnd.oasis.opendocument.spreadsheet; odp application/vnd.oasis.opendocument.presentation;
    rtf application/rtf; epub application/epub+zip; mobi application/x-mobipocket-ebook; azw3 application/vnd.amazon.ebook; djvu image/vnd.djvu;
    md text/markdown; markdown text/markdown; tex application/x-tex; pages application/vnd.apple.pages; numbers application/vnd.apple.numbers;
    key application/vnd.apple.keynote; eml message/rfc822; msg application/vnd.ms-outlook; xps application/vnd.ms-xpsdocument`,
  archive: `zip application/zip; gz application/gzip; tgz application/gzip; tar application/x-tar; bz2 application/x-bzip2; xz application/x-xz;
    zst application/zstd; 7z application/x-7z-compressed; rar application/vnd.rar; lz application/x-lzip; lz4 application/x-lz4;
    jar application/java-archive; war application/java-archive; apk application/vnd.android.package-archive;
    ipa application/octet-stream; dmg application/x-apple-diskimage; iso application/x-iso9660-image; deb application/vnd.debian.binary-package;
    rpm application/x-rpm; cab application/vnd.ms-cab-compressed; xpi application/x-xpinstall; crx application/x-chrome-extension`,
  code: `ts text/x-typescript; tsx text/tsx; jsx text/jsx; py text/x-python; rb text/x-ruby; java text/x-java-source; kt text/x-kotlin;
    go text/x-go; rs text/x-rust; c text/x-c; h text/x-c; cpp text/x-c++; hpp text/x-c++; cs text/x-csharp; swift text/x-swift;
    sh application/x-sh; bash application/x-sh; ps1 text/plain; bat application/x-msdownload; sql application/sql; lua text/x-lua;
    pl text/x-perl; r text/x-r; scss text/x-scss; sass text/x-sass; less text/x-less; vue text/x-vue; dart application/vnd.dart`,
  data: `csv text/csv; tsv text/tab-separated-values; yaml application/yaml; yml application/yaml; toml application/toml; ini text/plain;
    env text/plain; sqlite application/vnd.sqlite3; db application/vnd.sqlite3; parquet application/vnd.apache.parquet; avro application/avro;
    ndjson application/x-ndjson; geojson application/geo+json; gpx application/gpx+xml; kml application/vnd.google-earth.kml+xml;
    kmz application/vnd.google-earth.kmz; proto text/plain; graphql application/graphql; pem application/x-pem-file; crt application/x-x509-ca-cert;
    cer application/pkix-cert; der application/x-x509-ca-cert; p12 application/x-pkcs12; pfx application/x-pkcs12; gltf model/gltf+json;
    glb model/gltf-binary; obj model/obj; stl model/stl; usdz model/vnd.usdz+zip`,
  other: `exe application/vnd.microsoft.portable-executable; dll application/vnd.microsoft.portable-executable; msi application/x-msi;
    bin application/octet-stream; torrent application/x-bittorrent; swf application/x-shockwave-flash; ics text/calendar`,
};

export const MIME = [];
for (const [cat, list] of Object.entries(RAW)) {
  for (const item of list.split(';').map((s) => s.trim()).filter(Boolean)) {
    const [ext, type] = item.split(/\s+/);
    if (!MIME.some((m) => m.ext === ext)) MIME.push({ ext, type, cat });
  }
}

const norm = (s) => String(s || '').trim().toLowerCase();

/** Types for a file name or extension (".webp", "webp", "photo.WEBP"). */
export function typeForExt(nameOrExt) {
  const s = norm(nameOrExt);
  const ext = s.includes('.') ? s.slice(s.lastIndexOf('.') + 1) : s;
  return MIME.find((m) => m.ext === ext) || null;
}
/** Extensions for a MIME type (parameters such as ;charset are ignored). */
export function extsForType(type) {
  const t = norm(type).split(';')[0].trim();
  return MIME.filter((m) => m.type === t).map((m) => m.ext);
}
/** Search both ways: ".webp", "webp", "image/webp", "image/", "font". */
export function searchMime(q, cat = '') {
  const s = norm(q);
  const list = cat ? MIME.filter((m) => m.cat === cat) : MIME;
  if (!s) return list;
  if (s.startsWith('.')) { const e = s.slice(1); return list.filter((m) => m.ext.startsWith(e)); }
  if (s.includes('/')) return list.filter((m) => m.type.includes(s));
  const exact = list.filter((m) => m.ext === s);
  const rest = list.filter((m) => m.ext !== s && (m.ext.startsWith(s) || m.type.includes(s)));
  return [...exact, ...rest];
}

/* ---------------- magic bytes ---------------- */
const at = (b, off, sig) => sig.every((x, i) => x === null || b[off + i] === x);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const SNIFF = [
  ['PNG image', 'image/png', 'png', (b) => at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['JPEG image', 'image/jpeg', 'jpg', (b) => at(b, 0, [0xff, 0xd8, 0xff])],
  ['GIF image', 'image/gif', 'gif', (b) => at(b, 0, ascii('GIF87a')) || at(b, 0, ascii('GIF89a'))],
  ['WebP image', 'image/webp', 'webp', (b) => at(b, 0, ascii('RIFF')) && at(b, 8, ascii('WEBP'))],
  ['WAV audio', 'audio/wav', 'wav', (b) => at(b, 0, ascii('RIFF')) && at(b, 8, ascii('WAVE'))],
  ['AVI video', 'video/x-msvideo', 'avi', (b) => at(b, 0, ascii('RIFF')) && at(b, 8, ascii('AVI '))],
  ['PDF document', 'application/pdf', 'pdf', (b) => at(b, 0, ascii('%PDF-'))],
  ['ZIP archive (also DOCX, XLSX, PPTX, EPUB, JAR, APK)', 'application/zip', 'zip', (b) => at(b, 0, [0x50, 0x4b, 0x03, 0x04]) || at(b, 0, [0x50, 0x4b, 0x05, 0x06])],
  ['GZIP compressed', 'application/gzip', 'gz', (b) => at(b, 0, [0x1f, 0x8b])],
  ['7-Zip archive', 'application/x-7z-compressed', '7z', (b) => at(b, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])],
  ['RAR archive', 'application/vnd.rar', 'rar', (b) => at(b, 0, ascii('Rar!'))],
  ['OGG container (Vorbis, Opus or Theora)', 'audio/ogg', 'ogg', (b) => at(b, 0, ascii('OggS'))],
  ['WebM / Matroska video', 'video/webm', 'webm', (b) => at(b, 0, [0x1a, 0x45, 0xdf, 0xa3])],
  ['MP3 audio (ID3 tag)', 'audio/mpeg', 'mp3', (b) => at(b, 0, ascii('ID3'))],
  ['MP3 audio (MPEG frame)', 'audio/mpeg', 'mp3', (b) => b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0 && (b[1] & 0x18) !== 0x08],
  ['FLAC audio', 'audio/flac', 'flac', (b) => at(b, 0, ascii('fLaC'))],
  ['BMP image', 'image/bmp', 'bmp', (b) => at(b, 0, ascii('BM')) && b.length > 14],
  ['TIFF image', 'image/tiff', 'tif', (b) => at(b, 0, [0x49, 0x49, 0x2a, 0x00]) || at(b, 0, [0x4d, 0x4d, 0x00, 0x2a])],
  ['ICO icon', 'image/vnd.microsoft.icon', 'ico', (b) => at(b, 0, [0, 0, 1, 0])],
  ['WOFF2 font', 'font/woff2', 'woff2', (b) => at(b, 0, ascii('wOF2'))],
  ['WOFF font', 'font/woff', 'woff', (b) => at(b, 0, ascii('wOFF'))],
  ['WebAssembly module', 'application/wasm', 'wasm', (b) => at(b, 0, [0x00, 0x61, 0x73, 0x6d])],
  ['SQLite database', 'application/vnd.sqlite3', 'sqlite', (b) => at(b, 0, ascii('SQLite format 3'))],
  ['Windows executable', 'application/vnd.microsoft.portable-executable', 'exe', (b) => at(b, 0, ascii('MZ'))],
];
function isoBmff(b) {
  if (!at(b, 4, ascii('ftyp'))) return null;
  const brand = String.fromCharCode(...b.slice(8, 12));
  if (/^(avif|avis)/.test(brand)) return ['AVIF image', 'image/avif', 'avif'];
  if (/^(heic|heix|hevc|mif1|msf1)/.test(brand)) return ['HEIC/HEIF image', 'image/heic', 'heic'];
  if (/^qt/.test(brand)) return ['QuickTime video', 'video/quicktime', 'mov'];
  if (/^M4A/.test(brand)) return ['MPEG-4 audio', 'audio/mp4', 'm4a'];
  if (/^3g/.test(brand)) return ['3GPP video', 'video/3gpp', '3gp'];
  return [`MP4 video (brand ${brand.trim()})`, 'video/mp4', 'mp4'];
}

/** Detect a format from the first bytes (Uint8Array, 16+ bytes recommended). Returns { name, type, ext } or null. */
export function sniff(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const iso = isoBmff(b);
  if (iso) return { name: iso[0], type: iso[1], ext: iso[2] };
  for (const [name, type, ext, test] of SNIFF) if (test(b)) return { name, type, ext };
  return null;
}

/** Hex dump of the first n bytes, e.g. "89 50 4E 47". */
export const hexHead = (bytes, n = 16) => [...new Uint8Array(bytes).slice(0, n)].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');
