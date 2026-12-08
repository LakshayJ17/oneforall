// Equation editor data (symbol palette, examples) and exporters (SVG with embedded fonts, PNG, MathML).
import katexCss from 'katex/dist/katex.min.css?inline';
import { fontKey, inlineFonts } from './_latex-fonts.js';

/** Palette groups: [label, items]; item = [insert, preview?]. "{}" marks argument slots. */
export const PALETTE = [
  ['Greek', [
    '\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\varepsilon', '\\zeta', '\\eta', '\\theta', '\\vartheta', '\\iota', '\\kappa', '\\lambda', '\\mu', '\\nu', '\\xi',
    '\\pi', '\\varpi', '\\rho', '\\varrho', '\\sigma', '\\varsigma', '\\tau', '\\upsilon', '\\phi', '\\varphi', '\\chi', '\\psi', '\\omega',
    '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Xi', '\\Pi', '\\Sigma', '\\Upsilon', '\\Phi', '\\Psi', '\\Omega'].map((x) => [x])],
  ['Operators', [
    '+', '-', '\\pm', '\\mp', '\\times', '\\div', '\\cdot', '\\circ', '\\ast', '\\star', '\\dagger', '\\cup', '\\cap', '\\setminus', '\\oplus', '\\otimes', '\\odot',
    '\\wedge', '\\vee', '\\neg', '\\nabla', '\\partial', '\\infty', '\\hbar', '\\emptyset', '\\forall', '\\exists', '\\nexists', '\\in', '\\notin', '\\ni',
    '\\subset', '\\subseteq', '\\supset', '\\supseteq', '\\cdots', '\\ldots', '\\vdots', '\\ddots', '\\angle', '\\triangle', '\\prime', '^\\circ', '\\%'].map((x) => [x])],
  ['Relations', [
    '=', '\\neq', '<', '>', '\\leq', '\\geq', '\\ll', '\\gg', '\\approx', '\\cong', '\\equiv', '\\sim', '\\simeq', '\\propto', '\\perp', '\\parallel', '\\mid',
    '\\nmid', '\\models', '\\vdash', '\\prec', '\\succ', '\\preceq', '\\succeq', '\\doteq', '\\triangleq', '\\coloneqq', '\\asymp', '\\bowtie', '\\sqsubseteq'].map((x) => [x])],
  ['Arrows', [
    '\\to', '\\gets', '\\leftrightarrow', '\\Rightarrow', '\\Leftarrow', '\\Leftrightarrow', '\\mapsto', '\\uparrow', '\\downarrow', '\\updownarrow', '\\Uparrow', '\\Downarrow',
    '\\longrightarrow', '\\longleftarrow', '\\Longrightarrow', '\\Longleftrightarrow', '\\implies', '\\iff', '\\hookrightarrow', '\\rightleftharpoons', '\\leadsto', '\\nearrow', '\\searrow',
    '\\nwarrow', '\\swarrow'].map((x) => [x]).concat([['\\xrightarrow{}'], ['\\xleftarrow{}'], ['\\overset{}{\\rightarrow}']])],
  ['Fractions & roots', [
    ['\\frac{}{}'], ['\\dfrac{}{}'], ['\\tfrac{}{}'], ['\\cfrac{}{}'], ['\\sqrt{}'], ['\\sqrt[]{}'], ['{}^{}', 'x^{\\square}'], ['{}_{}', 'x_{\\square}'], ['{}_{}^{}', 'x_{\\square}^{\\square}'],
    ['\\binom{}{}'], ['\\overline{}'], ['\\underline{}'], ['{}\'', "x'"], ['{}\'\'', "x''"], ['e^{}'], ['10^{}'], ['\\log_{}'], ['\\left.{}\\right|_{}', '\\left.x\\right|_{\\square}']]],
  ['Sums & integrals', [
    ['\\sum'], ['\\sum_{}^{}'], ['\\prod_{}^{}'], ['\\coprod'], ['\\int'], ['\\int_{}^{}'], ['\\iint'], ['\\iiint'], ['\\oint'], ['\\lim_{ \\to }', '\\lim_{x\\to\\square}'],
    ['\\limsup'], ['\\liminf'], ['\\bigcup_{}'], ['\\bigcap_{}'], ['\\bigoplus'], ['\\max'], ['\\min'], ['\\sup'], ['\\inf'], ['\\log'], ['\\ln'], ['\\exp'], ['\\sin'], ['\\cos'],
    ['\\tan'], ['\\arcsin'], ['\\sinh'], ['\\det'], ['\\dim'], ['\\gcd'], ['\\mathrm{d}'], ['\\operatorname{}', '\\operatorname{op}']]],
  ['Matrices', [
    ['\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}'], ['\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}'],
    ['\\begin{Bmatrix} a & b \\\\ c & d \\end{Bmatrix}'], ['\\begin{matrix} a & b \\\\ c & d \\end{matrix}'],
    ['\\begin{pmatrix} a & b & c \\\\ d & e & f \\\\ g & h & i \\end{pmatrix}'], ['\\begin{pmatrix} x_1 \\\\ x_2 \\\\ \\vdots \\\\ x_n \\end{pmatrix}'],
    ['\\begin{cases} a & \\text{if } x > 0 \\\\ b & \\text{otherwise} \\end{cases}'], ['\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}'],
    ['\\begin{array}{cc} a & b \\\\ c & d \\end{array}'], ['\\begin{smallmatrix} a & b \\\\ c & d \\end{smallmatrix}']]],
  ['Accents & styles', [
    ['\\hat{}'], ['\\bar{}'], ['\\vec{}'], ['\\dot{}'], ['\\ddot{}'], ['\\tilde{}'], ['\\check{}'], ['\\breve{}'], ['\\widehat{}', '\\widehat{xy}'], ['\\widetilde{}', '\\widetilde{xy}'],
    ['\\overrightarrow{}', '\\overrightarrow{AB}'], ['\\overbrace{}^{}', '\\overbrace{x+y}^{\\square}'], ['\\underbrace{}_{}', '\\underbrace{x+y}_{\\square}'], ['\\cancel{}', '\\cancel{x}'],
    ['\\mathbf{}', '\\mathbf{A}'], ['\\boldsymbol{}', '\\boldsymbol{\\alpha}'], ['\\mathbb{}', '\\mathbb{R}'], ['\\mathcal{}', '\\mathcal{L}'], ['\\mathfrak{}', '\\mathfrak{g}'],
    ['\\mathrm{}', '\\mathrm{d}'], ['\\mathit{}', '\\mathit{x}'], ['\\mathsf{}', '\\mathsf{A}'], ['\\mathtt{}', '\\mathtt{A}'], ['\\text{}', '\\text{abc}'], ['\\color{red}{}', '\\color{red}{x}'],
    ['\\boxed{}', '\\boxed{x}']]],
  ['Brackets', [
    ['\\left( {} \\right)', '\\left(\\square\\right)'], ['\\left[ {} \\right]', '\\left[\\square\\right]'], ['\\left\\{ {} \\right\\}', '\\left\\{\\square\\right\\}'],
    ['\\left\\langle {} \\right\\rangle', '\\left\\langle\\square\\right\\rangle'], ['\\left| {} \\right|', '\\left|\\square\\right|'], ['\\left\\| {} \\right\\|', '\\left\\|\\square\\right\\|'],
    ['\\left\\lfloor {} \\right\\rfloor', '\\left\\lfloor\\square\\right\\rfloor'], ['\\left\\lceil {} \\right\\rceil', '\\left\\lceil\\square\\right\\rceil'],
    ['\\left. {} \\right|', '\\left.\\square\\right|'], ['\\big('], ['\\Big('], ['\\bigg('], ['\\langle'], ['\\rangle'], ['\\lfloor'], ['\\rfloor'], ['\\lceil'], ['\\rceil'], ['\\{'], ['\\}']]],
];

