// Lazy access to the per-category SEO copy (one chunk per category) for the app.
const files = import.meta.glob(['./*.js', '!./index.js', '!./site.js', '!./render.js']);
const cache = {};

export async function loadSeo(name) {
  if (!cache[name]) cache[name] = files[`./${name}.js`] ? files[`./${name}.js`]().then((m) => m.default).catch(() => ({})) : Promise.resolve({});
  return cache[name];
}

/** SEO entry for a tool, or for a conversion page when `conv` is given; null if none. */
export async function seoFor(tool, conv) {
  return conv ? (await loadSeo('conversions'))[conv.slug] || null : (await loadSeo(tool.cat))[tool.id] || null;
}
