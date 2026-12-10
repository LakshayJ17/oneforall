// SEO and GEO copy for the Developer tools. Checked against each tool's code.
export default {
  'data-converter': {
    title: 'JSON to YAML Converter: Also XML, TOML and CSV',
    desc: 'Convert data between JSON, YAML, XML, TOML and CSV in your browser. Auto-detects the input, points to syntax errors by line and lets you download the result.',
    h1: 'JSON / YAML / XML / TOML Converter',
    intro: 'OneForAll JSON / YAML / XML / TOML Converter is a free browser tool that converts structured data between JSON, YAML, XML, TOML and CSV. Paste or open a file, pick the output format, and the result appears as you type, with errors pointed out by line and column.',
    steps: [
      'Paste your data or click Open file; the input format is detected automatically.',
      'Choose the target format under To.',
      'Adjust indent, CSV delimiter, XML options or type detection if needed.',
      'Copy the output or download it, or click Swap to convert it back.',
    ],
    about: [
      'Typical jobs are turning a JSON API response into YAML for a config file, converting docker-compose or Kubernetes YAML to JSON, reading an XML feed as JSON, editing a Cargo or pyproject TOML file as JSON, and turning a CSV export into a JSON array (or back). Indent can be 2 or 4 spaces, tabs or compact. YAML output can sort keys.',
      'For CSV you can choose comma, semicolon, tab or pipe delimiters, say whether the first row is a header, and detect numbers and booleans. XML attributes get a prefix you choose (default @_) and the root element can be named. When something cannot be represented in the target format, a warning explains what changed. Conversion runs on your device and nothing is uploaded.',
    ],
    faq: [
      ['How do I convert JSON to YAML?', 'Paste the JSON, leave From on Auto-detect, set To to YAML, and copy or download the result.'],
      ['Can it convert CSV to JSON?', 'Yes. Paste the CSV, set To to JSON, and tick CSV has header row so the first row becomes the keys.'],
      ['Why does my YAML or JSON fail to convert?', 'The error message gives the line and column of the problem, such as a missing comma in JSON or wrong indentation in YAML. Fix it there and the output appears.'],
    ],
  },

  'code-formatter': {
    title: 'Code Beautifier: Format HTML, CSS, JavaScript and JSON',
    desc: 'Beautify or minify HTML, CSS, SCSS, JavaScript, TypeScript, JSON, Markdown, YAML and GraphQL with Prettier and Terser. Free and runs in your browser.',
    h1: 'Code Formatter & Beautifier',
    intro: 'OneForAll Code Formatter & Minifier is a free browser tool that cleans up messy code with Prettier or shrinks it for production. It supports HTML, CSS, SCSS, LESS, JavaScript, JSX, TypeScript, JSON, Markdown, YAML and GraphQL, and detects the language automatically.',
    steps: [
      'Paste your code or open a file.',
      'Choose Beautify or Minify, and check the Language (auto-detect is on by default).',
      'Set the indent, print width, quotes and semicolons, or the minify options.',
      'Copy the result or download it.',
    ],
    about: [
      'Beautify uses Prettier, the formatter many teams run in their editors, so the output matches common style guides. You can choose 2 or 4 spaces or tabs, a print width of 60 to 120, single or double quotes, and whether to add semicolons. It is handy for reading minified scripts, cleaning up pasted HTML or tidying a JSON payload.',
      'Minify works for JavaScript (with Terser, optionally shortening variable names), CSS, SCSS, LESS, HTML (optionally with inline scripts) and JSON, and shows the size before and after. TypeScript, Markdown, YAML and GraphQL can be beautified but not minified, and JSX must be compiled first. Everything runs in your browser.',
    ],
    faq: [
      ['How do I beautify minified JavaScript?', 'Paste the code, choose Beautify and JavaScript, and the formatted version appears. Variable names shortened by a minifier cannot be restored, but the structure becomes readable.'],
      ['Which formatter does it use?', 'Prettier for beautifying, and Terser for minifying JavaScript.'],
      ['Is my code sent to a server?', 'No. Formatting and minifying run in your browser.'],
    ],
  },

  'xml-formatter': {
    title: 'XML Formatter and Validator with XPath Query',
    desc: 'Format, validate and minify XML online. See errors by line and column, keep comments and CDATA, and run XPath queries on the document. Runs in your browser.',
    h1: 'XML Formatter & Validator',
    intro: 'OneForAll XML Formatter is a free browser tool that pretty-prints, validates and minifies XML. Invalid documents are reported with the line and column of the error, and an XPath box lets you query the document and see the matching nodes.',
    steps: [
      'Paste XML or open a file.',
      'Choose Format and an indent of 2 spaces, 4 spaces or tabs, or choose Minify.',
      'Fix any error shown with its line and column, then copy or download the result.',
      'Type an XPath expression such as //book/title to query the document.',
    ],
    about: [
      'Formatting keeps comments, CDATA sections, processing instructions and the DOCTYPE, and leaves elements that only contain text on one line, so the output stays readable. Minify removes the whitespace between tags and can also remove comments. Validation checks that the document is well-formed, which catches unclosed tags, bad nesting and stray ampersands.',
      'XPath results show element, attribute, number, string or boolean results, which is useful when testing selectors for scrapers, XSLT or config files. It works with SOAP messages, RSS feeds, sitemaps, Android layouts, Maven POM files and SVG. Everything runs on your device and nothing is uploaded.',
    ],
    faq: [
      ['How do I check if my XML is valid?', 'Paste it in. If it is not well-formed, an error shows the message, line and column. Note that it checks syntax, not a schema (XSD).'],
      ['Does formatting remove comments or CDATA?', 'No. Format keeps comments and CDATA. Minify can remove comments if you tick Remove comments.'],
      ['Can I run XPath queries?', 'Yes. Type an expression in the XPath query box and the matching values are listed.'],
    ],
  },

  'url-encoder': {
    title: 'URL Encode and Decode Online: Percent Encoding Tool',
    desc: 'URL encode or decode text with encodeURIComponent, encodeURI or form encoding, and parse a URL into editable query parameters. Free, runs in your browser.',
    h1: 'URL Encoder / Decoder',
    intro: 'OneForAll URL Encode / Decode is a free browser tool that percent-encodes text for use in URLs and decodes encoded strings back to readable text. It also includes a URL parser that splits a link into its parts and lets you edit query parameters.',
    steps: [
      'Choose Encode or Decode.',
      'Pick the Method: encodeURIComponent, encodeURI (full URL) or Form (+ for spaces).',
      'Paste your text; the result updates as you type, and Swap sends it back to the input.',
      'To inspect a link, paste it into the URL parser and edit the query parameters.',
    ],
    about: [
      'encodeURIComponent encodes everything except letters, digits and - _ . ! ~ * \' ( ), and is right for a single query value or path segment. encodeURI keeps characters such as : / ? # & = so a whole URL stays usable. Form encoding writes spaces as +, the way HTML forms submit data. Decoding turns %20, %C3%A9 and similar sequences back into text, including non-English characters.',
      'The URL parser shows the protocol, host, port, path, query and hash, and lists each query parameter in a table where you can edit, add or remove entries and copy the rebuilt URL. Everything runs on your device.',
    ],
    faq: [
      ['What is the difference between encodeURI and encodeURIComponent?', 'encodeURI leaves URL separators such as / ? & = alone and is for whole URLs. encodeURIComponent encodes them too and is for a single parameter value.'],
      ['How do I decode %20 in a URL?', 'Choose Decode and paste the text. %20 becomes a space, and other percent sequences become their characters.'],
      ['Why are spaces shown as + in some URLs?', 'HTML forms encode spaces as +. Choose the Form method to encode or decode that style.'],
    ],
  },

  'html-entities': {
    title: 'HTML Entity Encoder and Decoder: Escape HTML Online',
    desc: 'Escape and unescape HTML entities: minimal, named, decimal or hex encoding, and decoding of every HTML5 named entity. Free and runs in your browser.',
    h1: 'HTML Entity Encoder / Decoder',
    intro: 'OneForAll HTML Entity Encoder is a free browser tool that escapes special characters as HTML entities and turns entities back into plain text. Use it to show code samples on a web page, fix double-escaped text, or read text full of &amp; and &#39; sequences.',
    steps: [
      'Choose Escape or Unescape.',
      'For escaping, pick Encode as: Minimal, Named entities, Decimal or Hex.',
      'Paste your text and copy the output, or click Swap to reverse it.',
    ],
    about: [
      'Minimal escaping only replaces the five characters that matter in HTML: & < > " and \'. Named entities also encode every non-ASCII character, using names such as &eacute; and &copy; where they exist. Decimal (&#233;) and hex (&#xE9;) styles encode every non-ASCII character as a number, which is safe in any encoding.',
      'Unescape understands all HTML5 named entities as well as decimal and hex references, so it can clean text scraped from web pages, RSS feeds or database exports. Run it twice for double-escaped text such as &amp;amp;. It runs in your browser.',
    ],
    faq: [
      ['How do I display HTML code on a web page?', 'Paste the code, choose Escape with Minimal, and paste the result into your page. The tags will show as text instead of being rendered.'],
      ['What does &amp;amp; mean?', 'It is text that was escaped twice. Unescape it twice to get back to a plain &.'],
      ['Which characters must be escaped in HTML?', 'The ampersand and the less-than sign always; greater-than and quotes inside attribute values. Minimal mode escapes & < > " and \'.'],
    ],
  },

  'jwt-decoder': {
    title: 'JWT Decoder: Decode Tokens, Check Expiry and Signature',
    desc: 'Decode a JSON Web Token to read its header and claims, check expiry, and verify HS, RS, PS or ES signatures with a secret or public key. In your browser.',
    h1: 'JWT Decoder & Verifier',
    intro: 'OneForAll JWT Decoder is a free browser tool that decodes a JSON Web Token and shows its header, payload and claims in readable form. It tells you whether the token has expired and can verify the signature with a shared secret or a public key.',
    steps: [
      'Paste the token (it starts with eyJ).',
      'Read the header, the payload and the badges for expiry and algorithm.',
      'To check the signature, paste the secret or the public key (PEM or JWK) into Verify signature.',
    ],
    about: [
      'Timestamps such as exp, iat and nbf are shown as dates with how long ago or how soon they are, and common claims like iss, sub, aud and scope are labeled. A token with alg "none" is flagged as unsigned. Signatures can be checked for HS256, HS384 and HS512 with a secret (text or Base64), and for RS, PS and ES algorithms with a PEM public key or a JWK.',
      'Decoding a JWT does not need the key: the payload is only Base64url-encoded, not encrypted, so never put secrets in it. The token and key are processed in your browser with Web Crypto and are not sent anywhere, which matters because a live token can grant access to an account.',
    ],
    faq: [
      ['Is it safe to paste a JWT here?', 'The token is decoded and verified in your browser and is not sent to a server. Still, treat live tokens like passwords and prefer expired or test tokens when you can.'],
      ['Can I decode a JWT without the secret?', 'Yes. The header and payload are readable by anyone. The secret or public key is only needed to verify that the signature is genuine.'],
      ['Which algorithms can it verify?', 'HS256, HS384, HS512, RS256 to RS512, PS256 to PS512, ES256 to ES512, and EdDSA with Ed25519 keys in current browsers.'],
    ],
  },

  'uuid-generator': {
    title: 'UUID Generator: Bulk UUID v4, v7, ULID and NanoID',
    desc: 'Generate up to 10,000 UUID v4, v7 or v1 IDs at once, plus ULID and NanoID, with uppercase, hyphen and brace options. Secure random, made in your browser.',
    h1: 'UUID Generator',
    intro: 'OneForAll UUID Generator is a free browser tool that creates random and time-ordered unique IDs in bulk: UUID v4, UUID v7, UUID v1, ULID, NanoID and the nil UUID. Generate up to 10,000 at once and copy or download the list.',
    steps: [
      'Pick the Type, for example UUID v4 (random) or UUID v7 (time-ordered).',
      'Enter How many you need, up to 10,000.',
      'Set Uppercase, Hyphens or Braces, or the NanoID length, and click Generate.',
      'Copy the result or download it as a text file.',
    ],
    about: [
      'UUID v4 has 122 random bits and is the standard choice for unique IDs. UUID v7 (RFC 9562) starts with a millisecond timestamp, so IDs sort by creation time and index well as database keys. UUID v1 is time-based, and this generator uses a random node ID instead of your MAC address. ULID is a 26-character, time-sortable ID in Crockford Base32, and NanoID is a compact URL-safe ID with a length from 2 to 256.',
      'All values come from the browser\'s cryptographically secure random generator. Braces give the {GUID} style used in Windows and .NET, and uppercase without hyphens suits some databases. IDs are generated on your device.',
    ],
    faq: [
      ['What is the difference between UUID v4 and v7?', 'v4 is fully random. v7 starts with a timestamp, so new IDs sort after older ones, which keeps database indexes efficient.'],
      ['Is a GUID the same as a UUID?', 'Yes. GUID is Microsoft\'s name for a UUID. Tick Uppercase and Braces for the {XXXXXXXX-...} style.'],
      ['Can two generated UUIDs be the same?', 'In practice no. A v4 UUID has 122 random bits, so a collision is extremely unlikely even across billions of IDs.'],
    ],
  },

  'password-generator': {
    title: 'Random Password Generator: Strong Passwords and Passphrases',
    desc: 'Generate strong random passwords up to 128 characters or memorable passphrases from 2048 words. Choose character sets, see entropy, make up to 1,000 at once.',
    h1: 'Strong Password Generator',
    intro: 'OneForAll Password Generator is a free browser tool that creates strong random passwords and easy-to-type passphrases using your device\'s secure random generator. Choose the length and character types, see the strength in bits, and make one password or up to 1,000 at once.',
    steps: [
      'Choose Password or Passphrase.',
      'Set the Length (4 to 128) and the character types, or the number of Words for a passphrase.',
      'Click Generate and copy the password, or set How many to make a list.',
    ],
    about: [
      'Passwords can use lowercase, uppercase, digits and symbols, with options to avoid look-alike characters such as I, l, 1, O and 0, to require at least one of each type, to exclude specific characters or to use your own symbol set for sites with strict rules. Each character is picked with rejection sampling, so there is no bias toward any character.',
      'Passphrases use the 2048-word BIP-39 English list, giving 11 bits per word, with a separator of your choice, optional capital letters and an added digit. A five-word passphrase is easier to type on a phone than a random string of similar strength. The meter shows the entropy and a brute-force time estimate. Passwords are generated on your device and are not sent or stored.',
    ],
    faq: [
      ['How long should a password be?', 'At least 12 characters for a random password, and 16 or more for important accounts. A passphrase of 5 or more random words is also strong.'],
      ['Are the generated passwords truly random?', 'They use the browser\'s cryptographically secure random number generator (crypto.getRandomValues) with unbiased selection.'],
      ['Is the password sent anywhere?', 'No. It is created in your browser and is not stored or transmitted.'],
    ],
  },

  'timestamp-converter': {
    title: 'Unix Timestamp Converter: Epoch to Date and Back',
    desc: 'Convert Unix timestamps in seconds, milliseconds, microseconds or nanoseconds to dates in any time zone, and dates back to epoch time. Live current time.',
    h1: 'Unix Timestamp Converter',
    intro: 'OneForAll Timestamp Converter is a free browser tool that turns Unix epoch timestamps into readable dates and dates back into timestamps, in any time zone. It shows the current Unix time live and detects whether a number is in seconds, milliseconds, microseconds or nanoseconds.',
    steps: [
      'Paste a timestamp or a date, or click Use now.',
      'Leave Unit on Auto-detect or pick seconds, milliseconds, microseconds or nanoseconds.',
      'Choose a Time zone to see the local date and time there.',
      'Use Date to timestamp to convert a wall-clock time, or compare two dates below.',
    ],
    about: [
      'Each conversion shows ISO 8601 in UTC and in the chosen zone, RFC 2822, a relative time such as "3 hours ago", the day of the year and the ISO week. Dates can be entered as ISO 8601, RFC 2822 or a timestamp. Every IANA time zone your browser knows is available, including daylight saving rules.',
      'Developers use it to read log lines, database fields and API responses, and to build test data. The Date to timestamp section interprets a date in the selected zone, and Time between two dates gives the difference. Everything runs in your browser.',
    ],
    faq: [
      ['How do I convert a Unix timestamp to a date?', 'Paste the number. The tool detects the unit and shows the date in UTC and in the time zone you choose.'],
      ['Is my timestamp in seconds or milliseconds?', 'A current timestamp in seconds has 10 digits and one in milliseconds has 13. Auto-detect picks the unit for you and says which it used.'],
      ['What is the current Unix time?', 'It is shown live at the top of the tool, in seconds and milliseconds.'],
    ],
  },

  'regex-tester': {
    title: 'Regex Tester: Test Regular Expressions with Highlighting',
    desc: 'Test JavaScript regular expressions with live match highlighting, capture groups, flags and replace preview. Stops runaway patterns. Free, in your browser.',
    h1: 'Regex Tester Online',
    intro: 'OneForAll Regex Tester is a free browser tool for writing and debugging JavaScript regular expressions. Matches are highlighted in your test text as you type, capture groups are listed in a table, and a replace box previews substitutions.',
    steps: [
      'Type your pattern between the slashes.',
      'Tick the flags you need, such as g, i, m, s, u or y.',
      'Paste test text to see matches highlighted and groups listed.',
      'Enter a replacement such as $1 or $<name> to preview the result.',
    ],
    about: [
      'The tester uses your browser\'s JavaScript regex engine, so results match what your code will do in Node.js or the browser, including named groups and lookbehind. Each match shows its position and every capture group. A cheat sheet lists common tokens and replacement syntax such as $&, $1 and $<name>.',
      'Patterns run in a separate worker with a time limit, so a pattern with catastrophic backtracking, such as (a+)+, is stopped instead of freezing the page, and you are told why. Up to 5,000 matches are listed. Your text is not uploaded.',
    ],
    faq: [
      ['Which regex flavor does it use?', 'JavaScript (ECMAScript). Most syntax is shared with PCRE and Python, but some features such as possessive quantifiers are not available.'],
      ['How do I use capture groups in the replacement?', 'Use $1, $2 for numbered groups and $<name> for named groups. $& inserts the whole match.'],
      ['Why does my regex time out?', 'Nested quantifiers like (a+)+ can take exponential time on some input. Simplify the pattern or make the inner part more specific.'],
    ],
  },

  'number-base': {
    title: 'Binary, Hex, Decimal and Octal Number Converter',
    desc: 'Convert numbers between binary, octal, decimal, hex and any base from 2 to 36, with big-number support, two\'s complement views and text to hex or binary.',
    h1: 'Number Base Converter',
    intro: 'OneForAll Number Base Converter is a free browser tool that converts numbers between binary, octal, decimal, hexadecimal and any base from 2 to 36. It handles very large integers exactly, shows two\'s complement forms, and converts text to and from hex or binary bytes.',
    steps: [
      'Type a number and choose its Input base.',
      'Read the value in binary, octal, decimal, hex and the extra base you set.',
      'Check the Two\'s complement table for 8, 16, 32 and 64-bit forms.',
      'Use Text to codes to turn text into hex, binary, decimal or octal bytes, or back.',
    ],
    about: [
      'Numbers are handled as arbitrary-precision integers, so 64-bit IDs and longer values convert without rounding. Input may include a sign, 0x, 0b or 0o prefixes, underscores and spaces. The two\'s complement table shows binary, hex and the signed and unsigned values for each width, which helps when reading registers, bit masks or overflow bugs.',
      'The text section encodes text as UTF-8 bytes in hex, binary, decimal or octal, and decodes byte lists back to text, for example 48 65 6c 6c 6f to Hello. It runs in your browser.',
    ],
    faq: [
      ['How do I convert hex to decimal?', 'Set Input base to Hex (16), type the value with or without 0x, and read the decimal result.'],
      ['Can it convert negative numbers to binary?', 'Yes. A minus sign is kept in the plain conversion, and the two\'s complement table shows how the value is stored in 8, 16, 32 or 64 bits.'],
      ['How do I convert text to binary?', 'In Text to codes, choose Binary as the code base and type your text. Each byte is shown as 8 bits.'],
    ],
  },

  'color-converter': {
    title: 'Color Converter: HEX to RGB, HSL, CMYK and OKLCH',
    desc: 'Convert colors between HEX, RGB, HSL, HSV, HWB, CMYK and OKLCH, find the nearest CSS color name, build palettes and check WCAG contrast. Free.',
    h1: 'Color Converter (HEX, RGB, HSL)',
    intro: 'OneForAll Color Converter & Contrast is a free browser tool that converts a color between HEX, RGB, HSL, HSV, HWB, CMYK and OKLCH. Type any CSS color or use the picker, copy the format you need, explore matching palettes and check text contrast against WCAG.',
    steps: [
      'Type a color such as #4F46E5, rgb(79 70 229), hsl(), oklch() or a name, or use the picker.',
      'Copy any format from the Formats list.',
      'Click a swatch under Palettes to use it, or double-click to copy its HEX.',
      'Enter text and background colors in the WCAG contrast checker to see the ratio.',
    ],
    about: [
      'Input accepts hex with or without alpha, rgb(), hsl(), hwb(), oklch(), oklab() and CSS color names. Output covers HEX, modern and legacy RGB, HSL, HSV, HWB, CMYK and OKLCH, and the closest CSS named color. Note that CMYK here is a simple formula, not a print color profile, so ask your printer for exact values.',
      'Palettes include complementary, split complementary and other harmonies built from your color. The contrast checker shows the ratio and pass or fail for AA and AAA text and for UI components, and handles transparent text colors by blending them over the background. Everything runs in your browser.',
    ],
    faq: [
      ['How do I convert HEX to RGB?', 'Type the hex code, for example #FF8800, and copy the RGB line from the Formats list.'],
      ['Is the CMYK value accurate for printing?', 'It is a standard mathematical conversion without an ICC profile, so it is a starting point. Printed colors depend on the paper and press profile.'],
      ['What is OKLCH?', 'A perceptual color space supported in modern CSS. Equal changes in lightness look equal to the eye, which makes it good for building palettes.'],
    ],
  },

  'barcode-generator': {
    title: 'Barcode Generator: EAN-13, UPC, Code 128 PNG or SVG',
    desc: 'Create EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF-14, Codabar and MSI barcodes, with check digits, as PNG or SVG. Bulk ZIP export. Free.',
    h1: 'Barcode Generator',
    intro: 'OneForAll Barcode Generator is a free browser tool that creates product and shipping barcodes, including EAN-13, UPC-A, Code 128, Code 39 and ITF-14, and downloads them as PNG or SVG. Missing check digits are calculated for you, and a bulk mode makes a ZIP of many barcodes at once.',
    steps: [
      'Choose a Format, for example EAN-13 or Code 128.',
      'Type the Value; the hint shows what the format accepts.',
      'Adjust bar width, height, margin, font size, colors and the text under the bars.',
      'Click Download PNG or Download SVG, or switch to Bulk and click Generate ZIP.',
    ],
    about: [
      'Supported formats are Code 128 (auto, A, B and C), EAN-13, EAN-8, EAN-5 and EAN-2 add-ons, UPC-A, UPC-E, Code 39, ITF, ITF-14, MSI (with several check-digit variants), Pharmacode and Codabar. For EAN, UPC and ITF-14 you can enter the number without its last digit and the GS1 check digit is added; a wrong check digit is reported.',
      'SVG suits print and packaging because it scales without blur. Bulk mode takes one value per line and gives a ZIP of PNG or SVG files, handy for labels or inventory. A transparent background is available. Note that a barcode number for retail must be registered with GS1. Everything is generated in your browser.',
    ],
    faq: [
      ['How do I make an EAN-13 barcode?', 'Choose EAN-13, type the 12-digit number, and the check digit is added. Download it as SVG for print or PNG for screens.'],
      ['Can I generate many barcodes at once?', 'Yes. Switch to Bulk, paste one value per line, choose PNG or SVG and click Generate ZIP.'],
      ['Does it make QR codes?', 'No, this tool makes linear (1D) barcodes. Use a QR code generator for QR codes.'],
    ],
  },

  'barcode-scanner': {
    title: 'Barcode Scanner Online: Read Barcodes and QR Codes',
    desc: 'Scan barcodes and QR codes from an image, a pasted screenshot or your camera. Reads EAN, UPC, Code 128, Data Matrix, PDF417 and more, on your device.',
    h1: 'Barcode & QR Code Scanner',
    intro: 'OneForAll Barcode Scanner is a free browser tool that reads barcodes and QR codes from a photo, a screenshot or your device camera. It recognizes EAN, UPC, Code 128, Code 39, ITF, Data Matrix, PDF417, Aztec and QR codes, and the video and images stay on your device.',
    steps: [
      'Choose From image and drop a photo, or paste a screenshot with Ctrl or Cmd + V.',
      'Or choose Use camera, click Start camera and point it at the code.',
      'Copy the decoded text, or open it if it is a link.',
    ],
    about: [
      'The scanner uses the browser\'s built-in barcode detector where available and falls back to the ZXing library, trying several sizes and rotations so codes in tilted or large photos are still found. Several codes in one image are all listed with their format.',
      'Use it to read a product EAN, check a shipping label, decode a QR code in a screenshot on a computer, or test barcodes you printed. The camera needs your permission and an https page, and the video is processed on your device, not uploaded. A link found in a QR code is shown as text with an Open link button, so you can check the address before you visit it.',
    ],
    faq: [
      ['Can I scan a QR code from a screenshot?', 'Yes. Choose From image and paste the screenshot with Ctrl or Cmd + V, or drop the image file.'],
      ['Is my camera video uploaded?', 'No. Frames are decoded in your browser and nothing is sent anywhere.'],
      ['Why is my barcode not detected?', 'Make sure the whole code is in view, sharp and evenly lit. Very small or blurry codes may not decode; try a closer photo.'],
    ],
  },

  'placeholder-image': {
    title: 'Placeholder Image Generator: Any Size, PNG, JPG or SVG',
    desc: 'Create placeholder images of any size up to 8000 px with your own colors and text, as PNG, JPG, WebP or SVG. Presets for Open Graph and social posts.',
    h1: 'Placeholder Image Generator',
    intro: 'OneForAll Placeholder Image is a free browser tool that creates dummy images of any size for mockups, wireframes and layout testing. Set the width, height, colors and label, then download a PNG, JPG, WebP or SVG, or copy an SVG data URI.',
    steps: [
      'Pick a Preset or type the Width and Height in pixels.',
      'Choose the Background and Text color, and optional custom text.',
      'Pick the Format and click Download image, or copy the SVG data URI.',
    ],
    about: [
      'Presets cover Full HD, HD, Open Graph (1200 by 630), Instagram post and story, X header, Facebook cover, common ad sizes such as 728 by 90 and 300 by 250, and avatars. Sizes go from 1 to 8000 pixels per side. The label defaults to the dimensions, the font size can be automatic, and \\n in the text makes a line break.',
      'The SVG data URI can be pasted straight into an img src or CSS background, so you do not need to host a file or rely on an external placeholder service during development. Images are drawn in your browser.',
    ],
    faq: [
      ['How do I make a 1200 by 630 placeholder image?', 'Choose the Open Graph 1200x630 preset, or type the size, then click Download image.'],
      ['Can I use it without downloading a file?', 'Yes. Copy the SVG data URI and use it directly as an image source in HTML or CSS.'],
      ['What is the largest size?', '8000 by 8000 pixels.'],
    ],
  },

  minifier: {
    title: 'Minify JavaScript, CSS and HTML Online with Size Savings',
    desc: 'Minify JavaScript with Terser, CSS with CSSO, HTML, JSON and SVG with SVGO. See bytes saved and gzipped size. Free and runs in your browser.',
    h1: 'Minify JS, CSS & HTML',
    intro: 'OneForAll Minify JS / CSS / HTML is a free browser tool that shrinks JavaScript, CSS, HTML, JSON and SVG code for production and shows how much smaller it got, both raw and gzipped. Paste code or open a file, and the language is detected automatically.',
    steps: [
      'Paste code or open a .js, .css, .html, .json or .svg file.',
      'Check the Language, or leave it on Detect automatically.',
      'Set the options, such as Shorten variable names or Keep licence comments.',
      'Copy or download the minified file.',
    ],
    about: [
      'JavaScript is minified with Terser, with options to shorten variable names, optimize code, remove console calls, treat the file as an ES module and keep licence comments. CSS uses CSSO, which can merge and restructure rules. HTML minifying can also minify inline script and style blocks. SVG is optimized with SVGO, with options to shorten IDs and remove width and height while keeping the viewBox.',
      'The result shows the size before and after and the gzipped sizes, which is closer to what users actually download. Minifying is safe to repeat, but keep your original source for editing. Everything runs on your device.',
    ],
    faq: [
      ['How much smaller will my JavaScript get?', 'It depends on the code; comments, whitespace and long names are removed. The tool shows the exact saving and the gzipped size for your file.'],
      ['Can I minify SVG files?', 'Yes. SVG is optimized with SVGO, and the viewBox is kept so the image still scales.'],
      ['Will minifying break my code?', 'Terser and CSSO are widely used and safe for standard code. Test the output, and turn off variable shortening if your code relies on function names.'],
    ],
  },

  'sql-formatter': {
    title: 'SQL Formatter: Beautify Queries for MySQL and PostgreSQL',
    desc: 'Format and beautify SQL for MySQL, PostgreSQL, SQLite, SQL Server, Oracle, BigQuery, Snowflake and more, or minify it. Keyword case and indent options.',
    h1: 'SQL Formatter & Beautifier',
    intro: 'OneForAll SQL Formatter is a free browser tool that turns long, one-line SQL into readable, indented queries, or squeezes it back onto one line. Pick your database dialect so its keywords and syntax are understood.',
    steps: [
      'Paste your SQL query.',
      'Choose Format or Minify and pick the Dialect.',
      'Set Keywords to UPPERCASE, lowercase or Keep as written, and the Indent.',
      'Copy the formatted SQL.',
    ],
    about: [
      'Dialects include standard SQL, MySQL, MariaDB, PostgreSQL, SQLite, SQL Server (T-SQL), Oracle PL/SQL, BigQuery, Snowflake, Amazon Redshift, Spark SQL, Hive, Trino and Presto, IBM DB2, ClickHouse, DuckDB, TiDB, SingleStore and Couchbase N1QL. Choosing the right one avoids errors on vendor-specific syntax such as backticks, square brackets or dollar-quoted strings.',
      'It is useful for reading queries copied from logs or ORMs, preparing SQL for code review and documentation, and cleaning up queries before committing them. Compact operators writes a=b instead of a = b. If the SQL cannot be parsed in the chosen dialect, the error is shown. Formatting runs in your browser.',
    ],
    faq: [
      ['How do I format a SQL query?', 'Paste it, choose your database under Dialect, and copy the formatted result.'],
      ['Does it change what my query does?', 'No. It only changes whitespace, line breaks and, if you choose, the case of keywords.'],
      ['Why does my query fail to format?', 'It may use syntax from another database. Pick the matching dialect; the error message shows what could not be parsed.'],
    ],
  },

  'json-to-code': {
    title: 'JSON to TypeScript, Zod, Go, Python and More',
    desc: 'Generate TypeScript interfaces, Zod, JSON Schema, Go structs, Python, Java, C#, Rust, Kotlin or Swift types from a JSON sample. Free, in your browser.',
    h1: 'JSON to TypeScript & Code Types',
    intro: 'OneForAll JSON to TypeScript / Schema / Code is a free browser tool that turns a JSON sample into type definitions. Paste an API response and get TypeScript interfaces, a Zod schema, JSON Schema, Go structs, Python classes, Java records, C#, Rust, Kotlin or Swift code.',
    steps: [
      'Paste a JSON sample or open a .json file.',
      'Choose the Output language and set the Root type name.',
      'For JSON Schema, pick the draft and whether to forbid extra properties.',
      'Copy or download the generated code.',
    ],
    about: [
      'Outputs are TypeScript interfaces or type aliases, Zod, JSON Schema (draft 2020-12 or draft-07), Go structs with json tags, Python dataclass, Pydantic v2 or TypedDict, Java records with Jackson, C# with System.Text.Json, Rust with serde, Kotlin with kotlinx.serialization and Swift Codable. Nested objects become their own named types.',
      'Types are inferred from your sample: when an array holds several objects, they are merged, so a field missing from some items becomes optional; null makes a field nullable; and mixed integers and decimals become floats. A richer sample gives better types. Generation runs in your browser and your data is not uploaded.',
    ],
    faq: [
      ['How do I convert JSON to a TypeScript interface?', 'Paste the JSON, choose TypeScript (interfaces), set the root name and copy the result.'],
      ['Can it generate a JSON Schema from JSON?', 'Yes. Choose JSON Schema, pick draft 2020-12 or draft-07, and optionally forbid additional properties.'],
      ['How are optional fields detected?', 'From arrays of objects: a key that is missing from some items is marked optional, and a key that is sometimes null is marked nullable.'],
    ],
  },

  'json-viewer': {
    title: 'JSON Viewer: Explore Large JSON as a Tree with JSONPath',
    desc: 'Open large JSON files as a collapsible tree, search keys and values, copy paths and run JSONPath queries. Handles files of 100 MB and more, in your browser.',
    h1: 'JSON Viewer & JSONPath Query',
    intro: 'OneForAll JSON Viewer & Query is a free browser tool for exploring JSON as a collapsible tree. It opens large files, including ones of 100 MB or more, lets you search every key and value, copy the path of any node, and filter data with JSONPath.',
    steps: [
      'Paste JSON or click Open large file.',
      'Expand the tree to a chosen level, or click nodes to open them.',
      'Search keys and values and step through matches with Previous and Next.',
      'Select a node to copy its path or value, or type a JSONPath query.',
    ],
    about: [
      'Large files are parsed in a background worker and shown in a virtual tree, so only the visible rows are drawn and the page stays responsive. A summary shows the size and the number of values, objects, arrays and keys, and the maximum depth. Newline-delimited JSON (NDJSON) is read as a list of records.',
      'JSONPath queries, such as $..book[?(@.price < 10)].title, work on files under 30 MB, with example chips to start from. Selecting a node shows its path, like $.store.book[0].title, ready to paste into code. Files are read on your device and never uploaded, which matters for logs and API dumps with customer data.',
    ],
    faq: [
      ['How do I open a very large JSON file?', 'Click Open large file. It is parsed in the background and shown as a scrollable tree, without freezing the page.'],
      ['How do I get the path of a JSON value?', 'Click the node in the tree. Its path is shown above and can be copied with Copy path.'],
      ['What is JSONPath?', 'A query syntax for JSON, similar to XPath for XML. For example $..author returns every author field at any depth.'],
    ],
  },

  'cron-parser': {
    title: 'Cron Expression Parser: Explain Crontab and Next Runs',
    desc: 'Explain a cron expression in plain English, see the next 10 run times in any time zone, and build schedules. Supports Unix, Quartz and AWS cron formats.',
    h1: 'Cron Expression Parser',
    intro: 'OneForAll Cron Expression Parser is a free browser tool that explains a cron schedule in plain English and lists the next 10 times it will run. It understands Unix crontab, 6-field cron with seconds, Quartz and AWS EventBridge expressions, and it includes a builder for new schedules.',
    steps: [
      'Type or paste a cron expression, such as 0 9 * * 1-5.',
      'Read the plain-English description and the field breakdown.',
      'Pick a Time zone to see the next 10 runs in local time.',
      'Use Build a schedule or click an example to create a new expression.',
    ],
    about: [
      'The format is detected automatically: 5-field Unix cron, 6-field cron with seconds, Quartz and Spring (6 or 7 fields, with ? L W and #), and AWS EventBridge cron(...). Aliases such as @daily and @reboot are understood. Run times are listed in any time zone, in 24 or 12-hour format, so you can check daylight saving changes.',
      'In Unix cron, when both day-of-month and day-of-week are set, a day matching either runs, a detail that often surprises people. The builder creates expressions for every N minutes, hourly, daily, weekly, monthly or yearly schedules with chosen days. It runs in your browser.',
    ],
    faq: [
      ['What does */5 * * * * mean?', 'Every 5 minutes. The */5 in the minute field means every fifth minute, and the stars mean every hour, day, month and weekday.'],
      ['How do I run a cron job every weekday at 9 AM?', 'Use 0 9 * * 1-5. The tool shows the next run times so you can confirm it.'],
      ['Does it support Quartz and AWS cron?', 'Yes. Quartz and Spring expressions with seconds, ? and L, and AWS EventBridge cron(...) expressions are detected automatically.'],
    ],
  },

  'ip-subnet-calculator': {
    title: 'IP Subnet Calculator: IPv4 and IPv6 CIDR Ranges',
    desc: 'Calculate subnet mask, network and broadcast address, usable host range and host count for IPv4 or IPv6 CIDR. Split, summarize and check IPs in a subnet.',
    h1: 'IP Subnet Calculator (CIDR)',
    intro: 'OneForAll IP Subnet Calculator is a free browser tool for IPv4 and IPv6 networks. Enter an address with a CIDR prefix to get the subnet mask, network and broadcast address, usable host range and host count, then split it into smaller subnets or check whether an IP is inside.',
    steps: [
      'Type an address with a prefix, such as 192.168.1.0/24, in Subnet details.',
      'Read the mask, wildcard, host range, host count and binary forms.',
      'Open Split into subnets and enter a new prefix or the hosts needed per subnet.',
      'Use Range to CIDR, Summarize or Is IP in subnet? for other tasks.',
    ],
    about: [
      'Subnet details include the CIDR network, address type and class, subnet mask, wildcard mask (handy for Cisco ACLs and OSPF), usable host range, total addresses, binary address and mask, integer and hex forms, the reverse DNS (PTR) name and the IPv4-mapped IPv6 address. IPv6 prefixes of any length are supported.',
      'Split divides a network into equal subnets, and can pick the prefix from the number of hosts you need; the list can be copied as CSV. Range to CIDR turns a start and end address into the fewest CIDR blocks, Summarize merges a list of networks, and Is IP in subnet? checks addresses against a network. It runs in your browser.',
    ],
    faq: [
      ['How many usable hosts are in a /24?', '254. A /24 has 256 addresses, minus the network and broadcast addresses.'],
      ['How do I split a network into smaller subnets?', 'Open Split into subnets, enter the network and the new prefix, or type how many hosts each subnet needs.'],
      ['Does it work with IPv6?', 'Yes. Enter an IPv6 address with a prefix such as 2001:db8::/48.'],
    ],
  },

  'chmod-calculator': {
    title: 'Chmod Calculator: Linux File Permissions 755, 644',
    desc: 'Convert Unix file permissions between checkboxes, octal (755, 644) and symbolic notation (rwxr-xr-x), with setuid, sticky bit and a umask helper.',
    h1: 'Chmod Calculator',
    intro: 'OneForAll Chmod Calculator is a free browser tool that converts Linux and Unix file permissions between checkboxes, octal numbers such as 755 and symbolic notation such as rwxr-xr-x. It writes the chmod command for you and explains what each permission allows.',
    steps: [
      'Tick read, write and execute for owner, group and others, or type an octal or symbolic mode.',
      'Add setuid, setgid or the sticky bit if needed.',
      'Enter a file name and copy the chmod command in octal or symbolic form.',
    ],
    about: [
      'The symbolic field accepts rwxr-xr-x, an ls -l string like -rw-r--r-- and clauses such as u=rwx,g=rx or a+x. Presets explain common modes: 644 for regular files, 755 for programs and directories, 600 for private files such as SSH keys, 400 for .pem keys and 1777 for a shared temp directory. Warnings point out risky settings such as world-writable files.',
      'The umask helper shows which permissions new files and directories get for a given umask, such as 022, and which umask produces a mode you want. It runs in your browser.',
    ],
    faq: [
      ['What does chmod 755 mean?', 'The owner can read, write and execute; the group and everyone else can read and execute. In symbolic form it is rwxr-xr-x.'],
      ['What permissions should an SSH private key have?', '600 (rw-------) or 400 (r--------). SSH refuses keys that others can read.'],
      ['What is the difference between 644 and 755?', '644 has no execute permission and suits regular files. 755 adds execute, which programs need and directories need so they can be entered.'],
    ],
  },

  'curl-converter': {
    title: 'cURL Converter: curl to Python, JavaScript fetch, PHP, Go',
    desc: 'Convert a curl command to JavaScript fetch, Node.js, axios, Python requests, PHP, Go, Java, C#, Ruby, Rust, HTTPie or Wget code. Free, in your browser.',
    h1: 'cURL to Code Converter',
    intro: 'OneForAll cURL Converter is a free browser tool that turns a curl command into ready-to-use code. Paste a command, often copied from your browser\'s developer tools with Copy as cURL, and get the same request in JavaScript, Python, PHP, Go and other languages.',
    steps: [
      'Paste the curl command, for example from Copy as cURL in the Network tab.',
      'Pick the language under Convert to.',
      'Check What the command sends and any warnings.',
      'Copy or download the generated code.',
    ],
    about: [
      'Targets are JavaScript fetch, Node.js fetch, axios, Node.js http, Python requests, PHP cURL, Go, Java HttpClient, C# HttpClient, Ruby Net::HTTP, Rust reqwest, HTTPie and Wget. Methods, headers, JSON and raw bodies, multipart forms, basic auth, redirects, timeouts and insecure TLS flags are carried over.',
      'When an option has no equivalent in the target, such as a proxy in fetch, the code includes a comment and a warning explains it. The summary shows the method, URL, headers and body type so you can check what the request really sends. Commands often contain tokens and cookies; conversion runs in your browser and nothing is sent.',
    ],
    faq: [
      ['How do I convert curl to Python requests?', 'Paste the curl command and choose Python (requests). Copy the generated code.'],
      ['How do I get a curl command from my browser?', 'Open developer tools, go to the Network tab, right-click a request and choose Copy as cURL.'],
      ['Are my API keys in the command safe?', 'The command is parsed in your browser and not sent anywhere. Remove real tokens before sharing the generated code.'],
    ],
  },

  'readme-generator': {
    title: 'README Generator: Create a README.md for GitHub',
    desc: 'Create a README.md with sections, badges, install steps, licence and table of contents, with a live GitHub-style preview. Import package.json or a GitHub repo.',
    h1: 'README.md Generator',
    intro: 'OneForAll README Generator is a free browser tool for writing a README.md for GitHub or GitLab. Pick a starter template, fill in sections such as features, installation and licence, add badges, and see a live GitHub-style preview, then copy or download the Markdown.',
    steps: [
      'Choose a Starter template: Minimal, Standard open-source, Library / package or Web app.',
      'Fill in Project details, or click Import file or Fill from GitHub to prefill them.',
      'Turn sections on or off, reorder them, and edit each one.',
      'Click Copy Markdown or Download README.md.',
    ],
    about: [
      'Sections include title, badges, description, demo and screenshots, features, tech stack, getting started, configuration, API or scripts, project structure, roadmap, FAQ, contributing, licence, authors and contact. Badges cover licence, npm version and downloads, PyPI, GitHub stars, last commit and GitHub Actions build status. Options add a table of contents and emoji in headings, and a Raw Markdown mode lets you edit directly.',
      'Import file reads package.json, pyproject.toml or Cargo.toml locally, or opens an existing README.md. Fill from GitHub is the only network request: when you click it, the public repository details are fetched from api.github.com. The preview loads badge images from img.shields.io. Your draft is saved in this browser.',
    ],
    faq: [
      ['What should a good README include?', 'A clear description, how to install and run the project, a usage example, how to contribute and the licence. The Standard open-source template includes these.'],
      ['Can it fill in details from my GitHub repository?', 'Yes. Enter owner/repo and click Fill from GitHub. It reads the public repository information from the GitHub API.'],
      ['Does it add a LICENSE file?', 'It adds a Licence section and badge. Add the matching LICENSE file to your repository yourself.'],
    ],
  },

  'css-generator': {
    title: 'CSS Generator: Box Shadow, Border Radius, Flexbox, Grid',
    desc: 'Build CSS visually: box-shadow, border-radius, text-shadow, glassmorphism, clip-path, flexbox, grid, cubic-bezier easing and triangles. Copy the code.',
    h1: 'CSS Generator',
    intro: 'OneForAll CSS Generator is a free browser tool with visual builders for common CSS effects and layouts. Adjust sliders and see a live preview of box shadows, border radius, text shadows, glass effects, clip paths, flexbox, grid, easing curves and CSS triangles, then copy the code.',
    steps: [
      'Pick a builder, such as Box shadow, Flexbox or Clip path.',
      'Adjust the sliders, colors and options while watching the preview.',
      'Copy the generated CSS into your stylesheet.',
    ],
    about: [
      'Box shadow and text shadow support several layers, inset shadows and transparency. Border radius can use % or px and elliptical corners. Glass builds a frosted glassmorphism panel with backdrop-filter and the -webkit- prefix for Safari. Clip path lets you drag polygon points, and the triangle builder makes arrows in eight directions with borders.',
      'Flexbox and Grid builders show the effect of direction, wrapping, justify and align settings, gap and grid-template-columns on sample items, which makes them a quick way to learn layout. The easing builder creates cubic-bezier() timing functions. Everything runs in your browser.',
    ],
    faq: [
      ['How do I make a soft box shadow in CSS?', 'Open Box shadow, add a second layer with a larger blur and low opacity, and copy the result. Layered shadows look more natural.'],
      ['What is glassmorphism CSS?', 'A frosted-glass look made with a semi-transparent background and backdrop-filter: blur(). The Glass builder creates it with a Safari prefix.'],
      ['Can I learn flexbox with this?', 'Yes. Change the Flexbox settings and watch the sample items move, with the matching CSS shown next to it.'],
    ],
  },

  'html-to-markdown': {
    title: 'HTML to Markdown Converter, and Markdown to HTML',
    desc: 'Convert HTML or a copied web page to clean Markdown with tables and code blocks, or Markdown back to safe HTML. Choose heading, bullet and link styles.',
    h1: 'HTML to Markdown Converter',
    intro: 'OneForAll HTML to Markdown is a free browser tool that converts HTML, or part of a web page you copied, into clean GitHub-flavored Markdown. It also converts Markdown back to HTML. Tables, task lists, strikethrough and fenced code blocks with languages are kept.',
    steps: [
      'Choose HTML to Markdown or Markdown to HTML.',
      'Paste HTML, copy part of a web page and paste it, or open a file.',
      'Choose heading, bullet, code block, emphasis and link styles.',
      'Copy or download the result, or switch to Preview to see it rendered.',
    ],
    about: [
      'When you paste from a web page, the formatted version on the clipboard is used, so headings, lists, links and tables come through. Scripts and styles are dropped, and the HTML is sanitized first. Options include # or underlined headings, -, * or + bullets, fenced or indented code, *italic* or _italic_, inline or reference links, and removing links or images.',
      'Markdown to HTML uses GitHub-flavored Markdown with an option to treat single line breaks as <br>, and the output is sanitized so it is safe to paste into a page. Use it to move content into a docs site, a README, Notion or a static blog. It runs in your browser.',
    ],
    faq: [
      ['How do I convert a web page to Markdown?', 'Select the content on the page, copy it, and paste it into the input. The formatting is converted to Markdown.'],
      ['Are HTML tables converted?', 'Yes. Tables become GitHub-flavored Markdown tables, including column alignment.'],
      ['Can I convert Markdown to HTML too?', 'Yes. Switch to Markdown to HTML; the output is sanitized HTML you can preview.'],
    ],
  },

  'string-escape': {
    title: 'String Escape and Unescape for JSON, JS, SQL and More',
    desc: 'Escape or unescape strings for JSON, JavaScript, HTML, XML, URL, SQL, CSV, regex, bash, PowerShell, Python, Java, C# and Unicode \\u escapes. Free.',
    h1: 'String Escape / Unescape',
    intro: 'OneForAll String Escape / Unescape is a free browser tool that escapes text so it can be pasted safely into code, and turns escaped strings back into plain text. It covers JSON, JavaScript, HTML, XML, URLs, SQL, CSV, regular expressions, shell, PowerShell, Python, Java, C# and Unicode escapes.',
    steps: [
      'Choose the Format, for example JSON or SQL (MySQL).',
      'Choose Escape or Unescape.',
      'Type or paste the text and copy the result, or click Use result as input.',
    ],
    about: [
      'Typical uses are putting a multi-line message into a JSON string, quoting a value for a SQL statement, escaping a file path with backslashes, making user text safe for a regex, or quoting an argument for bash or PowerShell. Unescape does the reverse, for example turning \\n and \\u00e9 in a log line back into a line break and an accented letter.',
      'Options include adding the surrounding quotes, escaping non-ASCII characters as \\u codes for JSON, JavaScript, Python, Java and C#, and escaping every character in Unicode mode. MySQL and standard SQL differ in how they treat backslashes, so pick the right one. It runs in your browser.',
    ],
    faq: [
      ['How do I escape quotes in a JSON string?', 'Choose JSON and Escape, paste the text, and double quotes become \\" with line breaks as \\n.'],
      ['How do I escape a single quote in SQL?', 'Choose SQL (standard) or SQL (MySQL). A single quote is doubled, and in MySQL mode backslashes are escaped too.'],
      ['How do I convert \\u escapes back to text?', 'Choose Unicode escapes and Unescape, then paste the text.'],
    ],
  },

  'hex-viewer': {
    title: 'Hex Viewer and Editor Online: Inspect Any File',
    desc: 'View any file as a hex dump, search text or byte patterns, inspect integers and floats, edit bytes and save. Opens multi-GB files in your browser.',
    h1: 'Hex Viewer & Editor',
    intro: 'OneForAll Hex Viewer & Editor is a free browser tool that shows any file byte by byte as a hex dump with an ASCII column. It opens multi-gigabyte files by reading only the part on screen, lets you search, jump to an offset, inspect values and edit bytes.',
    steps: [
      'Choose or drop any file.',
      'Scroll, or type an offset such as 0x1F40 in Go to offset.',
      'Search for text or hex bytes with Find next.',
      'Tick Edit bytes to type over values, then click Save edited file.',
    ],
    about: [
      'The tool names common file types from their header bytes, and you can show 8, 16, 24 or 32 bytes per row. The data inspector reads the selected bytes as binary, 8 to 64-bit signed and unsigned integers, 32 and 64-bit floats and a Unix time, in little- or big-endian. A selection can be copied as hex, a C array, Base64 or text, or saved as its own file.',
      'Editing overwrites bytes in place and saves a copy named -edited, leaving the original untouched, and Undo all edits reverts them. Useful for checking file signatures, debugging binary formats and reverse engineering. Files are read on your device and never uploaded.',
    ],
    faq: [
      ['Can I open a very large file?', 'Yes. Only the visible part is read, so files of several gigabytes open quickly.'],
      ['How do I search for a byte sequence?', 'Choose Hex next to the search box, type bytes such as DE AD BE EF and click Find next.'],
      ['Does editing change my original file?', 'No. Your changes are saved as a new file with -edited in the name.'],
    ],
  },

  'user-agent-parser': {
    title: 'User Agent Parser: What Is My Browser and Device',
    desc: 'Parse any user-agent string to see browser, OS, device and engine, detect bots, and view your own screen, GPU and browser features. Nothing is sent anywhere.',
    h1: 'User Agent Parser & Device Info',
    intro: 'OneForAll User Agent & Device Info is a free browser tool that breaks a user-agent string into browser, version, operating system, device and rendering engine, and flags bots and scripts. It also shows details about your own device, such as screen size, languages, CPU cores and GPU.',
    steps: [
      'Your browser\'s user agent is filled in; paste another one to parse it instead.',
      'Click a sample such as Googlebot to see how other clients are read.',
      'Read This device and Browser features for your own setup.',
    ],
    about: [
      'Parsing uses the ua-parser-js library and a list of known bots, crawlers and HTTP clients such as Googlebot, curl, python-requests and Postman. It is useful for reading server logs, debugging browser-specific bugs and checking how a site sees a visitor. Where the browser offers client hints, more exact platform and model details are shown.',
      'This device lists the screen and viewport size, pixel ratio, languages, time zone, CPU cores, pointer type, GPU and whether cookies are enabled. Browser features shows support for WebGL 2, WebGPU, Web Workers and more. These values are read in your browser and nothing is sent anywhere, so it is safe to share a screenshot with support.',
    ],
    faq: [
      ['What is my user agent?', 'It is shown in the User agent box when the tool opens, already parsed into browser, OS and device.'],
      ['Can it tell if a visitor is a bot?', 'It flags user agents that match known crawlers and HTTP clients. Bots can fake their user agent, so this is a hint, not proof.'],
      ['Why does my user agent show an old OS version?', 'Modern browsers freeze or reduce parts of the user agent for privacy. Client hints, shown when available, give more accurate details.'],
    ],
  },

  'csv-sql': {
    title: 'Query CSV with SQL: Run SQL on CSV and Excel Files',
    desc: 'Load CSV, Excel or JSON files as tables and run SQL queries with joins and aggregates in your browser using SQLite. Export results to CSV, Excel or JSON.',
    h1: 'Query CSV with SQL',
    intro: 'OneForAll Query CSV with SQL is a free browser tool that loads CSV, Excel and JSON files as database tables so you can query them with SQL. Each file or sheet becomes a table, you can join several, and the result can be exported. It runs SQLite in your browser.',
    steps: [
      'Add CSV, TSV, Excel, JSON or NDJSON files; each file or sheet becomes a table.',
      'Click Preview on a table to see its rows and column names.',
      'Write a SQL query and click Run query or press Ctrl or Cmd + Enter.',
      'Export the result as CSV, Excel or JSON.',
    ],
    about: [
      'The SQL dialect is SQLite, so you can use SELECT with WHERE, GROUP BY, ORDER BY, JOIN, UNION, window functions such as ROW_NUMBER, common table expressions and date functions such as strftime. The editor autocompletes table names, columns and keywords with Tab. Supported inputs are CSV, TSV, XLSX, XLSM, XLSB, XLS, ODS, JSON, NDJSON and GeoJSON.',
      'It is a quick way to analyze an export without installing a database or writing a spreadsheet formula: find duplicates, total sales by month, or match two lists with a join. Files are processed on your device and never uploaded, so it suits customer data and internal reports.',
    ],
    faq: [
      ['How do I run SQL on a CSV file?', 'Drop the CSV file in. It becomes a table named after the file, and you can query it with SELECT right away.'],
      ['Can I join two CSV or Excel files?', 'Yes. Add both files and use JOIN on a shared column in your query.'],
      ['Are my files uploaded?', 'No. The SQLite database runs in your browser and the files stay on your device.'],
    ],
  },

  'parquet-viewer': {
    title: 'Parquet Viewer Online: Open Parquet, Avro and Arrow',
    desc: 'Open Parquet, Avro, Arrow, Feather and NDJSON files in your browser, see the schema, page through rows and convert to CSV, JSON or Excel. No upload.',
    h1: 'Parquet / Avro / Arrow Viewer',
    intro: 'OneForAll Parquet / Avro / Arrow Viewer is a free browser tool that opens columnar and binary data files without Python or Spark. Drop in a Parquet, Avro, Arrow, Feather or NDJSON file to see its schema and rows, then convert it to CSV, JSON, NDJSON or Excel.',
    steps: [
      'Open a Parquet, Avro, Arrow/Feather or NDJSON file.',
      'Check the columns, types and file details.',
      'Page through the rows, 100 at a time.',
      'Click CSV, JSON, NDJSON or Excel to convert and download the data.',
    ],
    about: [
      'Parquet files are read in pieces, so large files open quickly and only the rows on screen are decoded. Snappy, Gzip, Zstandard and other common Parquet compressions are supported, as are deflate, Snappy and Zstandard Avro files and LZ4 or Zstandard compressed Arrow and Feather v2 files. Text stored as bytes is detected and shown as text.',
      'Data engineers and analysts use it to check an export from a data lake, inspect a file before loading it, or hand data to someone who only uses Excel. Excel export is limited to 1,048,576 rows, the sheet maximum; use CSV for bigger files. Files are read on your device and never uploaded.',
    ],
    faq: [
      ['How do I open a Parquet file without Python?', 'Drop it into this viewer. It shows the schema and rows in your browser, with no installation.'],
      ['How do I convert Parquet to CSV?', 'Open the file and click CSV under Convert / export. All rows are exported, not just the visible page.'],
      ['Are my data files uploaded?', 'No. Files are read in your browser and stay on your device.'],
    ],
  },

  'diagram-maker': {
    title: 'Mermaid Diagram Maker: Flowcharts from Text, Export SVG',
    desc: 'Write flowcharts, sequence, class, ER, Gantt and state diagrams as Mermaid text and see them live. Export as SVG or PNG. Free and runs in your browser.',
    h1: 'Diagram Maker (Mermaid)',
    intro: 'OneForAll Diagram Maker is a free browser tool that turns Mermaid text into diagrams. Write a flowchart, sequence diagram, class diagram, ER diagram or Gantt chart as plain text, see it drawn as you type, and download it as SVG or PNG.',
    steps: [
      'Pick a Template, such as Flowchart or Sequence, to start from an example.',
      'Edit the Mermaid text; the diagram updates as you type.',
      'Choose a Theme and the Classic or Hand-drawn style.',
      'Click Download SVG, or Download PNG at 1x, 2x or 4x.',
    ],
    about: [
      'Templates cover flowcharts, sequence, class, state, entity relationship, Gantt, pie charts, user journeys, mind maps, timelines, Git graphs, quadrant charts and XY charts. Themes are Default, Neutral, Dark, Forest and Base. PNG export can use a white, transparent or theme background, and SVG stays sharp at any size for docs and slides.',
      'Mermaid text works in GitHub and GitLab Markdown, Notion, Obsidian and many wikis, so a diagram written here can live next to your code and be updated with a text edit instead of redrawing boxes. Diagrams are rendered in your browser with Mermaid\'s strict security mode, and your text is not uploaded.',
    ],
    faq: [
      ['How do I make a flowchart from text?', 'Choose the Flowchart template and edit lines such as A[Start] --> B{Decision}. The chart redraws as you type.'],
      ['Can I export a Mermaid diagram as PNG?', 'Yes. Click Download PNG and pick 1x, 2x or 4x resolution and a background.'],
      ['Will the diagram work in GitHub?', 'Yes. Paste the Mermaid text into a ```mermaid code block in a GitHub Markdown file.'],
    ],
  },
  'gitignore-generator': {
    "title": "Gitignore Generator: Build a .gitignore From Templates",
    "desc": "Create a .gitignore by picking templates for Node, Python, Java, Go, Rust, Unity, editors and operating systems. Duplicates are removed. Free, in your browser.",
    "h1": "Gitignore Generator",
    "intro": "OneForAll Gitignore Generator builds a .gitignore file from 35 templates for languages, frameworks, editors, operating systems and common tools. Pick what your project uses, add your own lines, and copy or download the combined file with repeated patterns removed.",
    "steps": [
      "Search for a template or tap one in the list, or start from a preset such as Node + macOS + VS Code.",
      "Add more templates for your editor and operating system; each one becomes a commented section.",
      "Type any extra patterns under Custom lines.",
      "Copy the result or click Download to save it as .gitignore in your project folder."
    ],
    "about": [
      "Templates cover Node, Python, Java, Kotlin and Android, Go, Rust, C and C++, C# and .NET, Ruby on Rails, PHP and Laravel, Swift and Xcode, Flutter, Unity, Next.js, Vite, Django, Terraform, Jupyter, R, Elixir, Scala, Gradle and Maven, plus VS Code, JetBrains, Vim, Emacs and Sublime Text, macOS, Windows and Linux, and env files, logs, coverage and Docker.",
      "When two templates list the same pattern, such as dist/ or build/, it is written once, in the first section that uses it, and the count of removed duplicates is shown. The patterns are short and commented so you can read and adjust them. Everything is generated in your browser."
    ],
    "faq": [
      [
        "Why is a file still tracked after I add it to .gitignore?",
        "A .gitignore only affects untracked files. Run git rm --cached followed by the file name, then commit, and Git will stop tracking it."
      ],
      [
        "Can I combine several templates?",
        "Yes. Select as many as you need. Each becomes its own commented section, and a pattern that appears in more than one template is only written once."
      ],
      [
        "Does it ignore .env files?",
        "The Env files and secrets template ignores .env and .env.* while keeping .env.example and .env.sample, and also ignores key and certificate files such as *.pem and *.key."
      ],
      [
        "Where do I put the file?",
        "Save it as .gitignore in the root folder of your repository. Git also reads .gitignore files in subfolders."
      ]
    ]
  },
  'commit-message-helper': {
    "title": "Conventional Commit Message Generator and Checker",
    "desc": "Write Conventional Commits with type, scope, breaking change and footers. Live subject checks, a ready git commit command, branch name and SemVer bump.",
    "h1": "Conventional Commit Message Helper",
    "intro": "OneForAll Conventional Commit Message Helper builds commit messages that follow Conventional Commits 1.0.0. Choose a type and scope, write the subject with live checks, and get the full message, a git commit command with correct quoting, a branch name and the SemVer bump it implies.",
    "steps": [
      "Pick a type such as feat or fix and, if you like, a scope.",
      "Write the subject and follow the hints for length, period, case and imperative mood.",
      "Add a body, tick Breaking change if needed, and list closed issues or co-authors.",
      "Copy the message, the git commit command or the branch name.",
      "To review an existing message, paste it into Check a message."
    ],
    "about": [
      "The header is built as type(scope)!: subject, and a counter shows its length against the 72 character limit. The body is wrapped at 72 characters, a breaking change adds both the ! marker and a BREAKING CHANGE footer, and footers such as Closes #123 and Co-authored-by are added on their own lines.",
      "The command uses one -m per paragraph and escapes quotes for bash and zsh. The checker explains problems such as a missing colon or space, an empty scope, no blank line before the body or a lower-case breaking change footer. Types map to releases: feat is minor, fix and perf are patch, breaking is major."
    ],
    "faq": [
      [
        "What is a Conventional Commit?",
        "A commit message format that starts with a type, an optional scope and a short description, such as fix(api): handle empty token. Tools use it to build changelogs and pick version numbers."
      ],
      [
        "How do I mark a breaking change?",
        "Tick Breaking change. The helper adds ! after the type or scope and a BREAKING CHANGE footer where you describe what breaks and how to migrate."
      ],
      [
        "Which version bump does each type cause?",
        "A breaking change is a major bump, feat is minor, and fix, perf and revert are patch. Types such as docs, style, test, build, ci and chore do not trigger a release on their own."
      ],
      [
        "Why use the imperative mood?",
        "Git itself writes messages like Merge branch, and a subject such as add login limit reads as what the commit will do when applied."
      ]
    ]
  },
  'semver-calculator': {
    "title": "Semver Calculator: Bump, Compare and Check npm Ranges",
    "desc": "Parse semantic versions, bump major, minor, patch or pre-release, compare two versions and test npm ranges like ^1.2.3 with plain explanations.",
    "h1": "Semver Calculator",
    "intro": "OneForAll Semver Calculator works with Semantic Versioning 2.0.0 versions. Parse and explain a version, bump it the way npm version does, compare two versions, check which versions satisfy an npm range such as ^1.2.3 or ~1.4, and sort a list of versions correctly.",
    "steps": [
      "Type a version such as 1.4.2-beta.3 to see its parts explained.",
      "Use the bump buttons, with an identifier like beta or rc for pre-releases.",
      "Enter two versions under Compare to see which is newer and why.",
      "Type a range and a list of versions to see which satisfy it.",
      "Paste versions under Sort versions to order them oldest or newest first."
    ],
    "about": [
      "The range checker follows npm syntax: caret and tilde ranges, comparisons such as >=1.0.0 <2.0.0, x ranges like 1.x, hyphen ranges like 1.2.3 - 2.3 and || for alternatives. Each range is rewritten in plain comparators, so ^1.2.3 is shown as >=1.2.3 <2.0.0, and ^0.2.3 as >=0.2.3 <0.3.0.",
      "Pre-release versions follow npm rules: a version such as 1.3.0-beta.1 only matches when the range names a pre-release on the same major, minor and patch. Comparison follows SemVer precedence, where numeric identifiers sort below text and build metadata is ignored. The results were tested against the npm semver package."
    ],
    "faq": [
      [
        "What does ^1.2.3 mean?",
        "It means >=1.2.3 <2.0.0: any later minor or patch release of version 1, but not 2.0.0. For 0.x versions it is stricter, so ^0.2.3 means >=0.2.3 <0.3.0."
      ],
      [
        "What is the difference between ^ and ~?",
        "~1.2.3 allows only patch updates (>=1.2.3 <1.3.0), while ^1.2.3 also allows minor updates (>=1.2.3 <2.0.0)."
      ],
      [
        "Why does 2.0.0-rc.1 not match >=1.0.0?",
        "npm leaves pre-releases out of ranges unless the range itself names a pre-release on the same major.minor.patch, so unstable versions are never picked by accident."
      ],
      [
        "Is 1.0.0-beta.11 newer than 1.0.0-beta.2?",
        "Yes. Numeric identifiers compare as numbers, so 11 is greater than 2. Text identifiers compare in ASCII order, so rc is newer than beta."
      ]
    ]
  },
  'http-status-codes': {
    "title": "HTTP Status Codes and MIME Types Reference",
    "desc": "Look up every HTTP status code from 100 to 511 with plain meanings and when to use them, and find MIME types by extension or type. Check a file's real type.",
    "h1": "HTTP Status Codes & MIME Types",
    "intro": "OneForAll HTTP Status Codes & MIME Types is a searchable reference for 62 HTTP status codes and about 200 file extensions with their MIME types. It also checks a file you drop in, comparing the type your browser reports with the type from its extension and from its first bytes.",
    "steps": [
      "Search for a code such as 404, a class such as 4xx, or words such as rate limit.",
      "Filter by category and click a code to read its meaning, when to use it and caching or retry notes.",
      "Switch to MIME types and search by extension (.webp) or by type (image/webp).",
      "Drop a file in Check a file to see its type by extension and by magic bytes."
    ],
    "about": [
      "Every standard code is listed with the RFC that defines it, including newer and rarer ones such as 103 Early Hints, 308 Permanent Redirect, 421 Misdirected Request, 422 Unprocessable Content, 425 Too Early, 429 Too Many Requests, 451 Unavailable For Legal Reasons and 511 Network Authentication Required, plus WebDAV codes like 207 and 507.",
      "The MIME table covers web, image, audio, video, font, document, archive, code and data formats. The file check reads only the first 64 bytes on your device and recognises signatures for PNG, JPEG, GIF, WebP, PDF, ZIP, GZIP, MP4, MP3, WAV, OGG, WebM and more, so a misnamed file is flagged."
    ],
    "faq": [
      [
        "What is the difference between 401 and 403?",
        "401 means the request is not authenticated: log in or send a valid token. 403 means the server knows who you are but you are not allowed to do this."
      ],
      [
        "Should I use 301 or 308 for a permanent redirect?",
        "Both are permanent. Browsers may turn a POST into a GET when following a 301, while 308 keeps the method and body, so use 308 for APIs."
      ],
      [
        "When should an API return 422 instead of 400?",
        "Use 400 for a malformed request such as broken JSON, and 422 when the JSON is valid but the values fail validation."
      ],
      [
        "What MIME type should I use for JavaScript?",
        "text/javascript, for .js and .mjs files, as the current HTML standard recommends."
      ],
      [
        "How does the file check know the real type?",
        "Many formats start with a fixed signature, such as %PDF- for PDF or the bytes 89 50 4E 47 for PNG. The tool compares those bytes with known signatures."
      ]
    ]
  },
  'mock-data-generator': {
    "title": "Mock Data Generator: Fake JSON, CSV and SQL Test Data",
    "desc": "Generate repeatable fake test data from 27 field types and a seed. Export up to 10,000 rows as JSON, NDJSON, CSV, SQL INSERT or a TypeScript const.",
    "h1": "Mock Data Generator",
    "intro": "OneForAll Mock Data Generator is a free browser tool that creates realistic fake rows for tests, demos and database seeding. Define fields with a name and a type, choose a row count and a seed, and copy or download the result as JSON, NDJSON, CSV, SQL INSERT statements or a TypeScript or JavaScript const.",
    "steps": [
      "Pick a preset (Users, Products or Orders) or add your own fields.",
      "Give each field a name and a type, and set options such as min and max, date range, list values or Blank %.",
      "Set the number of rows (up to 10,000) and a seed.",
      "Choose the output format, check the preview, then Copy or Download."
    ],
    "about": [
      "There are 27 field types: first, last and full names, email, phone, username, password-like strings, UUID v4, integers, decimals, booleans, dates, ISO date-times, company, job title, street address, city, country, postcode, URL, IPv4, hex colour, lorem sentences and paragraphs, product names, a custom list and a sequence id. Names, phone formats, cities and postcodes come from small built-in lists for India, the US, the UK and five European countries, and stay consistent within a row.",
      "The generator uses a seeded random number generator, so the same seed, fields and row count always give exactly the same data, which keeps test fixtures stable. Emails use reserved example domains, so no real inbox is ever addressed. SQL output can target PostgreSQL, MySQL, SQLite or SQL Server and includes a CREATE TABLE. Everything is generated on your device."
    ],
    "faq": [
      [
        "How do I get the same fake data every time?",
        "Keep the same seed, fields and row count. The output is identical on every run and on every device; click the dice button for a new seed."
      ],
      [
        "Can I generate SQL INSERT statements?",
        "Yes. Choose SQL INSERT as the format, enter a table name and pick PostgreSQL, MySQL, SQLite or SQL Server. A CREATE TABLE with inferred column types comes first."
      ],
      [
        "How do I include empty values?",
        "Set Blank % on a field. That share of rows gets null for the field, which shows up as null in JSON, an empty cell in CSV and NULL in SQL."
      ],
      [
        "Are the names and emails real?",
        "No. They are random combinations of common first and last names, and emails use example.com, example.org and example.net, which are reserved for documentation and testing."
      ]
    ]
  },
  'sql-insert-generator': {
    "title": "JSON and CSV to SQL INSERT Statement Generator",
    "desc": "Turn a JSON array or CSV file into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server, or a list into an IN clause.",
    "h1": "JSON / CSV to SQL INSERT",
    "intro": "OneForAll JSON / CSV to SQL INSERT is a free browser tool that turns a JSON array of objects, NDJSON or a CSV file into ready-to-run SQL. It infers column types for a CREATE TABLE, writes batched INSERT statements with correct quoting for your database, and can also turn a pasted list into an IN clause.",
    "steps": [
      "Paste JSON or CSV, or click Open file.",
      "Choose the SQL dialect and enter a table name.",
      "Set rows per INSERT and options such as CREATE TABLE, empty values as NULL and snake_case column names.",
      "Copy the SQL or download it as a .sql file."
    ],
    "about": [
      "Column types are inferred from the data: INTEGER or BIGINT, DECIMAL with precision and scale, DOUBLE, BOOLEAN, DATE, TIMESTAMP (with time zone when values carry an offset) and TEXT, named the way each dialect expects. Numbers with leading zeros such as zip codes stay text, and strings in JSON are never turned into numbers. Nested objects and arrays are stored as JSON text.",
      "Identifiers are quoted with double quotes, backticks or square brackets depending on the dialect, single quotes inside values are doubled, and MySQL backslashes are escaped. Booleans become TRUE and FALSE or 1 and 0. SQL Server batches are capped at 1000 rows. The IN clause mode removes duplicates and leaves numbers unquoted. Nothing is uploaded."
    ],
    "faq": [
      [
        "How do I convert a CSV file to SQL INSERT statements?",
        "Open or paste the CSV with a header row, pick your database and table name, and the CREATE TABLE and INSERT statements appear on the right."
      ],
      [
        "How are quotes in my data escaped?",
        "Single quotes are doubled, so O'Brien becomes 'O''Brien'. For MySQL, backslashes are doubled as well, and SQL Server strings with non-ASCII text get an N prefix."
      ],
      [
        "Can I insert one row per statement?",
        "Yes. Set Rows per INSERT to 1. Larger values group rows into multi-row INSERT statements, which load faster."
      ],
      [
        "How do I build a WHERE IN list from a column of values?",
        "Switch to List to IN clause, paste the values one per line or comma separated, and optionally enter a column name to get WHERE column IN (...)."
      ]
    ]
  },
  'json-tools': {
    "title": "JSON Diff Online: Compare, Flatten and Sort JSON",
    "desc": "Compare two JSON documents by structure, flatten or unflatten JSON to dot paths, sort keys recursively, and pretty print or minify JSON in your browser.",
    "h1": "JSON Diff, Flatten & Sort",
    "intro": "OneForAll JSON Diff, Flatten & Sort is a free browser tool with four JSON utilities in one place. Compare two documents and see every added, removed and changed path, flatten nested JSON to dot paths and back, sort keys alphabetically at every level, or pretty print and minify, with invalid JSON reported by line and column.",
    "steps": [
      "Choose a tab: Diff, Flatten / Unflatten, Sort keys or Format / Minify.",
      "Paste your JSON or click Open file (Diff takes an original and a changed document).",
      "Adjust the options, such as Ignore array order, separator, sort order or indent.",
      "Copy or download the result, or the diff as a .diff file."
    ],
    "about": [
      "The diff is structural: key order never counts as a change, and array items are matched by content, so inserting one item shows as one addition instead of a cascade of changes. Ignore array order compares arrays as unordered collections. Results appear as a list of paths with before and after values, as a unified diff, or side by side.",
      "Flatten writes paths like user.roles[0] or user.roles.0 with any separator, keeps empty objects and arrays, and quotes awkward keys so Unflatten restores the original exactly. Sort keys works recursively in either direction and can also sort arrays of plain values. Format and minify keep numbers exactly as written, including very large integers. Everything runs on your device."
    ],
    "faq": [
      [
        "How do I compare two JSON files?",
        "Open the Diff tab, paste or open the original on the left and the changed version on the right. The list shows each path that was added, removed or changed."
      ],
      [
        "Does key order matter in the diff?",
        "No. Objects are compared by key, so the same data with keys in a different order is reported as the same content."
      ],
      [
        "What does flattening JSON do?",
        "It turns nested objects and arrays into one level of path keys, such as {\"user.name\": \"Ada\"}, which is handy for spreadsheets, environment variables and translation files."
      ],
      [
        "Why is my JSON invalid?",
        "The error gives the line and column with a pointer, and names common mistakes such as trailing commas, single quotes, comments or True instead of true."
      ]
    ]
  },
  'jwt-generator': {
    "title": "JWT Generator: Create and Sign JSON Web Tokens",
    "desc": "Create signed JWTs with HS256, RS256, PS256, ES256, EdDSA and more. Edit header and payload, add exp, iat and nbf claims, and sign in your browser.",
    "h1": "JWT Generator",
    "intro": "OneForAll JWT Generator is a free browser tool that builds and signs JSON Web Tokens for testing APIs and auth flows. Edit the header and payload as JSON, add standard claims with a few clicks, and sign with an HMAC secret or a private key using the WebCrypto API, so keys never leave the page.",
    "steps": [
      "Choose the algorithm.",
      "Enter a secret for HS256/384/512, or paste a private key (PEM or JWK) or click Generate key pair.",
      "Edit the header and payload, or fill in iss, sub, aud, jti, exp and nbf and click Add to payload.",
      "Copy the signed token, shown coloured by header, payload and signature."
    ],
    "about": [
      "Supported algorithms are HS256, HS384 and HS512 with a text or base64 secret, RS256, RS384 and RS512, PS256, PS384 and PS512, ES256, ES384 and ES512, and EdDSA with Ed25519 where the browser supports it. Private keys can be PKCS#8 PEM, PKCS1 RSA PEM or JWK. Generate key pair creates a fresh key and shows the public key as PEM or JWK so you can verify the token elsewhere.",
      "Expiry and not-before times are set from a duration such as 1 hour or 7 days, and iat is set to the current time. The tool warns when an HMAC secret is shorter than the hash size, and alg none is allowed only with a clear warning, for testing that servers reject unsigned tokens. Signing runs entirely in your browser."
    ],
    "faq": [
      [
        "How do I create a JWT signed with HS256?",
        "Leave the algorithm on HS256, enter your secret, edit the payload and copy the token. Tick Secret is base64 encoded if your secret is stored that way."
      ],
      [
        "Can it sign RS256 or ES256 tokens?",
        "Yes. Paste an RSA or EC private key as PEM (PKCS#8) or JWK, or click Generate key pair to create one and copy the matching public key."
      ],
      [
        "Is it safe to paste my secret here?",
        "Signing uses your browser's WebCrypto API and nothing is sent over the network. Even so, use test keys rather than production secrets on any website."
      ],
      [
        "How do I set the token to expire in one hour?",
        "Under Add standard claims, set Expires in to 1 hours and click Add to payload. The exp claim is written as a Unix timestamp."
      ]
    ]
  },
};
