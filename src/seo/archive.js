// SEO and GEO copy for the Archive tools. Checked against each tool's code.
export default {
  'create-zip': {
    title: 'Create ZIP File Online: Compress Files and Folders',
    desc: 'Create a ZIP file free in your browser. Add files or whole folders, keep the folder structure and pick a compression level. No upload, no sign-up.',
    h1: 'Create ZIP File Online',
    intro: 'OneForAll Create ZIP is a free online ZIP maker that runs in your browser. You add files or whole folders, choose how hard to compress them, and download a single .zip archive with the folder structure kept. Your files are packed on your device and are not uploaded.',
    steps: [
      'Drop files or folders on the page, or click Choose files or Choose a folder.',
      'Type an Archive name and pick a Compression level: None, Fast, Normal or Maximum.',
      'Click Create ZIP and download the archive.',
    ],
    about: [
      'Create ZIP packs any mix of files and folders into one standard ZIP archive. Folders keep their structure inside the ZIP, and file dates are stored in local time so they look right when you unzip on Windows, Mac or Linux. You can remove single items from the list before you build the archive, or clear it and start again.',
      'Compression uses DEFLATE with four settings: None (store only), Fast, Normal and Maximum. Text, documents and spreadsheets shrink well. Photos, videos and other files that are already compressed barely get smaller, so None is the quickest choice for them. A ZIP is handy when you need to send many files as one email attachment or upload a folder to a form that only takes one file.',
      'Everything happens in the browser tab. The files are read from your disk, zipped in memory and saved straight back to your device, so nothing is sent to a server.',
    ],
    faq: [
      ['How do I zip a folder online?', 'Click Choose a folder, or drag the folder onto the page. Its subfolders and files are added with their paths, and the ZIP keeps the same structure.'],
      ['Can I password-protect the ZIP?', 'No. Create ZIP makes standard, unencrypted ZIP files. Use a desktop tool such as 7-Zip if you need encryption.'],
      ['Why is my ZIP not much smaller than the original files?', 'JPG photos, MP4 videos, MP3 audio and most PDFs are already compressed, so zipping them saves little space. Text and office files shrink much more.'],
      ['Are my files uploaded to make the ZIP?', 'No. The archive is built in your browser and downloaded directly, so the files stay on your computer or phone.'],
    ],
  },

  'extract-zip': {
    title: 'Extract ZIP Online: Open ZIP Files Without Software',
    desc: 'Open a ZIP file in your browser and download any file inside. Browse the folder tree, save single files, whole folders or everything. Nothing is uploaded.',
    h1: 'Extract ZIP Files Online',
    intro: 'OneForAll Extract ZIP is a free online unzip tool that runs in your browser. It opens a ZIP archive, shows every file and folder inside, and lets you download one file, one folder or everything. It also opens ZIP-based files such as EPUB, CBZ, DOCX, JAR and APK. Nothing is uploaded.',
    steps: [
      'Click Choose a ZIP file and select the archive, or drop it on the page.',
      'Browse the folder tree and click Download next to any file you want.',
      'Use Download all files, a folder download, or Extract all to a folder to save everything.',
    ],
    about: [
      'Extract ZIP reads the archive directory directly, so it lists every entry, shows sizes and the compressed size, and handles large ZIP64 archives with many files. Folders can be downloaded on their own as a new ZIP. In Chrome and Edge, Extract all to a folder writes the files with their folder structure into a folder you pick on your disk.',
      'Because many file types are ZIP containers, you can also look inside EPUB books, CBZ comics, Word, Excel and PowerPoint files (DOCX, XLSX, PPTX), OpenDocument files, JAR and APK packages. That is useful when you need the images out of a document or want to check what an app package contains. On a phone or tablet it works as a simple unzip app with no install.',
      'Password-protected ZIP entries are marked with a lock and cannot be opened by this tool, and RAR, 7Z and GZ files need the Extract RAR / 7Z / TAR tool. The archive is read in your browser and never sent anywhere.',
    ],
    faq: [
      ['How do I open a ZIP file without WinZip or WinRAR?', 'Open Extract ZIP, choose the .zip file and download the files you need. It runs in any modern browser on Windows, Mac, Linux, Android or iPhone.'],
      ['Can I extract only one file from a ZIP?', 'Yes. Every file in the list has its own Download button, and each folder can be saved on its own as a ZIP.'],
      ['Can it open password-protected ZIP files?', 'No. Encrypted entries are shown with a lock but cannot be extracted here. You can try the Extract RAR / 7Z / TAR tool, which asks for the archive password.'],
      ['Does it work with RAR or 7Z files?', 'No. Extract ZIP only opens ZIP and ZIP-based files. Use Extract RAR / 7Z / TAR for RAR, 7Z, TAR and GZ archives.'],
    ],
  },

  'extract-archive': {
    title: 'Extract RAR, 7Z and TAR Files Online Free',
    desc: 'Open RAR, 7Z, TAR, TAR.GZ, GZ, BZ2, XZ, ISO and CAB archives in your browser. Browse the contents and download single files or all. No upload needed.',
    h1: 'Extract RAR, 7Z and TAR Online',
    intro: 'OneForAll Extract RAR / 7Z / TAR is a free online archive extractor that runs in your browser. It opens RAR 4 and 5, 7Z, TAR, TAR.GZ, GZ, BZ2, XZ, ISO, CAB and other formats, shows the folder tree and lets you download any file, folder or everything. The archive stays on your device.',
    steps: [
      'Click Choose an archive and pick a RAR, 7Z, TAR, GZ or other archive file.',
      'Wait while it is unpacked, then browse the folder tree.',
      'Click Download for single files, or use Download all as ZIP or Extract all to a folder.',
      'If the archive is a password-protected ZIP, type its password when asked.',
    ],
    about: [
      'The extractor uses libarchive compiled to WebAssembly, which runs inside your browser. It reads RAR (versions 4 and 5), 7Z, ZIP, TAR, TAR.GZ, TAR.BZ2, TAR.XZ, GZ, BZ2, XZ, ISO disc images, CAB, CPIO, DEB, RPM, XAR, LHA and comic archives such as CBR and CB7. A single compressed file like a .gz is unpacked straight to the file inside.',
      'You can download files one by one, save a folder as a ZIP, download everything as one ZIP, or, in Chrome and Edge, write all files into a folder on your disk. A checkbox lets you skip system files such as __MACOSX, .DS_Store and Thumbs.db. It is a quick way to open a RAR file on a Mac, Chromebook or phone where no unrar app is installed.',
      'Encrypted ZIP archives can be opened with their password. Encrypted RAR and 7Z archives cannot be decrypted in the browser, and Zstandard (.zst) files are not supported yet. Nothing is uploaded: the archive is unpacked on your device.',
    ],
    faq: [
      ['How do I open a RAR file without WinRAR?', 'Choose the .rar file in Extract RAR / 7Z / TAR. It is unpacked in your browser and you can download the files inside, on Windows, Mac, Linux or a phone.'],
      ['Can I extract a .tar.gz file online?', 'Yes. TAR.GZ, TGZ, TAR.BZ2 and TAR.XZ are all supported, and the folder structure inside the tarball is shown and kept.'],
      ['Can it open password-protected RAR or 7Z archives?', 'No. Encrypted RAR and 7Z archives cannot be decrypted in the browser. Password-protected ZIP files can be opened by entering the password.'],
      ['Is my archive uploaded to a server?', 'No. The archive is read and unpacked by WebAssembly code running in your browser tab, so the files never leave your device.'],
    ],
  },

  'create-tar': {
    title: 'Create TAR.GZ Online: Make TAR, TGZ or GZ Archives',
    desc: 'Make .tar, .tar.gz, .tgz or .gz archives in your browser. Add files or folders, keep paths, long names and dates. Free, no upload, no install.',
    h1: 'Create TAR.GZ Online',
    intro: 'OneForAll Create TAR / GZ is a free online tool that builds .tar, .tar.gz, .tgz or .gz archives in your browser. You add files or folders, pick a format and download the result. Folder paths, long file names and dates are kept, and the files are packed on your device without any upload.',
    steps: [
      'Drop files or folders on the page, or click Choose files or Choose a folder.',
      'Pick a Format: .tar.gz, .tgz, .tar, or .gz to compress each file on its own.',
      'Type an Archive name and click Create archive.',
    ],
    about: [
      'TAR is the usual archive format on Linux and macOS, and TAR.GZ (also called a tarball or .tgz) adds gzip compression on top. Create TAR / GZ writes POSIX TAR with PAX headers, so long paths and non-English file names survive, along with modification dates. The result opens with tar, 7-Zip, WinRAR, macOS Archive Utility and Linux file managers.',
      'Choose .tar for no compression, .tar.gz or .tgz for one compressed bundle, or .gz to gzip every file separately, which is handy for log files or for web servers that serve pre-compressed assets. Developers use it to package source folders or upload a bundle to a server without opening a terminal.',
      'All work happens in the browser. The files are read from your device, packed and compressed locally, and saved back as a download, so nothing is sent to a server. You can remove single items from the list before building, and the extension is added to the archive name for you.',
    ],
    faq: [
      ['How do I make a .tar.gz file on Windows?', 'Open Create TAR / GZ in your browser, add the files or folder, choose .tar.gz and click Create archive. No command line or extra software is needed.'],
      ['What is the difference between .tar.gz and .tgz?', 'Nothing in the content. Both are a TAR archive compressed with gzip; .tgz is just the shorter file extension.'],
      ['What does the .gz option do?', 'It compresses each file on its own into a separate .gz file instead of bundling them, so you get one .gz per input file.'],
    ],
  },

  'convert-archive': {
    title: 'Convert RAR to ZIP Online: 7Z, TAR and GZ to ZIP',
    desc: 'Convert RAR, 7Z, TAR, GZ, ISO and other archives to ZIP, TAR.GZ or TAR in your browser. Folder structure is kept. Free, batch convert, no upload.',
    h1: 'Convert RAR to ZIP Online',
    intro: 'OneForAll Convert Archive is a free online archive converter that runs in your browser. It turns RAR, 7Z, TAR, TAR.GZ, GZ, ISO, CAB and other archives into ZIP, TAR.GZ, TAR or a CBZ comic, keeping the folder structure. Several archives can be converted at once, and nothing is uploaded.',
    steps: [
      'Drop one or more archives on the page, for example RAR or 7Z files.',
      'Pick Convert to: ZIP, TAR.GZ, TAR or Comic book ZIP (.cbz).',
      'Choose a ZIP compression level and whether to leave out system files.',
      'Click Convert archives and download the new files.',
    ],
    about: [
      'Convert Archive unpacks each input with libarchive running as WebAssembly in your browser, then writes a new archive. Input formats include RAR, 7Z, ZIP, TAR, TAR.GZ, TAR.BZ2, TAR.XZ, GZ, BZ2, XZ, ISO, CAB, CPIO, DEB, RPM and comic archives like CBR and CB7. Output can be ZIP, TAR.GZ, TAR or CBZ.',
      'The most common use is turning a RAR or 7Z file into a ZIP, which every operating system opens without extra software. Converting a CBR comic to CBZ makes it readable in more comic apps. ZIP compression can be None, Fast, Normal or Maximum, and you can leave out __MACOSX, ._ files, .DS_Store and Thumbs.db.',
      'Encrypted RAR and 7Z archives cannot be decrypted in the browser, and Zstandard (.zst) is not supported. Password-protected ZIP files can be converted if you enter the password. All processing stays on your device.',
    ],
    faq: [
      ['How do I convert a RAR file to ZIP?', 'Drop the .rar file into Convert Archive, keep Convert to set to ZIP and click Convert archives. The new .zip has the same files and folders.'],
      ['Can I convert 7Z to ZIP online without uploading?', 'Yes. The 7Z file is unpacked and re-zipped inside your browser, so it never leaves your device.'],
      ['Can I convert CBR comics to CBZ?', 'Yes. Choose Comic book ZIP (.cbz) as the output and the pages are repacked into a CBZ file.'],
      ['Does converting an archive change the files inside?', 'No. The files are extracted and stored again unchanged; only the container format and its compression change.'],
    ],
  },
};
