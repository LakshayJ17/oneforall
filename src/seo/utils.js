// SEO and GEO copy for the Utility tools. Checked against each tool's code.
export default {
  'pros-cons-list': {
    "title": "Weighted Pros and Cons List",
    "h1": "Weighted Pros and Cons List",
    "desc": "Weigh reasons for and against a decision, adjust their importance and copy your results.",
    "intro": "Weigh reasons for and against a decision, adjust their importance and copy your results.",
    "steps": [
      "Enter your decision and a reason.",
      "Choose Pro or Con, set its importance from one to five and add it.",
      "Adjust individual weights and copy the list with its totals."
    ],
    "about": [
      "Each reason contributes its own importance value. Several small benefits can be compared with a single drawback you consider more important."
    ],
    "faq": [
      [
        "What determines the balance?",
        "The tool adds the importance values separately for the pros and the cons. A larger total shows which side you gave more weight."
      ]
    ]
  },
  'pairwise-ranker': {
    "title": "Pairwise Option Ranker",
    "h1": "Pairwise Option Ranker",
    "desc": "Compare options two at a time to build a ranked list, with ties and undo.",
    "intro": "Compare options two at a time to build a ranked list, with ties and undo.",
    "steps": [
      "Enter one option on each line and start comparing.",
      "Choose your preferred option or select Tie for each pair.",
      "Review the ranked list, undo a comparison or copy the results."
    ],
    "about": [
      "Every possible pair appears once. Four options require six comparisons, and six options require fifteen."
    ],
    "faq": [
      [
        "How are ties scored?",
        "A win gives the chosen option one point. A tie gives both options half a point. Equal final scores share a rank."
      ]
    ]
  },
  'yes-no-maybe-wheel': {
    "title": "Yes / No / Maybe Picker Wheel",
    "h1": "Yes / No / Maybe Picker Wheel",
    "desc": "Spin for Yes, No or Maybe, switch to two answers, or make a wheel with your own choices.",
    "intro": "Spin for Yes, No or Maybe, switch to two answers, or make a wheel with your own choices.",
    "steps": [
      "Choose Yes / No / Maybe, Yes / No, or Custom choices.",
      "For a custom wheel, enter a different choice on each line.",
      "Select Spin wheel and read the answer at the pointer."
    ],
    "about": [
      "The pointer stays fixed while the wheel turns. Reduced-motion mode shows the result immediately. The most recent eight spins are kept until the choices change or you leave the tool."
    ],
    "faq": [
      [
        "Does each option have the same chance?",
        "Yes. Each distinct option occupies one equal slice and is selected using the browser’s cryptographic random number generator."
      ]
    ]
  },
  'row-counter': {
    "title": "Knitting and Crochet Row Counter",
    "desc": "Keep project counters for completed rows, stitches or pieces and follow a repeating pattern.",
    "h1": "Knitting and Crochet Row Counter",
    "intro": "Keep project counters for completed rows, stitches or pieces and follow a repeating pattern.",
    "steps": [
      "Enter the project and counter name.",
      "Choose a starting count and optionally the length of a pattern repeat.",
      "Add or subtract one as you work."
    ],
    "about": [
      "For a four-row repeat, completing row four starts a new repeat. The display shows which step comes next."
    ],
    "faq": [
      [
        "Can I count squares separately from rows?",
        "Yes. Create a second counter under the same project name. Each count is saved in this browser."
      ]
    ]
  },
  'packing-checklist': {
    "title": "Reusable Travel Packing Checklist",
    "desc": "Group your travel list by bag, add quantities, check off packed items and reuse the list.",
    "h1": "Reusable Travel Packing Checklist",
    "intro": "Group your travel list by bag, add quantities, check off packed items and reuse the list.",
    "steps": [
      "Enter an item, its quantity and where you plan to pack it.",
      "Choose a category to focus on one bag at a time.",
      "Check off each item as you pack, or copy the visible list."
    ],
    "about": [
      "The count tracks checklist entries. Two pairs of socks on one line count as one item to check."
    ],
    "faq": [
      [
        "Can I reuse the list for another trip?",
        "Choose Unpack all for next trip. The items, quantities and categories stay in this browser and all checkboxes are cleared."
      ]
    ]
  },
  reminders: {
    title: 'Reminders with Daily and Weekly Schedules',
    desc: 'Set reminders in your browser, snooze them for ten minutes or download schedules for your calendar.',
    h1: 'Schedule a reminder',
    intro: 'Keep track of tasks with a name, local date and time. Due reminders appear on any open OneForAll page.',
    steps: ['Enter a reminder name and a future date and time.', 'Choose Once, Daily or Weekly and add the reminder.', 'Mark a reminder done, snooze a due task or export the original schedule.'],
    about: ['Upcoming and overdue reminders are saved on this device. Completing a repeating reminder moves it to the next scheduled occurrence.'],
    faq: [['Can I receive an alert after closing the site?', 'Import the exported .ics file into a calendar app and enable its alerts. OneForAll itself checks due reminders when the site is open.']],
  },
  'typing-speed-test': {
    title: 'Typing Speed Test with WPM and Accuracy',
    desc: 'Practice typing a short English passage and check your words per minute, accuracy and elapsed time.',
    h1: 'Measure typing speed and accuracy',
    intro: 'Type the displayed passage at your own pace. The next character is underlined and mismatches have a wavy underline.',
    steps: ['Start typing in the text box to start the clock.', 'Follow the passage through its final character.', 'Review your result, retry the same passage or choose the next one.'],
    about: ['Speed uses a five-character word. Only characters matching the passage at the same position count toward words per minute, including spaces and punctuation.'],
    faq: [['How does correcting a mistake affect accuracy?', 'Accuracy measures the text currently in the box. A corrected character counts as correct, while the clock keeps running during the edit.']],
  },
  'ocr': {
    title: 'Image to Text OCR: Extract Text from Images and PDFs',
    desc: 'Free OCR in your browser: extract text from JPG, PNG and scanned PDFs in 38 languages, and make searchable PDFs. Files are processed on your device.',
    h1: 'Image to Text Converter (OCR)',
    intro: 'OneForAll OCR is a free image to text converter that runs in your browser. It reads text from photos, screenshots and scanned PDFs in 38 languages and can also save a searchable PDF. Recognition happens on your device; only the language model is downloaded once from a CDN, and your files are never uploaded.',
    steps: [
      'Click Choose images or PDFs and add one or more JPG, PNG, WEBP or scanned PDF files.',
      'Pick the Language, and a Second language if the document mixes two.',
      'Tick Also create a searchable PDF if you want one, then click Recognize text.',
      'Copy the text, edit it in the box, or download it as a .txt file.',
    ],
    about: [
      'OneForAll OCR uses the Tesseract engine compiled to WebAssembly. It supports 38 languages, including English, Spanish, French, German, Hindi, Arabic, Russian, Chinese, Japanese and Korean, and you can combine two languages for mixed documents. Images can be JPG, PNG, WEBP, BMP or GIF. Scanned PDFs are rendered page by page at 150, 200 or 300 DPI before recognition.',
      'The result is shown as editable text with a word count and a confidence score, and you can download it as a .txt file. With Also create a searchable PDF, you get a PDF that keeps the scan image and adds an invisible text layer, so you can search, select and copy text. This is useful for scanned contracts, receipts, book pages and screenshots of text.',
      'The first time you use a language, its model (about 2 to 15 MB) downloads from the jsDelivr CDN and is cached by your browser. After that, the OCR engine runs locally and your images and PDFs are never sent to a server. Sharp, straight, well-lit scans give the most accurate results.',
    ],
    faq: [
      ['How do I copy text from an image?', 'Add the image to OneForAll OCR, choose its language and click Recognize text. The recognized text appears in a box where you can copy it or download it as a .txt file.'],
      ['Can I make a scanned PDF searchable?', 'Yes. Tick Also create a searchable PDF before you click Recognize text. You get a PDF with the original page images plus selectable, searchable text.'],
      ['Which languages does the OCR support?', 'It supports 38 languages, including English, Spanish, French, German, Portuguese, Russian, Arabic, Hindi, Bengali, Tamil, Chinese, Japanese and Korean. You can pick two at once.'],
      ['Are my images uploaded for OCR?', 'No. Text recognition runs in your browser. Only the language model file is downloaded from a CDN the first time you use a language.'],
      ['Why is the OCR result wrong or empty?', 'Check that the right language is selected and use a sharper, higher-resolution image. Blurry, skewed or dark photos lower the confidence score.'],
    ],
  },

  'qr-generator': {
    title: 'QR Code Generator: Links, Wi-Fi, Contacts and Text',
    desc: 'Free QR code generator for URLs, text, Wi-Fi, contact cards, email, SMS and phone numbers. Custom colors and size, PNG, SVG or JPG. No sign-up.',
    h1: 'QR Code Generator',
    intro: 'OneForAll QR Code Generator is a free tool that creates QR codes in your browser. It makes codes for website links, plain text, Wi-Fi networks, contact cards (vCard), email, SMS and phone numbers, with your own colors and size. You can download the code as PNG, SVG or JPG with no sign-up and no watermark.',
    steps: [
      'Pick a type: URL, Text, Wi-Fi, Contact, Email, SMS or Phone.',
      'Fill in the details, such as the Website URL or the Wi-Fi Network name and Password.',
      'Adjust Error correction, Download size, margin and colors if you like.',
      'Click Download PNG, Download SVG or JPG.',
    ],
    about: [
      'The generator builds standard QR codes that any phone camera can read. A Wi-Fi QR code lets guests join your network by scanning instead of typing the password, and supports WPA, WEP, open and hidden networks. A Contact code stores a vCard with name, company, phones, email, website and address. Email, SMS and Phone codes open a prefilled message or call.',
      'You can set error correction from Low (7%) to High (30%), the download size from 128 to 2048 pixels, the quiet zone margin, and the foreground and background colors, or use a transparent background for PNG and SVG. A warning appears when contrast is too low or the colors are inverted, since many scanners cannot read those. The codes are static, so they never expire and do not track scans.',
      'The QR code is generated in your browser as you type, and the preview shows the QR version, module count and number of bytes encoded. If the content is too long for a QR code, you are told to shorten it or lower the error correction. The text, links and Wi-Fi passwords you enter are not sent to any server.',
    ],
    faq: [
      ['How do I make a QR code for my Wi-Fi?', 'Choose Wi-Fi, enter the Network name (SSID), pick the Security type and type the password. Download the code and print it; guests scan it to connect.'],
      ['Do these QR codes expire?', 'No. The data is stored in the code itself, with no redirect service in between, so the code keeps working as long as the content (for example the link) is valid.'],
      ['Can I download the QR code as SVG?', 'Yes. Click Download SVG for a vector file that stays sharp at any print size. PNG and JPG are also available.'],
      ['Can I change the QR code colors?', 'Yes. Set the Foreground and Background colors, or tick Transparent background. Keep a dark code on a light background so phones can scan it.'],
    ],
  },

  'qr-scanner': {
    title: 'QR Code Scanner Online: Scan from Image or Camera',
    desc: 'Scan QR codes online from a photo, screenshot or your camera. Reads links, Wi-Fi, contacts, email and text. Free, runs in your browser, nothing uploaded.',
    h1: 'QR Code Scanner Online',
    intro: 'OneForAll QR Code Scanner is a free online QR reader that runs in your browser. It decodes a QR code from an image, a pasted screenshot or your device camera, and shows the content: a link, Wi-Fi details, a contact card, an email, SMS, phone number or text. Images and video stay on your device.',
    steps: [
      'Choose From image or Use camera.',
      'Drop or pick an image with a QR code, paste a screenshot with Ctrl+V, or click Start camera and point it at the code.',
      'Read the result, then copy it or use the button to open the link, compose the email or call the number.',
    ],
    about: [
      'The scanner reads QR codes from any image your browser can open, such as PNG, JPG, WEBP or a screenshot pasted from the clipboard. It tries several scales and also reads inverted (light on dark) codes, which helps with small or low-resolution images. In camera mode it uses the rear camera on phones and stops as soon as a code is found.',
      'The result is identified by type. Links get an Open link button with a reminder to check the address first. Wi-Fi codes show the network name, security type and password, which is handy when you need the password on a laptop that cannot scan. Contact cards, email, SMS and phone codes are recognized too.',
      'Decoding happens in your browser with JavaScript. The image is not uploaded, and the camera video is processed locally and never recorded or sent. Camera access needs a secure HTTPS page and your permission; if it is blocked, you can still take a photo of the code and use From image instead.',
    ],
    faq: [
      ['How do I scan a QR code from a screenshot?', 'Open the QR Code Scanner on the From image tab and paste the screenshot with Ctrl+V (Cmd+V on Mac), or drop the image file onto the page.'],
      ['Can I see a Wi-Fi password from a QR code?', 'Yes. When the code holds Wi-Fi details, the scanner shows the network name, security type and password in plain text.'],
      ['Can I scan a QR code on a laptop?', 'Yes. Use the laptop webcam with Use camera, or save the QR image and open it with From image. Camera access needs a secure (HTTPS) page and your permission.'],
    ],
  },

  'qr-file-transfer': {
    title: 'Send Files from Phone to PC: QR Code File Transfer',
    desc: 'Scan a QR code to send photos and files between your phone and computer, device to device and encrypted. No app, no account, any file type.',
    h1: 'Send Files from Phone to PC by QR Code',
    intro: 'OneForAll QR File Transfer is a free way to move files and photos between your phone and a computer by scanning a QR code. Files go directly from one device to the other over an encrypted WebRTC connection, with no app and no account. Only the short connection handshake passes through a public signaling server, and no files are stored anywhere.',
    steps: [
      'Open QR File Transfer on your computer; a QR code appears.',
      'Scan the code with your phone camera and open the link.',
      'On the phone, tap Choose files or photos to send and pick the files.',
      'On the computer, click Download, Download all (.zip), or Use in a tool.',
    ],
    about: [
      'QR File Transfer connects two browsers peer to peer using WebRTC. The computer shows a QR code with a link made for this session; when the phone opens it, the two devices connect and can send files in both directions. Any file type works, such as iPhone and Android photos, videos, PDFs or documents. Several devices can connect to the same page, and files picked before a device connects are sent as soon as it joins.',
      'The file data travels device to device over an encrypted DTLS channel, or through a TURN relay that cannot read it when a direct path is not possible. The PeerJS signaling server only helps the two devices find each other, so both need an internet connection. Nothing is saved on a server, and the transfer ends when you close the page.',
      'Received files can be downloaded one by one, as a ZIP, or opened in another OneForAll tool with Use in a tool, for example to compress a photo you just sent from your phone. It is an alternative to emailing files to yourself or using a cloud drive.',
    ],
    faq: [
      ['How do I transfer photos from my iPhone to a Windows PC without a cable?', 'Open QR File Transfer on the PC, scan the QR code with the iPhone camera, then choose the photos on the phone and send. They appear on the PC ready to download.'],
      ['Are the files uploaded to a server?', 'No. Files are sent directly between your devices over an encrypted connection. Only the brief connection handshake uses a public signaling server, and nothing is stored.'],
      ['Do both devices need to be on the same Wi-Fi?', 'No. Both need internet access for the handshake. The devices then connect directly when possible, or through an encrypted relay.'],
      ['Is there a file size limit?', 'The tool sets no fixed limit. Very large files depend on the memory of the receiving browser and on your connection speed.'],
      ['Can I send files from the computer to the phone?', 'Yes. Once connected, both sides can send. Drop files into the Transfers box on the computer and they appear on the phone.'],
    ],
  },

  'hash-generator': {
    title: 'File Checksum Calculator: MD5, SHA-256 and SHA-512',
    desc: 'Calculate MD5, SHA-1, SHA-256, SHA-384, SHA-512 and CRC32 hashes of files or text, and verify a download against its checksum. Files stay on your device.',
    h1: 'File Hash and Checksum Calculator',
    intro: 'OneForAll File Hash is a free checksum calculator that runs in your browser. It computes MD5, SHA-1, SHA-256, SHA-384, SHA-512 and CRC32 for files or text, and checks them against an expected hash you paste in. Files of any size are hashed on your device and are not uploaded.',
    steps: [
      'Choose Files to hash files, or Text to hash typed text.',
      'Drop one or more files on the page, or type your text.',
      'Paste the published checksum into the expected hash box to verify the match.',
      'Click the copy icon next to any hash to copy it.',
    ],
    about: [
      'Checksums prove that a file arrived complete and unchanged. Software sites publish SHA-256 or MD5 values for their downloads, and you can compare an ISO, installer or backup against them. Paste the expected value and the matching row is highlighted, or you get a clear No match message. There is an Uppercase option for tools that print hashes in capitals.',
      'MD5 and CRC32 are computed by streaming the file in 4 MB chunks, so they work for files of any size. SHA-1, SHA-256, SHA-384 and SHA-512 use the browser Web Crypto API, which needs the whole file in memory, so they are skipped for files over 1 GB. Text is hashed as UTF-8 and updates as you type.',
      'All hashing runs locally in your browser. The files are read from your disk and never sent anywhere, which matters when you check private backups or documents. You can drop several files at once; each gets its own card with all hashes and a copy button for every value, and a progress bar for large files.',
    ],
    faq: [
      ['How do I check the SHA-256 of a downloaded file?', 'Drop the file into File Hash, then paste the SHA-256 value from the download page into the expected hash box. A Match badge confirms the file is intact.'],
      ['Is there a file size limit?', 'MD5 and CRC32 work for any size. SHA hashes are skipped for files larger than 1 GB because the browser must load the whole file into memory.'],
      ['Can I hash text instead of a file?', 'Yes. Switch to Text and type or paste it. The hashes are computed from the UTF-8 bytes and update as you type.'],
    ],
  },

  'base64': {
    title: 'Base64 Encode and Decode Online: Text and Files',
    desc: 'Encode text or files to Base64 and decode Base64 back to text or a file. URL-safe, data URI and MIME line wrapping options. Free and private.',
    h1: 'Base64 Encode and Decode',
    intro: 'OneForAll Base64 Encode / Decode is a free tool that converts text and files to and from Base64 in your browser. It encodes UTF-8 text, turns any file up to 50 MB into Base64 or a data URI, and decodes Base64 back into text or a downloadable file. Your data is processed locally.',
    steps: [
      'Pick a mode: Text to Base64, File to Base64, or Base64 to File.',
      'Type text, drop a file, or paste Base64 or a data: URI.',
      'Set options such as URL-safe, Wrap at 76 chars or Output as data URI.',
      'Copy the result, or click Download .txt or Decode to file.',
    ],
    about: [
      'In text mode you type in either box and the other updates as you go, with UTF-8 support for accents and emoji. The URL-safe option uses - and _ without padding, as in JWT tokens and URLs, and line wrapping at 76 characters matches MIME email. The decoder is lenient: it accepts data URIs, the URL-safe alphabet, whitespace and missing padding.',
      'File to Base64 encodes any file up to 50 MB and can output a full data URI, which developers use to embed small images or fonts in HTML, CSS or JSON. Base64 to File detects the real file type from its content, such as PNG, PDF or ZIP, previews images, and downloads the decoded file with the right extension.',
      'Encoding and decoding run in your browser, so API keys, tokens and files you paste are not sent to a server. If text-mode input decodes to binary data instead of text, you get a note with the detected file type and a pointer to Base64 to File, so you can download it properly.',
    ],
    faq: [
      ['How do I convert an image to Base64?', 'Choose File to Base64, drop the image and tick Output as data URI if you want a string ready for an img src or CSS. Then copy it or download it as .txt.'],
      ['How do I turn a Base64 string back into a file?', 'Choose Base64 to File, paste the string or data URI and click Decode to file. The file type is detected automatically and you can download it.'],
      ['What is URL-safe Base64?', 'It replaces + and / with - and _ and drops the = padding, so the result can be used in URLs and file names. Tick URL-safe to produce it.'],
    ],
  },

  'json-formatter': {
    title: 'JSON Formatter and Validator: Beautify or Minify JSON',
    desc: 'Format, validate and minify JSON online. Shows the exact line and column of errors, sorts keys and has a tree view. Free, works in your browser.',
    h1: 'JSON Formatter and Validator',
    intro: 'OneForAll JSON Formatter is a free online JSON beautifier and validator that runs in your browser. It pretty-prints JSON with 2 or 4 spaces or tabs, minifies it, sorts keys, and points to the exact line and column of any syntax error. Your JSON is processed locally and never sent to a server.',
    steps: [
      'Paste JSON into the Input box, or click Open .json to load a file.',
      'Click Format, or pick 2 spaces, 4 spaces, Tabs or Minified.',
      'Tick Sort keys or click Tree view to explore the structure.',
      'Click Copy result or Download to save formatted.json.',
    ],
    about: [
      'The formatter checks the JSON as you type. Valid input shows a green Valid JSON message and a summary of sizes and counts: objects, arrays, keys, strings, numbers, booleans, nulls and maximum depth. Invalid input shows the error with its line and column, a pointer under the problem character, and selects that spot in the input box so you can fix it quickly.',
      'Sort keys orders object keys alphabetically at every level, which makes two JSON files easier to compare. Tree view shows the data as collapsible nodes. Large integers and very precise decimals are kept exactly in browsers that support it, instead of being silently rounded. This helps when you debug API responses, config files or log output.',
      'Because everything runs in your browser, you can paste API responses that contain tokens or personal data without them leaving your computer. You can also open a .json file from your disk, and download the formatted or minified result as formatted.json, ready to save back into a project or share with a teammate.',
    ],
    faq: [
      ['How do I find the error in my JSON?', 'Paste it into JSON Formatter. If it is invalid, you see the error message with its line and column, and the bad character is highlighted in the input.'],
      ['How do I minify JSON?', 'Paste the JSON and click Minify. All whitespace is removed and you can copy or download the compact result.'],
      ['Can it sort JSON keys alphabetically?', 'Yes. Tick Sort keys and every object in the document is sorted by key name, including nested objects.'],
    ],
  },

  'csv-json': {
    title: 'CSV to JSON Converter: Convert JSON to CSV Online',
    desc: 'Convert CSV to JSON and JSON to CSV in your browser. Auto-detects the delimiter, handles quoted fields, flattens nested JSON. Free, no upload.',
    h1: 'CSV to JSON Converter',
    intro: 'OneForAll CSV to JSON is a free converter that turns CSV into JSON and JSON into CSV in your browser. It detects the delimiter, handles quoted fields with commas and line breaks, and flattens nested JSON objects into columns. You can paste data or open a file, preview it as a table and download the result.',
    steps: [
      'Choose CSV to JSON or JSON to CSV.',
      'Paste your data, or click Open file to load a .csv, .tsv or .json file.',
      'Set the Delimiter and options such as First row is header.',
      'Click Copy result or Download.',
    ],
    about: [
      'For CSV to JSON, the delimiter can be detected automatically or set to comma, semicolon, tab or pipe. With First row is header, each row becomes an object keyed by the column names; without it you get an array of arrays. Detect numbers, booleans and nulls turns values like 42, true and empty cells into real JSON types, and Pretty print adds indentation.',
      'For JSON to CSV, an array of objects becomes rows and columns. Nested objects become dot.separated columns such as address.city, and arrays are kept as JSON text in the cell. The downloaded CSV includes a UTF-8 byte order mark so Excel opens accented characters correctly. A preview table shows the first 50 rows.',
      'The conversion runs in your browser, so exported customer lists or database dumps are not uploaded anywhere. Output updates as you type or paste, and switching direction moves the current result into the input, so you can convert CSV to JSON, edit it, and turn it back into CSV in a few clicks.',
    ],
    faq: [
      ['How do I convert a CSV file to JSON?', 'Choose CSV to JSON, click Open file and pick the .csv file. Keep First row is header ticked to get an array of objects, then click Download.'],
      ['How are nested JSON objects converted to CSV?', 'Nested objects become columns with dot-separated names, for example address.city. Arrays are written into the cell as JSON text.'],
      ['Does it work with semicolon-separated CSV from Excel?', 'Yes. Auto-detect recognizes semicolons, or you can set the Delimiter to Semicolon yourself.'],
    ],
  },

  'file-info': {
    title: 'File Type Checker: Detect the Real Format of a File',
    desc: 'Find out what a file really is. Detects the true format from its bytes, flags wrong extensions, shows details, a hex dump and checksums. Nothing uploaded.',
    h1: 'File Type Checker',
    intro: 'OneForAll File Inspector is a free file type checker that runs in your browser. It reads the first bytes of any file to detect its real format, tells you whether the extension matches, and shows details such as size, dates, dimensions, duration or page count. It also shows a hex dump and can calculate checksums, all without uploading the file.',
    steps: [
      'Click Choose any file, or drop a file on the page.',
      'Read the detected type and whether the extension matches the content.',
      'Check the details and the hex dump of the first bytes.',
      'Click Calculate hashes for MD5, SHA and CRC32 checksums.',
    ],
    about: [
      'File Inspector identifies files by their signature (magic bytes) rather than by name, so it can tell you that a .jpg is really a PNG, that an unknown download is a ZIP or PDF, or that a file with no extension is a SQLite database. It shows the detected type and MIME, the MIME the browser reports, the extension, the size in bytes and the last modified date.',
      'Extra details depend on the type: dimensions and megapixels for images, duration, resolution and average bitrate for audio and video, page count, page size, title, author and PDF version for PDFs, and line count, line endings and byte order mark for text. For ZIP files it lists the contents and the compression ratio. The first 512 bytes are shown as a hex dump you can copy.',
      'Only the start of the file is needed for type detection, so even very large files are identified quickly. Everything is read locally in your browser and the file is never uploaded. This makes it safe to check suspicious email attachments or downloads before you open them in another program.',
    ],
    faq: [
      ['How do I find out what type a file is?', 'Drop it into File Inspector. It reads the file signature and shows the detected format and MIME type, even if the file has no extension.'],
      ['How can I tell if a file extension is wrong?', 'File Inspector compares the extension with the content. If they differ, it shows a warning and the extension the content actually matches.'],
      ['Can I see the hex bytes of a file?', 'Yes. The first 512 bytes are shown as a hex dump with ASCII, and you can copy it with Copy hex.'],
    ],
  },

  'batch-rename': {
    title: 'Batch Rename Files Online: Bulk Rename with Patterns',
    desc: 'Rename many files at once with patterns, numbering, find and replace, regex and dates. Live preview, download as ZIP or rename in place. No upload.',
    h1: 'Batch Rename Files',
    intro: 'OneForAll Batch Rename Files is a free bulk file renamer that runs in your browser. It renames many files at once with name patterns, counters, dates, photo taken dates, find and replace (including regular expressions) and case changes, with a live preview. You download the renamed files as a ZIP or, in Chrome and Edge, rename the real files in place.',
    steps: [
      'Choose the files or a whole folder to rename.',
      'Build a Name pattern by clicking tokens such as {name}, {n:001} or {date}.',
      'Add Find and Replace with, Letter case, Spaces and numbering options, and check the preview.',
      'Click Download renamed files (ZIP), or Rename the real files in Chrome or Edge.',
    ],
    about: [
      'The pattern decides the new name. Tokens include the original name, a padded counter, the modified date and time in a custom format, the photo taken date from EXIF, the parent folder name, the extension, the size and the total count. Find and replace works on plain text or regular expressions, with an Ignore case option. Letter case can be lowercase, UPPERCASE, Title Case, Sentence case, kebab-case or snake_case.',
      'Files can be numbered by natural name order, date, photo taken date, size or the order you selected them. The preview flags duplicate, empty or too long names before anything is written. You can download the result as a ZIP (up to 1.5 GB) or a CSV list of old and new names. In Chrome and Edge, Rename the real files changes the names on disk after you confirm, with an Undo button while the page stays open.',
      'File contents are never changed, and the files are not uploaded. Everything runs in your browser. Typical uses are renaming camera photos by date, adding numbers to scanned pages so they sort correctly, cleaning spaces and capitals from file names before uploading them to a website, or tidying a folder of downloads.',
    ],
    faq: [
      ['How do I rename multiple photos by date taken?', 'Load the photos, put {exif} in the Name pattern and set Number in order of to Photo taken date. The preview shows names such as 2024-06-01_14-22-05.jpg.'],
      ['Can I add sequential numbers to file names?', 'Yes. Insert the {n:001} token for a three-digit counter, and set Counter starts at and Counter step as needed.'],
      ['Does it rename the original files on my computer?', 'In Chrome and Edge it can, after you tick the confirmation box, and you can undo while the page is open. In other browsers you download a ZIP with the new names.'],
      ['Can I use regular expressions?', 'Yes. Tick Regular expression to use a regex in Find, with $1 style groups in Replace with.'],
    ],
  },

  'duplicate-finder': {
    title: 'Duplicate File Finder: Find Identical Files by Content',
    desc: 'Find duplicate files in a folder by comparing their content, see wasted space, spot look-alike photos and export a CSV report. Free, nothing uploaded.',
    h1: 'Duplicate File Finder',
    intro: 'OneForAll Duplicate File Finder is a free tool that finds identical files in a folder or selection, right in your browser. It compares files by their content, not their names, groups the copies and shows how much space they waste. It can also find look-alike images, and it never deletes or uploads anything.',
    steps: [
      'Click Choose a folder or files to check and pick a folder, such as your Downloads or photo folder.',
      'Tick Ignore empty files or Also find look-alike images if you want.',
      'Click Find duplicates and review the duplicate groups.',
      'Click Export report (CSV) or download the unique files as a ZIP.',
    ],
    about: [
      'Files are compared in three steps: same size first, then a quick hash of a few parts of each file, then a full SHA-256 check, so only truly identical files are grouped. The summary shows files checked, duplicate groups, extra copies and wasted space. In each group, the file with the shortest path is marked as the one to keep.',
      'With Also find look-alike images, JPG, PNG, WebP, GIF, BMP and AVIF photos are compared with a perceptual hash, which catches resized or re-saved copies of the same picture. The CSV report lists every group with paths, sizes and dates, so you can clean up in your file manager. You can also download only the unique files as one ZIP, up to 1.5 GB.',
      'The tool never deletes files. All reading and hashing happens in your browser, and no file content leaves your device. You can cancel a long scan at any time, and empty files are skipped by default because they would all match each other. Up to 300 of the largest groups are shown on the page.',
    ],
    faq: [
      ['How do I find duplicate photos?', 'Choose your photo folder, tick Also find look-alike images and click Find duplicates. Exact copies and resized or re-saved versions are listed in groups.'],
      ['Does it delete the duplicate files?', 'No. It only finds and lists them. Use the CSV report to decide what to remove in your file manager, or download the unique files as a ZIP.'],
      ['Does it compare files by name?', 'No. Files are compared by content with SHA-256, so renamed copies are found and different files with the same name are not grouped.'],
    ],
  },

  'file-splitter': {
    title: 'File Splitter: Split Large Files and Join Them Back',
    desc: 'Split a large file into parts by size or count, then join the parts back with checksum verification. Works with files over 4 GB. Free, no upload.',
    h1: 'File Splitter and Joiner',
    intro: 'OneForAll File Splitter and Joiner is a free tool that cuts a large file into smaller parts and joins them back, in your browser. You split by part size or number of parts, add an optional SHA-256 manifest, and later rebuild the original file with a check that it matches. Files over 4 GB work, and nothing is uploaded.',
    steps: [
      'Choose Split a file and pick the file.',
      'Set Split by to Part size (in KB, MB or GB) or Number of parts.',
      'Keep the checksum manifest option ticked and click Split file, then download the parts.',
      'To rebuild, choose Join parts, select every part and the manifest, and click Combine.',
    ],
    about: [
      'Splitting helps when a file is too big for an email attachment, an upload form, a FAT32 USB stick (4 GB limit) or a messaging app. Parts are named like video.mp4.001, video.mp4.002 and so on, up to 5000 parts. Because the parts are slices of the original file, large files do not need to be copied into memory.',
      'The optional manifest stores the SHA-256 checksum of every part and of the whole file. When you join, the tool checks part numbers for gaps or duplicates, verifies each part and confirms the rebuilt file matches the original. You can also join the parts without this tool: the result page shows the cat command for macOS and Linux and the copy /b command for Windows.',
      'Splitting and joining happen in your browser, so the file stays on your device and no upload time is spent. Parts can be downloaded one by one or together as a ZIP. If parts have no numbers, they are joined in name order and the tool asks you to check the order first.',
    ],
    faq: [
      ['How do I split a large file into smaller parts?', 'Choose Split a file, pick the file, set a Part size such as 100 MB, and click Split file. Download the numbered parts individually or as a ZIP.'],
      ['How do I join .001 .002 files back together?', 'Choose Join parts, select all the parts (and the .manifest.json if you have it) and click Combine. The original file is rebuilt and verified.'],
      ['Can the parts be joined without this tool?', 'Yes. The parts are plain byte ranges. On macOS or Linux use cat, and on Windows use copy /b; the exact commands are shown after splitting.'],
    ],
  },

  'folder-analyzer': {
    title: 'Folder Size Analyzer: See What Takes Up Disk Space',
    desc: 'Pick a folder and see what uses the space: a treemap, sizes by file type and extension, biggest folders and largest files. Free, files never opened.',
    h1: 'Folder Size Analyzer',
    intro: 'OneForAll Folder Size Analyzer is a free disk space tool that runs in your browser. You pick a folder and it shows what takes the space: a clickable treemap, totals by file type and extension, the biggest folders, the largest files, and the oldest and newest files. Only names, sizes and dates are read, and nothing leaves your device.',
    steps: [
      'Click Choose a folder to analyze and select a folder.',
      'Read the totals for size, file count and subfolders.',
      'Click shaded blocks in the treemap to look inside folders.',
      'Check Largest files and Biggest folders, and click Export CSV for the full list.',
    ],
    about: [
      'The analyzer groups files into Images, Video, Audio, Documents, Archives, Code and data, Apps and Other, and also lists totals per extension. The treemap draws each folder and file as a block sized by its share of the space, and you can click into folders to drill down. Lists show the largest files, the biggest folders and the oldest and newest files, and the CSV export includes every file with its path, size and date.',
      'It is useful for finding what fills a Downloads folder, a project with heavy build output, or a photo library before a backup. Sizes are the sizes of the files themselves, so the space used on disk can be slightly larger, and hidden system files the browser cannot list are not counted.',
      'File contents are never opened. The browser only reads names, sizes and dates, so even folders with many thousands of files are scanned quickly, and nothing is uploaded. The average file size and the single largest file are shown at the top, next to the total size, file count and number of subfolders.',
    ],
    faq: [
      ['How do I see which files take up the most space?', 'Choose the folder in Folder Size Analyzer and open the Largest files list, or click through the treemap to see the biggest blocks.'],
      ['Can I analyze my whole drive?', 'You can pick any folder the browser lets you open. Very large folders take longer to read, and some system folders cannot be selected in a browser.'],
      ['Does the analyzer read my files?', 'No. It only reads file names, sizes and dates. File contents are never opened and nothing is uploaded.'],
    ],
  },
  'keyboard-tester': {
    "title": "Keyboard Tester: Check Every Key and Key Rollover Online",
    "desc": "Test your keyboard in your browser: keys light up as you press them, tested keys stay marked, and you see codes, modifiers and how many keys register at once.",
    "h1": "Keyboard Tester",
    "intro": "OneForAll Keyboard Tester shows an on-screen US keyboard with function row, navigation keys and numpad that lights up as you press each key. Keys you have tested stay marked, so dead or sticky keys stand out, and a rollover counter shows how many keys your keyboard reports at the same time.",
    "steps": [
      "Click Start test or click the keyboard area to focus it.",
      "Press every key; held keys turn blue and tested keys stay green.",
      "Read the last key event for its key, code, keyCode, location, modifiers and repeat flag.",
      "Hold down several keys together to test rollover, then click Reset to start again."
    ],
    "about": [
      "Keys are only captured while the test area is focused, so page shortcuts work as usual elsewhere. While testing, keys such as Tab, Space, arrows and Page Down are stopped from scrolling the page or moving focus. Click outside the box or press Stop test to release the keyboard.",
      "The rollover test counts the most keys held at once. Many keyboards report up to six keys plus modifiers, and some block certain combinations. Keys that are not on the layout, such as media or international keys, are listed separately. On narrow screens the numpad is hidden and the keyboard scales to fit."
    ],
    "faq": [
      [
        "How do I find a broken key?",
        "Press every key once. Any key that does not turn green did not reach the browser, which points to a faulty switch, a remapped key or a key the operating system handles itself."
      ],
      [
        "What does key rollover mean?",
        "It is how many keys a keyboard can report at the same time. Hold several keys and the Most held at once counter shows the number your keyboard sent."
      ],
      [
        "Why do some keys not register?",
        "The operating system or browser reserves some keys and shortcuts, such as the Windows key, Cmd+Tab or Fn, so they never reach a web page."
      ],
      [
        "What is the difference between key and code?",
        "code names the physical key, such as KeyA, whatever the layout. key is the character it produced, such as a or A, which depends on layout and Shift."
      ]
    ]
  },
  'browser-info': {
    "title": "What Is My Browser? Version, OS, Screen and Features",
    "desc": "See your browser name and version, engine, operating system, screen, viewport, time zone, GPU and supported web features. Copy a report for support tickets.",
    "h1": "What Is My Browser",
    "intro": "OneForAll What Is My Browser shows the browser, version, engine and operating system you are using, along with your screen, viewport, pixel ratio, languages, time zone, GPU and which web features are available. Copy everything as text to paste into a support ticket.",
    "steps": [
      "Open the page: the details are read from your browser straight away.",
      "Check the Browser, System and Display sections; the viewport updates as you resize.",
      "Look through Supported features for WebGPU, WebAssembly, WebRTC and more.",
      "Click Copy all as text and paste the report where you need it."
    ],
    "about": [
      "The browser and system are read from the user agent string and, in Chromium browsers, from User-Agent Client Hints, which give the full version and tell Windows 10 from Windows 11. You also get device type, CPU threads, device memory when the browser reports it, touch support, colour depth, colour scheme, reduced motion, cookies, Do Not Track and online status.",
      "Feature checks never ask for permission: geolocation and notifications show whether they are available and their current permission state. Your IP address is not shown, because this page does not contact any server, so it never sees it. Nothing you see here is sent anywhere."
    ],
    "faq": [
      [
        "Why is my IP address not shown?",
        "Your IP address is only visible to a server you connect to. This tool runs entirely in your browser and makes no network requests, so it cannot see it."
      ],
      [
        "Why does my version look rounded or say Windows 10 on Windows 11?",
        "Browsers now freeze parts of the user agent string. Chromium browsers share the full details through Client Hints, which this page uses when they are available."
      ],
      [
        "What should I send to a support team?",
        "Click Copy all as text. The report lists browser, system, display and feature details in plain text, and the IP address is not included."
      ],
      [
        "What is device pixel ratio?",
        "The number of physical screen pixels per CSS pixel. A value of 2 or 3 means a high-density screen, such as a Retina display or most phones."
      ]
    ]
  },
};
