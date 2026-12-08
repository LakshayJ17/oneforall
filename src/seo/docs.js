// SEO and GEO copy for the Document tools. Checked against each tool's code.
export default {
  'word-to-pdf': {
    title: 'Word to PDF Converter: DOCX to PDF Free Online',
    desc: 'Convert Word DOCX files to PDF in your browser. Pick page size, margins and font, convert many files at once. Text stays selectable. No upload.',
    h1: 'Word to PDF Converter',
    intro: 'OneForAll Word to PDF is a free online DOCX to PDF converter that runs in your browser. It turns one or many Word documents into PDF files with selectable, searchable text, using the page size, margins and font you choose. The documents are converted on your device and are not uploaded.',
    steps: [
      'Click Choose Word documents and add one or more .docx files.',
      'Set Page size, Orientation, Margins, Font and Base font size.',
      'Click Convert to PDF and download the files, or a ZIP when you convert several.',
    ],
    about: [
      'Word to PDF reads the DOCX file, keeps headings, paragraphs, bold and italic text, lists, tables, links and images, and lays the content out on A4, Letter, Legal or A5 pages in portrait or landscape. Margins go from 5 to 40 mm and the base font can be sans-serif (Helvetica) or serif (Times) from 9 to 14 pt. You can convert a whole batch of documents in one go.',
      'The PDF uses standard PDF fonts, so it is small and the text stays selectable and searchable. Complex layouts such as text boxes, columns and headers or footers are simplified. Standard fonts only cover Latin text, so for documents in other scripts use the Print / Save as PDF button, which keeps every character through your browser print dialog.',
      'The conversion runs entirely in your browser, so contracts, CVs and reports are never sent to a server. It works on Windows, Mac, Linux and Chromebooks without Microsoft Word installed. Only the newer .docx format is supported; old .doc files need to be saved as .docx first.',
    ],
    faq: [
      ['How do I convert a Word document to PDF without Word?', 'Open Word to PDF, add the .docx file and click Convert to PDF. The PDF is created in your browser, so you do not need Microsoft Word.'],
      ['Will the PDF look exactly like my Word file?', 'Not always. Text, headings, lists, tables and images are kept, but text boxes, columns and headers or footers are simplified.'],
      ['Can I convert several Word files to PDF at once?', 'Yes. Add as many .docx files as you like and download the PDFs one by one or together as a ZIP.'],
      ['Are my Word documents uploaded?', 'No. The DOCX is read and converted to PDF inside your browser, and the file stays on your device.'],
    ],
  },

  'word-to-html': {
    title: 'Word to HTML Converter: DOCX to HTML, Markdown or Text',
    desc: 'Convert Word DOCX to clean HTML, Markdown or plain text in your browser. Preview, copy, or download with images in a ZIP. Free and private.',
    h1: 'Word to HTML Converter',
    intro: 'OneForAll Word to HTML / Text is a free online tool that converts a Word DOCX document into clean HTML, Markdown or plain text in your browser. You can preview the result, copy it, or download it, with images packed in a ZIP. The document is converted on your device.',
    steps: [
      'Click Choose a Word document and pick a .docx file.',
      'Switch between the Preview, HTML, Markdown and Plain text tabs.',
      'Click Copy, or Download the file, or Download .zip (with images).',
    ],
    about: [
      'Word to HTML produces simple, semantic HTML with headings, paragraphs, lists, tables, links and images, without the extra styling that Word adds when it saves a web page. That makes it handy for pasting content into a CMS, a blog editor, an email template or a static site. The Markdown output suits GitHub, wikis and note apps, and plain text strips all formatting.',
      'Images from the document can be downloaded together with the HTML or Markdown in a ZIP. The preview shows how the converted content reads before you copy it. Because the conversion focuses on structure, page layout such as columns, text boxes and exact fonts is not carried over. Everything runs in your browser. The DOCX file is read locally and the output is created on your device, so drafts and internal documents are not uploaded to any server.',
    ],
    faq: [
      ['How do I convert a Word document to HTML?', 'Choose the .docx file in Word to HTML, open the HTML tab and click Copy or Download. Use Download .zip (with images) if the document has pictures.'],
      ['Can I convert DOCX to Markdown?', 'Yes. Open the Markdown tab after loading the file to copy or download the document as Markdown.'],
      ['Does it keep the Word formatting?', 'It keeps structure such as headings, bold, italic, lists, tables, links and images. Fonts, colors and page layout are left out to keep the HTML clean.'],
    ],
  },

  'excel-to-pdf': {
    title: 'Excel to PDF Converter: XLSX, ODS and CSV to PDF',
    desc: 'Convert Excel, ODS or CSV spreadsheets to PDF tables in your browser. Pick sheets, fit wide tables, repeat the header row. Free, no upload.',
    h1: 'Excel to PDF Converter',
    intro: 'OneForAll Excel to PDF is a free online converter that turns spreadsheets into PDF tables in your browser. It reads XLSX, XLS, XLSM, XLSB, ODS, Numbers and CSV files, lets you choose sheets, page size and table style, and handles wide tables. The file is processed on your device and not uploaded.',
    steps: [
      'Click Choose a spreadsheet and pick an Excel, ODS, Numbers or CSV file.',
      'Tick the Sheets to include and set Page size and Orientation.',
      'Choose how to handle Wide tables and pick a Style: Grid, Striped or Plain.',
      'Click Convert to PDF and download the file.',
    ],
    about: [
      'Each selected sheet becomes a table in the PDF. Wide tables can be shrunk to fit the page width or split across pages, and orientation can be automatic, portrait or landscape. With First row is a header, the header repeats at the top of every page, and the sheet name can be printed above each table. Page sizes are A4, Letter, Legal and A5.',
      'It is a quick way to share a price list, timetable, inventory or report with someone who does not have Excel, or to print a sheet cleanly. The PDF contains the cell values as shown, not charts or cell colors. Standard PDF fonts are used, so characters outside Latin scripts are replaced with a question mark. The spreadsheet is read and the PDF is built in your browser. Financial data, customer lists and other sensitive sheets stay on your device and are never sent to a server.',
    ],
    faq: [
      ['How do I convert Excel to PDF and fit it on one page width?', 'Set Wide tables to Shrink to fit width. Columns are scaled so each table fits the page width, and the rows continue on following pages.'],
      ['Can I convert only some sheets?', 'Yes. Untick the sheets you do not need under Sheets before you click Convert to PDF.'],
      ['Does it keep charts and cell colors?', 'No. The PDF shows the cell values as tables in the chosen style. Charts, images and cell formatting are not included.'],
    ],
  },

  'excel-to-csv': {
    title: 'Excel to CSV Converter: Export Sheets as CSV or JSON',
    desc: 'Convert Excel XLSX, XLS or ODS sheets to CSV or JSON in your browser. Pick the delimiter, add a UTF-8 BOM, export every sheet. Free, no upload.',
    h1: 'Excel to CSV Converter',
    intro: 'OneForAll Excel to CSV / JSON is a free online converter that exports the sheets of a spreadsheet as CSV or JSON files, in your browser. It reads XLSX, XLS, XLSM, XLSB, ODS, Numbers and CSV, lets you choose sheets, delimiter and JSON shape, and keeps the file on your device.',
    steps: [
      'Click Choose a spreadsheet and pick the workbook.',
      'Tick the Sheets to export and check the Preview.',
      'Choose an Output format: CSV with a Delimiter, or JSON with a JSON shape.',
      'Click Export and download one file per sheet, or a ZIP.',
    ],
    about: [
      'Every selected sheet is saved as its own file. For CSV you can pick comma, semicolon, tab or pipe as the delimiter, and add a UTF-8 byte order mark so Excel opens accented characters correctly when the CSV is opened again. For JSON you can export an array of objects that uses the first row as keys, or an array of rows.',
      'Developers use it to turn a spreadsheet into JSON for an app or API, and analysts use it to get CSV files for databases, Python, R or Google Sheets imports. Semicolon output suits European versions of Excel, where the comma is the decimal separator. A preview shows the first rows of each sheet before you export. The workbook is read and converted in your browser, so the data never leaves your device.',
    ],
    faq: [
      ['How do I convert all sheets of an Excel file to CSV?', 'Choose the workbook, keep all sheets ticked and click Export. You get one CSV per sheet, which you can download together as a ZIP.'],
      ['How do I convert Excel to JSON?', 'Set Output format to JSON and choose Array of objects (first row = keys) for records keyed by column name, then click Export.'],
      ['Why do accents look wrong when I open the CSV in Excel?', 'Tick Add UTF-8 BOM before exporting. The byte order mark tells Excel the file is UTF-8, so accented characters display correctly.'],
    ],
  },

  'csv-to-excel': {
    title: 'CSV to Excel Converter: CSV or JSON to XLSX Online',
    desc: 'Convert CSV, TSV or JSON files to an Excel XLSX or ODS workbook in your browser. Each file becomes a sheet, numbers are detected. Free, no upload.',
    h1: 'CSV to Excel Converter',
    intro: 'OneForAll CSV / JSON to Excel is a free online converter that builds an Excel XLSX or OpenDocument ODS workbook from CSV, TSV or JSON files in your browser. Each file becomes its own sheet, the delimiter is detected, and numbers are converted while values like 007 stay as text. Nothing is uploaded.',
    steps: [
      'Click Choose CSV or JSON files and add one or more files.',
      'Drag the files to set the sheet order.',
      'Set the CSV delimiter, number conversion and Output: Excel (.xlsx) or OpenDocument (.ods).',
      'Click Create workbook and download it.',
    ],
    about: [
      'Combining several CSV exports into one workbook saves opening and copying them one at a time. Each file becomes a sheet named after the file, shortened to the Excel limit for sheet names. The CSV delimiter can be detected automatically or set to comma, semicolon, tab or pipe.',
      'Convert numbers turns numeric text into real numbers so you can sum and sort them in Excel, while values with leading zeros such as ZIP codes, phone numbers or IDs like 007 are kept as text. JSON files are turned into tables, and nested objects become columns such as address.city. The workbook is built in your browser, so exported customer data, bank statements or logs stay on your device and are not sent to a server.',
    ],
    faq: [
      ['How do I convert a CSV file to Excel?', 'Add the .csv file, keep Output as Excel (.xlsx) and click Create workbook. The XLSX opens in Excel, Google Sheets, Numbers and LibreOffice.'],
      ['Can I combine several CSV files into one Excel file?', 'Yes. Add all of them and each file becomes its own sheet in one workbook. Drag the files to change the sheet order.'],
      ['Will leading zeros in my CSV be kept?', 'Yes. Values such as 007 or ZIP codes that start with 0 are kept as text, so the zeros are not lost.'],
    ],
  },

  'ppt-extract': {
    title: 'Extract Text and Images from PowerPoint PPTX',
    desc: 'Pull all text, speaker notes, images and media out of a PowerPoint PPTX file. Save text as TXT or Markdown and media as a ZIP. Free, no upload.',
    h1: 'PowerPoint Text and Image Extractor',
    intro: 'OneForAll PowerPoint Extractor is a free online tool that pulls all text and images out of a PPTX presentation in your browser. It saves the slide text, with optional speaker notes, as plain text or Markdown, and packs the pictures, audio and video into a ZIP. The file stays on your device.',
    steps: [
      'Click Choose a PowerPoint file and pick a .pptx, .ppsx or .potx file.',
      'Tick Extract text, Extract images and media (as .zip), or both.',
      'Choose the Text format and whether to Include speaker notes.',
      'Click Extract and download the results.',
    ],
    about: [
      'The extractor reads the slides in order and writes each slide title and its text, including tables, into a .txt or .md file. With Include speaker notes, the presenter notes are added under each slide, which is useful for turning a talk into a handout, script or blog post, or for feeding slide text into a translation tool.',
      'Extract images and media collects every picture, audio and video file stored in the presentation into one ZIP, in its original quality. That is quicker than saving pictures one by one from PowerPoint, and works when you only have the file and no Office install. Everything is read in your browser. The presentation is not uploaded, so internal decks and client material stay private. The older binary .ppt format is not supported; save it as .pptx first.',
    ],
    faq: [
      ['How do I get all the text out of a PowerPoint?', 'Choose the .pptx file, tick Extract text, pick Plain text or Markdown, and click Extract. Each slide title and its text appear in order.'],
      ['Can I extract the speaker notes?', 'Yes. Tick Include speaker notes and the notes of each slide are added under its text.'],
      ['How do I save all images from a PPTX?', 'Tick Extract images and media (as .zip) and click Extract. All pictures, audio and video in the file are saved in their original quality.'],
    ],
  },

  'images-to-ppt': {
    title: 'Images to PowerPoint: Make a PPTX Slideshow from Photos',
    desc: 'Turn JPG, PNG or WebP images into a PowerPoint PPTX, one image per slide. Choose 16:9 or 4:3, fit or fill, background and captions. Free, no upload.',
    h1: 'Images to PowerPoint Converter',
    intro: 'OneForAll Images to PowerPoint is a free online tool that turns a set of pictures into a PPTX slideshow in your browser, one image per slide. You set the order, slide size, image placement, background color and optional captions, then download a presentation that opens in PowerPoint, Keynote and Google Slides. Images are not uploaded.',
    steps: [
      'Click Choose images and add JPG, PNG, WebP, GIF, BMP, AVIF or SVG files.',
      'Drag the images to set the slide order.',
      'Pick a Slide size, Image placement, Background color and, if you like, Add file name as a caption.',
      'Click Create PowerPoint and download the .pptx file.',
    ],
    about: [
      'Images to PowerPoint makes one slide per image in Widescreen 16:9 or Standard 4:3. Fit shows the whole image with a border in the background color, and Fill crops the image to cover the slide. Phone photos are rotated using their EXIF orientation, so they appear the right way up.',
      'It is a fast way to build a photo slideshow for a party, a portfolio, a classroom lesson, a real estate listing or a set of scanned pages you want to present. The PPTX opens in Microsoft PowerPoint, Apple Keynote, Google Slides and LibreOffice Impress, where you can add titles and transitions. The presentation is created in your browser, so your photos are not sent to a server. Add as many images as you need; large batches take a little longer to write.',
    ],
    faq: [
      ['How do I make a PowerPoint from pictures?', 'Add your images, drag them into order, choose a slide size and click Create PowerPoint. Each image goes on its own slide.'],
      ['Can I put the file name under each picture?', 'Yes. Tick Add file name as a caption and each slide shows the image file name as a caption.'],
      ['Will my photos be cropped?', 'Only if you choose Fill (crop to slide). Fit (whole image) keeps the entire image and fills the rest of the slide with the background color.'],
    ],
  },

  'markdown-converter': {
    title: 'Markdown to PDF and HTML Converter Online',
    desc: 'Convert Markdown to PDF or HTML in your browser. Write or open a .md file, see a live preview, pick page size and font, then download. Free, no upload.',
    h1: 'Markdown to PDF and HTML',
    intro: 'OneForAll Markdown to HTML / PDF is a free online converter that turns Markdown into a PDF or a standalone HTML page in your browser. You write or open a .md file, check the live preview, choose page size, margins and font, and download the result. Your text stays on your device.',
    steps: [
      'Type Markdown in the editor, click Sample, or Open a .md file.',
      'Check the Preview and open PDF settings to set Page size, Margins and Font.',
      'Click Download PDF or Download HTML.',
      'For non-Latin scripts, use Print / Save as PDF instead.',
    ],
    about: [
      'The converter supports common Markdown: headings, bold and italic, lists, links, images, block quotes, code blocks and tables. Download HTML gives a single styled page you can open in any browser or attach to an email. Download PDF lays the document out on pages with selectable text, using a sans or serif font and A4, Letter, Legal or A5 paper.',
      'It suits README files, notes, documentation, meeting minutes and assignments written in Markdown. The direct PDF uses standard PDF fonts that cover Latin text; if your document has other scripts or emoji, Print / Save as PDF keeps every character through your browser print dialog. You can also save your edits back as a .md file. Conversion happens in your browser. Nothing you write is uploaded.',
    ],
    faq: [
      ['How do I convert a Markdown file to PDF?', 'Click Open a .md file, check the preview, then click Download PDF. You can change the page size, margins and font under PDF settings first.'],
      ['Does it support Markdown tables and code blocks?', 'Yes. Tables, fenced code blocks, lists, quotes, links and images are rendered in the preview and in the exported HTML and PDF.'],
      ['Why are some characters missing in the PDF?', 'The direct PDF uses standard fonts that cover Latin text only. Use Print / Save as PDF to keep characters from other scripts.'],
    ],
  },

  'text-to-pdf': {
    title: 'Text to PDF Converter: Convert TXT Files to PDF',
    desc: 'Convert plain text or .txt files to a clean, paginated PDF in your browser. Choose font, size, line spacing, margins and page numbers. Free, no upload.',
    h1: 'Text to PDF Converter',
    intro: 'OneForAll Text to PDF is a free online converter that turns plain text into a clean, paginated PDF in your browser. You paste text or open a .txt, .log, .csv, .md or similar file, choose font, size, spacing and margins, and download the PDF. Your text never leaves your device.',
    steps: [
      'Paste or type your text, or click Open a text file.',
      'Choose Font, Font size, Line spacing, Margins, Page size and Orientation.',
      'Tick Add page numbers if you want them and set the File name.',
      'Click Create PDF to download it.',
    ],
    about: [
      'Text to PDF wraps long lines, breaks the text into pages and can number them. Fonts are Helvetica (sans), Times (serif) and Courier (monospace), which keeps code, logs and fixed-width tables lined up. Page sizes include A4, Letter, Legal and A5 in portrait or landscape.',
      'It is useful for turning notes, logs, plain-text emails, lyrics or code into a document you can print, archive or attach. The PDF uses the standard PDF fonts, which cover English and Western European languages; other characters are replaced with a question mark. For other scripts, use the Markdown to HTML / PDF tool and its Print / Save as PDF option. The PDF is created in your browser, so the text you paste is not uploaded to any server.',
    ],
    faq: [
      ['How do I convert a .txt file to PDF?', 'Click Open a text file, choose the .txt file, adjust the font and margins if you like, and click Create PDF.'],
      ['Can I keep code or logs aligned in the PDF?', 'Yes. Choose Courier (monospace) so every character has the same width and columns stay lined up.'],
      ['Does it support Chinese, Arabic or Hindi text?', 'No. The standard PDF fonts used here cover English and Western European languages only. Use Markdown to HTML / PDF with Print / Save as PDF for other scripts.'],
    ],
  },

  'ppt-to-pdf': {
    title: 'PowerPoint to PDF Converter: PPTX to PDF Free',
    desc: 'Convert PowerPoint PPTX slides to PDF in your browser, with selectable text or as exact images. Preview slides, skip hidden ones. No upload needed.',
    h1: 'PowerPoint to PDF Converter',
    intro: 'OneForAll PowerPoint to PDF is a free online converter that turns PPTX slides into a PDF in your browser. It renders text, shapes, pictures, tables, themes and layouts, shows a preview of the slides, and saves either selectable text or exact images. The presentation is converted on your device without upload.',
    steps: [
      'Click Choose PowerPoint files and add one or more .pptx files.',
      'Check the slide preview.',
      'Choose Output: Selectable text or Exact image, pick a Quality, and tick Skip hidden slides if needed.',
      'Click Convert to PDF and download the result.',
    ],
    about: [
      'The converter draws each slide in the browser from the PPTX file: backgrounds, master and layout shapes, placeholders, text with bullets and numbering, pictures with cropping, tables, theme colors, gradients and SmartArt previews. Selectable text keeps the slide text as real PDF text you can search and copy. Exact image draws each slide as a picture for the closest visual match.',
      'Quality can be Normal (smaller file), High or Maximum. Hidden slides are skipped by default. Charts, animations, video and 3D or shadow effects are not supported, and fonts that are not installed on your device are replaced, so check the preview before you share the PDF. PPSX, POTX and PPTM files work too. Everything is rendered in your browser, so pitch decks and lecture slides are not uploaded. It works without PowerPoint on Windows, Mac, Linux and Chromebooks.',
    ],
    faq: [
      ['How do I convert PowerPoint to PDF without PowerPoint?', 'Add the .pptx file to PowerPoint to PDF and click Convert to PDF. The slides are rendered in your browser, so no Office install is needed.'],
      ['Can the text in the PDF be selected and searched?', 'Yes, with Output set to Selectable text. Choose Exact image if you care more about the look than about selectable text.'],
      ['Are charts and animations converted?', 'No. Charts, animations, video and 3D or shadow effects are not supported. Check the slide preview to see what will appear.'],
    ],
  },

  'markdown-to-word': {
    title: 'Markdown to Word Converter: Text and HTML to DOCX',
    desc: 'Convert Markdown, HTML or plain text to a Word DOCX file in your browser. Live preview, insert images, set page size, font and margins. Free, no upload.',
    h1: 'Markdown to Word Converter',
    intro: 'OneForAll Text / Markdown / HTML to Word is a free online converter that creates a Word DOCX document from Markdown, HTML or plain text in your browser. You type or open the source, see a live preview, set page size, font and margins, and download an editable .docx file. Nothing is uploaded.',
    steps: [
      'Choose the Source type: Markdown, HTML or Plain text.',
      'Type or paste your text, or click Open a .md, .html or .txt file.',
      'Use Insert images if needed, and set Page size, Orientation, Font, Font size and Margins.',
      'Click Download .docx.',
    ],
    about: [
      'The DOCX keeps headings as real Word heading styles, so the navigation pane and table of contents work. Bold, italic, lists, links, block quotes, code, tables and images are carried over. In Markdown or HTML mode you can insert PNG, JPEG, GIF, WebP or BMP images, which are embedded in the document.',
      'This is useful when you write in Markdown but need to hand in a Word file, when you want to turn Markdown-formatted answers from an AI chat into a proper document, or when you need to move a web page fragment into Word. The file opens in Microsoft Word, Google Docs, Pages and LibreOffice Writer. The document is built in your browser. Your text and images stay on your device and are not sent to a server.',
    ],
    faq: [
      ['How do I convert Markdown to a Word document?', 'Paste the Markdown, check the preview and click Download .docx. Headings, lists, tables and links become native Word formatting.'],
      ['Can I convert HTML to DOCX?', 'Yes. Switch the Source to HTML, paste the HTML or open a .html file, and download it as a Word document.'],
      ['Can I add images to the Word file?', 'Yes. In Markdown or HTML mode, click Insert images and pick PNG, JPEG, GIF, WebP or BMP files to embed them.'],
    ],
  },

  'odt-converter': {
    title: 'ODT to Word Converter: Convert ODT to DOCX or PDF',
    desc: 'Convert OpenDocument ODT files to Word DOCX, PDF, HTML, Markdown or text in your browser. Works with LibreOffice and Google Docs files. No upload.',
    h1: 'ODT to Word and PDF Converter',
    intro: 'OneForAll ODT Converter is a free online tool that converts OpenDocument Text (ODT) files into Word DOCX, PDF, HTML, Markdown or plain text in your browser. It opens documents from LibreOffice, OpenOffice and Google Docs, including flat .fodt files. The document is converted on your device and never uploaded.',
    steps: [
      'Click Choose an ODT document and pick a .odt or .fodt file.',
      'Check the contents shown for the document.',
      'Pick an export: Word (.docx), PDF, HTML, Text (.txt) or Markdown.',
      'Set page size, font and margins for PDF or Word if needed, then save the file.',
    ],
    about: [
      'ODT is the default format of LibreOffice Writer and a common export from Google Docs. When someone needs a Word file, or you cannot open an ODT on a work computer, this converter reads the document and writes a new one. Headings, paragraphs, bold and italic text, lists, tables, links and images are carried over.',
      'For PDF you can set page size, orientation, margins and font. The direct PDF keeps text selectable but uses standard fonts that cover Latin text only; for other scripts use Print / Save as PDF. Exact page layout, such as columns or text frames, may be simplified. Everything runs in your browser, so the document stays on your device. No LibreOffice or Word installation is needed, and it works on Chromebooks and phones too.',
    ],
    faq: [
      ['How do I convert ODT to DOCX?', 'Choose the .odt file and pick Word (.docx) as the export. The new file opens in Microsoft Word with headings, lists, tables and images.'],
      ['Can I convert ODT to PDF?', 'Yes. Pick PDF, choose page size and margins, and save. Use Print / Save as PDF if the document has non-Latin text.'],
      ['How do I open an ODT file without LibreOffice?', 'Load it in ODT Converter to see its contents, then export it as Word, PDF or HTML to open it in any program.'],
    ],
  },

  'rtf-converter': {
    title: 'RTF Converter: RTF to Word, PDF, HTML and Text',
    desc: 'Convert RTF files to Word DOCX, PDF, HTML, Markdown or text, or turn Word, ODT, Markdown and HTML into RTF. Free, in your browser, no upload.',
    h1: 'RTF Converter Online',
    intro: 'OneForAll RTF Converter is a free online tool that converts Rich Text Format files in both directions in your browser. It turns RTF into Word DOCX, PDF, HTML, Markdown or plain text, and turns Word, ODT, Markdown, HTML or text files into RTF. Files never leave your device.',
    steps: [
      'Drop an RTF file, or a Word, ODT, Markdown, HTML or text file to turn into RTF.',
      'Check the contents shown for the document.',
      'Pick the export format, such as Word (.docx), PDF or Rich Text (.rtf).',
      'Save the converted file.',
    ],
    about: [
      'RTF is an old but widely supported document format used by WordPad, TextEdit and many legal and medical systems. The converter reads RTF text, formatting, lists, tables and embedded pictures and can export them as DOCX, PDF, HTML, Markdown or TXT. Going the other way, it builds an RTF file from DOCX, ODT, Markdown, HTML or plain text.',
      'Use it to open an RTF attachment on a phone or Chromebook, to move a TextEdit document into Word, or to produce RTF for software that only imports that format. As with the other document converters, the direct PDF uses standard fonts for Latin text, and Print / Save as PDF is there for other scripts. All parsing and writing happens in your browser, so the content is never uploaded to a server.',
    ],
    faq: [
      ['How do I convert RTF to Word?', 'Drop the .rtf file and choose Word (.docx) as the export. Text formatting, lists, tables and pictures are kept.'],
      ['Can I convert a DOCX file to RTF?', 'Yes. Drop the .docx file and choose Rich Text (.rtf). ODT, Markdown, HTML and text files can be converted to RTF the same way.'],
      ['How can I open an RTF file on my phone?', 'Open it in RTF Converter to see the document, then export it as PDF or HTML to read it in any app.'],
    ],
  },

  'epub-converter': {
    title: 'EPUB to PDF Converter: EPUB to Word, Text or HTML',
    desc: 'Convert DRM-free EPUB ebooks to PDF, Word DOCX, plain text, Markdown or one HTML file in your browser. Keeps chapters and images. No upload.',
    h1: 'EPUB to PDF Converter',
    intro: 'OneForAll EPUB to PDF / Text is a free online ebook converter that turns DRM-free EPUB 2 and EPUB 3 books into PDF, Word DOCX, plain text, Markdown or a single HTML file in your browser. Chapters are read in order with their images, and the book never leaves your device.',
    steps: [
      'Drop an EPUB ebook on the page.',
      'Wait while the chapters are read and check the contents.',
      'Pick an export: PDF, Word (.docx), Text (.txt), HTML or Markdown.',
      'Set page size and font for PDF if you like, then save the file.',
    ],
    about: [
      'The converter reads the EPUB reading order, so chapters come out in sequence with headings, paragraphs, lists, tables and pictures. PDF is handy for printing or reading on devices without an ebook app, DOCX lets you edit or annotate the text, and plain text or Markdown suits text-to-speech, translation or note apps. HTML gives the whole book as one page.',
      'Books protected with DRM, such as most store-bought Kindle or Adobe titles, cannot be converted. The direct PDF uses standard PDF fonts that cover Latin text; for books in other scripts, use Print / Save as PDF. For MOBI, AZW3 or FB2 books, use the MOBI / FB2 / AZW3 Converter. Everything is processed in your browser, so the ebook file is not uploaded.',
    ],
    faq: [
      ['How do I convert an EPUB to PDF?', 'Drop the .epub file, choose PDF as the export, set the page size and font, and save. Chapters and images are kept in order.'],
      ['Can I convert EPUB to Word?', 'Yes. Choose Word (.docx) to get an editable document with the chapters, headings and images.'],
      ['Can it convert DRM-protected EPUB books?', 'No. Only DRM-free EPUB files can be converted.'],
    ],
  },

  'create-epub': {
    title: 'Create EPUB Online: Make an Ebook from Word or Text',
    desc: 'Make an EPUB ebook from Word, ODT, RTF, Markdown, HTML or text. Add title, author, cover and chapters. Free EPUB maker in your browser, no upload.',
    h1: 'Create EPUB Ebook Online',
    intro: 'OneForAll Create EPUB is a free online EPUB maker that builds an ebook in your browser from Word, ODT, RTF, Markdown, HTML or plain text. You add the title, author, language and cover, choose where chapters start, and download a valid EPUB 3 file for ebook readers. Your manuscript stays on your device.',
    steps: [
      'Paste the Book text or click Open a Word, ODT, RTF, Markdown, HTML or text file.',
      'Fill in Title, Author, Language and the optional Publisher and Description.',
      'Choose Start a new chapter at, and add a Cover image or let one be generated from the title.',
      'Click Create EPUB and download the ebook.',
    ],
    about: [
      'Create EPUB splits the text into chapters at each Heading 1, at each Heading 1 and Heading 2, or keeps it as one chapter, and builds a table of contents from them. The output is EPUB 3 with an EPUB 2 contents file, so it opens in Apple Books, Kobo, Google Play Books and most ebook apps. Images in Markdown or HTML mode are embedded in the book.',
      'Authors use it to turn a manuscript into an ebook for beta readers, teachers use it for course readers, and anyone can turn saved articles or notes into a book for an e-reader. If you have no cover image, one can be generated from the title. The EPUB is built in your browser, so unpublished writing is never uploaded to a server.',
    ],
    faq: [
      ['How do I convert a Word document to EPUB?', 'Click Open a Word, ODT, RTF, Markdown, HTML or text file and pick the .docx. Use Heading 1 for chapter titles in Word, fill in the book details and click Create EPUB.'],
      ['Can I add a cover to my EPUB?', 'Yes. Choose a PNG, JPEG, WebP or GIF cover image, or let the tool generate a simple cover from the title.'],
      ['Will the EPUB work on a Kindle?', 'The EPUB 3 file can be sent to a Kindle with Send to Kindle, which accepts EPUB. It also opens directly in Apple Books, Kobo and Google Play Books.'],
    ],
  },

  'merge-excel': {
    title: 'Merge Excel Files Online: Combine Sheets into One',
    desc: 'Combine Excel, ODS or CSV files into one workbook, or stack all rows into one sheet with matched headers. Free, works in your browser, no upload.',
    h1: 'Merge Excel Files Online',
    intro: 'OneForAll Merge Excel / CSV is a free online tool that combines several spreadsheets in your browser. It can copy every sheet into one workbook, or stack all rows into a single sheet with columns matched by header name. It reads XLSX, XLS, XLSB, ODS, CSV, TSV and Numbers files, and nothing is uploaded.',
    steps: [
      'Drop the Excel, ODS or CSV files to merge.',
      'Choose How to merge: Each sheet as its own sheet, or All rows into one sheet.',
      'Pick Sheets to include and options such as header handling and a Source column.',
      'Choose Save as and click Merge.',
    ],
    about: [
      'Each sheet as its own sheet copies every sheet as it is, with values, formulas, merged cells and column widths, into one workbook. Sheet names are made unique and shortened to fit the Excel limit. All rows into one sheet stacks the data, keeps the header row once, and can match columns by header name even when the files list them in a different order.',
      'You can include only the first sheet of each file or all sheets, skip empty sheets, and add a Source column with the file and sheet name so you can trace every row. This is useful for monthly reports, survey exports, sales data from several stores or CSV files from the same system. Output can be XLSX, ODS, or CSV when stacking rows. The files are read and merged in your browser, so business data stays on your device.',
    ],
    faq: [
      ['How do I combine multiple Excel files into one?', 'Drop all the files, choose Each sheet as its own sheet and click Merge. You get one workbook with every sheet from every file.'],
      ['How do I merge CSV files into one sheet?', 'Choose All rows into one sheet, keep the header option ticked so the header appears once, and click Merge. Save as CSV or Excel.'],
      ['What if the columns are in a different order?', 'Tick Match columns by header name. Rows are lined up by column title, so the order in each file does not matter.'],
    ],
  },

  'split-excel': {
    title: 'Split Excel File: By Sheet, Rows or Column Value',
    desc: 'Split an Excel, ODS or CSV file into separate files by sheet, every N rows, or by the values in a column, with the header repeated. Free, no upload.',
    h1: 'Split Excel File Online',
    intro: 'OneForAll Split Excel is a free online tool that splits a spreadsheet into several files in your browser. It can save one file per sheet, cut a long sheet every N rows with the header repeated, or create one file per value in a column. Parts are saved as XLSX, CSV or ODS, and nothing is uploaded.',
    steps: [
      'Drop an Excel, ODS or CSV file to split.',
      'Choose the split: One file per sheet, Every N rows, or By column value.',
      'Set Rows per file or the column, and tick First row is a header.',
      'Pick Save each part as XLSX, CSV or ODS and click Split.',
    ],
    about: [
      'One file per sheet saves every sheet of a workbook as its own file. Every N rows breaks a large sheet into chunks, which helps when an import tool, CRM or mailing service limits how many rows you can upload at once. With First row is a header, the header is repeated at the top of every part.',
      'By column value creates one file for each distinct value in a column, for example one file per region, salesperson, class or month, so each person gets only their own rows. You are warned if a column has too many different values to be practical. The parts can be downloaded individually or together as a ZIP. The spreadsheet is processed in your browser, so the data is not sent to a server.',
    ],
    faq: [
      ['How do I split an Excel file into multiple files by sheet?', 'Drop the workbook, choose One file per sheet and click Split. Each sheet becomes its own file.'],
      ['How do I split a large CSV into smaller files?', 'Choose Every N rows, set Rows per file, keep the header option ticked and save each part as CSV.'],
      ['Can I split a sheet by the values in a column?', 'Yes. Choose By column value and pick the column. You get one file per value, each with the header row.'],
    ],
  },

  'file-viewer': {
    title: 'Universal File Viewer: Open Any File in Your Browser',
    desc: 'Open PDF, Word, Excel, PowerPoint, images, HEIC, audio, video, code, ZIP, fonts and SQLite files in your browser. No install, nothing uploaded.',
    h1: 'Universal File Viewer Online',
    intro: 'OneForAll Universal File Viewer is a free online file opener that previews almost any file in your browser. It shows PDF, Word, Excel, PowerPoint, OpenDocument, RTF, EPUB, images including HEIC, PSD and TIFF, audio, video, code, JSON, Markdown, archives, fonts and SQLite databases. Unknown files open as hex. Nothing is uploaded.',
    steps: [
      'Click Open any file, or drop a file on the page.',
      'Read or play the preview, and load more pages of long PDFs or slide decks.',
      'Click Download to save it, or Open another to view a different file.',
    ],
    about: [
      'The viewer picks a preview by file type. PDFs and PowerPoint slides are rendered page by page, Word and OpenDocument text are shown as formatted documents, spreadsheets as tables, and EPUB books as readable text. Images include HEIC photos from iPhones, Photoshop PSD and TIFF. Audio and video play in the browser when it supports the codec. ZIP, RAR and 7Z archives list their contents, fonts show sample text, and SQLite databases show their tables.',
      'Code and text files are shown with line wrapping options, JSON is pretty-printed, Markdown and HTML can be viewed rendered (with scripts turned off) or as source. Files with no built-in preview are shown as raw bytes in a hex view. Text files over 5 MB show the first 5 MB. It helps when someone sends a file you have no app for, on a work laptop, Chromebook or phone. Files are opened only inside your browser and are never uploaded.',
    ],
    faq: [
      ['How do I open a file when I do not have the right program?', 'Drop it into Universal File Viewer. It previews documents, spreadsheets, slides, images, media, archives and more right in the browser.'],
      ['Can I view HEIC photos on Windows?', 'Yes. HEIC images from iPhones are decoded and shown in the viewer, without installing any codec.'],
      ['Is it safe to open unknown files here?', 'The file is only read inside your browser tab. HTML is rendered with scripts turned off, and the file is never uploaded.'],
    ],
  },

  'subtitle-converter': {
    title: 'Subtitle Converter: SRT to VTT, ASS and More Online',
    desc: 'Convert subtitles between SRT, VTT, ASS, SSA, SBV, SUB, LRC and TTML. Shift timing, fix drift, change frame rate, remove tags. Free, no upload.',
    h1: 'Subtitle Converter Online',
    intro: 'OneForAll Subtitle Converter is a free online tool that converts subtitle files between SRT, WebVTT, ASS, SSA, YouTube SBV, MicroDVD SUB, LRC lyrics and TTML / DFXP in your browser. It can also shift timing, fix drift with two-point sync, change frame rate and clean up text. Several files can be converted at once.',
    steps: [
      'Drop one or more subtitle files on the page.',
      'Pick a format in Convert to, such as SubRip (.srt) or WebVTT (.vtt).',
      'Optionally set Shift timing, Two-point sync, the frame rate, and clean-up options.',
      'Click Convert subtitles and download the files.',
    ],
    about: [
      'The converter reads SRT, VTT, ASS/SSA, SBV, MicroDVD .sub, LRC and TTML/DFXP and writes any of them, plus plain text and CSV. A common use is SRT to VTT for HTML5 video players and YouTube, or ASS to SRT for TVs and media players that only read SubRip.',
      'Shift timing moves all lines earlier or later by a set amount. Two-point sync fixes subtitles that drift out of sync, by setting when the first and last lines should appear. You can convert between frame rates, fix overlapping subtitles, remove formatting tags, and remove hearing-impaired text such as [music] or NAME:. A UTF-8 BOM can be added for old players. The subtitle files are converted in your browser and are not uploaded. A preview of the first lines is shown so you can check the result.',
    ],
    faq: [
      ['How do I convert SRT to VTT?', 'Drop the .srt file, set Convert to WebVTT (.vtt) and click Convert subtitles. The timing and text are kept.'],
      ['How do I fix subtitles that are out of sync?', 'If they are off by a fixed amount, use Shift timing. If they drift further out over time, use Two-point sync and set when the first and last lines should start.'],
      ['Can I remove [music] and speaker names from subtitles?', 'Yes. Tick Remove hearing-impaired text to strip bracketed notes and speaker labels.'],
    ],
  },

  'font-converter': {
    title: 'Font Converter: TTF to WOFF2, OTF to WOFF and Back',
    desc: 'Convert fonts between TTF, OTF, WOFF and WOFF2, with @font-face CSS. Preview glyphs and test text. Free font converter in your browser, no upload.',
    h1: 'Font Converter Online',
    intro: 'OneForAll Font Converter & Viewer is a free online tool that converts font files between TTF, OTF, WOFF and WOFF2 in your browser. It can write the matching @font-face CSS, and lets you preview glyphs and test text before converting. It also reads TTC collections. The fonts are converted on your device.',
    steps: [
      'Drop one or more font files: TTF, OTF, WOFF, WOFF2 or TTC.',
      'Check the preview, glyphs and font details.',
      'Tick the formats under Convert to and Include @font-face CSS if you want it.',
      'Click Convert fonts and download the files.',
    ],
    about: [
      'WOFF2 is the smallest web font format and is supported by all current browsers, so converting TTF or OTF to WOFF2 is the usual step before using a font on a website. WOFF is the older web format. Going back from WOFF or WOFF2 to TTF or OTF gives you a desktop font you can install. The optional CSS file contains a ready @font-face rule.',
      'Outlines are kept exactly as they are: TrueType fonts stay TrueType (.ttf) and PostScript/CFF fonts stay OpenType (.otf); CFF outlines are not converted into TrueType curves. For a TTC collection, the first font is used. Check that the font license allows conversion and web use. Conversion runs in your browser with no upload, so licensed or unreleased fonts stay private.',
    ],
    faq: [
      ['How do I convert TTF to WOFF2?', 'Drop the .ttf file, tick WOFF2 under Convert to, and click Convert fonts. Tick Include @font-face CSS to also get the CSS rule.'],
      ['Can I convert WOFF2 back to TTF?', 'Yes. Drop the WOFF2 file and choose TTF/OTF. TrueType fonts come out as .ttf and CFF-based fonts as .otf.'],
      ['Can it convert OTF to TTF?', 'No. Outlines are kept as they are, so a CFF-based OTF stays OTF. It can still be converted to WOFF or WOFF2.'],
    ],
  },

  'sqlite-viewer': {
    title: 'SQLite Viewer Online: Open .db Files and Run SQL',
    desc: 'Open SQLite .db and .sqlite files in your browser. Browse and filter tables, view the schema, run SQL, export CSV, JSON or Excel. No upload.',
    h1: 'SQLite Viewer Online',
    intro: 'OneForAll SQLite Viewer is a free online SQLite database browser that runs in your browser. It opens .db, .sqlite, .sqlite3, GeoPackage and MBTiles files, lets you browse, sort and filter tables, view the schema and run any SQL. Results export to CSV, JSON or Excel. The database stays on your device.',
    steps: [
      'Drop a SQLite database, or click Start with an empty database.',
      'Pick a table to Browse, then sort columns or type in Filter rows.',
      'Open the SQL tab, write a query and click Run SQL (or press Ctrl+Enter).',
      'Export results as CSV, JSON or Excel, or click Download database to save changes.',
    ],
    about: [
      'The viewer runs the real SQLite engine compiled to WebAssembly (sql.js), so queries behave like they do in SQLite itself. Browse shows table rows page by page with sorting and a filter that searches every column. Schema lists columns with types, primary keys, not null and default values. You can run several statements separated by semicolons.',
      'Developers use it to inspect app databases from Android, iOS or desktop apps, browser exports, or data files shipped with software. You can also create tables and insert or update rows. Changes are kept in memory until you click Download database, and your original file is not modified. Everything happens in your browser tab. The database is never uploaded, which matters when it holds user data or messages.',
    ],
    faq: [
      ['How do I open a .db file?', 'Drop it into SQLite Viewer. If it is a SQLite database, its tables and views are listed and you can browse the rows.'],
      ['Can I run SQL queries on a SQLite file online?', 'Yes. Open the SQL tab, type your query and click Run SQL. Results can be exported as CSV, JSON or Excel.'],
      ['Can I edit the database?', 'Yes. Run INSERT, UPDATE or CREATE statements, then click Download database to save a copy with your changes.'],
    ],
  },

  'spreadsheet-editor': {
    title: 'Online Spreadsheet Editor: Edit Excel Files with Formulas',
    desc: 'Open, edit and save Excel XLSX, XLS, ODS and CSV files in your browser. Formulas recalculate as you type, multiple sheets, undo. No account needed.',
    h1: 'Online Spreadsheet Editor',
    intro: 'OneForAll Spreadsheet Editor is a free online spreadsheet app that opens, edits and saves Excel, OpenDocument and CSV files in your browser. Formulas such as SUM and VLOOKUP recalculate as you type, you can work with several sheets, and you save back to XLSX, ODS or CSV. No account is needed and files stay on your device.',
    steps: [
      'Click Open a spreadsheet, or Start with a blank sheet.',
      'Click a cell and type a value or a formula starting with =.',
      'Insert or delete rows and columns, add sheets, and use Find or Freeze top row as needed.',
      'Click XLSX, ODS or CSV to save the file.',
    ],
    about: [
      'The editor has a grid with a formula bar, keyboard navigation, copy and paste, undo and redo, and a status bar showing the count, sum and average of the selection. Formulas support common Excel functions and references to other sheets, such as =Sheet2!B3, and only cells that depend on a change are recalculated. Circular references show #CIRC!.',
      'You can add, rename and delete sheets, insert rows above and columns left, freeze the top row and search the sheet. Saving to XLSX or ODS keeps your formulas; CSV saves the values of the current sheet. Use it to fix a few cells in a spreadsheet on a computer without Excel, on a Chromebook, or when you cannot install software. Files are opened and saved in your browser, and nothing is uploaded.',
    ],
    faq: [
      ['Can I edit an Excel file online without Excel?', 'Yes. Open the .xlsx or .xls file in Spreadsheet Editor, make your changes and click XLSX to save an Excel workbook.'],
      ['Do Excel formulas work?', 'Yes. Formulas such as SUM, AVERAGE, IF and VLOOKUP, and references to other sheets, recalculate as you type and are kept when you save as XLSX or ODS.'],
      ['Is my spreadsheet uploaded?', 'No. The file is opened and edited inside your browser and saved straight back to your device.'],
    ],
  },

  'markdown-editor': {
    title: 'Online Markdown Editor with Live Preview and Export',
    desc: 'Write Markdown with a live preview, formatting toolbar and shortcuts. Export to PDF, Word, HTML or .md. Free, saved in your browser, no sign-up.',
    h1: 'Online Markdown Editor',
    intro: 'OneForAll Markdown Editor is a free online Markdown editor with live preview that runs in your browser. It has a formatting toolbar and shortcuts, keeps several documents saved in your browser, and exports to Markdown, PDF, Word or a standalone HTML page. There is no sign-up, and your writing is not uploaded.',
    steps: [
      'Start writing in the editor, or click Open .md files.',
      'Use the toolbar or shortcuts such as Ctrl+B, Ctrl+I and Ctrl+K to format text.',
      'Switch between Write, Split and Preview views to check the result.',
      'Export with Download Markdown, Download PDF, Download Word document or the HTML download.',
    ],
    about: [
      'The toolbar adds headings, bold, italic, strikethrough, inline code, code blocks, links, images, quotes, bulleted, numbered and task lists, tables and horizontal rules. The preview updates as you type. Documents are listed in a side panel where you can create, rename and delete them, and each one is saved automatically in this browser.',
      'Exports cover the usual needs: a .md file for GitHub or a notes app, a PDF to share, a Word document for people who edit in Word, and a standalone HTML page. It works well for README files, documentation, blog drafts, study notes and meeting notes. Documents are stored only in this browser, so clearing site data removes them; export to keep a copy. Nothing is sent to a server.',
    ],
    faq: [
      ['Does the Markdown editor save my work?', 'Yes. Documents are saved automatically in your browser storage. They stay until you clear site data, so export important ones as .md files.'],
      ['Can I export Markdown to PDF or Word?', 'Yes. Use Download PDF or Download Word document. You can also save a standalone HTML page or the raw .md file.'],
      ['Does it support tables and task lists?', 'Yes. The toolbar inserts tables and task lists, and both show in the live preview and the exports.'],
    ],
  },

  'latex-editor': {
    title: 'Online LaTeX Editor with Live Preview: Export PDF',
    desc: 'Write LaTeX in your browser with a live preview, error lines and templates. Save .tex, export HTML, or print to PDF. Free, no account, no install.',
    h1: 'Online LaTeX Editor',
    intro: 'OneForAll LaTeX Editor is a free online LaTeX editor with a live preview that runs in your browser. It renders documents with latex.js, a JavaScript reimplementation of LaTeX, shows errors with line numbers, and exports a .tex file, a standalone HTML page, or a PDF through the print dialog. No account or TeX install is needed.',
    steps: [
      'Start typing, click Open .tex, or pick a document from New from template.',
      'Watch the Preview update and fix any errors shown with their line numbers.',
      'Choose the page size for preview, HTML and PDF.',
      'Click Save .tex, HTML, or PDF, which opens the print dialog where you choose Save as PDF.',
    ],
    about: [
      'The preview supports the article, report and book classes, sections, lists, footnotes, tables, text styles such as bold, italic, small caps and colors, links, and math with $...$, \\[...\\], equation, align, gather and multline, including numbered equations and \\eqref. Templates include an article with math and a table, a letter and a simple resume.',
      'Some features are not supported: BibTeX and biblatex, images from files, \\input and \\include, TikZ and PGFPlots drawings, and arbitrary packages. Unsupported \\usepackage lines are skipped and listed instead of stopping the preview. The output is close to, but not identical with, pdfLaTeX, so it suits homework, notes and short papers more than a thesis with a bibliography. Your document is kept in this browser and rendered locally. The HTML export embeds the fonts so it opens offline.',
    ],
    faq: [
      ['Can I write LaTeX online without installing TeX?', 'Yes. LaTeX Editor renders the preview in your browser with latex.js, so there is nothing to install and no account to create.'],
      ['How do I get a PDF from the LaTeX editor?', 'Click PDF, choose Save as PDF as the destination in the print dialog, and turn off headers and footers. The text in the PDF stays selectable.'],
      ['Does it support BibTeX or TikZ?', 'No. Bibliographies, TikZ and PGFPlots are not supported; TikZ pictures show as placeholders.'],
      ['Is my document saved?', 'Yes, in this browser only. Use Save .tex to keep a copy you can open later or compile elsewhere.'],
    ],
  },

  'latex-equation-editor': {
    title: 'LaTeX Equation Editor: Export Math as PNG, SVG or MathML',
    desc: 'Type LaTeX math or pick symbols and see the equation rendered live. Download PNG or SVG, or copy MathML to paste into Word. Free, in your browser.',
    h1: 'LaTeX Equation Editor',
    intro: 'OneForAll LaTeX Equation Editor is a free online math equation editor that runs in your browser. You type LaTeX or click symbols from a palette, see the equation rendered live with KaTeX, and save it as a PNG or SVG image or as MathML that pastes into Microsoft Word as an editable equation.',
    steps: [
      'Type LaTeX in the input, or click symbols and Examples to insert them.',
      'Choose Display or Inline mode, Font size and Colour.',
      'Set PNG scale and Transparent background if you need an image.',
      'Click PNG, SVG or MathML to download, or copy the LaTeX or MathML.',
    ],
    about: [
      'The editor renders fractions, roots, sums, integrals, matrices, Greek letters, arrows and other notation as you type, and shows clear errors for invalid LaTeX. When a command needs a package in a full LaTeX document, such as amsmath, the editor tells you which one to add to the preamble.',
      'PNG and SVG exports include the math fonts, so the equation looks the same everywhere: in slides, Google Docs, a blog or a chat message. MathML pastes into Microsoft Word as a native, editable equation. PNG can be scaled for sharp output and saved with a transparent background. Everything is rendered in your browser and nothing is uploaded.',
    ],
    faq: [
      ['How do I put a LaTeX equation into Word?', 'Type the equation, copy it as MathML and paste it into Word with Ctrl+V. Word turns it into an editable equation.'],
      ['Can I save an equation as an image?', 'Yes. Download it as PNG, with a chosen scale and optional transparent background, or as SVG for sharp vector output.'],
      ['Do I need to know LaTeX?', 'No. You can build equations by clicking symbols in the palette and editing the examples.'],
    ],
  },

  'latex-table-generator': {
    title: 'LaTeX Table Generator: Excel or CSV to LaTeX Table',
    desc: 'Make LaTeX tables from a grid, pasted cells, CSV or Excel. Booktabs rules, merged cells, captions and live preview. Copy or download the .tex code.',
    h1: 'LaTeX Table Generator',
    intro: 'OneForAll LaTeX Table Generator is a free online tool that turns a grid, pasted spreadsheet cells, a CSV file or an Excel sheet into LaTeX table code in your browser. It supports booktabs rules, merged cells, alignment, captions and labels, and shows a live preview. You copy the code or download a .tex file.',
    steps: [
      'Type in the grid, paste cells from a spreadsheet, or click Import CSV / Excel.',
      'Set alignment, lines (Booktabs rules, All borders, Horizontal lines or No lines) and Bold header.',
      'Add a Caption and Label, and merge cells with Shift+click if needed.',
      'Click Copy, or Download .tex, and paste the code into your document.',
    ],
    about: [
      'The generator writes a tabular environment inside a table float, with optional caption, label, position and font size. Special characters like %, & and _ are escaped for you. Cells in the same row can be merged into a \\multicolumn, and the code lists the packages it needs, such as booktabs, so you can add them to your preamble.',
      'It saves time when you need to move results from Excel, Google Sheets or a CSV export into a paper, thesis or report written in LaTeX or Overleaf. The preview is rendered in your browser with latex.js, so spacing is close to, but not exactly, pdfLaTeX. Imported files and table data are processed in your browser and are not uploaded.',
    ],
    faq: [
      ['How do I convert an Excel table to LaTeX?', 'Copy the cells in Excel and paste them into the grid, or click Import CSV / Excel and pick the sheet. The LaTeX code updates as you edit.'],
      ['Can I make a booktabs table?', 'Yes. Choose Booktabs rules for the lines; the code uses toprule, midrule and bottomrule and notes that the booktabs package is required.'],
      ['Can I merge cells?', 'Yes. Click a cell, Shift+click another in the same row, and click Merge to create a multicolumn cell.'],
    ],
  },

  'email-viewer': {
    title: 'EML and MSG Viewer: Open Email Files and Save as PDF',
    desc: 'Open .eml and Outlook .msg email files in your browser, save attachments, and convert emails to PDF, HTML or text. Remote images blocked. No upload.',
    h1: 'EML and MSG File Viewer',
    intro: 'OneForAll Email Viewer is a free online tool that opens .eml and Outlook .msg email files in your browser. It shows the message with its headers, lets you save attachments, and converts one email or a batch to PDF, HTML or text. Remote images are blocked, and the emails are never uploaded.',
    steps: [
      'Drop .eml or .msg emails on the page.',
      'Read the message and open Attachments to save the files you need.',
      'Under Save this message as, click PDF, HTML or Text.',
      'For several emails, use Convert all to export them in one go.',
    ],
    about: [
      'Email Viewer reads messages saved from Outlook, Thunderbird, Apple Mail or Gmail, as well as MHT and MHTML files. It shows sender, recipients, date and subject, the HTML or text body, and inline images. Attachments can be downloaded one by one, and attached emails inside a message can be opened and read too.',
      'For safety the message is shown with remote images blocked, so opening it does not tell the sender that you read it. The PDF export uses a clean reading layout with the header block, message text and inline images, which is handy for saving receipts, records or evidence. You can open a .msg file on a Mac or phone where Outlook is not installed. Emails often contain personal data, so all parsing and conversion runs in your browser and nothing is sent to a server.',
    ],
    faq: [
      ['How do I open a .msg file without Outlook?', 'Drop the .msg file into Email Viewer. The message, headers and attachments are shown in your browser.'],
      ['How do I save an email as PDF?', 'Open the .eml or .msg file and click PDF under Save this message as. Use Convert all to turn many emails into PDFs.'],
      ['Can I extract attachments from an EML file?', 'Yes. The Attachments list shows every file in the email, and each one can be downloaded.'],
      ['Is it safe to open emails here?', 'Yes. Remote images are never downloaded, and the email is processed only in your browser.'],
    ],
  },

  'mbox-viewer': {
    title: 'MBOX Viewer: Open Google Takeout and Mailbox Exports',
    desc: 'Open MBOX mailbox files from Google Takeout, Thunderbird or Apple Mail. Search and read emails, export to EML, PDF, CSV or attachments. No upload.',
    h1: 'MBOX File Viewer',
    intro: 'OneForAll MBOX Viewer & Extractor is a free online tool that opens MBOX mailbox exports in your browser. It reads Google Takeout, Thunderbird and Apple Mail files of several GB, lets you search and read the messages, and exports them as EML, PDF, HTML or text files, a CSV list, or attachments. Nothing is uploaded.',
    steps: [
      'Drop an MBOX mailbox file on the page.',
      'Search by subject, sender or recipient, and filter by date, labels or attachments.',
      'Click a message to read it, or save it on its own.',
      'Click Export and choose EML, PDF, HTML or Text files (ZIP), a CSV list, or Attachments only.',
    ],
    about: [
      'The viewer reads the mailbox in slices, so large exports work without loading the whole file at once. It builds a message list with date, sender, subject and size, which you can sort by newest, oldest or largest. Gmail labels from Google Takeout can be used as a filter, and you can also search the message text.',
      'Exports apply to the messages currently listed: EML files that open in any email program, PDF, HTML or text files in a ZIP, a CSV list of date, sender and subject, or only the attachments. PDF, HTML and text exports are limited to 500 messages at a time; EML has no such limit. It is useful for leaving Gmail, searching an old archive or pulling out attachments. A mailbox holds years of private mail, so everything is read and exported inside your browser and nothing is sent to a server.',
    ],
    faq: [
      ['How do I open an MBOX file from Google Takeout?', 'Drop the .mbox file into MBOX Viewer. Messages are listed with their Gmail labels, and you can search and read them.'],
      ['Can I export all attachments from an MBOX file?', 'Yes. Click Export and choose Attachments only (ZIP) to save every attachment from the listed messages.'],
      ['Can it open very large mailbox files?', 'Yes. The file is read in slices, so mailboxes of several GB can be indexed in the browser.'],
      ['Can I convert MBOX to PDF?', 'Yes. Narrow the list to 500 messages or fewer and choose PDF files (ZIP) to get one PDF per email.'],
    ],
  },

  'vcard-converter': {
    title: 'VCF to CSV Converter: vCard to Excel and Back',
    desc: 'Convert contacts between VCF, CSV and Excel. Make Google or Outlook import files, merge duplicates, split or join vCards. Free, contacts stay private.',
    h1: 'vCard VCF to CSV Converter',
    intro: 'OneForAll vCard / Contacts Converter is a free online tool that converts contact files between VCF (vCard), CSV and Excel in your browser. It can make import files for Google Contacts or Outlook, merge duplicate contacts, split a multi-contact VCF into single cards, and preview every contact. Your contacts are never uploaded.',
    steps: [
      'Drop contact files: .vcf, .csv or Excel.',
      'Pick Convert to: vCard, CSV or Excel.',
      'Choose the Column layout or vCard version, and tick Merge duplicate contacts or Split if needed.',
      'Click Convert contacts and download the file.',
    ],
    about: [
      'The converter reads vCard 2.1, 3.0 and 4.0, including phone exports from iPhone and Android, and CSV or Excel files whose first row has column names such as Name, Email or Phone. For CSV and Excel output, the column layout can be simple (one column per field), Google Contacts import or Outlook import. For VCF output you can choose vCard 3.0, 4.0 or 2.1 for old phones.',
      'Use it to move contacts from a phone to a spreadsheet, to clean up a list in Excel and turn it back into a VCF for import, or to combine several VCF files into one. Merge duplicate contacts joins entries for the same person, and Split into one .vcf file per contact creates single cards. A preview shows the contacts before you convert. Contact lists are personal data, so all reading and writing happens in your browser and nothing is sent anywhere.',
    ],
    faq: [
      ['How do I convert a VCF file to Excel?', 'Drop the .vcf file, set Convert to Excel and click Convert contacts. Each contact becomes a row with one column per field.'],
      ['How do I import an Excel contact list into Google Contacts?', 'Convert the Excel file to CSV with the Google Contacts import layout, then import that CSV in Google Contacts.'],
      ['Can I merge several VCF files into one?', 'Yes. Drop all the files and convert to vCard. Tick Merge duplicate contacts to combine repeated entries.'],
    ],
  },

  'ics-calendar': {
    title: 'ICS File Maker and Viewer: Create Calendar Invites',
    desc: 'Create .ics calendar invites with repeats, reminders and guests, view ICS files as a list or month grid, and convert events to CSV or Excel. Free.',
    h1: 'ICS Calendar File Maker and Viewer',
    intro: 'OneForAll Calendar File (ICS) Maker & Viewer is a free online tool for .ics calendar files that runs in your browser. You can create events with time zones, repeats, reminders and guests and download them as an invite, open existing .ics files as a list or month view, and convert events to and from CSV or Excel.',
    steps: [
      'Fill in Title, start and end, Location and Description, or open .ics, CSV or Excel files.',
      'Set Repeats, Reminders before the event, Time zone and Guests if needed, then click Add event.',
      'Check the events in the List or Month view.',
      'Click Download .ics, Export CSV or Export Excel.',
    ],
    about: [
      'Events can be all-day or timed, in a chosen time zone or floating (same clock time everywhere). Repeats can be daily, weekly on chosen days, monthly, yearly, or a custom RRULE, ending never, after a number of times or on a date. Reminders range from at start to one week before, and you can add an organizer, guests and a link.',
      'The .ics file imports into Google Calendar, Apple Calendar, Outlook and most calendar apps, which makes it handy for sending a meeting, class schedule or event to people on different systems. Opening an existing .ics file shows its events so you can check them, edit them or export them to a spreadsheet. A CSV or Excel list of events can also be turned into one .ics file. All events are created and read in your browser and are not uploaded.',
    ],
    faq: [
      ['How do I create an .ics calendar invite?', 'Fill in the event details, click Add event, then Download .ics. Send the file or attach it to an email; recipients open it to add the event.'],
      ['Can I convert an Excel schedule to an ICS file?', 'Yes. Open the CSV or Excel file with your events, check them in the list, and click Download .ics.'],
      ['How do I see what is inside an .ics file?', 'Open the .ics file and its events appear in a list and a month grid, with times, repeats and descriptions.'],
    ],
  },

  'gps-converter': {
    title: 'GPX to KML Converter: GPX, KMZ, GeoJSON and CSV',
    desc: 'Convert GPS tracks between GPX, KML, KMZ, GeoJSON and CSV, and read TCX. See a route preview, elevation profile and stats. Free, no upload.',
    h1: 'GPX to KML Converter',
    intro: 'OneForAll GPX / KML / GeoJSON Converter is a free online tool that converts GPS tracks and routes in your browser. It reads GPX, KML, KMZ, GeoJSON, TCX and CSV from Strava, Garmin, Google Earth and phones, and writes GPX, KML, KMZ, GeoJSON or CSV. It also shows a route preview, elevation profile and statistics without uploading anything.',
    steps: [
      'Drop GPS files: GPX, KML, KMZ, GeoJSON, TCX or CSV.',
      'Check the Route preview, Elevation profile and stats.',
      'Pick Convert to and options such as merging, simplifying or removing timestamps.',
      'Click Convert and download the file.',
    ],
    about: [
      'The stats show distance, total and moving time, average moving speed and pace, max speed, ascent, descent, elevation range, points, and average heart rate when recorded, in kilometers or miles. The route preview is drawn on your device without map tiles: a green dot marks the start and a red dot the finish.',
      'Options let you merge several files into one track (keeping segments or joining them), save each track as its own file, reverse the route direction, simplify by removing points, and split at pauses. For privacy you can remove timestamps, and you can strip heart rate, cadence, power or elevation before sharing a route. Typical uses are GPX to KML for Google Earth, KML to GPX for a Garmin, or GPX to CSV for a spreadsheet.',
      'Your tracks reveal where you live, train and travel, so they are processed only in your browser and never uploaded. Speeds and distances can be shown in miles and feet instead of kilometers and meters, and files with several tracks can be kept separate or combined. KMZ output is a zipped KML that Google Earth opens directly.',
    ],
    faq: [
      ['How do I convert GPX to KML for Google Earth?', 'Drop the .gpx file, set Convert to KML (Google Earth) or KMZ, and click Convert.'],
      ['Can I combine several GPX files into one?', 'Yes. Add all the files and choose to merge them into one track, either keeping separate segments or joining them into one continuous track.'],
      ['Can I remove the timestamps from a GPX file?', 'Yes. Tick Remove timestamps (privacy) before converting, so the route no longer shows when you were there.'],
    ],
  },

  'notebook-viewer': {
    title: 'Jupyter Notebook Viewer: Open IPYNB and Convert to PDF',
    desc: 'Open .ipynb Jupyter notebooks in your browser and convert them to HTML, PDF, Markdown or a Python script, or strip outputs. No Jupyter needed.',
    h1: 'Jupyter Notebook Viewer',
    intro: 'OneForAll Jupyter Notebook Viewer is a free online IPYNB viewer that runs in your browser. It renders notebooks from Jupyter, JupyterLab, Google Colab, Kaggle or VS Code with math, highlighted code and saved outputs, and converts them to HTML, PDF, Markdown or a script. It can also save a copy without outputs. Nothing is run or uploaded.',
    steps: [
      'Drop one or more Jupyter notebooks (.ipynb).',
      'Read the rendered notebook with its code, outputs and math.',
      'Choose a format under Convert to, and whether to Include code and Include outputs.',
      'Click Convert, or Convert all for several notebooks.',
    ],
    about: [
      'The viewer supports nbformat 3 and 4. Markdown cells are rendered with math, code cells are syntax highlighted, and saved outputs such as text, tables and images are shown as they were saved. Code is never executed, so you can safely look at notebooks from others without a Python setup.',
      'Exports include an HTML page, a PDF, Markdown, and a script (.py, .r and so on) where cells are separated with # %% markers that VS Code, Spyder, PyCharm and Jupytext understand. Notebook without outputs removes outputs and execution counts but keeps code, markdown and metadata, which keeps Git diffs clean before you commit or share. Notebooks often contain private data in their outputs, so all rendering and conversion happens in your browser.',
    ],
    faq: [
      ['How do I open an .ipynb file without Jupyter?', 'Drop it into Jupyter Notebook Viewer. The code, markdown and saved outputs are displayed in your browser.'],
      ['How do I convert a Jupyter notebook to PDF?', 'Open the notebook, choose PDF under Convert to, decide whether to include code and outputs, and click Convert.'],
      ['How do I clear outputs from a notebook?', 'Choose Notebook without outputs (.ipynb). Outputs and execution counts are removed and the rest is kept.'],
    ],
  },

  'comic-converter': {
    title: 'CBR to PDF and CBZ Converter: Comic Book Reader',
    desc: 'Read and convert comics between CBZ, CBR, CB7, CBT, PDF and image ZIPs. Manga right-to-left mode, two-page view, ComicInfo editing. Free, no upload.',
    h1: 'Comic Book Converter (CBR, CBZ)',
    intro: 'OneForAll Comic Book Converter is a free online comic reader and converter that runs in your browser. It opens CBZ, CBR, CB7, CBT and PDF comics, lets you read them with single or two-page view and manga mode, and converts them to CBZ, CB7, CBT, PDF or a ZIP of images. Several comics can be converted at once.',
    steps: [
      'Drop comics (CBZ, CBR, CB7, CBT or PDF).',
      'Read the pages here, or open Convert this comic.',
      'Pick Convert to and options such as quality, page height and comic details.',
      'Click Convert and download the new file.',
    ],
    about: [
      'The reader supports single page and two pages, fit width, fit height or original size, right-to-left reading for manga, full screen, arrow keys, clicks and swipes. Comic archives are opened with libarchive running as WebAssembly in your browser, so CBR (RAR) and CB7 (7-Zip) files work without extra software.',
      'For conversion you can keep the original images with no quality loss, or recompress them as JPEG or WebP for a smaller file, and shrink very tall pages. PDF pages can use each image size, A4 or US Letter. ComicInfo.xml details such as series, number, title, writer and year can be edited and are saved into CBZ, CB7 and CBT files and the PDF metadata. Converting CBR to CBZ makes a comic readable in more apps. Comics are read and converted on your device, and nothing is uploaded.',
    ],
    faq: [
      ['How do I convert CBR to PDF?', 'Drop the .cbr file, open Convert this comic, choose PDF and click Convert. Each page becomes a PDF page.'],
      ['How do I open a CBR file on Windows or Mac?', 'Drop it into Comic Book Converter and read it in the browser, with page turning by click, swipe or arrow keys.'],
      ['Does converting reduce image quality?', 'Not if you choose Keep the original images. Recompressing as JPEG or WebP makes smaller files with some quality loss.'],
    ],
  },

  'font-viewer': {
    title: 'Font Viewer: Preview Fonts, Glyphs and Make a Subset',
    desc: 'Preview a font file, browse every glyph, check Unicode coverage, metadata and embedding rights, and subset it to WOFF2, WOFF or TTF. Nothing installed.',
    h1: 'Font Viewer and Inspector',
    intro: 'OneForAll Font Viewer & Inspector is a free online tool that previews a font file in your browser without installing it. It shows a type tester and waterfall, every glyph, Unicode coverage, variable axes, OpenType features and metadata including embedding permissions. It can also make a smaller subset font as TTF/OTF, WOFF2 or WOFF.',
    steps: [
      'Drop a font file: TTF, OTF, WOFF, WOFF2 or a TTC collection.',
      'Type in the Preview text and adjust size, variable axes and features.',
      'Open Glyphs, Coverage and Details to inspect the font.',
      'Open Subset, choose the Characters to keep and a format, and click Make subset.',
    ],
    about: [
      'The preview shows your own text and a waterfall of sizes, and lets you move variable font axes such as weight and width or pick named instances. You can switch OpenType features like ligatures and small caps. The glyph grid shows every character with its Unicode value and name, and you can search for a character, a U+ code or a glyph name.',
      'Details list the entries from the font name table and the embedding permission from its license flags. Subsetting uses HarfBuzz to keep only the characters you need, for example Latin only, which can make a web font much smaller while keeping hinting, kerning and features of the kept characters. If those flags restrict embedding, you must confirm you have the rights before subsetting. The font is loaded only into this page, not installed on your system, and never uploaded.',
    ],
    faq: [
      ['How do I preview a font without installing it?', 'Drop the font file into Font Viewer. You can type your own text and see it at different sizes right away.'],
      ['How do I make a font file smaller for my website?', 'Open Subset, keep only the characters you need, choose WOFF2 and click Make subset.'],
      ['Can I see which languages a font supports?', 'Yes. The Coverage view shows how many characters of each script the font includes.'],
    ],
  },

  'subtitle-editor': {
    title: 'Subtitle Editor Online: Edit and Sync SRT Subtitles',
    desc: 'Edit subtitle lines, fix timing, resync drift, merge two languages and preview with your video. SRT, VTT, ASS and more. Free, no upload.',
    h1: 'Subtitle Editor and Sync Tool',
    intro: 'OneForAll Subtitle Editor & Sync is a free online subtitle editor that runs in your browser. It opens SRT, VTT, ASS/SSA, SBV, SUB, LRC and TTML files in any text encoding, lets you edit lines in a table with a local video preview, fix timing and drift, clean up text, merge two languages and save in any format.',
    steps: [
      'Drop a subtitle file, and optionally add the video to check the timing.',
      'Edit text, start and end times in the table, or insert, delete, merge and split lines.',
      'Use Shift, Resync or Frame rate to fix timing, and Clean up to fix overlaps and durations.',
      'Choose Save as and click Download.',
    ],
    about: [
      'The table lets you edit each line, set the start or end of the selected line from the video position, insert lines and merge or split them, with undo and redo. Find and replace supports match case and regular expressions. The video you add stays on your device and is only used to check the timing.',
      'Timing tools include a fixed shift, a two-point resync for subtitles that start right but drift, and frame rate conversion. Clean up can fix overlaps and short durations, re-wrap long lines, flag lines that are too fast to read, and remove formatting and hearing-impaired notes. Merge as two languages puts a second subtitle file under the first in italics, for language learners. You can also append or split files. All editing happens in your browser and nothing is uploaded.',
    ],
    faq: [
      ['How do I sync subtitles with a video?', 'Add the video, find a line, and set its start from the video position, then use Shift or Resync to move the rest. Resync stretches the timing between two lines you set.'],
      ['Can I show two subtitle languages at once?', 'Yes. Add a second file and use Merge as two languages. The second language appears under the first, in italics.'],
      ['Which formats can I save?', 'SRT, VTT, ASS, SSA, SBV, MicroDVD SUB, LRC, TTML, plain text and CSV.'],
    ],
  },

  'ebook-reader': {
    title: 'EPUB Reader Online: Read EPUB, MOBI and FB2 Books',
    desc: 'Read EPUB, MOBI, AZW3 and FB2 ebooks in your browser with themes, fonts, search, bookmarks and a remembered reading position. Free, no upload.',
    h1: 'Online Ebook Reader',
    intro: 'OneForAll E-book Reader is a free online ebook reader for EPUB, MOBI, AZW3 and FB2 books that runs in your browser. It has light, sepia, dark and black themes, font and spacing settings, search, a table of contents and bookmarks, and remembers where you stopped. The book stays on your device.',
    steps: [
      'Click Open an e-book and pick an EPUB, MOBI, AZW3 or FB2 file.',
      'Turn pages with the arrow keys, clicks or swipes, or use Contents to jump to a chapter.',
      'Adjust theme, Font, Line spacing, Line length and Layout to suit you.',
      'Press B or the bookmark button to mark a page, and use Find to search the book.',
    ],
    about: [
      'The reader supports EPUB 2 and 3, Kindle MOBI and AZW3 (KF8) and FictionBook FB2. You can read in pages or by scrolling, use columns on wide screens, justify and hyphenate text, and choose from several fonts. A full screen mode hides everything but the page.',
      'Your reading position and bookmarks are remembered per book in this browser. Open the same file again to continue where you stopped; only the title, position and bookmarks are kept, never the book itself. Loading pictures and fonts from the web is off by default, because a book could use remote content to signal that it is being read. DRM-protected books cannot be opened. The book is read only in your browser and is never uploaded.',
    ],
    faq: [
      ['How do I read an EPUB on a Windows PC or Chromebook?', 'Open the .epub file in E-book Reader. It runs in the browser, so no app is needed.'],
      ['Can I read MOBI or AZW3 Kindle files without a Kindle?', 'Yes, if they are DRM-free. Open the file and read it in the browser with the same themes and bookmarks.'],
      ['Does it remember my page?', 'Yes. Your position and bookmarks are saved in this browser for each book. Open the same file again to continue.'],
    ],
  },

  'ebook-converter': {
    title: 'MOBI to EPUB Converter: AZW3 and FB2 to EPUB or PDF',
    desc: 'Convert Kindle MOBI and AZW3 or FB2 ebooks to EPUB, PDF, HTML or text in your browser. Keeps cover, contents and pictures. Free, no upload.',
    h1: 'MOBI to EPUB Converter',
    intro: 'OneForAll MOBI / FB2 / AZW3 Converter is a free online ebook converter that turns Kindle MOBI and AZW3 books and FB2 books into EPUB 3, PDF, single-page HTML or plain text in your browser. Title, author, cover, table of contents, internal links and pictures are carried over. DRM-protected books are refused, and nothing is uploaded.',
    steps: [
      'Drop Kindle (MOBI, AZW3) or FB2 books on the page.',
      'Check or edit the Title, Author(s) and Language code.',
      'Pick Convert to: EPUB, PDF, HTML or Text, and set page and text size for PDF.',
      'Click Convert and download the book.',
    ],
    about: [
      'The EPUB output is EPUB 3 with an EPUB 2 contents file, so it works on Kobo, Apple Books, Google Play Books, PocketBook and with Send to Kindle. The PDF starts each chapter on a new page and turns the contents into PDF bookmarks, with A4, US Letter or A5 (book-sized) pages. HTML gives one web page with the contents at the top and pictures built in, and text gives plain UTF-8.',
      'This is the usual fix when an e-reader or app cannot open MOBI, AZW3 or FB2 files, for example moving an old Kindle library to a Kobo, or reading Russian FB2 books on an iPhone. EPUB files can also be converted to PDF, HTML or text. Add a language code if the book has none so readers pick the right hyphenation. Only DRM-free books can be converted. Everything happens in your browser, so your books are not uploaded.',
    ],
    faq: [
      ['How do I convert MOBI to EPUB?', 'Drop the .mobi file, choose EPUB under Convert to and click Convert. The cover, contents and pictures are kept.'],
      ['Can I convert AZW3 to PDF?', 'Yes, if the book is DRM-free. Choose PDF, pick A4, US Letter or A5 and a text size, and convert.'],
      ['Can it remove DRM from Kindle books?', 'No. DRM-protected books are refused. Only DRM-free MOBI, AZW3 and FB2 files can be converted.'],
    ],
  },
};
