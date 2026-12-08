// Minimal i18n: site chrome + tool catalogue. Tool internals stay in English.
import en from './i18n/en.js';

const loaders = import.meta.glob(['./i18n/*.js', '!./i18n/en.js']);

export const LANGS = [
  ['en', 'English'], ['hi', 'हिन्दी'], ['es', 'Español'], ['fr', 'Français'],
  ['de', 'Deutsch'], ['pt', 'Português'], ['id', 'Bahasa Indonesia'],
];

let lang = 'en';
let dict = en;

export const getLang = () => lang;

function pickInitial() {
  const url = new URLSearchParams(location.search).get('lang');
  const stored = localStorage.getItem('ofa-lang');
  const nav = (navigator.languages || [navigator.language || 'en']).map((l) => l.slice(0, 2).toLowerCase());
  const ok = (l) => l && LANGS.some(([k]) => k === l);
  if (ok(url)) { localStorage.setItem('ofa-lang', url); return url; }
  if (ok(stored)) return stored;
  return nav.find(ok) || 'en';
}

async function load(l) {
  if (l === 'en') return en;
  const loader = loaders[`./i18n/${l}.js`];
  if (!loader) return en;
  try { return (await loader()).default; } catch (e) { console.warn('Language load failed', e); return en; }
}

export async function initLang() {
  lang = pickInitial();
  dict = await load(lang);
  if (dict === en) lang = 'en';
  document.documentElement.lang = lang;
}

export async function setLang(l) {
  localStorage.setItem('ofa-lang', l);
  lang = l;
  dict = await load(l);
  document.documentElement.lang = l;
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);

/** UI string by key with {placeholders}. Falls back to English. */
export function t(key, vars) {
  const s = (dict.ui && dict.ui[key]) ?? en.ui[key] ?? key;
  return fill(s, vars);
}

/** Localized tool {name, desc, kw}. */
export function tTool(tool) {
  const loc = dict.tools && dict.tools[tool.id];
  return { name: loc?.name || tool.name, desc: loc?.desc || tool.desc, kw: `${tool.kw} ${loc?.kw || ''}` };
}

/** Localized category {name, blurb}. */
export function tCat(cat) {
  const loc = dict.cats && dict.cats[cat.id];
  return { name: loc?.name || cat.name, blurb: loc?.blurb || cat.blurb };
}
