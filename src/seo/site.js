// SEO and GEO copy for the home page, category pages, the conversions list and the About page.
// {n} is replaced with the live tool count (whole site, or the category).
export const HOME = {
  title: 'Free Online File Tools: PDF Editor, Image and Video Converter',
  desc: 'Free browser tools to edit, convert and compress PDF, images, video, audio and Office files. No upload, no sign-up, no watermark. {n} tools in one place.',
  intro: 'OneForAll is a free website with {n} file tools that run entirely in your web browser. It edits, converts, compresses and creates PDF, image, video, audio, Word, Excel and PowerPoint files without uploading them, with no account, no watermark and no daily limit.',
  faq: [
    ['Is OneForAll free?', 'Yes. Every tool is free to use with no account, no watermark on the output and no daily limit.'],
    ['Are my files uploaded to a server?', 'No. Files are opened and processed by your own browser, on your device. A few tools download a program or AI model the first time you use them, but your files are never sent anywhere.'],
    ['Does OneForAll work on a phone?', 'Yes. The site works in mobile browsers on Android and iPhone as well as on Windows, Mac, Linux and ChromeOS. Very large videos are faster on a computer.'],
    ['Can I use the tools offline?', 'Mostly. OneForAll can be installed as an app, and tools you have opened once keep working without an internet connection.'],
    ['Is there a file size limit?', 'There is no fixed limit set by OneForAll. The practical limit is your device memory, so very large videos or PDFs need a computer with more RAM.'],
  ],
};

