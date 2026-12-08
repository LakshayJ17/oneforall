// Vectorize image data with imagetracerjs off the main thread.
import ImageTracer from 'imagetracerjs';

self.onmessage = (e) => {
  const { id, width, height, data, options } = e.data;
  try {
    const svg = ImageTracer.imagedataToSVG({ width, height, data: new Uint8ClampedArray(data) }, options);
    self.postMessage({ id, svg });
  } catch (err) {
    self.postMessage({ id, error: (err && err.message) || String(err) });
  }
};
