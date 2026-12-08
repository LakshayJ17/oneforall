// Shared by the app (live pages) and build/site-plugin.js (prerendered HTML), so crawlers and visitors get the same text.
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fillN = (s, n) => String(s).replace(/\{n\}/g, n);

/** Section headings for a tool page, or for a conversion page when `conv` ({from, to}) is given. */
export const infoHeads = (name, conv) => (conv
  ? { how: `How to convert ${conv.from} to ${conv.to}`, about: `About ${conv.from} to ${conv.to} conversion` }
  : { how: `How to use ${name}`, about: `About ${name}` });

/** Summary, "How to", "About" and FAQ sections under a tool or conversion page. */
export function toolInfoHtml(s, name, conv) {
  if (!s) return '';
  const hd = infoHeads(name, conv);
  return '<section class="seo-info">'
    + `<div class="seo-block seo-wide"><h2>${esc(s.h1)}</h2><p class="seo-lead">${esc(s.intro)}</p></div>`
    + `<div class="seo-block"><h2>${esc(hd.how)}</h2><ol class="seo-steps">${s.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>`
    + `<div class="seo-block"><h2>${esc(hd.about)}</h2>${s.about.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`
    + faqHtml(s.faq)
    + '</section>';
}

/** FAQ block: question as h3, answer as a paragraph, always visible (easy to read and to quote). */
export function faqHtml(faq, n) {
  if (!faq || !faq.length) return '';
  return `<div class="seo-block seo-faq"><h2>Frequently asked questions</h2>${faq.map(([q, a]) => `<h3>${esc(fillN(q, n))}</h3><p>${esc(fillN(a, n))}</p>`).join('')}</div>`;
}

/** About page body. */
export function aboutHtml(about, n) {
  return `<p class="seo-lead">${esc(fillN(about.intro, n))}</p>`
    + about.sections.map(([hd, ps]) => `<div class="seo-block"><h2>${esc(hd)}</h2>${ps.map((p) => `<p>${esc(fillN(p, n))}</p>`).join('')}</div>`).join('');
}
