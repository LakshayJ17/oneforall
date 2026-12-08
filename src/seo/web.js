// SEO and GEO copy for the Web tools. Checked against each tool's code.
export default {
  'meta-tag-generator': {
    title: 'Meta Tag Generator: SEO, Open Graph and Twitter Cards',
    desc: 'Generate SEO meta tags, Open Graph and X (Twitter) Card tags with live Google, Facebook, LinkedIn and WhatsApp previews. Audit an existing page too. Free.',
    h1: 'Meta Tag & Open Graph Generator',
    intro: 'OneForAll Meta Tag & Open Graph Generator is a free browser tool that builds the meta tags for a page\'s head: title, description, canonical, robots, Open Graph, X (Twitter) Cards, icons and hreflang. Live previews show how the page will look in Google and when shared on social apps.',
    steps: [
      'Fill in the Page title and Meta description, and watch the length meters.',
      'Add the canonical URL, the share image URL and any Open Graph or X card details.',
      'Check the Google and social previews, then copy the HTML for your head section.',
      'To check an existing page, open Import & audit and paste its HTML source.',
    ],
    about: [
      'Title and description meters measure pixel width the way Google truncates snippets (about 580 px for titles and 920 px for descriptions on desktop), not just characters. The previews imitate Google on desktop and mobile, Facebook, X, LinkedIn and WhatsApp or iMessage. You can also set robots directives such as noindex or max-image-preview:large, theme color, favicons, an Apple touch icon, a web manifest and language alternates.',
      'Import & audit reads pasted HTML or an .html file and reports problems: missing or duplicate titles, descriptions that are too long, relative og:image URLs, a missing viewport, invalid twitter:card values and hreflang mistakes. One click loads the found tags into the generator so you can fix them.',
      'Nothing is fetched or uploaded. A remote share image is only downloaded for the preview if you click Load image, and a local image you pick stays on your device. Your form is saved in this browser so you can come back to it.',
    ],
    faq: [
      ['How long should a meta title and description be?', 'Aim for a title of about 30 to 60 characters and a description of about 70 to 160. The meters show the pixel width Google uses, which is the real limit.'],
      ['What size should an Open Graph image be?', '1200 by 630 pixels is the common recommendation. Use an absolute https:// URL, because Facebook, LinkedIn and WhatsApp ignore relative paths.'],
      ['Can it check the meta tags of my live website?', 'It does not fetch URLs. Open the page, view its source, copy it and paste it into Import & audit.'],
    ],
  },

  'robots-txt-generator': {
    title: 'robots.txt Generator: Block AI Crawlers and Test Rules',
    desc: 'Create a robots.txt with allow and disallow rules, presets, AI crawler blocking (GPTBot, ClaudeBot, CCBot) and sitemap links, then test URLs against it.',
    h1: 'robots.txt Generator',
    intro: 'OneForAll robots.txt Generator is a free browser tool for writing and testing a robots.txt file. Start from a preset, add allow and disallow rules per crawler, block AI training bots with checkboxes, list your sitemaps, and test any URL against the rules.',
    steps: [
      'Pick a preset such as Allow everything, WordPress, Online shop or Block AI crawlers.',
      'Edit the crawler groups and their Allow and Disallow rules, and tick any AI crawlers to block.',
      'Add your sitemap URLs, then copy or download robots.txt.',
      'Click Test this file and enter a URL and crawler to see whether it may be crawled.',
    ],
    about: [
      'The Block AI crawlers list covers bots such as GPTBot and OAI-SearchBot (OpenAI), ClaudeBot (Anthropic), CCBot (Common Crawl), PerplexityBot and others, each with a note on what it is used for. Presets cover allow all, block all, WordPress, an online shop with cart and filter URLs, and search engines only. Each group can also set a Crawl-delay.',
      'The Test tab follows RFC 9309: the group that names the crawler is used, otherwise the * group; the longest matching rule wins and Allow wins a tie; * matches anything and $ marks the end of the URL. You can test many URLs at once, and pasted files are checked for typos and unknown fields.',
      'robots.txt is a request that well-behaved crawlers follow, not a lock. Blocked pages can still appear in search results if other sites link to them; use a noindex tag to keep a page out. Upload the file to your site root so it opens at /robots.txt.',
    ],
    faq: [
      ['How do I block ChatGPT and other AI bots from my site?', 'Open Block AI crawlers, tick GPTBot, ClaudeBot, CCBot and the others (or click Block all), and upload the resulting robots.txt to your site root.'],
      ['Does Disallow remove a page from Google?', 'No. Disallow stops crawling, but a page can still be indexed from links. Use a noindex meta tag, and let Google crawl the page so it sees that tag.'],
      ['How can I check if a URL is blocked by robots.txt?', 'Paste the file into the Test tab, enter the URL or path and the crawler name, and it shows allowed or blocked with the rule that decided it.'],
    ],
  },

  'sitemap-generator': {
    title: 'XML Sitemap Generator and Validator from a URL List',
    desc: 'Turn a list of URLs into a valid sitemap.xml with lastmod, images and hreflang, split large sites with a sitemap index, or validate an existing sitemap.',
    h1: 'XML Sitemap Generator',
    intro: 'OneForAll XML Sitemap Generator is a free browser tool that turns a list of URLs into a valid sitemap.xml for Google and Bing. It can also validate an existing sitemap, including gzipped .xml.gz files, and report every problem it finds.',
    steps: [
      'Paste your URLs one per line, or click Open .txt / .csv.',
      'Enter the Site address if you used paths like /about, and choose Last modified, Change frequency and Priority.',
      'Optionally add image URLs or language alternates, then click Create sitemap and download the files.',
      'To check a sitemap, open the Validate tab and paste it or open the .xml or .xml.gz file.',
    ],
    about: [
      'Each line can carry its own date, change frequency and priority after a comma, and those win over the defaults. Priority can be set automatically by URL depth. You can add image entries ("page URL | image URL") and hreflang alternates ("page URL | language | alternate URL"). Google ignores changefreq and priority, but uses an accurate lastmod.',
      'A sitemap may hold at most 50,000 URLs or 50 MB. Larger lists are split into several files plus a sitemap index, and you submit the index in Search Console. The validator checks the root element, namespace, encoding, URL and date formats, duplicates and those limits, and can export the URL list as text or CSV.',
      'Nothing is crawled: only the URLs you list are included, so export the page list from your CMS, shop or analytics first. Everything runs in your browser. After uploading, reference the sitemap in robots.txt with a Sitemap: line and submit it in Google Search Console and Bing Webmaster Tools.',
    ],
    faq: [
      ['How do I create a sitemap for my website?', 'Paste every page URL, one per line, click Create sitemap and upload sitemap.xml to your site root. Then add its URL to robots.txt and submit it in Google Search Console.'],
      ['Does this tool crawl my site to find pages?', 'No. It builds the sitemap only from the URLs you paste or open from a file.'],
      ['What if my site has more than 50,000 URLs?', 'The generator splits the list into several sitemap files and creates a sitemap index that points to them.'],
    ],
  },

  'schema-markup-generator': {
    title: 'Schema Markup Generator: JSON-LD for Rich Results',
    desc: 'Generate JSON-LD structured data for articles, products, FAQs, local businesses, events, recipes, jobs and more, with required fields checked as you type.',
    h1: 'Schema Markup Generator (JSON-LD)',
    intro: 'OneForAll Schema Markup Generator is a free browser tool that creates schema.org structured data as JSON-LD from a simple form. Pick what the page describes, fill in the fields, and copy a ready-to-paste script tag. Missing required fields for Google rich results are listed as you type.',
    steps: [
      'Choose what the page describes, for example Product, FAQ page or Local business.',
      'Fill in the fields; required ones are marked with * and recommended ones with a circle.',
      'Read the Check panel for missing or invalid values.',
      'Copy the JSON-LD script and paste it into the page HTML.',
    ],
    about: [
      'Supported types are Article (blog post or news), Product, FAQ page, How-to, Local business, Organization, Person, Event, Recipe, Breadcrumbs, Video, Job posting and Software or app. Repeating parts such as FAQ questions, how-to steps, breadcrumb items, reviews or opening hours are added as rows.',
      'The Check panel lists required fields that are still empty, recommended ones worth adding, and problems such as a URL without https://, a rating outside 0 to 5, a currency that is not a three-letter ISO code or a country that is not a two-letter code. The output escapes "</" so the JSON can never break out of its script tag.',
      'Structured data helps search engines understand a page and can make it eligible for rich results, but it does not guarantee them. Everything runs in your browser and your answers are not uploaded.',
    ],
    faq: [
      ['How do I add FAQ schema to a page?', 'Choose FAQ page, add each question and answer as a row, then copy the script tag and paste it into the page. The questions must also be visible on the page.'],
      ['Will this guarantee rich results in Google?', 'No. Valid markup makes a page eligible, but Google decides whether to show rich results.'],
      ['Where do I put the JSON-LD code?', 'Anywhere in the page HTML, usually in the head or at the end of the body. One page can have several JSON-LD scripts.'],
    ],
  },

  'utm-builder': {
    title: 'UTM Builder: Campaign URL Generator with Bulk Mode',
    desc: 'Add UTM campaign parameters to links for Google Analytics, one at a time or in bulk from CSV, with QR codes. Parse a URL and strip tracking parameters too.',
    h1: 'UTM Link Builder',
    intro: 'OneForAll UTM Link Builder is a free browser tool that adds utm_source, utm_medium, utm_campaign, utm_term and utm_content to a URL so you can track campaigns in Google Analytics and similar tools. It also builds links in bulk and cleans tracking parameters out of existing URLs.',
    steps: [
      'Paste the Page URL and pick a Channel preset or type the source, medium and campaign.',
      'Choose whether to lowercase values and what spaces become.',
      'Copy the tagged link, or click QR code to download it as a PNG.',
      'For many links, open the Bulk tab, paste CSV rows and click Download CSV.',
    ],
    about: [
      'Channel presets fill in common pairs such as google / cpc, facebook / paid_social, newsletter / email and qr / offline, so naming stays consistent across a team. Lowercasing and replacing spaces with an underscore, dash, plus or %20 avoid split rows in your reports. Parameters already on the URL are kept, existing UTM values are replaced, and everything goes before any #fragment.',
      'The Bulk tab takes rows of url, source, medium, campaign, term and content from a spreadsheet or CSV file and returns all the tagged links. The Parse & clean tab breaks a link into its parts and removes tracking parameters such as fbclid, gclid, msclkid, mc_cid and the utm_ set, giving you a clean link to share.',
      'Use it for newsletters, social posts, paid ads, influencer links and printed QR codes, so each source shows up separately in your analytics. Links are built in your browser and nothing is sent anywhere. Your last link and settings are remembered in this browser for next time.',
    ],
    faq: [
      ['Which UTM parameters are required?', 'utm_source is required by Google Analytics. Most teams also set utm_medium and utm_campaign; utm_term and utm_content are optional.'],
      ['Should UTM values be lowercase?', 'Yes, usually. Analytics treats Facebook and facebook as different sources, so lowercasing keeps reports tidy. The Lowercase values option does this for you.'],
      ['How do I remove tracking parameters from a link?', 'Paste the link into Parse & clean. It lists the tracking parameters and gives you a clean link without them.'],
    ],
  },

  'redirect-generator': {
    title: '301 Redirect Generator for htaccess, Nginx and Vercel',
    desc: 'Generate 301 and 302 redirect rules for Apache .htaccess, Nginx, Netlify, Vercel, Cloudflare and IIS, with HTTPS and www rules, loop checks and a tester.',
    h1: 'Redirect Rule Generator',
    intro: 'OneForAll Redirect Rule Generator is a free browser tool that turns a list of old and new URLs into redirect rules for Apache .htaccess, Nginx, Netlify, Vercel, Cloudflare and IIS. It also adds site-wide HTTPS, www and trailing-slash rules and checks your list for loops.',
    steps: [
      'Add redirects one by one, or paste lines of source, target and optional code.',
      'Choose the match type (Exact path, Folder or Regular expression) and the status code for each rule.',
      'Set Force HTTPS, www and Trailing slash under the site options if you need them.',
      'Pick your server tab, copy or download the config, and test a path in the tester.',
    ],
    about: [
      'Status codes 301 (permanent), 302 (temporary), 307 and 308 are supported. A source ending in /* redirects a whole folder. Output is available for Apache .htaccess, Nginx, Netlify _redirects, vercel.json, Cloudflare Pages _redirects, a Cloudflare Bulk Redirects CSV and IIS web.config, so you can move a site between hosts without rewriting rules by hand.',
      'The Checks panel flags rules without a target, duplicate sources (only the first would run), invalid regular expressions, redirect loops and chains with several hops, and suggests pointing straight at the final URL. The tester follows a path through your rules and shows where it ends up.',
      'Use it when you move to a new domain, change your URL structure or migrate a site between platforms, so old links and search rankings keep working. Rules run top to bottom and the first match wins. Test on a staging site and keep a backup of your existing config. Everything is generated in your browser.',
    ],
    faq: [
      ['What is the difference between a 301 and a 302 redirect?', 'A 301 is permanent and tells search engines to move ranking to the new URL. A 302 is temporary. 308 and 307 are the same but keep the request method, such as POST.'],
      ['How do I redirect HTTP to HTTPS in .htaccess?', 'Tick Force HTTPS in the site options and copy the Apache .htaccess output. It also handles www in the same hop if you choose a www setting.'],
      ['Why is my downloaded .htaccess file called htaccess?', 'Browsers will not save a file whose name starts with a dot. Rename it to .htaccess after you upload it.'],
    ],
  },

  'url-parser': {
    title: 'URL Parser: Split a URL and Edit Query Parameters',
    desc: 'Break a URL into scheme, host, port, path, query and fragment, edit query parameters in a table, strip tracking and compare two URLs. Free, in your browser.',
    h1: 'URL Parser & Query String Editor',
    intro: 'OneForAll URL Parser & Query Editor is a free browser tool that breaks any URL into its parts and lists the query parameters in an editable table. Change a name or value and the URL is rebuilt with correct encoding. It can also compare two URLs side by side.',
    steps: [
      'Paste a URL into the URL box.',
      'Read the parts: scheme, host, port, path, query, fragment and origin.',
      'Edit, add, sort or remove query parameters, or click Strip tracking parameters.',
      'Copy the rebuilt URL, or open Compare two URLs to see what differs.',
    ],
    about: [
      'The parser shows the default port when none is given, a decoded path, and the Unicode form of internationalized (punycode) domain names. Parameter values are shown decoded. When a value is encoded more than once, a Decode again button peels off each layer, and a value that is itself a URL can be parsed with one click.',
      'Developers use it to debug redirect and OAuth callback URLs, marketers to read long campaign links, and anyone to clean a link before sharing it. Tracking parameters such as utm_, fbclid and gclid are detected and can be removed. Credentials in a URL (user and password) are shown so you notice them.',
      'Parsing uses the browser\'s own URL rules, the same ones fetch and links use, and runs on your device, so tokens or credentials inside a URL are not sent anywhere. If you leave out the scheme, https:// is assumed and a note says so. Copy URL puts the rebuilt address on your clipboard.',
    ],
    faq: [
      ['How do I see the query parameters in a URL?', 'Paste the URL and the parameters appear in a table with decoded names and values.'],
      ['Can I edit a query string without breaking the encoding?', 'Yes. Edit names or values in the table and the URL is rebuilt with proper percent-encoding.'],
      ['How do I compare two URLs?', 'Open the Compare two URLs tab, paste both, and the differences in host, path and parameters are listed.'],
    ],
  },

  'html-preview': {
    title: 'HTML, CSS and JS Playground: Live Code Editor Online',
    desc: 'Write HTML, CSS and JavaScript and see the result live, with a console, device sizes and autosave. Export a single HTML file or a ZIP. Runs in your browser.',
    h1: 'HTML / CSS / JS Playground',
    intro: 'OneForAll HTML / CSS / JS Playground is a free online code editor that runs in your browser. Write HTML, CSS and JavaScript in three tabs and see the page update live, with console output and errors shown below. Your code is saved on your device as you type.',
    steps: [
      'Type or paste code into the HTML, CSS and JavaScript tabs, or click Open file.',
      'Watch the live result, or untick Run automatically and click Run.',
      'Pick a Preview size such as Phone 375 or Tablet 768 to test responsive layouts.',
      'Click Download single .html or Download .zip (3 files) to keep your work.',
    ],
    about: [
      'The editors have syntax highlighting for HTML, CSS and JavaScript. The preview runs in a sandboxed frame: scripts work, but the page cannot read this site\'s data, cookies or storage. console.log, warnings and errors appear in the Console panel, which makes it useful for learning, quick experiments and bug reproductions.',
      'Preview sizes cover full width, phone (375 and 414), tablet (768), laptop (1024) and desktop (1280). You can export everything as one self-contained HTML file or as separate index.html, CSS and JS files in a ZIP.',
      'Your code stays in this browser and is not uploaded, and Reset brings back the starter example. If your code loads scripts, fonts or images from the internet, your browser fetches them directly. Open file loads an existing .html file so you can try changes to it without touching the original.',
    ],
    faq: [
      ['Is my code saved?', 'Yes, automatically in this browser\'s storage as you type. It is not uploaded, so it will not follow you to another device; download it to keep a copy.'],
      ['Can I use JavaScript libraries from a CDN?', 'Yes. Add a script tag with the CDN URL in the HTML tab. Your browser loads it directly when the preview runs.'],
      ['Where do I see console.log output?', 'In the Console panel under the preview. Errors are shown there too, in red.'],
    ],
  },

  'email-signature-generator': {
    title: 'Email Signature Generator for Gmail, Outlook, Apple Mail',
    desc: 'Design a professional HTML email signature with photo, social icons and colors, then copy it into Gmail, Outlook or Apple Mail. Free, no sign-up.',
    h1: 'Email Signature Generator',
    intro: 'OneForAll Email Signature Generator is a free browser tool that builds a professional HTML email signature with your name, job title, contact details, photo or logo, and social media icons. Copy it straight into Gmail, Outlook or Apple Mail with the step-by-step guides.',
    steps: [
      'Fill in your name, job title, company, phone, email and website.',
      'Add a photo or logo (upload or image URL) and your social links.',
      'Choose a Layout, accent and text colors, font and size.',
      'Click Copy signature and follow the How to add it steps for your mail app.',
    ],
    about: [
      'Signatures are built with tables and inline styles, the HTML that survives Gmail, Outlook and Apple Mail. Four layouts are available: Side by side, Stacked, Accent bar and Minimal. Photos can be a circle, rounded or square. Social icons, filled or outline, are drawn in your accent color for networks such as LinkedIn, X, Facebook, Instagram, YouTube, GitHub and WhatsApp. You can add a tagline, address and legal disclaimer.',
      'An uploaded photo is embedded in the signature, which can make it too large for Gmail\'s 10,000-character limit; an image URL hosted on your site is the most reliable option in every mail app. The size is shown under the preview. You can also copy the raw HTML or download it as an .html file.',
      'Your details are saved in this browser so you can edit the signature later, and nothing is uploaded. When the form is still empty, an example is shown so you can compare layouts. Copy signature also puts a plain-text version on the clipboard, which is what you get when pasting into an app that does not accept formatted text.',
    ],
    faq: [
      ['How do I add the signature to Gmail?', 'Click Copy signature, open Gmail Settings, See all settings, General, Signature, create a signature, paste into the box and click Save changes.'],
      ['Why does my photo not show in Outlook?', 'Some Outlook versions block embedded images. Host the photo on your website and use the image URL field instead of uploading it.'],
      ['Is the email signature generator free?', 'Yes. There is no sign-up and no watermark or branding added to your signature.'],
    ],
  },

  'mailto-link-generator': {
    title: 'Mailto Link Generator: Email Link, Button and QR Code',
    desc: 'Create a mailto link with recipients, CC, BCC, subject and body, plus HTML link and button code and a QR code that opens a pre-filled email. Free.',
    h1: 'Mailto Link Generator',
    intro: 'OneForAll Mailto Link Generator is a free browser tool that creates a mailto: link which opens a new email with the recipients, subject and message already filled in. You also get HTML code for a link or a styled button, and a QR code you can print.',
    steps: [
      'Enter the To address (separate several with commas) and optional Cc and Bcc.',
      'Type the Subject and Message.',
      'Copy the mailto link, or test it with the link that opens your mail app.',
      'Copy the HTML link or button code, or download the QR code as PNG or SVG.',
    ],
    about: [
      'Links are encoded per RFC 6068: spaces become %20, line breaks %0D%0A, and characters such as &, ?, #, % and + or non-English letters are percent-encoded, so the subject and body arrive intact. This is the part that usually breaks when people write mailto links by hand.',
      'Use it for a "Contact us" button on a website, a support link in a PDF or newsletter, or a QR code on a poster or product label that opens a pre-written email on a phone. You can set the button text and colors and copy the ready HTML. Long messages make dense QR codes, and very long ones are too big for a QR code at all.',
      'Everything is generated in your browser and nothing is sent anywhere. Note that a mailto link opens whatever email app the visitor has set as default; on a computer without one, clicking it may do nothing, so consider showing the address as text next to the button.',
    ],
    faq: [
      ['How do I add a subject and body to a mailto link?', 'Fill in the Subject and Message fields. The tool adds them as ?subject= and &body= with the correct encoding.'],
      ['Can a mailto link have several recipients?', 'Yes. Separate addresses in To with commas, and use the Cc and Bcc fields for copies.'],
      ['Can I make a QR code that opens an email?', 'Yes. The QR code is generated automatically; scanning it opens a new email in the phone\'s mail app. Download it as PNG or SVG.'],
    ],
  },

  'color-contrast-checker': {
    title: 'Color Contrast Checker: WCAG AA and AAA Ratio Test',
    desc: 'Check text and background colors against WCAG 2.2 AA and AAA, get the nearest passing colors, simulate color blindness and test a whole palette at once.',
    h1: 'Color Contrast Checker',
    intro: 'OneForAll Color Contrast Checker is a free browser tool that calculates the WCAG contrast ratio between a text color and a background color and shows whether the pair passes AA and AAA. If it fails, it suggests the closest colors that pass.',
    steps: [
      'Enter or pick the Text colour and Background colour (hex, rgb(), hsl() or a color name).',
      'Read the ratio and the pass or fail results for normal text, large text and UI components.',
      'Click a suggested color under Closest colours that pass to fix a failing pair.',
      'Open Palette matrix and paste your colors to check every combination.',
    ],
    about: [
      'Results follow WCAG 2.2: AA needs 4.5:1 for normal text and 3:1 for large text (18pt, or 14pt bold) and for icons, borders and form controls; AAA needs 7:1 and 4.5:1. The ratio is shown rounded down, so a pair at 4.49:1 never looks like a pass. An optional APCA score shows the draft method being developed for WCAG 3.',
      'The suggestions keep the hue and change lightness to find the nearest text or background color that reaches AA or AAA. A color-vision panel simulates protanopia, deuteranopia, tritanopia and achromatopsia with the resulting ratio. The palette matrix checks up to 16 colors against each other and highlights pairs that reach 3:1, 4.5:1 or 7:1.',
      'Designers and developers use it to make buttons, links and text readable for people with low vision. It runs in your browser, and an eyedropper is offered where the browser supports it.',
    ],
    faq: [
      ['What contrast ratio do I need for WCAG AA?', '4.5:1 for normal text, and 3:1 for large text and for UI components such as icons, borders and form fields.'],
      ['How do I fix a color pair that fails?', 'Click one of the suggested colors under Closest colours that pass. It changes the text or background just enough to pass AA or AAA.'],
      ['What is APCA?', 'APCA is a newer contrast method proposed for WCAG 3. It is shown as an option for reference, but it is a draft and not yet a legal standard.'],
    ],
  },

  'responsive-tester': {
    title: 'Screen Size Reference: Device Viewports and Breakpoints',
    desc: 'Look up phone, tablet and laptop viewport sizes with pixel ratios, CSS framework breakpoints, a px to rem converter and a clamp() generator. Free.',
    h1: 'Screen Sizes & Responsive Reference',
    intro: 'OneForAll Screen Size & Responsive Reference is a free browser tool for responsive web design. It lists common device viewports with pixel ratios, shows your own screen size live, compares CSS framework breakpoints, converts px, rem, em and vw, and generates fluid clamp() values.',
    steps: [
      'Open Devices to see your current viewport and search the device list, for example iPhone or 390.',
      'Open Breakpoints to compare Tailwind, Bootstrap and other frameworks.',
      'Use Units to convert between px, rem, em, pt, %, vw and vh.',
      'Use Fluid clamp() or Preview HTML to test how sizes behave at different widths.',
    ],
    about: [
      'The device table lists over 50 phones, tablets, laptops and desktops, including recent iPhone, Galaxy, Pixel, iPad and MacBook models, with the CSS viewport that media queries see, the device pixel ratio and physical pixels. The live panel shows your viewport, screen size, pixel ratio, orientation and which Tailwind and Bootstrap breakpoint you are in.',
      'Breakpoint tables cover Tailwind CSS, Bootstrap 5, Material UI, Chakra UI, Foundation and Bulma. The clamp() generator gives a size that grows from a minimum at one viewport width to a maximum at another, in rem so it respects the reader\'s font settings. Preview HTML shows pasted code at any width and height in a sandboxed frame.',
      'The preview does not load other websites; paste your own HTML or open an .html file, then click a device in the list to preview at its size, or Rotate for landscape. Device values are typical defaults, and display zoom settings can change them. Everything runs in your browser.',
    ],
    faq: [
      ['What is my screen resolution and viewport size?', 'Open the Devices tab. Your screen right now shows the viewport in CSS pixels, the screen size, the device pixel ratio and the physical pixels.'],
      ['What viewport width should I design for on mobile?', 'Many current phones are 360 to 430 CSS pixels wide in portrait. The device list shows exact values for popular models.'],
      ['How do I convert px to rem?', 'Open Units, enter the px value and set the root font size (16 px by default). The result is shown in rem, em, pt, % and viewport units.'],
    ],
  },

  'privacy-policy-generator': {
    title: 'Privacy Policy Generator: Free GDPR and CCPA Template',
    desc: 'Draft a privacy policy, terms of service, cookie notice, disclaimer or refund policy from a short questionnaire. Export as Word, PDF, HTML or Markdown.',
    h1: 'Privacy Policy & Terms Generator',
    intro: 'OneForAll Privacy Policy & Terms Generator is a free browser tool that drafts a privacy policy, terms of service, cookie notice, disclaimer or refund policy from your answers to a short questionnaire. The text is written in plain language and can be exported as Word, PDF, HTML, Markdown or plain text.',
    steps: [
      'Pick the document: Privacy policy, Terms of service, Cookie notice, Disclaimer or Refund policy.',
      'Answer the questions about your site or app, the data you collect and the tools you use.',
      'Tick the GDPR or CCPA/CPRA sections if they apply to your visitors.',
      'Read the draft, then copy it or download it as Word, PDF, HTML, Markdown or Text.',
    ],
    about: [
      'The privacy policy adapts to what you tick: contact forms, accounts, newsletters, payments, cookie types, analytics tools such as Google Analytics, advertising networks and payment providers. It adds GDPR sections for visitors from the EU, UK or Switzerland, a CCPA/CPRA section for California, a minimum age and your retention wording. Terms of service include a liability limit and governing courts; the refund policy covers the refund window, condition and return shipping.',
      'This is a general template, not legal advice. It gives you a sensible starting point, but it cannot know every law that applies to your business. Read every line, change what does not fit, and have a lawyer review it if you handle sensitive data or operate in several countries.',
      'Your answers are saved in this browser so you can come back to them, and nothing is uploaded. The effective date is filled in with today. Each document is generated from the same answers, so after the privacy policy you can switch tabs to draft matching terms or a cookie notice.',
    ],
    faq: [
      ['Is this privacy policy generator free?', 'Yes. You can create and download every document type for free, with no sign-up.'],
      ['Does the policy make my site GDPR compliant?', 'Not by itself. It adds the sections GDPR expects, but compliance also depends on how you actually handle data. Treat the text as a draft and review it.'],
      ['Can I download the policy as a Word document?', 'Yes. Click Word to get a .docx file, or choose PDF, HTML, Markdown or Text.'],
    ],
  },
};
