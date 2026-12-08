// SEO and GEO copy for the 3D tools. Checked against each tool's code.
export default {
  '3d-viewer': {
    title: 'STL Viewer Online: View OBJ, GLB, FBX and 3MF Models',
    desc: 'View STL, OBJ, GLB/glTF, PLY, FBX, 3MF, DAE and 3DS files in 3D in your browser. Measure size, volume and triangles, take screenshots. Free, no upload.',
    h1: '3D Model Viewer Online',
    intro: 'OneForAll 3D Model Viewer is a free online STL, OBJ and glTF viewer that runs in your browser. It opens STL, OBJ, GLB, glTF, PLY, FBX, 3MF, DAE and 3DS models, lets you rotate, pan and zoom, and shows the size, triangle count, surface area and volume. Models are opened on your device and not uploaded.',
    steps: [
      'Choose a 3D model, together with any MTL, BIN or texture files it uses.',
      'Drag to rotate, right-drag or Shift-drag to pan, and scroll to zoom.',
      'Change Lighting, Wireframe, Flat shading, Grid, Axes and colors as needed.',
      'Read the Model info panel, or click Screenshot to save a PNG.',
    ],
    about: [
      'Supported formats are STL, OBJ (with MTL and textures), GLB and glTF (with BIN and textures), PLY, FBX, 3MF, Collada DAE and 3DS. Select the companion files together with the model so materials and textures load. glTF files that use Draco compression are not supported.',
      'Model info lists the width, height and depth, triangles, vertices and surface area. For closed meshes it also shows the volume in your units and in cubic centimeters and confirms the mesh is watertight, which helps check a part before 3D printing. Pick mm, cm, m or in to match the unit the file was made in; most STL files use millimeters.',
      'Lighting modes are Studio, Soft, Dramatic, Surface normals and Clay (no textures). You can set the background and model color, show a grid and axes, and save a PNG screenshot of the current view.',
    ],
    faq: [
      ['How do I open an STL file without software?', 'Choose the STL file here and it opens in your browser as an interactive 3D view. Nothing needs to be installed.'],
      ['Can I check if my model is watertight before printing?', 'Yes. Model info shows Watertight: Yes for closed meshes, along with the volume. Open edges are reported as No.'],
      ['Why are the textures missing from my OBJ model?', 'Select the .mtl file and the texture images together with the .obj when you open it, so the viewer can find them.'],
      ['Is my 3D model uploaded?', 'No. The files are read in your browser, and companion files are linked locally without any network requests.'],
    ],
  },

  '3d-converter': {
    title: '3D Model Converter: STL to OBJ, OBJ to STL, GLB',
    desc: 'Convert 3D models between STL, OBJ, GLB, glTF and PLY. Opens FBX, 3MF, DAE and 3DS too. Change units, scale and up axis. Free, in your browser.',
    h1: '3D Model Converter',
    intro: 'OneForAll 3D Model Converter is a free online tool that converts 3D files between STL, OBJ, GLB, glTF and PLY, and it runs in your browser. It also reads FBX, 3MF, DAE and 3DS models, and can rescale, change units, swap the up axis and center the model while converting. Files stay on your device.',
    steps: [
      'Choose one or more 3D models, with any MTL, BIN or texture files they use.',
      'Pick the output format under Convert to.',
      'Set Scale, Units, Up axis, Position and Merge all parts if needed.',
      'Click Convert models and download the files or a ZIP.',
    ],
    about: [
      'Output formats are STL for 3D printing, OBJ with an MTL file, GLB (binary glTF), glTF with embedded data, and PLY. STL and PLY can be binary (smaller, recommended) or ASCII. STL and PLY keep geometry only, while OBJ, GLB and glTF also keep colors and textures where possible.',
      'Unit conversion rescales the model, for example inches to millimeters multiplies every size by 25.4, and units can be mm, cm, m or in. Up axis can switch Y-up to Z-up for 3D printing and CAD, or Z-up to Y-up for games and the web. Position can center the model at the origin or place it on the floor.',
      'Common jobs are STL to OBJ, OBJ to STL for slicers, GLB to STL for printing a game asset, and OBJ to GLB for web viewers. Each result shows the triangle count and size. Draco-compressed glTF files are not supported.',
    ],
    faq: [
      ['How do I convert STL to OBJ?', 'Add the STL file, choose OBJ + MTL under Convert to, and click Convert models.'],
      ['Can I convert a GLB file to STL for 3D printing?', 'Yes. Choose STL and, if the model was made Y-up, set Up axis to Y-up to Z-up so it lies correctly in your slicer.'],
      ['Can I convert inches to millimeters?', 'Yes. Set Units from in to mm and the model is scaled by 25.4 during conversion.'],
      ['Does converting to STL keep colors and textures?', 'No. STL stores geometry only. Choose OBJ, GLB or glTF to keep colors and textures where possible.'],
    ],
  },
};