export const EXAMPLES = [
  ['Quadratic formula', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'],
  ['Euler\'s identity', 'e^{i\\pi} + 1 = 0'],
  ['Gaussian integral', '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}'],
  ['Taylor series', 'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}\\,(x-a)^n'],
  ['Bayes\' theorem', 'P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}'],
  ['Matrix product', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} \\begin{pmatrix} x \\\\ y \\end{pmatrix} = \\begin{pmatrix} ax + by \\\\ cx + dy \\end{pmatrix}'],
  ['Piecewise', '|x| = \\begin{cases} x & \\text{if } x \\ge 0 \\\\ -x & \\text{if } x < 0 \\end{cases}'],
  ['Derivative', 'f\'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}'],
  ['Maxwell (Gauss)', '\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}'],
];

/** LaTeX packages a formula needs when pasted into a real document (KaTeX has them built in). */
const NEEDS = [
  ['amsmath', /\\(?:text|dfrac|tfrac|cfrac|binom|dbinom|boxed|boldsymbol|implies|impliedby|iff|operatorname|overset|underset|xrightarrow|xleftarrow|iint|iiint|tag|eqref)\b|\\begin\{(?:[pbvBV]?matrix|cases|aligned|gathered|split|smallmatrix)\}/],
  ['amssymb', /\\(?:mathbb|mathfrak|varnothing|leqslant|geqslant|therefore|because|nexists|complement|square|blacksquare|lesssim|gtrsim|nleq|ngeq|nsubseteq|subsetneq|supsetneq|lll|ggg|circlearrowleft|circlearrowright|curvearrowleft|curvearrowright|checkmark|varkappa|digamma|beth|gimel|daleth|eth|hslash|Box|Diamond|mho|nmid|triangleq|leadsto)\b/],
  ['mathtools', /\\(?:coloneqq|eqqcolon|Coloneqq|coloneq|vcentcolon|dcases|mathclap|mathllap|mathrlap)\b|\\begin\{(?:dcases|rcases)\}/],
  ['cancel', /\\(?:cancel|bcancel|xcancel|cancelto)\b/],
  ['xcolor', /\\(?:color|textcolor|colorbox|fcolorbox)\b/],
];
export const packagesFor = (tex) => NEEDS.filter(([, re]) => re.test(tex)).map(([p]) => p);

/** Preview TeX for a palette item. */
export function previewOf([insert, preview]) {
  if (preview) return preview;
  return insert.replace(/\{\}/g, '{\\square}').replace(/\[\]/g, '[\\square]');
}

/** Friendly KaTeX error text. */
export function katexErrorText(e) {
  let m = String((e && e.message) || e).replace(/^KaTeX parse error:\s*/, '');
  const pos = /at position (\d+)/.exec(m);
  m = m.replace(/\s*at position \d+:.*$/s, '').replace(/\s*at end of input:.*$/s, ' at the end of the input');
  return { message: m, position: pos ? +pos[1] : null };
}

/** MathML string for the equation (valid XML, <math> root). */
export function mathml(katex, tex, display) {
  const html = katex.renderToString(tex, { displayMode: display, output: 'mathml', throwOnError: true, strict: 'ignore' });
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}`, 'text/html');
  const math = doc.querySelector('math');
  if (!math) throw new Error('Could not create MathML.');
  if (!display) math.removeAttribute('display');
  return new XMLSerializer().serializeToString(math);
}

/**
 * Lay out the equation off-screen, measure it and wrap it as a standalone SVG with KaTeX's CSS and the
 * fonts it uses inlined as data URIs (foreignObject). Returns { svg, width, height, host } (host is removed).
 */
export async function equationSvg(katex, tex, { display, size, color }) {
  const html = katex.renderToString(tex, { displayMode: display, output: 'html', throwOnError: true, strict: 'ignore' });
  const host = document.createElement('div');
  host.className = 'lx-eq-measure';
  Object.assign(host.style, { position: 'absolute', left: '-20000px', top: '0', display: 'inline-block', fontSize: `${size}px`, color, lineHeight: 'normal', whiteSpace: 'nowrap', padding: '0', margin: '0' });
  host.innerHTML = html;
  const disp = host.querySelector('.katex-display');
  if (disp) disp.style.margin = '0';
  document.body.append(host);
  try {
    try { await document.fonts.ready; } catch { /* ignore */ }
    // Fonts used by the glyphs → keys for inlining.
    const keys = new Set();
    for (const el of host.querySelectorAll('*')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
      const cs = getComputedStyle(el);
      keys.add(fontKey(cs.fontFamily.split(',')[0], cs.fontWeight, cs.fontStyle));
    }
    // Bounding box of everything, including parts that overflow their boxes (limits, tall delimiters).
    const hr = host.getBoundingClientRect();
    let l = hr.left, t = hr.top, r = hr.right, b = hr.bottom;
    // KaTeX draws roots and wide accents with very wide SVGs clipped by an overflow:hidden parent; clip like the browser does.
    const clipOf = (el) => {
      const q = el.getBoundingClientRect();
      let c = { left: q.left, top: q.top, right: q.right, bottom: q.bottom };
      for (let a = el.parentElement; a && a !== host; a = a.parentElement) {
        if (getComputedStyle(a).overflow === 'visible') continue;
        const ar = a.getBoundingClientRect();
        c = { left: Math.max(c.left, ar.left), top: Math.max(c.top, ar.top), right: Math.min(c.right, ar.right), bottom: Math.min(c.bottom, ar.bottom) };
      }
      return { ...c, width: c.right - c.left, height: c.bottom - c.top };
    };
    for (const el of host.querySelectorAll('*')) {
      const q = clipOf(el);
      if (q.width <= 0 || q.height <= 0) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
    const pad = Math.max(2, Math.round(size * 0.12));
    const width = Math.ceil(r - l + pad * 2);
    const height = Math.ceil(b - t + pad * 2);
    const offX = pad + (hr.left - l), offY = pad + (hr.top - t);
    const css = await inlineFonts(katexCss, keys, { firstSrcOnly: true });
    const body = [...host.childNodes].map((n) => new XMLSerializer().serializeToString(n)).join('');
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<title>${esc(tex)}</title>
<foreignObject x="0" y="0" width="${width}" height="${height}">
<div xmlns="http://www.w3.org/1999/xhtml" style="position:absolute;left:${offX.toFixed(2)}px;top:${offY.toFixed(2)}px;display:inline-block;margin:0;padding:0;font-size:${size}px;color:${esc(color)};line-height:normal;white-space:nowrap;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale"><style><![CDATA[${css.replace(/\]\]>/g, '')}
.katex-display{margin:0}]]></style>${body}</div>
</foreignObject>
</svg>`;
    return { svg, width, height, host };
  } finally {
    host.remove();
  }
}