export const CATEGORY = {
  pdf: {
    title: 'Free PDF Tools Online: Edit, Merge, Compress and Convert PDF',
    desc: 'Edit, merge, split, compress, sign, protect and convert PDF files free in your browser. PDF to Word, JPG to PDF and more. Files never leave your device.',
    h1: 'Free Online PDF Tools',
    intro: 'OneForAll has {n} free PDF tools that run in your browser: edit text and fill forms, merge and split, compress, sign, add passwords, and convert PDF to and from Word, Excel, PowerPoint and images. Your PDFs are processed on your device and never uploaded.',
    faq: [
      ['How do I edit a PDF for free?', 'Open Edit PDF, add your file, and use Edit text, Add text, Tick or Sign on the page. Then save the edited PDF. It is free and needs no account.'],
      ['Can I convert a PDF to Word?', 'Yes. PDF to Word turns the text of a PDF into an editable .docx file you can open in Microsoft Word, Google Docs or LibreOffice.'],
      ['Is it safe to use these tools for private documents?', 'Your PDF is never uploaded. It is read and changed by your own browser, so contracts, IDs and forms stay on your device.'],
    ],
  },
  image: {
    title: 'Free Image Tools Online: Compress, Resize, Crop and Convert',
    desc: 'Compress, resize, crop, convert and edit images free in your browser. Remove backgrounds, convert HEIC to JPG, make passport photos. No upload needed.',
    h1: 'Free Online Image Tools',
    intro: 'OneForAll has {n} free image tools that run in your browser: compress and resize photos, crop, convert between JPG, PNG, WEBP, HEIC and more, remove backgrounds and make passport photos. Images are processed on your device, never uploaded.',
    faq: [
      ['How do I reduce the size of a photo?', 'Use Compress Image to lower the file size, or Resize Image to change the pixel dimensions. Both work on several images at once.'],
      ['Can I convert iPhone HEIC photos to JPG?', 'Yes. HEIC to JPG converts iPhone photos to JPG or PNG in your browser, so they open on any computer or website.'],
      ['Are my photos uploaded?', 'No. Your photos are processed by your browser on your device. AI tools such as background removal download their model once, then run locally.'],
    ],
  },
  video: {
    title: 'Free Video Tools Online: Convert, Compress, Trim and Edit',
    desc: 'Convert, compress, trim, crop and edit videos free in your browser. MP4, MOV, WEBM, GIF and more, with no upload and no watermark on your video.',
    h1: 'Free Online Video Tools',
    intro: 'OneForAll has {n} free video tools that run in your browser: convert between MP4, MOV, WEBM and other formats, compress, trim, crop, rotate, add subtitles or audio, and make GIFs. Videos are processed on your device with no upload and no watermark.',
    faq: [
      ['How do I compress a video for free?', 'Open Compress Video, add your file, choose the quality, and download the smaller video. It runs in your browser and adds no watermark.'],
      ['Can I convert MOV to MP4?', 'Yes. Convert Video converts between MP4, MOV, WEBM, MKV and AVI in your browser.'],
      ['Why is video processing slower than desktop software?', 'The video engine runs inside your browser on your own device, which is private but slower than native apps. Short clips finish quickly; long or 4K videos take longer.'],
    ],
  },
  audio: {
    title: 'Free Audio Tools Online: Convert, Cut, Join and Edit Audio',
    desc: 'Convert, cut, join, compress and adjust audio free in your browser. MP3, WAV, M4A, OGG, FLAC and more. Extract audio from video. No upload.',
    h1: 'Free Online Audio Tools',
    intro: 'OneForAll has {n} free audio tools that run in your browser: convert between MP3, WAV, M4A, OGG and FLAC, cut and join tracks, change volume, speed and pitch, and extract audio from video. Audio files are processed on your device and never uploaded.',
    faq: [
      ['How do I convert audio to MP3?', 'Open Convert Audio, add your file, choose MP3 as the output format, and download the result.'],
      ['Can I cut a song or make a ringtone?', 'Yes. Trim Audio cuts a track to the start and end time you choose and can add fades.'],
      ['Are my audio files uploaded?', 'No. Audio is decoded and processed by your browser on your own device.'],
    ],
  },
  docs: {
    title: 'Free Document Converters: Word, Excel, PowerPoint and Markdown',
    desc: 'Convert and edit Word, Excel, PowerPoint, CSV, Markdown and text files free in your browser. Word to PDF, Excel to CSV and more, with no upload.',
    h1: 'Free Office and Document Tools',
    intro: 'OneForAll has {n} free document tools that run in your browser: convert Word, Excel and PowerPoint files to PDF and other formats, work with CSV and Markdown, and create documents. Your files are processed on your device and are not uploaded.',
    faq: [
      ['Can I convert Word to PDF without Microsoft Office?', 'Yes. Word to PDF converts .docx files in your browser, so you do not need Office installed.'],
      ['Do I need an account?', 'No. All document tools are free and work without signing up.'],
      ['Will the layout stay exactly the same?', 'Text, headings, lists, tables and images are kept. Complex layouts with unusual fonts or text boxes can look slightly different after conversion.'],
    ],
  },
  archive: {
    title: 'Free ZIP Tools Online: Create and Extract ZIP, RAR and 7Z',
    desc: 'Create ZIP files and extract ZIP, RAR, 7Z and TAR archives free in your browser. Convert between archive formats with no upload and no install.',
    h1: 'Free Online ZIP and Archive Tools',
    intro: 'OneForAll has {n} free archive tools that run in your browser: create ZIP files, extract ZIP, RAR, 7Z and TAR archives, and convert between archive formats. Archives are opened on your device, so nothing is uploaded and nothing needs installing.',
    faq: [
      ['How do I open a RAR file without WinRAR?', 'Use Extract RAR / 7Z / TAR. Add the archive and download the files inside, one by one or all together.'],
      ['Can I make a ZIP file on my phone?', 'Yes. Create ZIP works in mobile browsers: pick the files and download the ZIP.'],
      ['Are my files uploaded?', 'No. Archives are read and written by your browser on your device.'],
    ],
  },
  '3d': {
    title: 'Free 3D Model Viewer and Converter: STL, OBJ, GLB, PLY',
    desc: 'View and convert 3D models free in your browser. Open STL, OBJ, GLB and PLY files, rotate and inspect them, and convert between formats. No upload.',
    h1: 'Free Online 3D Model Tools',
    intro: 'OneForAll has free 3D tools that run in your browser: a 3D model viewer for STL, OBJ, GLB and PLY files and a converter between those formats. Models are loaded on your device and never uploaded.',
    faq: [
      ['How can I open an STL file without software?', 'Drop the file on 3D Model Viewer. It shows the model in your browser, where you can rotate and zoom it.'],
      ['Can I convert STL to OBJ or GLB?', 'Yes. 3D Model Converter converts between STL, OBJ, GLB and PLY in your browser.'],
    ],
  },
  text: {
    title: 'Free Text Tools Online: Word Counter, Case Converter and More',
    desc: 'Count words, change case, remove duplicates, sort lines, compare text and more, free in your browser. Your text stays on your device.',
    h1: 'Free Online Text Tools',
    intro: 'OneForAll has {n} free text tools that run in your browser: count words and characters, change case, clean up spacing, sort and deduplicate lines, compare two texts and encode or decode text. What you type stays on your device.',
    faq: [
      ['How do I count words in a text?', 'Paste the text into Word Counter. It shows words, characters, sentences and reading time.'],
      ['Can I compare two versions of a text?', 'Yes. Text Compare highlights the differences between two texts.'],
    ],
  },
  fitness: {
    title: 'Free Gym and Fitness Tools',
    desc: 'Log your gym workouts, time work and rest intervals, and calculate running pace or finish times.',
    h1: 'Gym and Fitness Tools',
    intro: 'Use these {n} browser tools to record a strength workout, time a circuit or find the pace for a run.',
    faq: [['Can I keep a copy of my gym log?', 'Yes. Download your workout history as CSV from the Workout Log.']],
  },
  calc: {
    title: 'Free Online Calculators: Unit, Date, Salary and Finance',
    desc: 'Free calculators for units, dates, salary and tax, percentages, loans, BMI and time zones. No sign-up, and they work right in your browser.',
    h1: 'Free Online Calculators',
    intro: 'OneForAll has {n} free calculators that run in your browser, covering unit conversion, dates and age, salary, hikes and income tax, percentages, loans and interest, meeting times across time zones, and health measures such as BMI.',
    faq: [
      ['Are the calculators free?', 'Yes. Every calculator is free and needs no sign-up.'],
      ['Do the calculators work offline?', 'Yes, once the page has loaded. Currency Converter needs a connection only to refresh its daily exchange rates, and keeps the last ones it downloaded.'],
    ],
  },
  create: {
    title: 'Free Online Makers: Invoice, Resume, Contract and Payslip',
    desc: 'Make invoices, resumes, payslips, expense reports, NDAs and contracts, charts and certificates free in your browser. PDF or Word, no sign-up.',
    h1: 'Free Online Create and Design Tools',
    intro: 'OneForAll has {n} free makers that run in your browser: build invoices, resumes, payslips, expense reports, resignation letters, NDAs, service, sales and partnership agreements, charts, calendars and certificates from simple forms, then download them as PDF, Word or image files with no sign-up and no watermark.',
    faq: [
      ['Can I make a resume for free without signing up?', 'Yes. Resume / CV Builder works in your browser and downloads a PDF with no account and no watermark.'],
      ['Is my information saved anywhere?', 'What you type stays in your browser on your device. It is not sent to a server.'],
      ['Are the contract templates legal advice?', 'No. The NDA, service, sales and partnership agreements are general plain-English templates. Laws and formalities such as stamp duty differ by country, so have important agreements reviewed by a lawyer.'],
    ],
  },
  dev: {
    title: 'Free Developer Tools Online: JSON, Base64, Regex and More',
    desc: 'Format and validate JSON, YAML and XML, encode Base64 and URLs, test regex, generate UUIDs and hashes. Free developer tools that run in your browser.',
    h1: 'Free Online Developer Tools',
    intro: 'OneForAll has {n} free developer tools that run in your browser: format and validate JSON, YAML and XML, convert between data formats, encode and decode Base64, URLs and JWTs, test regular expressions and generate IDs and hashes. Your data is processed locally and never sent to a server.',
    faq: [
      ['Is it safe to paste API keys or tokens here?', 'The tools run in your browser and do not send what you paste anywhere. As with any website, avoid pasting live production secrets when you do not need to.'],
      ['Do these tools work offline?', 'Yes. After the page loads once, the developer tools work without a connection.'],
    ],
  },
  web: {
    title: 'Free SEO and Web Tools: Meta Tags, Sitemap and robots.txt',
    desc: 'Generate meta tags, Open Graph tags, XML sitemaps, robots.txt, schema markup and UTM links free in your browser. Plus redirects and contrast checks.',
    h1: 'Free Online Web and SEO Tools',
    intro: 'OneForAll has {n} free web and SEO tools that run in your browser: generate meta and Open Graph tags, XML sitemaps, robots.txt and JSON-LD schema markup, build UTM links and redirect rules, and check color contrast.',
    faq: [
      ['How do I create a robots.txt file?', 'Open robots.txt Generator, set the rules for the paths you want to allow or block, and save the file at the root of your site.'],
      ['Can I generate schema markup for my page?', 'Yes. Schema Markup Generator builds JSON-LD for common types that you paste into your page.'],
    ],
  },
  security: {
    title: 'Free Security Tools: Encrypt Files, Passwords and 2FA Codes',
    desc: 'Encrypt files and text, check password strength, generate 2FA codes, keys and certificates, and remove metadata. Free tools that run in your browser.',
    h1: 'Free Online Security and Privacy Tools',
    intro: 'OneForAll has {n} free security and privacy tools that run in your browser: encrypt files and text with a password, check password strength, generate 2FA codes, keys and certificates, and remove hidden metadata from documents. Secrets and files stay on your device.',
    faq: [
      ['Is it safe to encrypt files on a website?', 'These tools run inside your browser, so your files and passwords are never sent to a server.'],
      ['What happens if I forget the password of an encrypted file?', 'The file cannot be recovered. There is no reset, because no one else ever has the key.'],
    ],
  },
  utils: {
    title: 'Free File Utilities: OCR, QR Codes, Hashes and File Transfer',
    desc: 'Extract text from images with OCR, make and scan QR codes, send files to your phone, check file hashes and more. Free utilities in your browser.',
    h1: 'Free Online File Utilities',
    intro: 'OneForAll has {n} free utilities that run in your browser: extract text from images with OCR, make and scan QR codes, send files between devices, check file hashes, encode Base64 and rename files in bulk.',
    faq: [
      ['How do I copy text from an image?', 'Open OCR: Image to Text, add the picture, choose the language and copy or download the recognized text.'],
      ['How do I send a file from my computer to my phone?', 'Use QR File Transfer: scan the QR code with your phone, then send the file. It travels encrypted from one device to the other over WebRTC and is not stored on a server.'],
    ],
  },
};

