// Worker: decompress a single .bz2 / .xz file off the main thread.
import { bunzip2, unxz } from './_docs2-decomp.js';

self.onmessage = (e) => {
  const { kind, buf } = e.data;
  try {
    const data = new Uint8Array(buf);
    const progress = (p) => self.postMessage({ progress: p });
    const out = kind === 'bzip2' ? bunzip2(data, progress) : unxz(data, progress);
    self.postMessage({ done: out.buffer }, [out.buffer]);
  } catch (err) {
    self.postMessage({ error: (err && err.message) || String(err) });
  }
};
