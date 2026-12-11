// SEO and GEO copy for the Image tools. Checked against each tool's code.
export default {
  'drawing-reference-grid': {
    "title": "Drawing Reference Grid",
    "h1": "Drawing Reference Grid",
    "desc": "Overlay a square grid on a reference photo and export both the gridded image and a matching blank guide.",
    "intro": "Overlay a square grid on a reference photo and export both the gridded image and a matching blank guide.",
    "steps": [
      "Choose a reference photo.",
      "Set the number of squares along the longest edge and adjust the line colour and opacity.",
      "Export the reference or a blank grey grid as a PNG."
    ],
    "about": [
      "The square spacing is identical in both exports. The short edge may end in a partial square. Images over 36 megapixels are scaled down for editing."
    ],
    "faq": [
      [
        "Can I draw on a blank copy of the same grid?",
        "Yes. Export the blank grey grid for an image with the same dimensions and spacing as the reference."
      ]
    ]
  },
  'compress-image': {
    title: 'Compress Image Online: Reduce JPG, PNG and WEBP Size',
    desc: 'Compress JPG, PNG, WEBP and AVIF images free in your browser. Set a quality or a target size in KB, batch many photos. No upload, no sign-up.',
    h1: 'Compress Image Online',
    intro: 'OneForAll Compress Image is a free image compressor that runs in your browser. It makes JPG, PNG, WEBP and AVIF files smaller with a quality slider or a target file size in KB or MB, and handles many images at once. Your photos are compressed on your device and are not uploaded.',
    steps: [
      'Choose your images, or drop them on the page.',
      'Pick a compression mode: By quality, or To a target size in KB or MB.',
      'Choose the output format, or keep Same as input.',
      'Click Compress images and download each file or all of them as a ZIP.',
    ],
    about: [
      'JPG files are encoded with MozJPEG, which usually gives smaller files than the browser\'s own encoder at the same quality. PNG files can be reduced to 256, 128, 64 or 32 colors (lossy, often 50-80% smaller) or optimized losslessly with OxiPNG. WEBP and AVIF use the quality slider. You can also limit the maximum width or height to shrink large camera photos.',
      'The target size mode is handy for forms and email that only accept files under a limit, such as 100 KB or 1 MB. It searches for the highest quality that fits and scales the image down only if needed. If a compressed file would come out larger than the original, the original is kept.',
      'Input can be JPG, PNG, WEBP, AVIF, GIF, BMP or HEIC. Animated GIFs keep only the first frame. Everything happens locally in your browser, so private photos stay on your computer or phone.',
    ],
    faq: [
      ['How do I compress an image to under 100 KB?', 'Choose To a target size, enter 100 and pick KB, then click Compress images. The tool finds the highest quality that fits and shrinks the dimensions only if quality alone is not enough.'],
      ['Does compressing reduce image quality?', 'JPG, WEBP and AVIF compression is lossy, but 70-80% quality usually looks the same as the original. For PNG you can choose Lossless: optimize only, which keeps every pixel.'],
      ['Can I compress many images at once?', 'Yes. Add as many images as you like and download them one by one or together as a ZIP file.'],
      ['Are my photos uploaded to a server?', 'No. The compression runs in your browser, and the files never leave your device.'],
    ],
  },

  'resize-image': {
    title: 'Resize Image Online: Change Width and Height in Pixels',
    desc: 'Resize images free online by pixels or percentage. Lock the aspect ratio, crop to fill or stretch, and batch resize JPG, PNG and WEBP in your browser.',
    h1: 'Resize Image Online',
    intro: 'OneForAll Resize Image is a free online image resizer that runs in your browser. You can set an exact width and height in pixels or scale by a percentage, for one picture or a whole batch, and save as JPG, PNG, WEBP, AVIF, BMP or GIF. The images are processed on your device.',
    steps: [
      'Choose one or more images.',
      'Pick By pixels and enter a width and height, or pick By percentage and set the scale.',
      'Choose how to handle a different aspect ratio and the output format.',
      'Click Resize images and download the results.',
    ],
    about: [
      'With one image and Lock aspect ratio on, typing a width fills in the matching height. When the ratio lock is off, or you resize several images to one box, you choose Fit inside box (keep ratio), Fill box and crop edges, or Stretch to exact size. Percentage mode scales from 1% to 400%.',
      'Use it to make photos smaller for email, a website or a form that asks for exact pixel sizes, or to make icons and thumbnails. Allow enlarging smaller images can be switched off so small pictures are never blown up. Large reductions are done in steps for a sharper result.',
      'Output can stay in the same format or change to JPG, PNG, WEBP, AVIF (where the browser supports it), BMP or GIF, with a quality slider for lossy formats. File names include the new size, and a batch can be downloaded as one ZIP.',
    ],
    faq: [
      ['How do I resize an image without stretching it?', 'Keep Lock aspect ratio on, or choose Fit inside box (keep ratio) or Fill box and crop edges. Only Stretch to exact size changes the proportions.'],
      ['Can I resize many images at once?', 'Yes. Add several images, set the size once, and each one is resized. With the ratio locked, each image is fitted inside your width and height box.'],
      ['Can I make an image bigger?', 'Yes, as long as Allow enlarging smaller images is ticked. Enlarging cannot add detail; for 2x to 4x enlargements with sharpening, use Upscale Image.'],
    ],
  },

  'crop-image': {
    title: 'Crop Image Online: Free or Fixed Aspect Ratio',
    desc: 'Crop images free in your browser. Drag a box or type exact pixels, use 1:1, 4:3, 16:9, 4:5 or 9:16 ratios, and save as JPG, PNG or WEBP. No upload.',
    h1: 'Crop Image Online',
    intro: 'OneForAll Crop Image is a free online image cropper that runs in your browser. You drag a crop box on the picture or type exact pixel values, lock it to a ratio such as 1:1, 4:5 or 16:9, and download the cropped image at full resolution. The photo stays on your device.',
    steps: [
      'Choose an image to crop.',
      'Pick an aspect ratio, or keep Free.',
      'Drag the box and its handles, or type X, Y, Width and Height in pixels.',
      'Choose the output format and click Crop image.',
    ],
    about: [
      'The crop box can be moved, resized from any corner or side, or redrawn by dragging on the image. Ratio presets are Free, Original, 1:1, 4:3, 3:2, 16:9, 4:5, 9:16 and 3:4. Select all and Center buttons help line things up, and the current size is shown in pixels.',
      'Use it to square a photo for a profile picture, cut a 4:5 portrait for Instagram, trim a screenshot, or remove unwanted edges. The preview is scaled for speed, but the crop is taken from the original full-resolution image, so no detail is lost beyond what you cut away.',
      'Save as JPG, PNG, WEBP or AVIF (AVIF depends on your browser), with a quality slider for lossy formats. By default the output keeps the format of the original when possible. HEIC photos from an iPhone can be opened too, and the cropped file is saved with -cropped added to its name.',
    ],
    faq: [
      ['How do I crop a photo to a square?', 'Choose the 1:1 ratio, drag the box over the part you want to keep, and click Crop image.'],
      ['Can I crop to exact pixel dimensions?', 'Yes. Type the X, Y, Width and Height values in pixels, and the box updates to match.'],
      ['Does cropping lower the image quality?', 'Cropping itself does not resample the pixels. If you save as JPG or WEBP the file is re-encoded at the quality you choose; PNG keeps the pixels exactly.'],
    ],
  },

  'rotate-image': {
    title: 'Rotate Image Online: Turn 90 Degrees or Flip a Photo',
    desc: 'Rotate images by 90, 180 or any angle, and flip them horizontally or vertically. Batch rotate JPG, PNG and WEBP free in your browser, no upload.',
    h1: 'Rotate and Flip Image Online',
    intro: 'OneForAll Rotate and Flip Image is a free online tool that runs in your browser. It turns pictures 90 or 180 degrees or by any angle from 0 to 359, mirrors them horizontally or vertically, and applies the same change to a whole batch. Files are processed on your device.',
    steps: [
      'Choose one or more images.',
      'Click Left 90, Right 90 or 180, or drag the Angle slider.',
      'Tick Flip horizontal or Flip vertical if you need a mirror image.',
      'Click Rotate and save and download the results.',
    ],
    about: [
      'A live preview shows the result before you save. For angles that are not a multiple of 90 degrees, the canvas grows to fit the turned picture, and the corners can be transparent (PNG or WEBP) or filled with a color you choose. JPG and BMP always use the fill color because they have no transparency.',
      'Use it to fix sideways phone photos, straighten a scan, mirror a selfie, or turn a batch of pictures the same way. Output can stay in the original format or be saved as JPG, PNG, WEBP, AVIF (if your browser supports it) or BMP.',
    ],
    faq: [
      ['How do I rotate a picture 90 degrees?', 'Open the image, click Left 90 or Right 90, then click Rotate and save.'],
      ['How do I flip an image to make a mirror image?', 'Tick Flip horizontal for a left-right mirror or Flip vertical for upside down, then save.'],
      ['Can I rotate several photos at once?', 'Yes. Add multiple images and the same rotation and flip are applied to all of them. You can download them together as a ZIP.'],
    ],
  },

  'convert-image': {
    title: 'Image Converter: JPG, PNG, WEBP, AVIF, GIF and ICO',
    desc: 'Convert images free online between JPG, PNG, WEBP, AVIF, BMP, GIF and ICO. Opens HEIC and SVG too. Batch convert in your browser, no upload or sign-up.',
    h1: 'Image Converter',
    intro: 'OneForAll Convert Image is a free image converter that runs in your browser. It changes pictures between JPG, PNG, WEBP, AVIF, BMP, GIF and ICO, opens HEIC and SVG files as input, and converts many files in one go. The conversion happens on your device, so nothing is uploaded.',
    steps: [
      'Choose the images you want to convert.',
      'Pick the format under Convert to.',
      'Set the quality, or the background color for transparent areas when converting to JPG.',
      'Click Convert images and download the files or a ZIP.',
    ],
    about: [
      'Common uses are PNG to JPG for smaller photos, JPG to PNG for lossless editing, WEBP to JPG or PNG for apps that do not open WEBP, and JPG or PNG to WEBP or AVIF for faster websites. AVIF output is only offered when your browser can encode it.',
      'JPG has no transparency, so transparent pixels are filled with a background color you pick. ICO output is fitted into a 256 x 256 square icon; for a full favicon set use the Favicon Generator. GIF output is limited to 256 colors, so photos may show banding. Animated GIFs are converted from their first frame.',
      'Input can be JPG, PNG, WEBP, AVIF, GIF, BMP, SVG, ICO or HEIC from an iPhone. Files are named after the originals with the new extension, and a batch can be downloaded as one ZIP. The conversion runs in your browser, so photos and documents are not sent anywhere.',
    ],
    faq: [
      ['How do I convert WEBP to JPG?', 'Add your WEBP files, choose JPG under Convert to, and click Convert images.'],
      ['Can I convert PNG to JPG and keep transparency?', 'No, JPG cannot store transparency. Transparent areas are filled with the background color you choose, white by default. Use PNG or WEBP to keep transparency.'],
      ['Can I convert many images at once?', 'Yes. Add as many files as you need and download the results one by one or as a single ZIP.'],
      ['Why is AVIF missing from the list?', 'AVIF output depends on your browser. If the browser cannot encode AVIF, the option is hidden; try a recent Chrome, Edge or Firefox.'],
    ],
  },

  'heic-to-jpg': {
    title: 'HEIC to JPG Converter: Convert iPhone Photos Free',
    desc: 'Convert HEIC and HEIF iPhone photos to JPG, PNG or WEBP free in your browser. Batch convert with a quality slider. No upload, no app to install.',
    h1: 'HEIC to JPG Converter',
    intro: 'OneForAll HEIC to JPG is a free converter that runs in your browser. It turns iPhone and iPad HEIC or HEIF photos into JPG, PNG or WEBP files that open on Windows, Android and the web, and converts many photos at once. The photos are decoded on your device and are not uploaded.',
    steps: [
      'Choose your HEIC or HEIF photos.',
      'Pick JPG, PNG or WEBP under Convert to.',
      'Adjust the quality slider for JPG or WEBP if you like.',
      'Click Convert and download the photos or a ZIP.',
    ],
    about: [
      'iPhones save photos as HEIC by default, which many Windows programs, websites and upload forms do not accept. This converter turns them into standard JPG, lossless PNG or WEBP. For JPG the photo is encoded once at your chosen quality (30-100%), which avoids a second round of compression loss.',
      'Decoding HEIC takes a lot of processing, so a large batch can take a few seconds per photo. For Live Photo and burst files, the primary image is converted. Because the work happens in your browser, private photos stay on your device.',
    ],
    faq: [
      ['How do I open HEIC files on Windows?', 'Convert them to JPG here: add the HEIC files, keep JPG selected, click Convert and download the JPG files.'],
      ['Can I convert several HEIC photos at once?', 'Yes. Select as many as you need; they are converted one after another and can be downloaded together as a ZIP.'],
      ['Are my iPhone photos uploaded?', 'No. The HEIC decoding runs in your browser, so the photos never leave your device.'],
    ],
  },

  'watermark-image': {
    title: 'Add Watermark to Photos Online: Text or Logo',
    desc: 'Watermark images free in your browser. Add text or a logo, set position, opacity and rotation, or tile it across the photo. Batch watermark, no upload.',
    h1: 'Add Watermark to Image',
    intro: 'OneForAll Watermark Image is a free online tool for adding a text or logo watermark to photos, and it runs in your browser. You set the position, size, opacity and rotation, or repeat the mark across the whole picture, and apply it to many images at once. Your images stay on your device.',
    steps: [
      'Choose the images to watermark.',
      'Pick Text and type your watermark, or pick Image / logo and choose a logo file.',
      'Set the position, opacity, rotation and margin, or tick Repeat across the whole image (tile).',
      'Click Add watermark and download the results.',
    ],
    about: [
      'Text watermarks can use a sans-serif, serif, monospace or Impact font, any color, bold and a soft shadow, with a size relative to the image. Logo watermarks work with any image, and a PNG with transparency looks cleanest. Opacity runs from 5% to 100% and rotation from -90 to 90 degrees.',
      'Place the mark in one of nine positions, such as bottom right, or tile it diagonally across the photo to make cropping it out harder. Photographers, sellers and creators use it to mark ownership before posting pictures online. A live preview shows the first image.',
      'Save in the same format or as JPG, PNG, WEBP or AVIF. Text size, logo width and margin are set as a percentage of each picture, so a batch of different sizes gets a consistent look. The watermark is drawn in your browser and your photos are not uploaded.',
    ],
    faq: [
      ['How do I add a logo watermark to a photo?', 'Choose Image / logo, select your logo file, adjust Logo width, position and opacity, then click Add watermark.'],
      ['Can I watermark many photos at once?', 'Yes. Add several images and the same watermark settings are applied to all of them.'],
      ['How do I make a watermark hard to remove?', 'Tick Repeat across the whole image (tile) and add some rotation, so the mark covers the full picture instead of one corner.'],
    ],
  },

  'image-editor': {
    title: 'Photo Editor Online: Brightness, Contrast and Filters',
    desc: 'Adjust brightness, contrast, saturation, hue, blur, grayscale, sepia and invert in your browser. One-click presets, full-resolution download, no upload.',
    h1: 'Adjust Image and Apply Filters',
    intro: 'OneForAll Adjust and Filters is a free online photo adjustment tool that runs in your browser. It changes brightness, contrast, saturation, hue, blur, grayscale, sepia and invert with live sliders, offers one-click presets, and saves the edited photo at full resolution. The image stays on your device.',
    steps: [
      'Choose an image to edit.',
      'Drag the sliders, or click a preset such as B & W, Vintage or Vivid.',
      'Press and hold Hold to compare to see the original.',
      'Choose the output format and click Apply & download.',
    ],
    about: [
      'Eight sliders cover the basics: Brightness and Contrast (0-200%), Saturation (0-300%), Hue (-180 to 180 degrees), Blur (up to 40 px), Grayscale, Sepia and Invert. Presets include B & W, Vintage, Warm, Cool, Vivid, Fade, Dramatic and Invert, and Reset puts every slider back to normal.',
      'Use it to brighten a dark photo, boost dull colors, make a black and white picture, or soften a background image for a slide. The preview is scaled down so the sliders respond quickly, and the final file is rendered from the full-size original.',
      'Save as JPG, PNG, WEBP or AVIF, with a quality slider for lossy formats. The output keeps the original format when the browser can write it. The tool edits one image at a time; for a batch with one look, Photo Filters and Effects can apply a filter to many photos at once.',
    ],
    faq: [
      ['How do I make a photo brighter?', 'Drag the Brightness slider above 100%, add a little Contrast if it looks flat, then click Apply & download.'],
      ['Can I turn a photo black and white?', 'Yes. Click the B & W preset, or drag Grayscale to 100%.'],
      ['Is the edited photo saved at full size?', 'Yes. The preview is smaller for speed, but the adjustments are applied to the original resolution when you download.'],
    ],
  },

  'remove-exif': {
    title: 'Remove EXIF Data: Strip GPS Location from Photos',
    desc: 'Remove EXIF metadata, GPS location, camera details and dates from photos. Lossless for JPG, PNG and WEBP, batch support, done in your browser.',
    h1: 'Remove EXIF Data from Photos',
    intro: 'OneForAll Remove EXIF Data is a free online tool that strips hidden metadata such as GPS location, camera model, serial number and dates from photos, and it runs in your browser. For JPG, PNG and WEBP it removes the data without touching image quality. Your photos are cleaned on your device.',
    steps: [
      'Choose the photos you want to clean.',
      'Check the Metadata found list to see what each photo contains.',
      'Keep the Lossless (recommended) method, or choose Re-encode pixels.',
      'Click Remove metadata and download the cleaned files.',
    ],
    about: [
      'Photos from phones and cameras often carry EXIF, XMP and IPTC data: the exact GPS location, the date and time, the camera and lens, software, artist and copyright fields, and sometimes the camera serial number. Before you post photos online or send them to strangers, removing this data protects your privacy.',
      'The Lossless method deletes the metadata blocks from JPG, PNG and WEBP files and leaves the image data untouched. You can keep the orientation flag so photos stay upright, and keep the ICC color profile, which holds no personal data. Other formats, or the Re-encode pixels option, save a fresh image with no metadata at all.',
      'Each file shows a badge for whether a GPS location was found, along with the camera, date and other fields it contains, so you can see what will be removed. You can clean many photos at once and download them together as a ZIP, with -clean added to each file name.',
    ],
    faq: [
      ['How do I remove the location from a photo?', 'Add the photo, click Remove metadata, and download the cleaned copy. The GPS data and other EXIF fields are removed.'],
      ['Does removing EXIF data reduce quality?', 'No, not with the Lossless method for JPG, PNG and WEBP: only the metadata bytes are removed. Re-encode pixels saves a new image and may change quality slightly.'],
      ['Are my photos uploaded to remove metadata?', 'No. The files are read and cleaned in your browser, so your photos and their location data never reach a server.'],
      ['Will my photos still be the right way up?', 'Yes. Keep photo orientation is on by default, so only the rotation flag is kept.'],
    ],
  },

  'combine-images': {
    title: 'Combine Images Online: Merge Photos Side by Side',
    desc: 'Merge images side by side, stacked vertically or in a grid. Set spacing and background, match heights, and save as JPG, PNG or WEBP. Free, no upload.',
    h1: 'Combine Images Online',
    intro: 'OneForAll Combine Images is a free online tool that joins two or more pictures into one, and it runs in your browser. You can place images side by side, stack them vertically or arrange them in a grid, with spacing and a background color, then download a single JPG, PNG or WEBP. Files stay on your device.',
    steps: [
      'Choose two or more images and drag them into order.',
      'Pick a layout: Side by side, Stacked or Grid.',
      'Set the spacing, background and output format.',
      'Click Combine images and download the result.',
    ],
    about: [
      'Side by side and Stacked can scale every image to the same height or width and align them at the start, center or end. Grid lets you set 1 to 20 columns, a fixed cell width, square cells, and Fill cells (crop to fit) for a tidy look. Spacing goes up to 200 px, and the background can be any color or transparent.',
      'Use it for before and after photos, product comparisons, stitching screenshots into one tall image, or putting several pictures into one file for a message. A live preview updates as you change settings. Very large results are scaled to stay within browser canvas limits.',
    ],
    faq: [
      ['How do I put two pictures side by side?', 'Add both images, choose Side by side, and click Combine images.'],
      ['Can I merge images vertically?', 'Yes. Choose Stacked to place the images one above the other, for example to join screenshots into one long image.'],
      ['Can the background be transparent?', 'Yes. Tick Transparent background and save as PNG or WEBP; JPG cannot hold transparency.'],
    ],
  },

  'gif-maker': {
    title: 'GIF Maker: Create Animated GIFs from Images',
    desc: 'Make an animated GIF from photos or images free in your browser. Set frame duration, size, loop count and boomerang, with a live preview. No upload.',
    h1: 'GIF Maker',
    intro: 'OneForAll GIF Maker is a free online tool that creates animated GIFs from a set of images, and it runs in your browser. Each image becomes one frame, and you set the frame duration, size, aspect ratio, looping and a boomerang effect with a live preview. The GIF is built on your device.',
    steps: [
      'Choose two or more images and drag them into frame order.',
      'Set the Frame duration, Width and Aspect ratio.',
      'Choose Loop, and tick Boomerang if you want it to play forward then backward.',
      'Click Create GIF and download animation.gif.',
    ],
    about: [
      'Frame duration runs from 0.02 to 3 seconds, and the frames per second are shown as you move the slider. The width can be 16 to 2000 px, with an aspect ratio of the first image, square, 16:9, 4:3 or vertical 9:16. Images that do not match are letterboxed with Fit or cropped with Fill.',
      'Loop forever, play once, or repeat a set number of times. The background can be a color or transparent. Use it for simple animations, product spins from a few photos, stop-motion clips or reaction GIFs. GIF supports 256 colors per frame, so photos may show slight banding.',
    ],
    faq: [
      ['How do I make a GIF from pictures?', 'Add the images in the order you want, set the frame duration, and click Create GIF.'],
      ['How do I make a GIF loop forever?', 'Keep Loop set to Forever, which is the default.'],
      ['Can I make a boomerang GIF?', 'Yes. Tick Boomerang (play forward, then backward) and the frames are added in reverse after the forward run.'],
    ],
  },

  'favicon-generator': {
    title: 'Favicon Generator: Make favicon.ico and App Icons',
    desc: 'Generate favicon.ico, PNG favicons, an Apple touch icon, Android icons and a web manifest from one image or SVG. Free, with an HTML snippet to paste.',
    h1: 'Favicon Generator',
    intro: 'OneForAll Favicon Generator is a free online tool that makes a complete favicon set from one logo or image, and it runs in your browser. It creates favicon.ico, 16 and 32 px PNGs, a 180 px Apple touch icon, 192 and 512 px Android icons, a site.webmanifest and the HTML tags to paste into your site.',
    steps: [
      'Choose a logo or image, ideally a square PNG or SVG of 512 x 512 or larger.',
      'Set the background, padding and corner radius while watching the 16, 32, 48 and 180 px previews.',
      'Enter the App name, Short name and Theme color for the manifest.',
      'Click Generate favicons, download the ZIP and paste the snippet into your head tag.',
    ],
    about: [
      'The favicon.ico holds 16, 32 and 48 px icons in one file. Alongside it you get favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png, android-chrome-192x192.png, android-chrome-512x512.png, site.webmanifest and favicon-snippet.html. Small sizes are downscaled in steps so they stay crisp.',
      'The background can be transparent or a solid color, with padding up to 30% and rounded corners. The Apple touch icon always gets a solid background, because iOS shows transparency as black. SVG logos are rendered at high resolution first, so every size is sharp.',
      'Use it when launching a website, a web app, a blog or an online store. The App name, Short name and Theme color go into the web manifest and the theme-color tag. All icons are generated in your browser and downloaded as one ZIP, so your logo is not uploaded.',
    ],
    faq: [
      ['What sizes does a favicon need?', 'This tool creates the common set: favicon.ico with 16, 32 and 48 px, PNGs at 16 and 32 px, a 180 px Apple touch icon, and 192 and 512 px Android icons.'],
      ['Can I make a favicon from an SVG?', 'Yes. SVG files are rendered at high resolution before resizing, so the icons stay sharp.'],
      ['How do I add the favicon to my website?', 'Upload the files to the root of your site and paste the HTML snippet shown under the results into your page head.'],
    ],
  },

  'svg-to-png': {
    title: 'SVG to PNG Converter: Export at Any Size',
    desc: 'Convert SVG to PNG, JPG or WEBP free in your browser. Scale 1x to 8x or set an exact width, keep a transparent background, and batch convert. No upload.',
    h1: 'SVG to PNG Converter',
    intro: 'OneForAll SVG to PNG is a free online converter that renders SVG vector files as PNG, JPG or WEBP images, and it runs in your browser. Because the SVG is drawn as vectors at the size you choose, the output stays sharp at 1x, 2x, 4x, 8x or an exact pixel width. Files stay on your device.',
    steps: [
      'Choose one or more SVG files.',
      'Pick PNG, JPG or WEBP as the output format.',
      'Choose a Scale factor or an Exact width in pixels.',
      'Set the background and click Convert.',
    ],
    about: [
      'Scale factors are 1x, 2x, 3x, 4x and 8x of the SVG\'s own size, or you can type an exact width and the height follows the aspect ratio. Outputs can be up to 16000 px on a side. PNG and WEBP can keep a transparent background; JPG always uses the background color you pick.',
      'Use it to turn logos and icons into PNGs for apps, slides, social media or documents that do not accept SVG, or to make high-resolution images for print. SVGs that load external images or web fonts may not render those parts, because the file is drawn on its own.',
    ],
    faq: [
      ['How do I convert SVG to PNG with a transparent background?', 'Choose PNG, keep Transparent background ticked, and click Convert.'],
      ['Can I export an SVG at a high resolution?', 'Yes. Choose a scale such as 4x or 8x, or enter an exact width up to 16000 px. The vector is redrawn at that size, so it stays sharp.'],
      ['Why does my converted SVG look different?', 'SVGs that reference external files or fonts may not render those parts. Embed the fonts or images in the SVG, or convert text to outlines, and try again.'],
    ],
  },

  'image-to-base64': {
    title: 'Image to Base64 Converter: Data URI, HTML and CSS',
    desc: 'Convert an image to Base64 and get a data URI, HTML img tag, CSS background or Markdown snippet. Decode Base64 back to an image too. Free, in browser.',
    h1: 'Image to Base64 Converter',
    intro: 'OneForAll Image to Base64 is a free online encoder and decoder that runs in your browser. It turns an image into a Base64 data URI with ready-to-copy HTML, CSS and Markdown snippets, and it can turn pasted Base64 back into a downloadable image. The image is read on your device.',
    steps: [
      'Choose Image to Base64 and select an image.',
      'Copy the Data URI, Base64 only, HTML img, CSS background or Markdown snippet.',
      'To go the other way, choose Base64 to Image, paste the text and click Decode image.',
    ],
    about: [
      'Encoding shows the file size, the data URI length and the dimensions, and gives five snippets with Copy buttons. The HTML snippet includes width, height and an alt text based on the file name. You can also download the data URI as a .txt file. Base64 is about 33% larger than the original file, and a warning appears for images over 100 KB.',
      'Decoding accepts a full data URI or raw Base64 (URL-safe characters are handled too) and detects PNG, JPEG, GIF, WEBP, BMP, AVIF, ICO and SVG. Developers use it to inline small icons and logos in HTML, CSS or email templates, and to check what an encoded string contains.',
    ],
    faq: [
      ['How do I convert an image to Base64?', 'Choose Image to Base64, select the image, and click Copy next to the snippet you need, such as Data URI or CSS background.'],
      ['How do I convert Base64 back to an image?', 'Choose Base64 to Image, paste the data URI or raw Base64, click Decode image, and download the file.'],
      ['Should I use Base64 for large images?', 'Usually not. Base64 is about a third larger than the file and cannot be cached separately, so it suits small icons and logos.'],
    ],
  },

  'color-picker': {
    title: 'Image Color Picker: Get HEX and RGB from a Photo',
    desc: 'Pick colors from any image and copy HEX, RGB and HSL codes. Zoom loupe for exact pixels, plus a dominant color palette with CSS and JSON export. Free.',
    h1: 'Image Color Picker',
    intro: 'OneForAll Image Color Picker is a free online eyedropper that runs in your browser. You click anywhere on an image to get the exact HEX, RGB and HSL color, with a zoom loupe for single pixels, and it also extracts the dominant colors as a palette. The image stays on your device.',
    steps: [
      'Choose an image.',
      'Move over the image and use the loupe to find the pixel you want.',
      'Click to pick the color, then copy the HEX, RGB or HSL code.',
      'Check Dominant colors for a palette and click Copy CSS / JSON.',
    ],
    about: [
      'Hovering shows the color code and the pixel position, and the loupe magnifies the area under the pointer so you can hit one pixel exactly. Each picked color goes into a Recently picked row of up to 16 swatches. Transparent pixels show their alpha percentage.',
      'The Dominant colors panel finds the main 4, 6, 8, 12 or 16 colors with their share of the image. You can copy them as CSS custom properties and a JSON array. Designers and developers use it to match brand colors from a logo, take colors from a screenshot, or build a theme from a photo.',
    ],
    faq: [
      ['How do I find the HEX code of a color in an image?', 'Open the image, click the spot you want, and copy the HEX value shown under Selected color.'],
      ['Can I get the main colors of an image?', 'Yes. The Dominant colors list shows the main colors with percentages. Choose how many, from 4 to 16.'],
      ['Which color formats can I copy?', 'HEX, RGB and HSL for each picked color, and CSS variables or JSON for the palette.'],
    ],
  },

  'remove-background': {
    title: 'Remove Background from Image Free with AI',
    desc: 'Remove the background from photos with AI that runs on your device. Cut out people, products or animals, touch up edges, add a new color or image. Free.',
    h1: 'Remove Background from Image',
    intro: 'OneForAll Remove Background is a free AI background remover that runs in your browser. It cuts out people, products, animals and objects automatically, or removes one solid color such as a white studio or green screen, and lets you touch up the edges by hand. The AI model downloads once, then runs on your device.',
    steps: [
      'Choose an image.',
      'Pick a method: AI (any subject), AI (people) or Remove a color.',
      'Use Touch up with Erase or Restore to fix any edges.',
      'Choose a new background (Transparent, Color or Image) and click Download image.',
    ],
    about: [
      'AI (any subject) uses the U2-Net model (about 4.5 MB) and AI (people) uses a people segmentation model (about 16 MB) that keeps hair, skin, clothes and accessories. Each model is downloaded the first time you use it; the photo itself is never uploaded. Edge sharpness and Feather control how hard or soft the cut-out edge is.',
      'Remove a color works like a chroma key: pick the background color or click it on the image, then set Tolerance and Edge softness. By default it only removes areas connected to the image edges, so matching colors inside the subject stay.',
      'Download a transparent PNG or WEBP, or a JPG on white, at full resolution. You can also place the subject on a solid color or another photo, and save the mask as a separate PNG. Use it for product photos, profile pictures, stickers and slides.',
    ],
    faq: [
      ['How do I make the background of a picture transparent?', 'Open the image, let the AI cut out the subject, keep New background on Transparent, choose PNG or WEBP, and click Download image.'],
      ['Is my photo uploaded to remove the background?', 'No. The AI model is downloaded to your browser once, and the photo is processed on your device.'],
      ['What if the AI misses part of the subject?', 'Switch Touch up to Restore and paint over the missing part, or use Erase to remove leftovers. Undo and Redo are available.'],
      ['Can I replace the background with a color or another photo?', 'Yes. Under New background choose Color and pick one, or choose Image and select a background picture.'],
    ],
  },

  'blur-face': {
    title: 'Blur Faces in Photos Automatically Online',
    desc: 'Detect and blur faces in photos automatically, or pixelate or black out any area by hand. Free face blur in your browser; the photo is not uploaded.',
    h1: 'Blur Faces in Photos',
    intro: 'OneForAll Blur Faces and Areas is a free online tool that finds faces in a photo and hides them with blur, pixelation or a black box, and it runs in your browser. You can switch each face on or off and draw extra areas such as license plates or name tags. Face detection runs on your device after a one-time model download.',
    steps: [
      'Choose a photo and wait while faces are detected.',
      'Click any box to keep that face visible, or use Draw area to add more areas.',
      'Pick the Effect (Blur, Pixelate or Black box), Strength, Shape and Extra margin.',
      'Click Download image.',
    ],
    about: [
      'Detection uses MediaPipe face detection models and also scans overlapping tiles of the photo, which helps find small faces in group shots and crowds. If it misses someone, raise Detection sensitivity and click Detect again, or draw the area yourself. Higher sensitivity can add false matches, which you can switch off with a click.',
      'Shapes can be oval or rectangle, and Extra margin grows each area to cover hair and ears. Use it before sharing photos of children, bystanders, school events or street scenes, and for blurring number plates, screens or names. For text and numbers, Black box hides them most reliably.',
      'The final image is rendered at full resolution as JPG, PNG or WEBP, and it is a new file in which the hidden areas are replaced. The All and None buttons switch every area on or off at once, and the count above the photo shows how many faces were found and how many areas are hidden.',
    ],
    faq: [
      ['How do I blur a face in a photo?', 'Open the photo, let the tool detect faces, choose Blur, and click Download image. Click a box first if you want that face to stay visible.'],
      ['Can I blur a license plate or other area?', 'Yes. Click Draw area and drag a box over the plate, sign or screen, then download.'],
      ['Is my photo uploaded for face detection?', 'No. The face detection model is downloaded to your browser once and the photo is processed on your device.'],
    ],
  },

  'upscale-image': {
    title: 'Upscale Image Online: Enlarge Photos 2x, 3x or 4x',
    desc: 'Enlarge images 2x, 3x or 4x with Lanczos resampling and adjustable sharpening. Batch upscale JPG, PNG and WEBP free in your browser, no upload.',
    h1: 'Upscale Image Online',
    intro: 'OneForAll Upscale Image is a free online image enlarger that runs in your browser. It makes pictures 2x, 3x or 4x larger using Lanczos-3 resampling with optional sharpening, for one image or a batch. It is classic high-quality resampling, not AI, so it smooths edges but does not invent new detail.',
    steps: [
      'Choose the images to upscale.',
      'Pick a Scale of 2x, 3x or 4x.',
      'Set Sharpening, or turn it off.',
      'Click Upscale and download the larger images.',
    ],
    about: [
      'Lanczos-3 is a well-known resampling filter that keeps edges cleaner than simple browser scaling. The Sharpening slider (0-150%) restores some crispness lost when enlarging; too much creates halos around edges. Processing runs in a background worker so the page stays responsive, with a progress bar for each file.',
      'Use it to make a small logo, icon or old photo large enough for a slide, print or a site that requires a minimum size. Output is capped at 40 megapixels and 16384 px on a side to stay within browser memory limits. Save in the original format or as PNG, JPG or WEBP.',
    ],
    faq: [
      ['Does this use AI to upscale images?', 'No. It uses Lanczos-3 resampling plus sharpening. The image gets bigger and smoother, but missing detail is not recreated.'],
      ['How large can the upscaled image be?', 'Up to 40 megapixels and 16384 px on the longest side. Larger requests are scaled to fit those limits.'],
      ['Can I upscale several images at once?', 'Yes. Add multiple images and each one is enlarged with the same settings.'],
    ],
  },

  'meme-generator': {
    title: 'Meme Generator: Add Top and Bottom Text to Images',
    desc: 'Make memes free in your browser. Add top and bottom captions in Impact with an outline, drag text anywhere, or use white caption bars. No watermark.',
    h1: 'Meme Generator',
    intro: 'OneForAll Meme Generator is a free online meme maker that runs in your browser. You choose any image, type top and bottom text in the classic white Impact style with a black outline, add more captions, drag them anywhere, and download the meme without a watermark. The picture stays on your device.',
    steps: [
      'Choose an image for your meme.',
      'Type your captions, and click Add text for more.',
      'Drag text on the image to move it, and pick the font, colors and style.',
      'Click Download meme.',
    ],
    about: [
      'Text auto-fits by default so long captions wrap and shrink to fit. Fonts include Impact (classic), Arial Black, Helvetica Bold, Comic, Serif and Monospace, with UPPERCASE on or off, any text color, any outline color and an outline width from none to thick.',
      'The White bars style puts the top and bottom captions on white strips above and below the picture, a common format for reaction memes. Use your own photos, screenshots or templates. The meme is saved at the image\'s full size as JPG, PNG or WEBP, with no watermark added.',
    ],
    faq: [
      ['How do I make a meme with my own picture?', 'Choose your image, replace TOP TEXT and BOTTOM TEXT with your captions, and click Download meme.'],
      ['Can I move the text?', 'Yes. Drag any caption on the image to place it where you want.'],
      ['Does the meme have a watermark?', 'No. The downloaded image contains only your picture and your text.'],
    ],
  },

  'add-text-image': {
    title: 'Add Text to Image Online: Arrows, Shapes and Drawing',
    desc: 'Add text, arrows, boxes, circles, highlights and freehand drawing to images. Blur parts of a screenshot. Free image annotation in your browser.',
    h1: 'Add Text to Image',
    intro: 'OneForAll Add Text and Draw on Image is a free online annotation tool that runs in your browser. You can put text on a photo or screenshot, add arrows, lines, boxes and circles, draw freehand, highlight areas, and blur private details, then download the marked-up image. Everything stays on your device.',
    steps: [
      'Choose an image to annotate.',
      'Pick a tool: Text, Arrow, Line, Box, Circle, Draw, Highlight or Blur.',
      'Click or drag on the image, and set the color, line width and text size.',
      'Click Download image.',
    ],
    about: [
      'Every item stays editable: use Select to move or change it, Delete to remove it, and Undo or Redo to step through changes. Text can be bold and have a background, shapes can be outlined or filled, and holding Shift draws perfect squares and circles. Default sizes scale with the image.',
      'Use it to point out a bug in a screenshot, write instructions on a photo, label parts of a diagram, add a caption, or blur an email address before sharing. The result is rendered at full resolution as PNG, JPG or WEBP.',
    ],
    faq: [
      ['How do I write text on a picture?', 'Choose the Text tool, type your words in the Text box, click on the image to place it, then click Download image.'],
      ['Can I draw arrows on a screenshot?', 'Yes. Pick Arrow and drag from the start point to where the arrow should point.'],
      ['Can I hide private information in a screenshot?', 'Yes. Use the Blur tool over the area. For passwords or numbers, a filled Box in a solid color hides them completely.'],
    ],
  },

  'image-splitter': {
    title: 'Split Image into Grid: Instagram Tiles and Slices',
    desc: 'Split an image into a grid of tiles, such as 3x3 for an Instagram profile, or into fixed-size pieces. Numbered in posting order, ZIP download. Free.',
    h1: 'Split Image into Grid',
    intro: 'OneForAll Split Image is a free online image splitter that runs in your browser. It slices one picture into a grid of rows and columns, such as 3 x 3 for an Instagram profile grid, or into tiles of a fixed pixel size, and downloads all pieces as a ZIP. The image is cut on your device.',
    steps: [
      'Choose the image to split.',
      'Pick Rows x columns (or a preset such as 3x3) or Tile size.',
      'Choose the Numbering, for example Instagram order.',
      'Click Split image and download the tiles as a ZIP.',
    ],
    about: [
      'Grid mode accepts 1 to 50 rows and columns, with quick presets for 1x2, 1x3, 2x2, 3x3 and 3x4. Tile size mode cuts pieces of an exact width and height, and the last row or column may be smaller. A preview draws the cut lines and numbers each tile.',
      'Instagram order numbers the tiles so that posting 1, 2, 3 and so on rebuilds the full picture on your profile, last tile first. Other uses include carousel posts, splitting a large poster for printing on several pages, and cutting images for web layouts. Tiles are saved as PNG, JPG or WEBP with row and column in the file name.',
    ],
    faq: [
      ['How do I split a photo for an Instagram grid?', 'Choose the 3x3 preset (or 3x4), set Numbering to Instagram order, click Split image, and post the tiles in number order.'],
      ['Can I split an image into equal parts?', 'Yes. Enter the number of rows and columns and every tile gets an equal share of the image.'],
      ['Is quality lost when splitting?', 'The pixels are copied exactly. Saving as PNG keeps them lossless; JPG and WEBP are re-encoded at high quality.'],
    ],
  },

  'image-border': {
    title: 'Add Border to Image: Frame, Padding and Circle Crop',
    desc: 'Add a border, padding, rounded corners or a drop shadow to any image, or crop it to a circle. Free in your browser, transparent PNG output.',
    h1: 'Add Border to Image',
    intro: 'OneForAll Border, Rounded and Circle Crop is a free online tool that frames images, and it runs in your browser. It adds a colored border and padding, rounds the corners, adds a drop shadow, or crops a photo to a circle with a transparent background. The image stays on your device.',
    steps: [
      'Choose an image.',
      'Pick the Shape: Rectangle or Circle.',
      'Set the Corner radius, Border width and color, Padding and Drop shadow.',
      'Choose the background and format, then click Download image.',
    ],
    about: [
      'Border width and padding are set as a percentage of the shorter side, so the preview matches the saved file. Corner radius runs from square to fully rounded, and the drop shadow adds a soft shadow below the picture. The area around the frame can be transparent or a color.',
      'Circle crops the center square of the photo into a round image, a common format for profile pictures and team pages. Use a border to make product photos and screenshots stand out in documents and slides. Save as PNG or WEBP to keep transparent corners; JPG fills them with white.',
    ],
    faq: [
      ['How do I add a white border to a photo?', 'Open the image, set Border width above zero, keep the Border color white, and click Download image.'],
      ['How do I crop an image into a circle?', 'Choose Circle as the Shape, keep the background Transparent, choose PNG, and download.'],
      ['Why are my rounded corners white?', 'JPG has no transparency, so cut-away corners become white. Choose PNG or WEBP to keep them transparent.'],
    ],
  },

  'image-compare': {
    title: 'Compare Two Images: Slider and Pixel Difference',
    desc: 'Compare two images with a before and after slider, side by side, or a pixel difference map with changed-pixel count and PSNR. Free, in your browser.',
    h1: 'Compare Two Images',
    intro: 'OneForAll Compare Images is a free online tool that shows the differences between two pictures, and it runs in your browser. You can drag a before and after slider, view the images side by side, or see a difference map that marks changed pixels in red with statistics. Both images stay on your device.',
    steps: [
      'Choose Image A (before) and Image B (after).',
      'Pick a view: Slider, Side by side or Difference.',
      'In Difference view, set the Difference threshold.',
      'Click Download difference image if you want to save the map.',
    ],
    about: [
      'The Difference view reports the percentage and number of changed pixels, the maximum and mean difference, and PSNR in decibels, a standard measure of how close two images are. Pixels that differ by more than the threshold (0-128) are shown in red over a faded copy of image A.',
      'Use it to check how much a compression setting changed a photo, spot edits between two versions of a design, run visual checks of screenshots, or show retouching with a before and after slider. If the images have different sizes, B is scaled to the size of A and a note tells you so.',
    ],
    faq: [
      ['How do I find the differences between two images?', 'Load both images and choose Difference. Changed pixels are marked in red, with a count and percentage above.'],
      ['Can I make a before and after slider?', 'Yes. The Slider view lets you drag a divider across the two images, or move it with the arrow keys.'],
      ['Do the images need the same size?', 'No. If they differ, image B is scaled to match image A for the comparison.'],
    ],
  },

  'image-to-svg': {
    title: 'Image to SVG Converter: Vectorize PNG and JPG',
    desc: 'Convert PNG or JPG to SVG by tracing it into vector paths. Presets for logos, black and white and detailed art, color and detail controls. Free, in browser.',
    h1: 'Convert Image to SVG',
    intro: 'OneForAll Image to SVG is a free online vectorizer that runs in your browser. It traces a PNG, JPG or other bitmap into scalable SVG paths, with presets for logos, black and white art and detailed images, and shows the vector next to the original. Tracing happens on your device.',
    steps: [
      'Choose an image to vectorize.',
      'Pick a Preset such as Logo / flat art or Black & white.',
      'Adjust Colors, Detail and Trace resolution while watching the preview.',
      'Click Download SVG.',
    ],
    about: [
      'Presets are Balanced, Detailed, Smooth, Curvy, Sharp corners, Posterized, Logo / flat art, Black & white, Grayscale and Artistic. You can set 2 to 64 colors, a detail level, and a trace resolution from 200 to 2000 px. Keep original dimensions makes the SVG the same size as the source, and Remove background shape drops a full-canvas background layer.',
      'Vectorizing works well for logos, icons, line drawings, signatures and flat illustrations, for example to get a scalable logo for print or a cutting machine. Photos rarely vectorize well and can produce very large files; the tool warns you when the SVG goes over 2 MB.',
    ],
    faq: [
      ['How do I convert a PNG logo to SVG?', 'Open the logo, choose the Logo / flat art preset, adjust Colors until it looks right, and click Download SVG.'],
      ['Can I convert a photo to SVG?', 'You can, but photos turn into many paths and large files. The tool works well on logos, icons and drawings with few colors.'],
      ['How do I get a black and white SVG?', 'Choose the Black & white preset, which traces the image with only black and white.'],
    ],
  },

  'exif-viewer': {
    title: 'EXIF Viewer: See Photo Metadata and GPS Location',
    desc: 'View EXIF metadata in photos: camera, lens, settings, date taken, GPS location, XMP and IPTC. Supports JPG, HEIC, PNG, WEBP and TIFF. Free, in browser.',
    h1: 'EXIF Viewer Online',
    intro: 'OneForAll EXIF / Metadata Viewer is a free online tool that shows all the hidden data stored in a photo, and it runs in your browser. It lists the camera, lens, exposure settings, date taken, GPS coordinates, XMP and IPTC fields and any embedded thumbnail. The file is read entirely on your device.',
    steps: [
      'Choose a photo.',
      'Read the summary of format, dimensions, camera, date taken and GPS location.',
      'Open the sections below for every EXIF, XMP, IPTC and color profile field.',
      'Click Copy as JSON or Download JSON to save the data.',
    ],
    about: [
      'The viewer reads JPG, PNG, WEBP, HEIC, AVIF, TIFF and GIF files. It decodes EXIF (camera, lens, shutter speed, aperture, ISO, focal length, dates), GPS with latitude, longitude and altitude, XMP (shown raw as well), IPTC captions and keywords, ICC color profiles and PNG text chunks. Maker notes are listed by size but not decoded.',
      'Check a photo before you share it to see if it reveals where it was taken, or use it to confirm the camera settings of a shot, the date a picture was taken, or the software that edited it. When GPS is found, you can open the spot on OpenStreetMap; this link is opened only if you click it.',
    ],
    faq: [
      ['How do I see the EXIF data of a photo?', 'Choose the photo and the metadata appears right away, grouped into sections such as EXIF, GPS and XMP.'],
      ['How can I tell where a photo was taken?', 'If the photo has a GPS location, the viewer shows the coordinates and an Open in OpenStreetMap button.'],
      ['Is my photo uploaded to read the metadata?', 'No. The file is read in your browser and nothing is sent to a server.'],
    ],
  },

  'change-dpi': {
    title: 'Change Image DPI to 300 Without Changing Pixels',
    desc: 'Set the DPI of JPG and PNG images to 300, 72 or any value without resampling. See the print size in inches and cm. Free, lossless, in your browser.',
    h1: 'Change Image DPI',
    intro: 'OneForAll Change Image DPI is a free online tool that sets the DPI (dots per inch) of JPG and PNG files, and it runs in your browser. It changes only the resolution value in the file header, so the pixels and quality stay exactly the same, and it shows the print size the new DPI gives.',
    steps: [
      'Choose your JPG or PNG images.',
      'Pick a DPI preset such as 300, or type a Custom DPI.',
      'Check the print size shown in inches and centimeters.',
      'Click Change DPI and download the updated files.',
    ],
    about: [
      'Presets are 72, 96, 150, 200, 300 and 600 DPI, and you can enter any value from 1 to 65535. Each file in the list shows its current size and DPI. For JPG and PNG the change is lossless; other formats such as WEBP, BMP, GIF, AVIF or HEIC are converted to PNG or JPG first.',
      'Print shops, publishers and online forms often ask for 300 DPI images. DPI does not change how many pixels a picture has; it only tells printers how large to print it. A 3000 x 2000 px photo at 300 DPI prints at 10 x 6.67 inches.',
    ],
    faq: [
      ['How do I change an image to 300 DPI?', 'Add the image, click the 300 preset, and click Change DPI. The pixels are not changed.'],
      ['Does changing DPI reduce quality?', 'No. For JPG and PNG only the DPI value in the header changes; the image data is copied as is.'],
      ['Does changing DPI change the file dimensions?', 'No. The width and height in pixels stay the same; only the print size changes.'],
    ],
  },

  'passport-photo': {
    title: 'Passport Photo Maker: 2x2 Inch and 35x45 mm',
    desc: 'Make passport and visa photos for the US, UK, EU, India, Canada and more. Auto face placement, background change and 4x6 print sheets. Free, in browser.',
    h1: 'Passport Photo Maker',
    intro: 'OneForAll Passport Photo Maker is a free online tool that crops a portrait to official passport, visa and ID photo sizes, and it runs in your browser. It places your head on size guides automatically, can replace the background with white or light blue, and makes a 300 DPI print sheet for 4x6 in, 5x7 in or A4 paper.',
    steps: [
      'Choose a well-lit, front-facing portrait with a plain background.',
      'Pick the Document size, such as USA passport / visa (2x2 in) or a 35 x 45 mm format.',
      'Drag and zoom so the head sits between the guides, and tick Replace background (AI) if needed.',
      'Choose a Print sheet size and click Create photo + print sheet.',
    ],
    about: [
      'Presets cover USA passport and visa (2 x 2 in), India passport (35 x 45 mm) and India visa / OCI, UK, EU and Schengen, Australia and Japan (35 x 45 mm), Canada (50 x 70 mm), China (33 x 48 mm), Malaysia (35 x 50 mm) and a custom size. Guides mark the top of the head and the allowed chin range for each document.',
      'Face detection positions the photo for you, and Replace background (AI) separates you from the background and fills it with white, off-white, light blue or any color. The AI models download once and run on your device. Requirements change, so check your government\'s current rules before printing.',
      'You get two JPG files at 300 DPI: the single photo and a print sheet with cut lines, laid out to fit as many photos as possible. Print the sheet at 100% (actual size) at home or at a photo shop.',
    ],
    faq: [
      ['How do I make a 2x2 passport photo at home?', 'Choose USA passport / visa (2x2 in), line up your head with the guides, and click Create photo + print sheet. Print the sheet at actual size on 4x6 photo paper.'],
      ['Can I change the background to white?', 'Yes. Tick Replace background (AI) and choose White. The person is cut out on your device and placed on the new color.'],
      ['How many photos fit on a 4x6 sheet?', 'The tool shows the count for your size and sheet. Six 2x2 inch photos fit on a 4x6 sheet.'],
      ['Is my photo uploaded?', 'No. Cropping, face detection and background replacement all run in your browser.'],
    ],
  },

  'image-to-ascii': {
    title: 'Image to ASCII Art Converter: Text Art from Photos',
    desc: 'Turn any picture into ASCII text art. Choose the width, character set and contrast, add color, and copy or download as TXT, HTML or PNG. Free, in browser.',
    h1: 'Image to ASCII Art',
    intro: 'OneForAll Image to ASCII Art is a free online converter that turns a picture into text art made of characters, and it runs in your browser. You set the width in characters, the character set and the contrast, optionally keep the colors, and copy the text or download it as TXT, HTML or PNG.',
    steps: [
      'Choose an image.',
      'Set the Width (characters) and pick a Characters set.',
      'Adjust Contrast, and tick Dark background, Invert or Color as you like.',
      'Click Copy text, or download as .txt, .html or .png.',
    ],
    about: [
      'Width runs from 20 to 300 characters. Character sets are Standard, Detailed (70 levels), Blocks, Simple, Binary, Braille dots and Custom, where you type your own characters from light to dark. The aspect ratio is corrected for character shape so the art is not stretched.',
      'Color mode keeps the original color of each character in the HTML and PNG downloads. Plain text works in code comments, README files, chat messages and terminal banners; a narrow width of 60 to 80 characters fits most chat windows and code editors.',
    ],
    faq: [
      ['How do I turn a picture into ASCII art?', 'Choose the image, adjust the width and character set until it looks right, and click Copy text.'],
      ['Can ASCII art be in color?', 'Yes. Tick Color (HTML/PNG) and download the .html or .png file; plain .txt files cannot hold color.'],
      ['Which images work well?', 'Pictures with strong contrast and a simple background, such as portraits, logos and silhouettes. Raise Contrast if the result looks flat.'],
    ],
  },

  'tiff-psd-converter': {
    title: 'TIFF, PSD and TGA Converter: Convert to JPG or PNG',
    desc: 'Convert TIFF, multi-page TIFF, Photoshop PSD and TGA files to JPG, PNG or WEBP, export PSD layers, or make TIFFs from images. Free, in your browser.',
    h1: 'TIFF, PSD and TGA Converter',
    intro: 'OneForAll TIFF, PSD and TGA Converter is a free online tool that opens TIFF, Photoshop PSD and Targa files and converts them to JPG, PNG or WEBP, and it runs in your browser. It handles multi-page TIFFs, can export each PSD layer as a PNG, and can also turn ordinary images into TIFF files.',
    steps: [
      'Choose TIFF / PSD / TGA to JPG, PNG, or Images to TIFF.',
      'Add your files.',
      'Pick the output format and options, such as All pages or PSD layers.',
      'Click Convert or Create TIFF and download the results.',
    ],
    about: [
      'Multi-page TIFFs can be converted page by page or just the first page. PSD files are converted from their saved composite image, which is what Photoshop shows; tick the layer option to also get every layer as its own PNG. Adjustment layers and effects are only approximated if the PSD was saved without Maximize compatibility. PSB files are not supported.',
      'The Images to TIFF mode makes one multi-page TIFF from several images in the order you set, or one TIFF per image, with Deflate (lossless) or no compression. Use it to open scans, print files and game textures on devices without Photoshop, or to deliver TIFFs to a print shop.',
    ],
    faq: [
      ['How do I convert a TIFF to JPG?', 'Keep the first mode selected, add the TIFF file, choose JPG under Convert to, and click Convert.'],
      ['Can I open a PSD without Photoshop?', 'Yes. Add the PSD to see its size and layer count, then convert it to PNG or JPG. You can also export each layer as a PNG.'],
      ['Can I combine images into one multi-page TIFF?', 'Yes. Choose Images to TIFF, add the images in order, keep One multi-page TIFF, and click Create TIFF.'],
    ],
  },

  'collage-maker': {
    title: 'Photo Collage Maker: Grid and Freeform Layouts',
    desc: 'Make a photo collage free in your browser. Pick a grid layout or scattered photos, set spacing, rounded corners and background, export up to 4320 px.',
    h1: 'Photo Collage Maker',
    intro: 'OneForAll Photo Collage Maker is a free online tool that arranges photos into grid or scattered layouts, and it runs in your browser. You pick a layout and shape, drag photos to swap or reposition them, set spacing, rounded corners and background, and download a high-resolution collage. Photos stay on your device.',
    steps: [
      'Choose two or more photos (up to 30).',
      'Pick a layout thumbnail, or Scattered for a freeform look.',
      'Drag photos to swap them or move them inside their frame, and click a photo to zoom or remove it.',
      'Set the Shape, Spacing, Background and Width, then click Download collage.',
    ],
    about: [
      'Grid layouts are generated for the number of photos you add, including rows, columns and layouts with one large hero photo. Shapes include Square 1:1, Portrait 4:5, 3:4 and 2:3, Story 9:16, Landscape 4:3 and 3:2, Wide 16:9, and A4 portrait or landscape. Spacing, rounded corners and a colored or transparent background finish the look.',
      'Scattered mode lays photos out like prints on a table, with a photo frame, frame color, shadow, size and rotation for each photo, and a Shuffle positions button. Export at 1080 px for social media, 2160 px, 3240 px or 4320 px for print, as JPG, PNG or WEBP.',
    ],
    faq: [
      ['How do I make a photo collage?', 'Add your photos, click a layout, drag photos into the frames you want, and click Download collage.'],
      ['How many photos can a collage have?', 'Up to 30 photos. Layouts adapt to the number you add.'],
      ['Can I make a collage for an Instagram story?', 'Yes. Choose the Story 9:16 shape and the 1080 px width.'],
    ],
  },

  'social-image-resizer': {
    title: 'Social Media Image Resizer: Instagram, YouTube, X',
    desc: 'Resize photos for Instagram, YouTube, Facebook, X, LinkedIn, Pinterest, TikTok and WhatsApp in one go. Crop to fill with face focus or fit with blur.',
    h1: 'Social Media Image Resizer',
    intro: 'OneForAll Social Media Image Resizer is a free online tool that resizes and crops images to the recommended sizes for Instagram, YouTube, Facebook, X, LinkedIn, Pinterest, TikTok, WhatsApp and more, and it runs in your browser. You tick the sizes you need and every image is made in all of them at once.',
    steps: [
      'Choose one or more images.',
      'Tick the platform sizes you need, such as Instagram Story / Reel or YouTube Thumbnail.',
      'Choose Crop to fill with a Keep in view focus, or Fit whole image with a blurred or colored background.',
      'Click Create images and download them as a ZIP.',
    ],
    about: [
      'Presets include Instagram posts (1080 x 1080, 1080 x 1350, 1080 x 1440), Story and Reel (1080 x 1920), YouTube thumbnail (1280 x 720) and channel banner (2560 x 1440), Facebook post and cover, X post and header, LinkedIn post and banners, Pinterest pins, TikTok cover, WhatsApp DP (640 x 640) and Status, Twitch banner and Open Graph share images. You can add a custom size too.',
      'Crop to fill keeps the center, top, bottom, left, right or the faces in view; Faces (automatic) uses an on-device face detection model that downloads once. Fit whole image keeps the entire picture and fills the gaps with a blurred copy or a color. A preview shows every size before you export as JPG, PNG or WEBP.',
    ],
    faq: [
      ['What size should an Instagram post be?', 'This tool uses 1080 x 1080 for square, 1080 x 1350 for portrait 4:5 and 1080 x 1920 for Stories and Reels.'],
      ['How do I resize a photo for a YouTube thumbnail?', 'Tick YouTube Thumbnail (1280 x 720), choose Crop to fill or Fit whole image, and click Create images.'],
      ['Can I fit a whole photo without cropping it?', 'Yes. Choose Fit whole image; empty space is filled with a blurred version of the photo or a color you pick.'],
    ],
  },

  'screenshot-beautifier': {
    title: 'Screenshot Beautifier: Add Background, Shadow, Frame',
    desc: 'Make screenshots look polished with gradient backgrounds, padding, shadows, rounded corners and window, browser or phone frames. Paste with Ctrl+V. Free.',
    h1: 'Screenshot Beautifier',
    intro: 'OneForAll Screenshot Beautifier is a free online tool that turns a plain screenshot into a polished image, and it runs in your browser. It adds a gradient, color or image background, padding, a soft shadow, rounded corners and a window, browser or phone frame, ready for social posts, docs and slides.',
    steps: [
      'Choose a screenshot, or paste one with Ctrl+V or Cmd+V.',
      'Pick a Background: Gradient, Colour, Image or None.',
      'Set the Padding, Shadow, Corner radius and Frame.',
      'Choose the Canvas shape and Export size, then click Download image.',
    ],
    about: [
      'Twelve gradient presets include Sunset, Ocean, Violet, Mint and Night, or use a solid color or your own background image. Frames are a plain window with traffic-light buttons, a browser with an address bar you can type into, and a phone, each in a light or dark style.',
      'Canvas shape can fit the screenshot automatically or use 16:9, 4:3, 3:2, 1:1, 4:5, 9:16 or 2:1, which suits X, LinkedIn and Instagram posts. Export at 1x or 2x for sharper results on high-resolution screens, as PNG, JPG or WEBP. Developers and makers use it for product updates, changelogs, tutorials and app store images.',
    ],
    faq: [
      ['How do I add a background to a screenshot?', 'Paste or choose the screenshot, pick a Gradient or Colour background, set some Padding, and click Download image.'],
      ['Can I add a browser window frame?', 'Yes. Choose Browser under Frame and type the address or title to show in the bar.'],
      ['Can I paste a screenshot directly?', 'Yes. Copy a screenshot to the clipboard and press Ctrl+V (Cmd+V on Mac) on the page.'],
    ],
  },

  'profile-picture-maker': {
    title: 'Profile Picture Maker: Circle Crop and New Background',
    desc: 'Make a profile picture for LinkedIn, WhatsApp or Discord. Circle or square crop, AI background removal, color or gradient background and a ring. Free.',
    h1: 'Profile Picture Maker',
    intro: 'OneForAll Profile Picture Maker is a free online tool for creating a profile photo or avatar, and it runs in your browser. It crops a photo to a circle, rounded or square shape, can remove the background with on-device AI and replace it with a color or gradient, adds a colored ring, and exports from 180 to 2048 px.',
    steps: [
      'Choose a photo.',
      'Pick the Shape and drag or zoom to frame your face.',
      'Choose a Background: Original, Colour, Gradient or Transparent.',
      'Add a Ring if you like, choose the Size, and click Download profile picture.',
    ],
    about: [
      'Changing the background uses a small AI model that is downloaded once and runs on your device, with an Any subject mode and a People mode. You can then fill the background with a solid color or a gradient, or keep it transparent. The ring adds a colored circle or border around the photo, up to 12% of the size.',
      'Sizes run from 180 x 180 to 2048 x 2048 px, which covers LinkedIn, WhatsApp, Discord, Slack, X, GitHub and most other sites. PNG and WebP keep the corners transparent; JPG fills them with white.',
    ],
    faq: [
      ['How do I make a round profile picture?', 'Choose your photo, keep the Circle shape, position your face, and download as PNG so the corners stay transparent.'],
      ['Can I change the background of my profile photo?', 'Yes. Choose Colour, Gradient or Transparent under Background, and the AI removes the original background on your device.'],
      ['What size should a profile picture be?', 'Most sites accept 400 x 400 px or larger. Choose 800 x 800 or 1080 x 1080 for a sharp result everywhere.'],
    ],
  },

  'pixelate-image': {
    title: 'Pixelate Image Online: Blur or Censor Parts of a Photo',
    desc: 'Hide parts of an image by pixelating, blurring or covering them with a solid color. Draw rectangles, ellipses or freehand. Free, metadata removed.',
    h1: 'Pixelate or Blur Part of an Image',
    intro: 'OneForAll Pixelate / Blur Area is a free online tool that hides parts of an image, and it runs in your browser. You drag over faces, names, number plates or anything private, and those areas are pixelated, blurred or covered with a solid color. The saved image is a new file with the hidden areas replaced for good.',
    steps: [
      'Choose an image.',
      'Pick a Draw shape: Rectangle, Ellipse or Freehand.',
      'Pick Hide with: Pixelate, Blur or Solid, and set the Strength or color.',
      'Drag over the areas to hide, then click Download image.',
    ],
    about: [
      'Pixelation suits faces, blur gives a softer look, and Solid fully replaces the area so nothing of the original remains. For passwords, account numbers, codes and names, Solid is the safest choice, because blur is the weakest way to hide text. Undo, Redo and Clear all let you correct mistakes.',
      'The download is a newly encoded image, so all metadata such as location, camera details and embedded thumbnails is removed as well. Use it to censor screenshots before sharing them, hide personal details on documents, or anonymize people in photos. Save as PNG, JPG or WEBP.',
    ],
    faq: [
      ['How do I pixelate part of a picture?', 'Choose Pixelate, drag a rectangle or ellipse over the area, and click Download image.'],
      ['What is the safest way to hide text in a screenshot?', 'Use Solid. Blurred or pixelated text can sometimes be guessed, while a solid block removes it completely.'],
      ['Can the hidden area be recovered from the saved image?', 'No. The covered pixels are replaced in a new image file, and the original metadata is not kept.'],
    ],
  },

  'color-palette': {
    title: 'Color Palette Generator from Image or a Base Color',
    desc: 'Extract a color palette from any image, or generate harmonious palettes from one color. Copy HEX, RGB, HSL, export CSS, SCSS, JSON and ASE. Free.',
    h1: 'Color Palette Generator',
    intro: 'OneForAll Color Palette Generator is a free online tool that builds color palettes, and it runs in your browser. It extracts the main 2 to 12 colors from a photo, or generates harmonies such as complementary, analogous and triadic from one base color, and exports the palette for design and code.',
    steps: [
      'Choose an image under From an image, or pick a base color under From a colour.',
      'Set the Number of colours, or choose a Colour harmony.',
      'Click any value to copy its HEX, RGB or HSL code.',
      'Click Download palette files for PNG, CSS, SCSS, JSON and ASE.',
    ],
    about: [
      'From an image finds the dominant colors and shows how much of the picture each one covers. From a colour builds Complementary, Analogous, Triadic, Split complementary, Tetradic, Square, Monochromatic or Tints and shades palettes, and Random colour gives you a fresh start. Click any swatch to build a harmony around it.',
      'Downloads include a labeled swatch PNG, CSS variables, Sass variables, JSON and an Adobe Swatch Exchange (ASE) file for Photoshop and Illustrator. Use it to pull a brand palette from a logo, match a website theme to a photo, or plan colors for a presentation.',
    ],
    faq: [
      ['How do I get a color palette from a picture?', 'Choose the image under From an image and set the number of colours. The main colors appear with their codes.'],
      ['Can I generate matching colors from one color?', 'Yes. Enter a base color and choose a harmony such as Complementary or Triadic.'],
      ['Can I use the palette in Photoshop or Illustrator?', 'Yes. Download the palette files and import the .ase file into the Swatches panel.'],
    ],
  },

  'round-corners': {
    title: 'Round Image Corners Online: Transparent PNG Output',
    desc: 'Round the corners of images or cut them into circles with a transparent background. Set radius in percent or pixels per corner, batch supported. Free.',
    h1: 'Round Image Corners',
    intro: 'OneForAll Round Image Corners is a free online tool that rounds the corners of pictures or cuts them into circles, and it runs in your browser. You set the radius in percent or pixels, for all corners or each one, keep the cut-away areas transparent, and process many images at once.',
    steps: [
      'Choose one or more images.',
      'Pick the Shape: Rounded corners or Circle.',
      'Set the Corner radius in Percent or Pixels, or untick Same radius on all corners to set each one.',
      'Choose the background and format, then click Download image.',
    ],
    about: [
      'Rounded corners are common for app icons, screenshots in slides, product images and website cards. Circle mode cuts the image into a round shape for avatars and team photos. The radius can be the same for all four corners or set separately for top left, top right, bottom right and bottom left.',
      'With a batch, the same settings apply to every image, and you can preview each one before saving. PNG and WEBP keep the corners transparent; JPG has no transparency, so the corners use the background color you choose.',
    ],
    faq: [
      ['How do I round the corners of an image?', 'Open the image, keep Rounded corners, drag the Corner radius slider, and download as PNG.'],
      ['Can I round only some corners?', 'Yes. Untick Same radius on all corners and set a different radius for each corner, including zero.'],
      ['Can I round the corners of many images at once?', 'Yes. Add several images and one click rounds all of them with the same settings, ready as a ZIP.'],
    ],
  },

  'sprite-sheet': {
    title: 'Sprite Sheet Maker and Splitter: CSS and JSON Atlas',
    desc: 'Pack images into a sprite sheet with CSS and TexturePacker JSON, or split a sprite sheet into frames by grid or automatic detection. Free, in browser.',
    h1: 'Sprite Sheet Maker and Splitter',
    intro: 'OneForAll Sprite Sheet Maker and Splitter is a free online tool for game and web developers that runs in your browser. It packs many images into one sprite sheet PNG with CSS classes and a JSON atlas, or cuts an existing sheet into separate frames by grid or by finding the sprites automatically.',
    steps: [
      'Choose Make a sprite sheet or Split a sheet into frames.',
      'Add your images, or the sprite sheet to split.',
      'Set the layout, padding and names, or the grid and detection options.',
      'Click Create sprite sheet or Split into frames and download the ZIP.',
    ],
    about: [
      'Making a sheet offers a Tight layout for the smallest sheet or an Even grid with a set number of columns, padding of 0 to 16 px, and an optional power-of-two size for game engines. You get the PNG, a CSS file with one class per sprite, and a TexturePacker hash JSON that works with Phaser, PixiJS, Godot and similar engines.',
      'Splitting cuts a sheet by columns and rows or by frame size, with offset and spacing, and can skip empty transparent frames. Automatic mode finds separate sprites on a transparent sheet, joins nearby parts and ignores small specks. Frames are saved as numbered PNG files.',
    ],
    faq: [
      ['How do I make a sprite sheet from images?', 'Choose Make a sprite sheet, add your images, pick a layout, and click Create sprite sheet. You get a PNG, CSS and JSON.'],
      ['How do I split a sprite sheet into frames?', 'Choose Split a sheet into frames, add the sheet, set the columns and rows or choose Automatically, and click Split into frames.'],
      ['Does the JSON work with Phaser or PixiJS?', 'Yes. The JSON uses the TexturePacker hash format that Phaser, PixiJS and many other engines can load.'],
    ],
  },

  'animated-image-converter': {
    title: 'GIF to WebP and APNG Converter: Animated Images',
    desc: 'Convert between GIF, animated WebP and APNG while keeping frame timing. Change speed, size, frame rate and looping. Batch convert free in your browser.',
    h1: 'Animated WebP, APNG and GIF Converter',
    intro: 'OneForAll Animated WebP / APNG Converter is a free online tool that converts animations between GIF, animated WebP and APNG, and it runs in your browser. Frame timing and loop count are kept, and you can change the speed, size, number of frames and looping. Files are converted on your device.',
    steps: [
      'Choose GIF, animated WebP or APNG files.',
      'Pick the format under Convert to.',
      'Adjust Speed, Maximum width, Frames, Frame limit and Looping if needed.',
      'Click Convert and download the animations.',
    ],
    about: [
      'Animated WebP often gives smaller files than GIF and is not limited to 256 colors, which helps websites load faster. APNG keeps full color and transparency. WebP can be lossy with a quality slider or lossless, and APNG can be reduced to 256 or 64 colors for smaller files. GIF output is limited to 256 colors per frame.',
      'Speed runs from 0.25x to 4x. Maximum width shrinks large animations without ever enlarging them, and keeping every 2nd, 3rd or 4th frame cuts file size while the total play time stays the same. Looping can match the original, loop forever, play once or play a set number of times. The original and new total sizes are shown after converting.',
    ],
    faq: [
      ['How do I convert a GIF to WebP?', 'Add the GIF, choose Animated WebP under Convert to, and click Convert.'],
      ['Can I convert an animated WebP back to GIF?', 'Yes. Add the WebP file and choose GIF. Colors are reduced to 256 per frame, as GIF requires.'],
      ['How do I speed up or slow down a GIF?', 'Choose a Speed from 0.25x (slower) to 4x (faster) and convert it to the same or another format.'],
    ],
  },

  'photo-filters': {
    title: 'Photo Filters Online: Vintage, Black and White, Sepia',
    desc: 'Apply photo filters in one click: vintage, black and white, sepia, noir, duotone, pencil sketch, vignette and film grain. Batch, full resolution, free.',
    h1: 'Photo Filters and Effects',
    intro: 'OneForAll Photo Filters and Effects is a free online tool that applies one-click looks to photos, and it runs in your browser. It offers filters such as Black and White, Vintage, Sepia, Noir, Teal and Orange, Duotone and Pencil Sketch, with an intensity slider, and applies them to one photo or a whole batch at full resolution.',
    steps: [
      'Choose one or more photos.',
      'Click a filter thumbnail to try it.',
      'Adjust Intensity, Extra vignette and Extra film grain, and press Hold to see original to compare.',
      'Click Download photo, or the Apply to button for a batch.',
    ],
    about: [
      'Filters include Black and White, Noir, Silver, Sepia, Vintage, Faded, Warm, Cool, Vivid, Dramatic, Cross Process, Lomo, Teal and Orange, Golden Hour, Cyanotype, Duotone (with your own shadow and highlight colors), Negative, Posterize, Pencil Sketch, Soft Glow, Sharpen, Film Grain and Vignette.',
      'Use it to give a set of photos the same look for a post, a website or an album. Each filter thumbnail is a preview of your own picture, and Intensity blends between the original and the full effect. Photos are saved at full resolution as JPG, PNG or WEBP.',
    ],
    faq: [
      ['How do I make a photo look vintage?', 'Choose the photo, click the Vintage filter, adjust Intensity, and download.'],
      ['Can I apply the same filter to many photos?', 'Yes. Add several photos and the button applies the chosen filter to all of them.'],
      ['Are filtered photos saved at full size?', 'Yes. Previews are smaller for speed, but the download is rendered at the original resolution.'],
    ],
  },

  'image-histogram': {
    title: 'Image Histogram Online: RGB, Exposure and Color Stats',
    desc: 'See RGB and luminance histograms of any image, with clipping and exposure warnings, average color, unique color count and transparency. Free, in browser.',
    h1: 'Image Histogram and Analyzer',
    intro: 'OneForAll Image Histogram and Analyzer is a free online tool that shows the color histogram and statistics of a picture, and it runs in your browser. It draws red, green, blue and luminance histograms, warns about clipped shadows and highlights, and reports the average color, unique color count and transparency.',
    steps: [
      'Choose an image.',
      'Toggle Luminance, Red, Green, Blue and Log scale to read the histogram.',
      'Review the exposure notes and the statistics table.',
      'Click Download histogram & data for a PNG chart, CSV and JSON.',
    ],
    about: [
      'The statistics table lists the mean, median, standard deviation, minimum and maximum for each channel. You also see the number of unique colors, semi-transparent and fully transparent pixels, and the share of pure black and pure white pixels. Warnings flag clipped highlights or shadows, a dark or very bright image, and low contrast.',
      'Photographers use it to check exposure, designers to confirm that an image is truly transparent or uses few colors, and developers to inspect test images. The CSV has 256 rows with red, green, blue and luminance counts, and the JSON holds the full statistics.',
    ],
    faq: [
      ['How do I check if a photo is overexposed?', 'Open it and look at the exposure notes. Clipped highlights means part of the image is pure white with lost detail.'],
      ['Can I count the colors in an image?', 'Yes. The Unique colours row shows how many different colors the image contains.'],
      ['Can I export the histogram data?', 'Yes. Download histogram & data gives a PNG chart, a 256-row CSV and a JSON file of statistics.'],
    ],
  },

  'contact-sheet': {
    title: 'Contact Sheet Maker: Photo Thumbnails to PDF',
    desc: 'Make a contact sheet of photo thumbnails with file names, sizes and page numbers. Save as PDF, JPG or PNG on A4, Letter and more. Free, in your browser.',
    h1: 'Contact Sheet Maker',
    intro: 'OneForAll Contact Sheet Maker is a free online tool that lays out many photos as a grid of thumbnails with their file names, and it runs in your browser. You set the page size, columns and rows, captions and title, and save the sheet as a PDF or as JPG or PNG images for review, proofing or printing.',
    steps: [
      'Choose your photos and drag them into order.',
      'Pick Save as: PDF, JPG images or PNG images.',
      'Set the Page size, Orientation, Columns, Rows and an optional Title.',
      'Choose captions and Print quality, then click Create contact sheet.',
    ],
    about: [
      'Page sizes are A4, Letter, Legal, A3, A5, Square and Screen 16:9, in portrait or landscape. Grids run up to 12 columns and 15 rows per page, and more photos simply continue on new pages. Captions can show the file name, dimensions and file size, with optional page numbers and a white or black background.',
      'Photographers send contact sheets to clients to pick favorites, and teams use them to review a shoot, catalog scans or print an index of a folder. Print quality can be 110 DPI for a small file to view on screen, 200 DPI, or 300 DPI for sharp prints.',
    ],
    faq: [
      ['How do I make a contact sheet of photos?', 'Add the photos, set the columns and rows, keep Save as PDF, and create the sheet.'],
      ['Can I print a contact sheet?', 'Yes. Choose A4 or Letter and the 300 DPI print quality, then print the PDF.'],
      ['Can the file names be shown under each photo?', 'Yes. Tick File name under Captions; you can add dimensions and file size too.'],
    ],
  },
};