export const CONVERSIONS_PAGE = {
  title: 'Free File Converters: JPG to PDF, HEIC to JPG, MP4 to MP3',
  desc: 'Popular free file conversions in one list: JPG to PDF, PDF to Word, HEIC to JPG, PNG to JPG, MP4 to MP3, Word to PDF and more. No upload needed.',
  h1: 'Popular File Conversions',
  intro: 'OneForAll converts {n} popular file format pairs for free in your browser, including JPG to PDF, PDF to Word, HEIC to JPG, WEBP to PNG, MP4 to MP3 and Word to PDF. Files are converted on your device and never uploaded.',
};

export const ABOUT = {
  title: 'About OneForAll: Free File Tools That Run in Your Browser',
  desc: 'OneForAll is a free collection of file tools that process files on your own device. How it works, what data it uses, and why there are no uploads.',
  h1: 'About OneForAll',
  intro: 'OneForAll is a free website with {n} tools for PDF, image, video, audio, Office, archive and text files. Every tool runs inside your web browser, so your files are processed on your own device and are never uploaded to a server.',
  sections: [
    ['How it works', [
      'Each tool is a small program that your browser downloads and runs locally. When you add a file, the browser reads it from your device, the tool changes it in memory, and the result is saved straight back to your device. Heavy tools use WebAssembly versions of well known open source libraries, such as FFmpeg for video and audio and pdf.js for PDF rendering.',
      'Some tools need a larger program or AI model, for example background removal, speech to text and OCR. Those download once the first time you use them and are cached by your browser. Your files still stay on your device.',
    ]],
    ['Privacy', [
      'OneForAll has no accounts, no uploads and no file storage. There is nothing to sign up for and nothing to delete afterwards, because your files never reach a server. Settings such as your language, theme, favorites and recent tools are kept in your browser\'s local storage.',
      'A few tools talk to the network on purpose, and say so on the page: for example QR File Transfer sends a file directly to the other device you connect, Currency Converter downloads daily exchange rates, and the "(online)" voices in Text to Speech send your text to your browser\'s speech service.',
    ]],
    ['Cost and limits', [
      'Every tool is free, with no watermark on the output and no daily limit. There is no fixed file size limit either: the practical limit is the memory and speed of your device, so very large videos are better handled on a computer than on a phone.',
    ]],
    ['Works everywhere', [
      'OneForAll works in current versions of Chrome, Edge, Firefox and Safari on Windows, Mac, Linux, ChromeOS, Android and iPhone. It can be installed as an app, and tools you have used once keep working offline. The site is available in English, Hindi, Spanish, French, German, Portuguese and Indonesian.',
    ]],
  ],
};
