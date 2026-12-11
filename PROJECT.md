# OneForAll: project overview

OneForAll is a free website with hundreds of tools for files and everyday tasks: PDF, images, video, audio, Office documents, archives, 3D models, text, calculators, design, security and developer utilities.

**Every tool runs inside the visitor's browser.** Files are processed on their own device and are never uploaded to a server. There are no accounts, no upload limits and no queues.

> Status (8 December 2026): all 315 tools, the 93 conversion pages and the site's shared features are built and tested. The production build contains no GPL code. To refresh the catalogue after changes, run `node build/gen-project-md.mjs`.

---

## Contents

1. [Running it](#1-running-it)
2. [Deploying it](#2-deploying-it)
3. [Site features](#3-site-features)
4. [Tool catalogue](#4-tool-catalogue)
5. [How it is built](#5-how-it-is-built)
6. [Libraries and licences](#6-libraries-and-licences)
7. [Privacy and network use](#7-privacy-and-network-use)
8. [Testing](#8-testing)
9. [Known limitations](#9-known-limitations)
10. [Open decisions and next steps](#10-open-decisions-and-next-steps)

---

## 1. Running it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:5173 with live reload |
| `npm run dev:lan` | Same, but reachable from other devices on your Wi-Fi (needed to test QR File Transfer with a phone). Open the "Network" address it prints. |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build at http://localhost:4173 |

## 2. Deploying it

`dist/` is a folder of plain static files. Upload it to any static host: Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3 + CloudFront, or nginx. No server code or database is needed.

| Setting | When to use it | Example |
|---|---|---|
| `SITE_URL` | Always set it for a public deployment. Enables `sitemap.xml`, canonical links and Open Graph URLs. | `SITE_URL=https://oneforall.example npm run build` |
| `BASE_PATH` | Only if the site lives in a sub-folder. | `BASE_PATH=/tools/ npm run build` |

- Every page (home, each category, each tool, each conversion, About) is pre-generated as its own HTML file with its own search title, description, how-to steps, FAQ and structured data (JSON-LD), so links work on any host and search engines can index each tool.
- The build also writes `llms.txt` and `llms-full.txt` (a plain index and the full how-to and FAQ text of every tool, for AI assistants such as ChatGPT, Gemini, Claude and Perplexity), and a `robots.txt` that allows search and AI crawlers.
- After deploying, add the site in Google Search Console and Bing Webmaster Tools and submit `sitemap.xml`.
- A `404.html` fallback is included for hosts that use it.
- The production build includes a service worker, so visitors can install the site as an app and reopen tools they have used while offline.

## 3. Site features

| Feature | What the visitor gets |
|---|---|
| **Search** | Instant search across names, descriptions and keywords, in all supported languages. Ignores accents and Unicode spelling differences. Press `/` anywhere to jump to search. |
| **Drop any file** | Drop a file on the home page and see every tool that can open it. |
| **Continue with another tool** | Every result offers the next sensible tools (for example compress, then protect, then sign), passing the file along without downloading it. |
| **Send to phone / QR File Transfer** | Scan a QR code to move files between a phone and the computer in either direction. Received files can be downloaded or opened in any tool. |
| **Conversion pages** | Pages such as `/png-to-jpg` or `/mp4-to-mp3` open the right tool with the right options already chosen. |
| **Search engine and AI copy** | In English, every tool and conversion page shows a short summary, how-to steps, details and an FAQ under the tool. The same text is in the pre-generated HTML, the JSON-LD and `llms-full.txt`. The copy lives in `src/seo/` and was checked against each tool's code. |
| **Favourites and recent** | Star tools; recently used tools appear on the home page. Stored only in the visitor's browser. |
| **Languages** | English, Hindi, Spanish, French, German, Portuguese and Indonesian for the site, tool names and descriptions. Chosen from the menu, a `?lang=` link, or the browser's language. Tool screens themselves are in English. |
| **Install and offline** | "Install app" button where the browser supports it; tools already opened keep working without internet. |
| **Light and dark themes** | Follows the system setting, with a toggle in the header. |
| **Design** | Restrained, neutral interface: ink-coloured actions, hairline borders, one accent colour for focus and progress, one self-hosted typeface. Works from 390 px phones to wide desktops. |

## 4. Tool catalogue

<!-- catalogue:start -->
**368 tools in 15 categories** and **93 conversion pages**. Each tool lives at `/<id>` (for example `/merge-pdf`).

| Category | Tools |
|---|---|
| PDF | 42 |
| Image | 42 |
| Video | 33 |
| Audio | 30 |
| Office & Docs | 37 |
| Archive | 5 |
| 3D | 2 |
| Text & Writing | 29 |
| Fitness | 5 |
| Calculators | 26 |
| Create & Design | 29 |
| Developer & Data | 40 |
| Web & SEO | 13 |
| Security & Privacy | 13 |
| Utilities | 22 |

### PDF (42)

Merge, split, compress, convert, sign and secure PDFs.

| Tool | URL | What it does |
|---|---|---|
| Merge PDF | `/merge-pdf` | Combine several PDFs into one, in the order you choose. |
| Split PDF | `/split-pdf` | Split a PDF by page ranges, every N pages, or into single pages. |
| Organize PDF | `/organize-pdf` | Reorder, rotate, delete and duplicate pages visually. |
| Remove Pages | `/remove-pages` | Delete selected pages from a PDF. |
| Extract Pages | `/extract-pages` | Pull selected pages into a new PDF. |
| Rotate PDF | `/rotate-pdf` | Rotate all pages or only the ones you pick. |
| Compress PDF | `/compress-pdf` | Reduce PDF file size, losslessly or by re-compressing pages. |
| PDF to JPG / PNG | `/pdf-to-image` | Turn each PDF page into a high-quality image. |
| Images to PDF | `/image-to-pdf` | Convert JPG, PNG, WEBP and more into a PDF. |
| Add Page Numbers | `/pdf-page-numbers` | Stamp page numbers with your choice of position and style. |
| Watermark PDF | `/watermark-pdf` | Add a text or image watermark to every page. |
| Sign PDF | `/sign-pdf` | Draw, type or upload a signature and place it on any page. |
| Protect PDF | `/protect-pdf` | Encrypt a PDF with a password (AES-256). |
| Unlock PDF | `/unlock-pdf` | Remove the password from a PDF you can open. |
| Crop PDF | `/crop-pdf` | Trim page margins visually or by exact amounts. |
| Grayscale PDF | `/grayscale-pdf` | Convert a color PDF to black & white. |
| PDF to Text | `/pdf-to-text` | Extract all text from a PDF into a .txt file. |
| PDF to Word | `/pdf-to-word` | Convert PDF text into an editable .docx document. |
| PDF to PowerPoint | `/pdf-to-ppt` | Turn each PDF page into a PowerPoint slide. |
| Edit PDF Metadata | `/pdf-metadata` | View and change title, author, subject and keywords. |
| Edit PDF | `/edit-pdf` | Add text, shapes, highlights, drawings, images and whiteout to a PDF. |
| Fill PDF Form | `/fill-pdf-form` | Fill in PDF form fields and optionally flatten them. |
| Redact PDF | `/redact-pdf` | Permanently black out sensitive text and areas. |
| Compare PDF | `/compare-pdf` | Find text and visual differences between two PDFs. |
| OCR PDF | `/ocr-pdf` | Make scanned PDFs searchable and copyable. |
| Scan to PDF | `/scan-to-pdf` | Use your camera or photos to make a clean scanned PDF. |
| HTML to PDF | `/html-to-pdf` | Convert HTML code or files into a PDF. |
| Header & Footer | `/pdf-header-footer` | Add header and footer text (date, file name, page) to every page. |
| Flatten PDF | `/flatten-pdf` | Flatten form fields and annotations so they can't be edited. |
| PDF to Excel | `/pdf-to-excel` | Extract tables from a PDF into an Excel spreadsheet. |
| PDF to HTML / Markdown | `/pdf-to-html` | Convert PDF text into HTML or Markdown. |
| Extract Images from PDF | `/extract-pdf-images` | Save every embedded image in a PDF. |
| N-up / Booklet | `/n-up-pdf` | Put 2, 4, 6, 9 pages on one sheet, or make a printable booklet. |
| Resize PDF Pages | `/resize-pdf` | Change the page size (A4, Letter...) or scale content. |
| Alternate & Mix | `/alternate-mix-pdf` | Interleave pages of two PDFs (e.g. front and back scans). |
| Remove Blank Pages | `/remove-blank-pages` | Detect and delete empty pages automatically. |
| Repair PDF | `/repair-pdf` | Try to recover a damaged or corrupted PDF. |
| PDF to TIFF | `/pdf-to-tiff` | Convert a PDF into a multi-page TIFF. |
| PDF Bookmarks Editor | `/pdf-bookmarks` | Add, edit, reorder and remove PDF bookmarks (outline). |
| PDF to PDF/A | `/pdf-to-pdfa` | Convert a PDF to PDF/A for long-term archiving. |
| Digital Signature (Certificate) | `/digital-signature` | Sign a PDF cryptographically with a .p12/.pfx certificate. |
| Verify PDF Signature | `/verify-signature` | Check digital signatures in a PDF and see who signed it. |

### Image (42)

Compress, resize, crop, convert and edit images.

| Tool | URL | What it does |
|---|---|---|
| Compress Image | `/compress-image` | Make JPG, PNG and WEBP files smaller with a quality slider. |
| Resize Image | `/resize-image` | Change dimensions by pixels or percentage, in bulk. |
| Crop Image | `/crop-image` | Crop visually, with free or fixed aspect ratios. |
| Rotate & Flip Image | `/rotate-image` | Rotate by any angle or mirror images. |
| Convert Image | `/convert-image` | Convert between JPG, PNG, WEBP, AVIF, BMP, GIF and ICO. |
| HEIC to JPG | `/heic-to-jpg` | Convert iPhone HEIC/HEIF photos to JPG or PNG. |
| Watermark Image | `/watermark-image` | Add text or a logo on top of your images. |
| Adjust & Filters | `/image-editor` | Brightness, contrast, saturation, blur, grayscale, sepia and more. |
| Remove EXIF Data | `/remove-exif` | Strip location and camera metadata from photos. |
| Combine Images | `/combine-images` | Stitch images side by side, stacked, or in a grid. |
| GIF Maker | `/gif-maker` | Create an animated GIF from a set of images. |
| Favicon Generator | `/favicon-generator` | Make favicon.ico and app icons from any image. |
| SVG to PNG | `/svg-to-png` | Render SVG files to PNG or JPG at any size. |
| Image to Base64 | `/image-to-base64` | Get a data URI, HTML or CSS snippet for any image. |
| Image Color Picker | `/color-picker` | Pick colors and extract a palette from an image. |
| Remove Background | `/remove-background` | Cut out the subject automatically with AI, or remove a solid color. |
| Blur Faces & Areas | `/blur-face` | Auto-detect and blur or pixelate faces, or any area you choose. |
| Upscale Image | `/upscale-image` | Enlarge images 2×-4× with high-quality resampling and sharpening. |
| Meme Generator | `/meme-generator` | Add top and bottom captions to any image. |
| Add Text & Draw on Image | `/add-text-image` | Annotate images with text, arrows, shapes and freehand drawing. |
| Split Image | `/image-splitter` | Slice an image into a grid of tiles (e.g. for Instagram). |
| Drawing Reference Grid | `/drawing-reference-grid` | Overlay a square grid on a reference photo and export both the gridded image and a matching blank guide. |
| Border, Rounded & Circle Crop | `/image-border` | Add borders, padding, rounded corners or crop to a circle. |
| Compare Images | `/image-compare` | Compare two images with a slider and pixel difference. |
| Image to SVG (Vectorize) | `/image-to-svg` | Trace a bitmap image into a scalable SVG. |
| EXIF / Metadata Viewer | `/exif-viewer` | See all camera, GPS and metadata stored in a photo. |
| Change Image DPI | `/change-dpi` | Set the DPI of JPG/PNG files without changing pixels. |
| Passport Photo Maker | `/passport-photo` | Crop to official passport/ID sizes and make a printable sheet. |
| Image to ASCII Art | `/image-to-ascii` | Turn a picture into ASCII text art. |
| TIFF, PSD & TGA Converter | `/tiff-psd-converter` | Open TIFF, PSD and TGA files and convert them to JPG/PNG, or make TIFFs. |
| Photo Collage Maker | `/collage-maker` | Arrange photos into grid and freeform collage layouts with spacing and backgrounds. |
| Social Media Image Resizer | `/social-image-resizer` | Resize and crop for Instagram, YouTube, Facebook, X, LinkedIn, WhatsApp and more in one go. |
| Screenshot Beautifier | `/screenshot-beautifier` | Add backgrounds, padding, shadows, rounded corners and browser or device frames. |
| Profile Picture Maker | `/profile-picture-maker` | Circle or square crop with background colors, borders and auto background removal. |
| Pixelate / Blur Area | `/pixelate-image` | Hide parts of an image by pixelating, blurring or blacking out selected areas. |
| Color Palette Generator | `/color-palette` | Extract the main colors from an image or generate harmonious palettes. |
| Round Image Corners | `/round-corners` | Round the corners of an image or cut it into a circle, with transparency. |
| Sprite Sheet Maker & Splitter | `/sprite-sheet` | Pack images into a sprite sheet with CSS/JSON, or slice a sheet into frames. |
| Animated WebP / APNG Converter | `/animated-image-converter` | Convert between GIF, animated WebP and APNG, and change speed or size. |
| Photo Filters & Effects | `/photo-filters` | One-click filters: vintage, black & white, sepia, vignette, duotone, sketch and more. |
| Image Histogram & Analyzer | `/image-histogram` | RGB and luminance histograms, average color, transparency and unique color count. |
| Contact Sheet Maker | `/contact-sheet` | Create a thumbnail overview sheet (PDF or image) of many photos with file names. |

### Video (33)

Convert, compress, trim and transform videos.

| Tool | URL | What it does |
|---|---|---|
| Convert Video | `/convert-video` | Convert between MP4, WEBM, MOV, MKV and AVI. |
| Compress Video | `/compress-video` | Reduce video file size with adjustable quality. |
| Trim Video | `/trim-video` | Cut a clip to the start and end you choose. |
| Video to GIF | `/video-to-gif` | Turn a video clip into an animated GIF. |
| Extract Audio | `/video-to-audio` | Save the soundtrack of a video as MP3, WAV, AAC and more. |
| Mute Video | `/mute-video` | Remove the audio track from a video. |
| Resize Video | `/resize-video` | Change video resolution (1080p, 720p, custom). |
| Rotate & Flip Video | `/rotate-video` | Rotate 90°/180° or mirror a video. |
| Change Video Speed | `/video-speed` | Speed up or slow down a video. |
| Merge Videos | `/merge-videos` | Join several clips into one video. |
| Video to Images | `/video-to-images` | Grab frames from a video as JPG or PNG. |
| Screen Recorder | `/screen-recorder` | Record your screen, a window or a tab, with optional audio. |
| Crop Video | `/crop-video` | Crop a video visually or to an aspect ratio (9:16, 1:1...). |
| Add Text / Logo to Video | `/watermark-video` | Overlay text or a logo image on a video. |
| Add Audio to Video | `/add-audio-to-video` | Add background music or replace a video's soundtrack. |
| Loop Video | `/loop-video` | Repeat a video several times. |
| Reverse Video | `/reverse-video` | Play a video backwards. |
| Video Volume | `/video-volume` | Make a video louder or quieter. |
| GIF to MP4 | `/gif-to-mp4` | Convert animated GIFs into small MP4 or WEBM videos. |
| Images to Video | `/images-to-video` | Make a slideshow video from photos, with optional music. |
| GIF Editor | `/gif-editor` | Resize, crop, speed up, reverse, optimize or split GIFs into frames. |
| Add Subtitles | `/add-subtitles` | Add SRT/VTT subtitles to a video (soft or burned-in). |
| Remove Logo / Blur Area | `/remove-logo` | Hide a logo or area in a video. |
| Webcam Recorder | `/webcam-recorder` | Record video from your webcam. |
| Media Info | `/media-info` | See codecs, bitrate, resolution, frame rate and streams of any media file. |
| Video Filters & Color | `/video-filters` | Adjust brightness, contrast, saturation, or apply black & white, sepia, blur and sharpen. |
| Side-by-Side & Video Collage | `/video-collage` | Put videos side by side, stacked, in a grid, or picture-in-picture. |
| Extract Subtitles from Video | `/extract-subtitles` | Pull embedded subtitle tracks out of MKV, MP4 or MOV files as SRT or VTT. |
| Video Thumbnail & Contact Sheet | `/video-thumbnail` | Grab a frame at any time as an image, or make a grid of thumbnails for the whole video. |
| Change Video Frame Rate | `/video-fps` | Convert a video to 24, 25, 30 or 60 fps, or make a timelapse or slow motion. |
| Video Fade In / Out | `/video-fade` | Add fade-in and fade-out to the picture and sound of a video. |
| Auto Subtitle Generator | `/auto-subtitles` | Generate subtitles from speech with AI, edit them, and download SRT or burn them into the video. |
| Edit Video Metadata | `/video-metadata` | Edit title and tags, strip location and device data, or change the cover image of a video. |

### Audio (30)

Convert, cut, join and adjust audio.

| Tool | URL | What it does |
|---|---|---|
| Convert Audio | `/convert-audio` | Convert between MP3, WAV, OGG, AAC, M4A, FLAC and OPUS. |
| Trim Audio | `/trim-audio` | Cut audio to a start and end time, with fades. |
| Change Volume | `/audio-volume` | Make audio louder or quieter, or normalize it. |
| Change Audio Speed | `/audio-speed` | Speed up or slow down audio, keeping the pitch. |
| Merge Audio | `/merge-audio` | Join several audio files into one. |
| Voice Recorder | `/voice-recorder` | Record audio from your microphone. |
| Change Pitch | `/audio-pitch` | Shift the pitch up or down without changing speed. |
| Reverse Audio | `/reverse-audio` | Play audio backwards. |
| Equalizer & Bass Boost | `/audio-equalizer` | Adjust bass, mids and treble with presets. |
| Noise Reduction | `/noise-reduction` | Reduce background hiss and hum. |
| Remove Silence | `/remove-silence` | Cut silent parts out of recordings. |
| Vocal Remover | `/vocal-remover` | Remove or isolate center-panned vocals (karaoke). |
| Stereo / Mono Tools | `/audio-channels` | Convert stereo to mono, swap or split channels. |
| Ringtone Maker | `/ringtone-maker` | Make iPhone (M4R) and Android ringtones. |
| Audio to Video | `/audio-to-video` | Combine audio with an image or waveform into an MP4. |
| Waveform Image | `/waveform-image` | Render an audio waveform as PNG or SVG. |
| BPM Detector | `/bpm-detector` | Detect the tempo (beats per minute) of a song. |
| Band Setlist Planner | `/setlist-planner` | Time a live set with song lengths and transitions, check the finish time, and print the running order. |
| Tone & Noise Generator | `/tone-generator` | Generate sine/square tones, white/pink noise and save as WAV. |
| Speech to Text (Transcribe) | `/transcribe-audio` | Transcribe audio or video to text and subtitles with Whisper AI. |
| Stem Splitter (AI) | `/stem-splitter` | Separate a song into vocals, drums, bass and other with AI. |
| AI Text to Speech (Download) | `/ai-voice` | Turn text into natural speech and download it as MP3 or WAV. |
| MP3 Tag Editor | `/audio-tag-editor` | View and edit title, artist, album, year and cover art in MP3, M4A, FLAC and OGG files. |
| Fade In / Fade Out Audio | `/audio-fade` | Add smooth fade-in and fade-out to any audio file. |
| Normalize Audio Loudness | `/audio-normalizer` | Even out volume to a standard loudness (LUFS) for podcasts, music and video. |
| Spectrogram Generator | `/spectrogram` | Create a spectrogram image of any audio file to inspect its frequencies. |
| Metronome | `/metronome` | An accurate online metronome with tap tempo, time signatures and accents. |
| Instrument Tuner | `/instrument-tuner` | Tune a guitar, ukulele, violin or any instrument using your microphone. |
| Voice Changer | `/voice-changer` | Change a voice to deep, chipmunk, robot, echo, telephone and other effects. |
| Mic & Camera Test | `/mic-camera-test` | Check that your microphone, webcam and speakers work before a call. |

### Office & Docs (37)

Word, Excel, PowerPoint, Markdown and text conversions.

| Tool | URL | What it does |
|---|---|---|
| Word to PDF | `/word-to-pdf` | Convert DOCX documents to PDF. |
| Word to HTML / Text | `/word-to-html` | Convert DOCX to clean HTML, Markdown or plain text. |
| Excel to PDF | `/excel-to-pdf` | Convert spreadsheets (XLSX, XLS, ODS, CSV) to PDF tables. |
| Excel to CSV / JSON | `/excel-to-csv` | Export each sheet of a spreadsheet as CSV or JSON. |
| CSV / JSON to Excel | `/csv-to-excel` | Build an XLSX workbook from CSV or JSON files. |
| PowerPoint Extractor | `/ppt-extract` | Pull all text and images out of a PPTX file. |
| Images to PowerPoint | `/images-to-ppt` | Make a PPTX slideshow, one image per slide. |
| Markdown to HTML / PDF | `/markdown-converter` | Write or upload Markdown and export HTML or PDF. |
| Text to PDF | `/text-to-pdf` | Turn plain text into a clean, paginated PDF. |
| PowerPoint to PDF | `/ppt-to-pdf` | Convert PPTX slides to PDF. |
| Text / Markdown / HTML to Word | `/markdown-to-word` | Create a DOCX from text, Markdown or HTML. |
| ODT Converter | `/odt-converter` | Convert OpenDocument text (ODT) to Word, PDF or HTML. |
| RTF Converter | `/rtf-converter` | Convert RTF files to text, HTML, Word or PDF. |
| EPUB to PDF / Text | `/epub-converter` | Convert EPUB ebooks to PDF, text or HTML. |
| Create EPUB | `/create-epub` | Make an EPUB ebook from Word, Markdown or text. |
| Merge Excel / CSV | `/merge-excel` | Combine spreadsheets into one workbook or one sheet. |
| Split Excel | `/split-excel` | Split a workbook by sheet or by number of rows. |
| Universal File Viewer | `/file-viewer` | Open PDF, Word, Excel, PowerPoint, images, media, code and more. |
| Subtitle Converter | `/subtitle-converter` | Convert SRT, VTT, ASS/SSA and shift subtitle timing. |
| Font Converter & Viewer | `/font-converter` | Convert TTF, OTF, WOFF and WOFF2 and preview glyphs. |
| SQLite Viewer | `/sqlite-viewer` | Open .db/.sqlite files, browse tables and run SQL. |
| Spreadsheet Editor | `/spreadsheet-editor` | Open, edit and save Excel, ODS and CSV files with formulas. |
| Markdown Editor | `/markdown-editor` | Write Markdown with live preview, toolbar and export. |
| LaTeX Editor | `/latex-editor` | Write LaTeX with a live preview and export PDF or HTML. |
| LaTeX Equation Editor | `/latex-equation-editor` | Build math equations with a symbol palette and save them as PNG, SVG or MathML. |
| LaTeX Table Generator | `/latex-table-generator` | Turn a grid, CSV or Excel sheet into a LaTeX table. |
| Email Viewer (EML / MSG) | `/email-viewer` | Open .eml and Outlook .msg emails, save attachments, and convert to PDF. |
| MBOX Viewer & Extractor | `/mbox-viewer` | Browse a mailbox export (MBOX / Google Takeout), search it and export messages. |
| vCard / Contacts Converter | `/vcard-converter` | Convert contacts between VCF, CSV and Excel, merge or split vCards, and preview them. |
| Calendar File (ICS) Maker & Viewer | `/ics-calendar` | Create calendar invites, view .ics files, and convert events to and from CSV or Excel. |
| GPX / KML / GeoJSON Converter | `/gps-converter` | Convert GPS tracks between GPX, KML, KMZ, GeoJSON and CSV, with a route preview and stats. |
| Jupyter Notebook Viewer | `/notebook-viewer` | Open .ipynb notebooks and convert them to HTML, PDF, Markdown or a Python script. |
| Comic Book Converter (CBZ / CBR) | `/comic-converter` | Read comics and convert between CBZ, CBR, PDF and image folders. |
| Font Viewer & Inspector | `/font-viewer` | Preview a font file, browse every glyph, see its metadata and make a subset. |
| Subtitle Editor & Sync | `/subtitle-editor` | Shift, stretch and fix subtitle timing, edit lines, and merge two languages. |
| E-book Reader (EPUB / MOBI / FB2) | `/ebook-reader` | Read EPUB, MOBI/AZW3 and FB2 books in the browser, with themes and bookmarks. |
| MOBI / FB2 / AZW3 Converter | `/ebook-converter` | Convert Kindle MOBI/AZW3 and FB2 e-books to EPUB, PDF, HTML or text. |

### Archive (5)

Create and extract ZIP files.

| Tool | URL | What it does |
|---|---|---|
| Create ZIP | `/create-zip` | Compress files and folders into a ZIP archive. |
| Extract ZIP | `/extract-zip` | Open a ZIP and download any file inside. |
| Extract RAR / 7Z / TAR | `/extract-archive` | Open RAR, 7Z, TAR, GZ, BZ2, XZ and more. |
| Create TAR / GZ | `/create-tar` | Make .tar, .tar.gz or .gz archives. |
| Convert Archive | `/convert-archive` | Convert RAR, 7Z, TAR and GZ archives into ZIP. |

### 3D (2)

View and convert 3D models (STL, OBJ, GLB, PLY).

| Tool | URL | What it does |
|---|---|---|
| 3D Model Viewer | `/3d-viewer` | View STL, OBJ, GLB/GLTF, PLY, FBX and 3MF models in 3D. |
| 3D Model Converter | `/3d-converter` | Convert between STL, OBJ, GLB, PLY and more. |

### Text & Writing (29)

Count, clean, sort, transform, encode and compare text.

| Tool | URL | What it does |
|---|---|---|
| Word Counter | `/word-counter` | Count words, characters, sentences and reading time. |
| Text Compare | `/text-diff` | Highlight the differences between two texts. |
| Case Converter | `/case-converter` | UPPER, lower, Title, Sentence, camelCase, snake_case and more. |
| Text Cleaner & Sorter | `/text-cleaner` | Sort, dedupe, trim, remove line breaks, find & replace. |
| Text to Speech | `/text-to-speech` | Read text aloud with your device's voices. |
| Lorem Ipsum Generator | `/lorem-ipsum` | Generate placeholder paragraphs, sentences or words. |
| Sort, Dedupe & Shuffle Lines | `/sort-lines` | Sort lines, remove duplicates, shuffle, reverse, number and trim lists. |
| Find & Replace Text | `/find-replace` | Find and replace in text with plain words or regular expressions, in bulk across files. |
| Fancy Text Generator | `/fancy-text` | Stylish Unicode fonts for social media: bold, italic, script, bubbles, strikethrough and more. |
| Morse Code Translator | `/morse-code` | Translate text to Morse code and back, play it as sound or download the audio. |
| Text to Binary / Hex / ASCII | `/text-encoder` | Convert text to binary, hex, octal, decimal, ASCII codes and Unicode code points, and back. |
| Caesar, ROT13 & Classic Ciphers | `/cipher-tools` | Encode and decode ROT13, Caesar, Vigenère, Atbash, A1Z26 and more. |
| Slug Generator | `/slug-generator` | Turn titles into clean URL slugs, in bulk, with transliteration. |
| Extract Emails, URLs & Numbers | `/text-extractor` | Pull email addresses, links, phone numbers, hashtags or numbers out of any text. |
| Email Writer | `/email-writer` | Write professional emails from ready templates: follow-ups, requests, applications, apologies and more. |
| Email Subject Line Tester | `/email-subject-tester` | Score a subject line and see how it looks in inboxes, with spam-word and length checks. |
| Email List Cleaner | `/email-list-cleaner` | Validate, de-duplicate and tidy a list of email addresses, and catch domain typos. |
| Compare Two Lists | `/list-compare` | Find items in both lists, only in one, or missing, with counts. |
| Word Frequency & Readability | `/word-frequency` | Most used words and phrases, keyword density and readability scores. |
| Text to Image | `/text-to-image` | Turn text or a quote into a shareable image with fonts, colors and backgrounds. |
| Unicode & Invisible Character Inspector | `/unicode-inspector` | Reveal hidden, zero-width and look-alike characters, and inspect every code point. |
| Online Notepad | `/notepad` | A distraction-free notepad that saves automatically on your device. Export as TXT, PDF or Word. |
| Text Repeater & Reverser | `/text-repeater` | Repeat text many times, reverse it, flip it upside down or mirror words. |
| Columns, Prefix & Join Tools | `/line-tools` | Add prefixes or suffixes, join or split lines, extract columns and wrap text. |
| Thread Splitter | `/thread-splitter` | Split long text into a numbered thread for X, Threads, Bluesky or Mastodon, each post within the limit. |
| Social Media Character Counter | `/social-character-counter` | Live character counts for X, Instagram, LinkedIn, TikTok, YouTube, Google, SMS and more, with the cut shown. |
| Instagram Caption & Line Break Formatter | `/caption-formatter` | Keep blank lines in Instagram and LinkedIn captions, tidy bullets and hashtags, and preview the more cut. |
| Repeated Word & Phrase Finder | `/repeated-phrase-finder` | Find repeated and overused words, repeated 2-6 word phrases and doubled words, highlighted in your text. |
| Markdown Table of Contents Generator | `/markdown-toc-generator` | Make a nested TOC for a README with GitHub anchor links, insert it between toc markers, and list all links. |

### Fitness (5)

Log strength workouts, time intervals and calculate running pace.

| Tool | URL | What it does |
|---|---|---|
| Barbell Plate Calculator | `/barbell-plate-calculator` | Find the plates to put on each side using your actual bar weight and available pairs. |
| Round Robin Scheduler | `/round-robin-scheduler` | Schedule every player or fixed team against every opponent, handle byes and export fixtures. |
| Workout Log | `/workout-log` | Record exercises, sets, reps and weights by date and export your workout history. |
| Workout Interval Timer | `/interval-timer` | Time a workout with alternating work and rest periods, round counts and optional sound cues. |
| Running Pace Calculator | `/running-pace-calculator` | Find pace from time and distance, or estimate finish times for a run, walk or race. |

### Calculators (26)

Unit, currency, date, finance, health and math calculators.

| Tool | URL | What it does |
|---|---|---|
| Unit Converter | `/unit-converter` | Convert length, weight, temperature, area, volume, speed, data, time, energy, pressure and more. |
| Currency Converter | `/currency-converter` | Convert between 30+ currencies with daily reference exchange rates. |
| Percentage Calculator | `/percentage-calculator` | Percent of a number, percentage change, increase, decrease and reverse percentages. |
| Age Calculator | `/age-calculator` | Exact age in years, months and days, next birthday and total days lived. |
| Date Calculator | `/date-calculator` | Days between two dates, add or subtract days, working days and week numbers. |
| Time Zone Converter | `/time-zone-converter` | Convert a time between cities and time zones, and find meeting times that work. |
| Meeting Planner | `/meeting-planner` | Find a meeting time that works across time zones, see overlapping working hours and save it to your calendar. |
| Loan / EMI Calculator | `/loan-calculator` | Monthly payment, total interest and a full amortization schedule for any loan. |
| Compound Interest & SIP Calculator | `/investment-calculator` | Growth of savings and monthly investments with compound interest, with a year-by-year table. |
| GST / VAT / Discount Calculator | `/tax-discount-calculator` | Add or remove GST, VAT or sales tax, and work out discounts and final prices. |
| CTC to In-Hand Salary Calculator | `/salary-calculator` | Turn an Indian CTC into monthly in-hand pay with PF, professional tax and income tax under the new and old regimes. |
| Salary Hike Calculator | `/salary-hike-calculator` | Work out a new salary from a hike %, the hike % of an offer, and the real raise after inflation. |
| Business Calculator | `/business-calculator` | Break-even point, ROI, commission, freelance hourly rate, unit price comparison and inflation in one calculator. |
| Marketing & Ad Metrics Calculator | `/marketing-calculator` | Work out CPM, CPC, CTR, conversion rate, CPA, ROAS and ROI, or plan clicks, impressions and budget for a goal. |
| BMI & Health Calculator | `/bmi-calculator` | BMI, BMR, daily calories, ideal weight and body fat estimates. |
| Scientific Calculator | `/scientific-calculator` | A full scientific calculator with history, functions, constants and keyboard input. |
| Quilt Backing Fabric Planner | `/quilt-backing-planner` | Compare vertical and horizontal backing panels, including seam allowances, overhang and fabric yardage. |
| Recipe Scaler | `/recipe-scaler` | Resize a recipe for a different number of servings, including fractions and ingredient ranges. |
| Weekly Timesheet Calculator | `/timesheet-calculator` | Total work hours across a week, subtract unpaid breaks and export shifts to CSV. |
| Group Expense Splitter | `/group-expense-splitter` | Split shared expenses equally and see who pays whom after several people cover costs. |
| Tip & Bill Split Calculator | `/tip-split-calculator` | Work out the tip and split a bill fairly between any number of people. |
| Aspect Ratio Calculator | `/aspect-ratio-calculator` | Find missing dimensions, simplify ratios and scale sizes for screens, photos and video. |
| Number to Words & Roman Numerals | `/number-converter` | Write numbers in words (incl. cheque/currency style) and convert Roman numerals. |
| Random Number, Dice & Picker | `/random-generator` | Random numbers, dice rolls, coin flips, and pick winners or shuffle a list. |
| GPA & Grade Calculator | `/grade-calculator` | GPA, CGPA, weighted grades, percentage and the marks needed on a final. |
| Timer, Stopwatch & Pomodoro | `/timer-stopwatch` | Countdown timer, stopwatch with laps and a Pomodoro focus timer with alerts. |

### Create & Design (29)

Make invoices, resumes, payslips, contracts, charts, calendars and certificates.

| Tool | URL | What it does |
|---|---|---|
| Classroom Seating Chart Maker | `/seating-chart-maker` | Arrange a roster in rows, pin occupied or empty seats, shuffle the rest and print the chart. |
| Seed Starting Calendar | `/seed-starting-calendar` | Turn the week ranges on your seed packets into planting dates and export them to your calendar. |
| Printable Bingo Card Maker | `/bingo-card-maker` | Turn a word list into distinct printable bingo cards with a caller sheet. |
| Invoice Generator | `/invoice-generator` | Create a professional invoice with your logo, taxes and totals, and download it as PDF. |
| Receipt Generator | `/receipt-generator` | Make payment receipts with a PAID stamp, payment method, date and amount received. PDF or PNG. |
| Purchase Order Generator | `/purchase-order-generator` | Create a purchase order with vendor, ship to, delivery date, payment terms and GST. PDF or PNG. |
| Packing Slip Generator | `/packing-slip-generator` | Make packing slips and delivery notes with items, quantities, ship to and tracking. No prices. |
| Credit Note Generator | `/credit-note-generator` | Issue a credit note against an invoice, with the reason, items, GST and total credit. PDF or PNG. |
| Proforma Invoice Generator | `/proforma-invoice-generator` | Make a proforma invoice with items, tax and a valid until date, or bill by the hour. PDF or PNG. |
| Resume / CV Builder | `/resume-builder` | Fill in your details, pick a template and download your resume as PDF or Word. |
| Cover Letter Builder | `/cover-letter-builder` | Write a cover letter from a template and download it as PDF or Word. |
| Resume ATS Checker | `/resume-checker` | Compare your resume with a job description: match score, missing keywords and formatting issues. |
| Chart & Graph Maker | `/chart-maker` | Turn a table or CSV into bar, line, pie, area and scatter charts. Export PNG or SVG. |
| Printable Calendar Maker | `/calendar-maker` | Monthly or yearly printable calendars for any year, with your own events. PDF or PNG. |
| Certificate Maker | `/certificate-maker` | Design certificates from templates and generate them in bulk from a list of names. |
| Business Card Maker | `/business-card-maker` | Design a business card with a QR code and export a print-ready PDF sheet. |
| Signature Maker | `/signature-maker` | Draw or type your signature and download it as a transparent PNG or SVG. |
| Drawing Board / Whiteboard | `/drawing-board` | Sketch, annotate and diagram with pens, shapes and text. Export PNG, SVG or PDF. |
| Gradient & Pattern Generator | `/gradient-generator` | Design color gradients and patterns, copy the CSS or download as an image. |
| Text to Handwriting | `/text-to-handwriting` | Turn typed text into realistic handwritten pages on lined or plain paper. |
| Flashcard Maker | `/flashcard-maker` | Make flashcards from a list or CSV, study them, and print as PDF. |
| Label & Sticker Sheet Maker | `/label-maker` | Lay out address labels, name tags, barcodes or QR stickers on a printable sheet. |
| NDA Generator | `/nda-generator` | Make a mutual or one-way non-disclosure agreement from a form. Download as PDF or Word. |
| Service Agreement Generator | `/service-agreement` | Make a service or freelance contract with scope, fees, payment terms and IP. PDF or Word. |
| Sales Agreement Generator | `/sales-agreement` | Make a contract for the sale of goods with items, price, delivery and warranty. PDF or Word. |
| Partnership Agreement Generator | `/partnership-agreement` | Make a partnership agreement or deed with capital, profit shares and decision rules. PDF or Word. |
| Payslip Generator | `/payslip-generator` | Make salary slips with earnings, deductions, loss of pay and net pay in words. PDF or PNG. |
| Expense Report Maker | `/expense-report` | Make an expense claim with categories, advance and receipts attached as pages. PDF or CSV. |
| Resignation Letter Generator | `/resignation-letter` | Write a resignation letter with the notice period and last working day worked out. PDF, Word or email. |

### Developer & Data (40)

Formatters, converters, encoders and generators for developers.

| Tool | URL | What it does |
|---|---|---|
| JSON / YAML / XML / TOML Converter | `/data-converter` | Convert data between JSON, YAML, XML, TOML and CSV. |
| Code Formatter & Minifier | `/code-formatter` | Beautify or minify HTML, CSS, JavaScript, TypeScript, JSON and more. |
| XML Formatter | `/xml-formatter` | Validate, format and minify XML. |
| URL Encode / Decode | `/url-encoder` | Encode, decode and parse URLs and query strings. |
| HTML Entity Encoder | `/html-entities` | Escape and unescape HTML entities. |
| JWT Decoder | `/jwt-decoder` | Decode JSON Web Tokens and check expiry. |
| UUID Generator | `/uuid-generator` | Generate UUID v4/v7 and other random IDs in bulk. |
| Password Generator | `/password-generator` | Create strong random passwords and passphrases. |
| Timestamp Converter | `/timestamp-converter` | Convert Unix timestamps and dates across time zones. |
| Regex Tester | `/regex-tester` | Test regular expressions with live highlighting. |
| Number Base Converter | `/number-base` | Convert between binary, octal, decimal and hex. |
| Color Converter & Contrast | `/color-converter` | HEX, RGB, HSL, CMYK conversion and WCAG contrast check. |
| Barcode Generator | `/barcode-generator` | Create EAN, UPC, Code128 and other barcodes. |
| Barcode Scanner | `/barcode-scanner` | Read barcodes and QR codes from images or camera. |
| Placeholder Image | `/placeholder-image` | Generate placeholder images of any size and color. |
| Minify JS / CSS / HTML | `/minifier` | Shrink JavaScript, CSS, HTML, JSON and SVG code, with size savings. |
| SQL Formatter | `/sql-formatter` | Format and beautify SQL for MySQL, PostgreSQL, SQLite, SQL Server and more. |
| JSON to TypeScript / Schema / Code | `/json-to-code` | Generate TypeScript types, JSON Schema, Go, Python, Java, C# or Rust from JSON. |
| JSON Viewer & Query | `/json-viewer` | Explore large JSON as a collapsible tree, search it and query with JSONPath. |
| Cron Expression Parser | `/cron-parser` | Explain a cron schedule in plain words, build one, and list the next run times. |
| IP Subnet Calculator | `/ip-subnet-calculator` | IPv4/IPv6 CIDR ranges, masks, broadcast address, host counts and subnet splitting. |
| Chmod Calculator | `/chmod-calculator` | Convert Unix file permissions between checkboxes, octal and symbolic notation. |
| cURL Converter | `/curl-converter` | Convert a curl command to JavaScript fetch, Python, Node, PHP, Go and more. |
| README Generator | `/readme-generator` | Create a README.md for your project with sections, badges and a live preview. |
| CSS Generator | `/css-generator` | Visual box-shadow, border-radius, text-shadow, glass, clip-path, flexbox and grid builders. |
| HTML to Markdown | `/html-to-markdown` | Convert HTML or a pasted web page to clean Markdown, and Markdown back to HTML. |
| String Escape / Unescape | `/string-escape` | Escape and unescape strings for JSON, JavaScript, HTML, XML, SQL, CSV, regex and shell. |
| Hex Viewer & Editor | `/hex-viewer` | Inspect any file byte by byte, search, edit bytes and save. |
| User Agent & Device Info | `/user-agent-parser` | Parse a user-agent string and see your browser, OS, screen and device capabilities. |
| Query CSV with SQL | `/csv-sql` | Load CSV, Excel or JSON files as tables and run SQL queries on them. Export the result. |
| Parquet / Avro / Arrow Viewer | `/parquet-viewer` | Open Parquet, Avro, Arrow and NDJSON data files, preview rows and export CSV or JSON. |
| Gitignore Generator | `/gitignore-generator` | Build a .gitignore from templates for languages, editors and operating systems, with duplicates removed. |
| Conventional Commit Message Helper | `/commit-message-helper` | Write and check Conventional Commit messages, with a git commit command, branch name and version bump. |
| Semver Calculator | `/semver-calculator` | Parse, bump, compare and sort versions, and check npm ranges like ^1.2.3 with plain explanations. |
| HTTP Status Codes & MIME Types | `/http-status-codes` | Search every HTTP status code and common MIME types, and check a file type by its magic bytes. |
| Mock Data Generator | `/mock-data-generator` | Generate fake test data with a seed: names, emails, dates and more as JSON, CSV, SQL or TypeScript. |
| JSON / CSV to SQL INSERT | `/sql-insert-generator` | Turn JSON or CSV into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server. |
| JSON Diff, Flatten & Sort | `/json-tools` | Compare two JSON files by structure, flatten or unflatten paths, sort keys, pretty print or minify. |
| JWT Generator | `/jwt-generator` | Create and sign JSON Web Tokens with HS256, RS256, PS256, ES256 or EdDSA, all in your browser. |
| Diagram Maker (Mermaid) | `/diagram-maker` | Write flowcharts, sequence, class, ER and Gantt diagrams as text. Export SVG or PNG. |

### Web & SEO (13)

Meta tags, sitemaps, minifiers, redirects and web helpers.

| Tool | URL | What it does |
|---|---|---|
| Meta Tag & Open Graph Generator | `/meta-tag-generator` | Build SEO, Open Graph and Twitter Card tags, with live Google and social previews. |
| robots.txt Generator | `/robots-txt-generator` | Create a robots.txt with allow/disallow rules, AI-crawler blocking and sitemap links. |
| XML Sitemap Generator | `/sitemap-generator` | Turn a list of URLs into a valid sitemap.xml, or validate and inspect an existing one. |
| Schema Markup (JSON-LD) Generator | `/schema-markup-generator` | Structured data for articles, products, FAQs, local businesses, events, recipes and more. |
| UTM Link Builder | `/utm-builder` | Add campaign tracking parameters to URLs, in bulk if you like, and parse existing ones. |
| Redirect Rule Generator | `/redirect-generator` | Generate redirects for .htaccess, Nginx, Netlify, Vercel and Cloudflare. |
| URL Parser & Query Editor | `/url-parser` | Break a URL into its parts, edit query parameters and rebuild it. |
| HTML / CSS / JS Playground | `/html-preview` | Write HTML, CSS and JavaScript and see the result live. Export a single HTML file. |
| Email Signature Generator | `/email-signature-generator` | Design an HTML email signature for Gmail, Outlook and Apple Mail. |
| Mailto Link Generator | `/mailto-link-generator` | Make a link or QR code that opens a pre-filled email with recipients, subject and message. |
| Color Contrast Checker | `/color-contrast-checker` | Check text and background colors against WCAG AA/AAA and get accessible suggestions. |
| Screen Size & Responsive Reference | `/responsive-tester` | Common device viewports, breakpoints and a px/rem/em/vw converter. |
| Privacy Policy & Terms Generator | `/privacy-policy-generator` | Draft a privacy policy, terms of service or cookie notice from a short questionnaire. |

### Security & Privacy (13)

Encrypt files, check passwords, 2FA codes, keys and certificates.

| Tool | URL | What it does |
|---|---|---|
| Encrypt / Decrypt File | `/file-encryption` | Protect any file with a password using AES-256, and decrypt it again later. |
| Encrypt / Decrypt Text | `/text-encryption` | Encrypt a message with a password and share the result safely. |
| Password Strength Checker | `/password-strength` | See how strong a password is, how long it would take to crack, and how to improve it. |
| 2FA / TOTP Code Generator | `/totp-generator` | Generate time-based one-time codes from a secret or otpauth QR code. |
| HMAC Generator | `/hmac-generator` | Compute HMAC signatures (SHA-1/256/384/512) for text or files. |
| Email Header Analyzer | `/email-header-analyzer` | Trace an email's route and check its SPF, DKIM and DMARC results from the raw headers. |
| Bcrypt Hash Generator & Verifier | `/bcrypt-generator` | Hash passwords with bcrypt, scrypt or PBKDF2 and verify a password against a hash. |
| RSA / EC Key Pair Generator | `/key-generator` | Generate RSA, ECDSA and Ed25519 key pairs in PEM, JWK or SSH format. |
| SSL Certificate & CSR Decoder | `/certificate-decoder` | Decode X.509 certificates and CSRs: subject, issuer, validity, SANs and fingerprints. |
| CSR & Self-Signed Certificate Generator | `/csr-generator` | Create a certificate signing request or a self-signed certificate with a new key. |
| Steganography: Hide Text in Image | `/steganography` | Hide a secret message or file inside an image, and reveal it again. |
| Remove Document Metadata | `/office-metadata-remover` | Strip author, company, comments and hidden data from Word, Excel, PowerPoint and PDF files. |
| Secret Sharing (Shamir) | `/secret-splitter` | Split a secret into parts so that any chosen number of them can restore it. |

### Utilities (22)

OCR, QR codes, file transfer, hashes, Base64 and file helpers.

| Tool | URL | What it does |
|---|---|---|
| OCR: Image to Text | `/ocr` | Recognize text in images and scanned PDFs. |
| QR Code Generator | `/qr-generator` | Create QR codes for links, text, Wi-Fi and contacts. |
| QR Code Scanner | `/qr-scanner` | Read QR codes from an image or your camera. |
| QR File Transfer | `/qr-file-transfer` | Scan a QR code to send files and photos between your phone and this computer, directly from device to device. |
| File Hash / Checksum | `/hash-generator` | MD5, SHA-1, SHA-256, SHA-384 and SHA-512 for files or text. |
| Base64 Encode / Decode | `/base64` | Encode or decode text and files as Base64. |
| JSON Formatter | `/json-formatter` | Validate, format and minify JSON. |
| CSV ⇄ JSON | `/csv-json` | Convert CSV to JSON and JSON to CSV. |
| File Inspector | `/file-info` | Detect a file's real type and see its details. |
| Batch Rename Files | `/batch-rename` | Rename many files with patterns, numbering, find & replace and dates. Download as ZIP. |
| Duplicate File Finder | `/duplicate-finder` | Find identical files in a selection or folder by content, and see how much space they waste. |
| File Splitter & Joiner | `/file-splitter` | Split a large file into smaller parts and join them back together. |
| Folder Size Analyzer | `/folder-analyzer` | Pick a folder and see what takes the space: by type, by folder and largest files. |
| Packing Checklist | `/packing-checklist` | Organize items by bag or category, track quantities and reuse your list on the next trip. |
| Knitting & Crochet Row Counter | `/row-counter` | Keep separate counters for rows, pieces and pattern repeats across your craft projects. |
| Yes / No / Maybe Picker Wheel | `/yes-no-maybe-wheel` | Spin for Yes, No or Maybe, switch to two answers, or make a wheel with your own choices. |
| Pairwise Option Ranker | `/pairwise-ranker` | Compare options two at a time to build a ranked list, with ties and undo. |
| Weighted Pros and Cons List | `/pros-cons-list` | Weigh reasons for and against a decision, adjust their importance and copy your results. |
| Reminders | `/reminders` | Schedule one-time, daily or weekly reminders. Snooze an alert or export it to your calendar. |
| Typing Speed Test | `/typing-speed-test` | Type a short passage to measure words per minute and accuracy, then retry or practice a new passage. |
| Keyboard Tester | `/keyboard-tester` | Press keys to see them light up, find dead keys, read key codes and test key rollover. |
| What Is My Browser | `/browser-info` | See your browser, version, OS, screen, viewport, time zone, GPU and supported web features. |

### Conversion pages (93)

Shortcut pages that open a tool with the right options already set. All of them are listed at `/conversions`.

| Tool | Pages |
|---|---|
| Convert Image | `/jpg-to-png`, `/png-to-jpg`, `/webp-to-jpg`, `/webp-to-png`, `/jpg-to-webp`, `/png-to-webp`, `/avif-to-jpg`, `/gif-to-png`, `/bmp-to-jpg`, `/png-to-ico`, `/jpg-to-ico` |
| HEIC to JPG | `/heic-to-png` |
| SVG to PNG | `/svg-to-jpg` |
| TIFF, PSD & TGA Converter | `/tiff-to-jpg`, `/psd-to-png` |
| Image to SVG (Vectorize) | `/png-to-svg`, `/jpg-to-svg` |
| PDF to JPG / PNG | `/pdf-to-jpg`, `/pdf-to-png` |
| Images to PDF | `/jpg-to-pdf`, `/png-to-pdf`, `/heic-to-pdf` |
| Word to PDF | `/docx-to-pdf` |
| PDF to Word | `/pdf-to-docx` |
| Excel to PDF | `/xlsx-to-pdf` |
| PowerPoint to PDF | `/pptx-to-pdf` |
| PDF to PowerPoint | `/pdf-to-pptx` |
| PDF to Excel | `/pdf-to-xlsx` |
| Text to PDF | `/txt-to-pdf` |
| Markdown to HTML / PDF | `/md-to-pdf` |
| EPUB to PDF / Text | `/epub-to-pdf` |
| Extract Audio | `/mp4-to-mp3`, `/mp4-to-wav`, `/mov-to-mp3` |
| Convert Video | `/mov-to-mp4`, `/mkv-to-mp4`, `/avi-to-mp4`, `/webm-to-mp4`, `/mp4-to-webm`, `/mp4-to-mov` |
| Video to GIF | `/mp4-to-gif`, `/mov-to-gif` |
| GIF to MP4 | `/gif-to-webm` |
| Convert Audio | `/wav-to-mp3`, `/mp3-to-wav`, `/m4a-to-mp3`, `/flac-to-mp3`, `/ogg-to-mp3`, `/aac-to-mp3`, `/mp3-to-m4a`, `/mp3-to-ogg`, `/wav-to-flac` |
| Ringtone Maker | `/mp3-to-m4r` |
| Excel to CSV / JSON | `/xlsx-to-csv`, `/xlsx-to-json` |
| CSV / JSON to Excel | `/csv-to-xlsx`, `/json-to-xlsx` |
| CSV ⇄ JSON | `/csv-to-json`, `/json-to-csv` |
| JSON / YAML / XML / TOML Converter | `/json-to-yaml`, `/yaml-to-json`, `/xml-to-json` |
| Word to HTML / Text | `/docx-to-html` |
| Text / Markdown / HTML to Word | `/md-to-docx` |
| Subtitle Converter | `/srt-to-vtt`, `/vtt-to-srt` |
| Font Converter & Viewer | `/ttf-to-woff2` |
| Convert Archive | `/rar-to-zip`, `/7z-to-zip` |
| 3D Model Converter | `/stl-to-obj`, `/obj-to-stl`, `/glb-to-stl`, `/obj-to-glb` |
| GPX / KML / GeoJSON Converter | `/gpx-to-kml`, `/kml-to-gpx`, `/gpx-to-geojson` |
| Comic Book Converter (CBZ / CBR) | `/cbz-to-pdf`, `/cbr-to-pdf`, `/pdf-to-cbz` |
| Email Viewer (EML / MSG) | `/eml-to-pdf`, `/msg-to-pdf` |
| vCard / Contacts Converter | `/vcf-to-csv`, `/csv-to-vcf` |
| Calendar File (ICS) Maker & Viewer | `/ics-to-csv` |
| Jupyter Notebook Viewer | `/ipynb-to-html`, `/ipynb-to-pdf` |
| Parquet / Avro / Arrow Viewer | `/parquet-to-csv` |
| MOBI / FB2 / AZW3 Converter | `/mobi-to-epub`, `/mobi-to-pdf`, `/fb2-to-epub` |
| Animated WebP / APNG Converter | `/gif-to-webp`, `/webp-to-gif` |
| HTML to Markdown | `/html-to-md` |
<!-- catalogue:end -->

## 5. How it is built

- **Stack:** Vite with plain JavaScript modules. No framework, no backend.
- **Loading:** every tool is a separate module loaded only when its page is opened, so the home page stays light. Heavy engines (video, OCR, AI models) load only inside the tools that need them.
- **Pages:** the router uses real URLs (`/merge-pdf`, `/category/pdf`). Old `#/tool` links redirect automatically.

```
index.html              page shell
public/                 icons, app manifest, AI model files (background removal, face detection, pronunciation data)
build/
  site-plugin.js        generates per-page HTML with SEO text and JSON-LD, sitemap, robots.txt, llms.txt, 404.html and the service worker
  sw-template.js        service worker (offline support)
  gen-project-md.mjs    regenerates the catalogue in this file
src/
  main.js               header, home, category, tool and conversion pages, search, routing, install/offline
  registry.js           the list of every tool and category (id, name, description, keywords, icon)
  conversions.js        the conversion pages and the options each one presets
  seo/<category>.js     search title, description, summary, how-to, details and FAQ for each tool (seo/conversions.js for conversion pages)
  seo/site.js           the same for the home, category, conversions and About pages
  seo/render.js         HTML for those sections, shared by the app and the build
  filetypes.js          which file types each tool accepts (powers "Drop any file" and "Continue with")
  i18n.js, i18n/*.js    translations
  ui.js                 shared interface kit: file picker, file list, form controls, progress, results, downloads
  styles.css            design tokens and all shared styles
  assets/fonts/         Instrument Sans (self-hosted)
  lib/pdf.js            PDF reading and writing helpers
  lib/ffmpeg.js         shared video/audio engine (one job at a time, recovers from crashes)
  tools/<category>/<tool-id>.js    one module per tool
```

**Adding a tool:** add an entry to `src/registry.js`, add its accepted file types to `src/filetypes.js`, and create `src/tools/<folder>/<tool-id>.js` exporting `async function mount(root, tool)`. Files starting with `_` are helpers and are never treated as tools. Then add its name to the translation files in `src/i18n/`, and its search copy to `src/seo/<category>.js` (the build warns about pages without one).

## 6. Libraries and licences

All code that ships to visitors uses permissive licences (MIT, BSD, Apache-2.0 or ISC), with no exceptions. Fonts are under the SIL Open Font License.

| Area | Libraries |
|---|---|
| PDF | `@cantoo/pdf-lib` (editing, AES encryption), `pdfjs-dist` (rendering, text), `jspdf`, `jspdf-autotable`, `pkijs`, `asn1js`, `node-forge` (digital signatures) |
| Video and audio | `@ffmpeg/ffmpeg` + `@ffmpeg/core` (WebAssembly, self-hosted) |
| Images | Canvas, `@jsquash/jpeg` (MozJPEG), `@jsquash/oxipng`, `@jsquash/webp`, `upng-js`, `heic2any`, `utif`, `ag-psd`, `gifenc`, `gifuct-js`, `imagetracerjs` |
| AI (on device) | `@huggingface/transformers` (Whisper speech-to-text), `onnxruntime-web` (background removal, stem splitting), `@mediapipe/tasks-vision` (face detection); AI Voice runs the Kokoro model through `@huggingface/transformers` with this project's own English pronunciation engine (`src/tools/audio/_g2p-*.mjs`, data in `public/models/g2p/`) |
| Office documents | `mammoth` (Word reading), `docx` (Word writing), SheetJS `xlsx` 0.20.3, `pptxgenjs`, `fast-formula-parser` |
| Archives | `jszip`, `libarchive.js` (RAR, 7z, TAR and more) |
| Text, data and code | `marked`, `dompurify`, `turndown`, `js-yaml`, `fast-xml-parser`, `smol-toml`, `prettier`, `terser`, `csso`, `svgo`, `sql-formatter`, `sql.js`, `latex.js` (LaTeX preview), `hyparquet`, `apache-arrow`, `jsonpath-plus`, `cronstrue`, `mermaid`, `katex`, `highlight.js`, `codemirror` |
| Security | `@noble/hashes`, `@noble/curves`, `bcryptjs`, `@zxcvbn-ts/*`, `shamir-secret-sharing`, WebCrypto |
| Other | `three` (3D), `qrcode`, `jsqr`, `@zxing/*`, `jsbarcode`, `opentype.js`, `wawoff2`, `postal-mime`, `foliate-js`, `libphonenumber-js`, `ua-parser-js` 1.x, `peerjs`, `tesseract.js`, `lucide` (icons) |

**Licence notes**

- **AI Voice:** `kokoro-js` and its espeak-ng phonemizer (GPL-3.0) were removed. The project ships its own English text-to-phoneme engine instead, built from permissively licensed data. In tests it got 1.67% of phonemes wrong versus 8.08% for espeak-ng, and Whisper re-transcription of its speech had 8 word errors in 452 versus 10. It is slightly weaker on unusual names.
- **SheetJS** is installed from the official SheetJS CDN tarball (Apache-2.0), not the outdated npm package.
- **ua-parser-js** is pinned to 1.x (MIT); 2.x is AGPL and must not be used.

## 7. Privacy and network use

Files are never uploaded. These are the only network requests the site makes, and none of them include file contents:

| What | When | What is sent |
|---|---|---|
| The site's own files | Opening any page | Normal page requests to wherever the site is hosted |
| AI models (speech-to-text, AI voice, stem splitter) | First use of those tools, then cached | Model download from huggingface.co |
| OCR language data | First use of a language | Download from jsDelivr |
| Currency rates | Opening the Currency Converter | A request for the daily European Central Bank rates (currency codes only) |
| QR File Transfer | While connecting two devices | A short connection handshake through the free public PeerJS server. File data goes directly between the devices, encrypted. If a direct path is blocked, it passes through PeerJS's relay, still encrypted. |
| Home page "Upload from your phone" QR | On a desktop, once the drop panel is on screen (not on phones) | The same PeerJS handshake, so the QR code is ready to scan. Nothing is sent until a phone connects and you choose files on it. |
| README Generator: "Fill from GitHub" | Only when you click it | A request to GitHub's public API for the repository you typed |
| README Generator: badge preview | While badges are switched on | Badge images load from img.shields.io, as they will on GitHub |

## 8. Testing

Every tool was tested in a real browser (Playwright, headless Chromium) against a production build, and outputs were checked with independent tools rather than by eye. The final pass on one build covered 111 test suites, every one of the 397 pages at desktop and phone widths, all seven languages and QR transfer. The test scripts were run during development and are not part of this repository.

- **Documents:** `pdfinfo`, `pdftotext`, `pdffonts`, `pdfsig` (poppler); Python libraries for Word, Excel and calendar files; `xmllint`.
- **Media:** `ffprobe` for formats, durations, frame rates and loudness; byte hashes to confirm "no re-encode" edits.
- **Calculators and security:** results compared with values computed separately (Python `Decimal`, `Fraction`, `datetime`, `ipaddress`, OpenSSL, published RFC test vectors).
- **Site:** navigation, deep links, conversion presets, handoff between tools, drop-any-file, favourites, search, category pages, 404, offline mode and the service worker (25 checks); all seven languages; QR transfer with two browser sessions, byte-for-byte (15 checks).

## 9. Known limitations

- **Speed of video and audio:** processing uses single-threaded WebAssembly. Expect it to be slower than desktop apps; files over about 1-2 GB may run out of browser memory.
- **AI tools** (Stem Splitter, AI Voice, Transcribe) run on the processor, not the graphics card. Stem splitting takes about 1-2× the song's length; the first use downloads the model (up to about 175 MB).
- **PDF/A:** checked by the tool's own validator and poppler, not by a certified validator such as veraPDF; the tool says so.
- **Digital signatures:** RSA certificates only. Signature verification does not check trusted certificate authorities or revocation; the tool says so.
- **Fonts in generated PDFs:** some tools use standard PDF fonts that cover Latin characters only and warn when text needs another script.
- **Spreadsheet Editor:** saving does not keep cell styling or merged cells; it warns on open.
- **3D:** FBX, 3MF, DAE and 3DS loading is implemented but untested for lack of sample files. Draco-compressed glTF is not supported.
- **Unsupported formats:** old binary `.doc` and `.ppt`. Extract ZIP cannot open password-protected entries and points to Extract Archive, which can. The tools say so.
- **QR File Transfer** needs internet for the handshake and relies on the free PeerJS service. A phone cannot reach `localhost`; use `npm run dev:lan` locally.
- **LaTeX:** the LaTeX tools preview documents with latex.js, a JavaScript reimplementation, not a TeX engine (TeX engines that run in a browser are GPL/AGPL). Standard documents, maths, tables, figures, footnotes, theorems and custom commands work; TikZ, BibTeX/biblatex, image files and `\input` do not. PDF export uses the browser's print dialog. Generated `.tex` files were checked for structure and escaping but not compiled with a TeX engine during testing.
- **Resume ATS Checker** is a transparent heuristic, not a real applicant-tracking system, and its word lists are English only.
- **Languages:** tool screens (options, buttons, messages) are in English in every language.

## 10. Open decisions and next steps

1. **Before going public:** choose the domain, build with `SITE_URL`, and decide whether to keep the public PeerJS server or run your own.