/** Rasterise the SVG at `scale`. Falls back to html2canvas if the browser taints canvases drawn from foreignObject. */
export async function equationPng(katex, tex, opts) {
  const { svg, width, height } = await equationSvg(katex, tex, opts);
  const scale = opts.scale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  // Embedded fonts inside an SVG image can finish loading just after decode(); give them a moment.
  await new Promise((r) => setTimeout(r, 60));
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!opts.transparent) { ctx.fillStyle = opts.background || '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };
  draw();
  try {
    return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the PNG.'))), 'image/png'));
  } catch (e) {
    if (!/tainted|insecure|security/i.test(String(e && (e.name + e.message)))) throw e;
    return pngViaHtml2canvas(katex, tex, opts);
  }
}

async function pngViaHtml2canvas(katex, tex, { display, size, color, scale, transparent, background }) {
  const { default: html2canvas } = await import('html2canvas');
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'absolute', left: '-20000px', top: '0', display: 'inline-block', fontSize: `${size}px`, color, padding: `${Math.round(size * 0.15)}px`, background: transparent ? 'transparent' : (background || '#fff') });
  host.innerHTML = katex.renderToString(tex, { displayMode: display, output: 'html', throwOnError: true, strict: 'ignore' });
  document.body.append(host);
  try {
    const c = await html2canvas(host, { backgroundColor: transparent ? null : (background || '#fff'), scale, logging: false });
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the PNG.'))), 'image/png'));
  } finally { host.remove(); }
}
