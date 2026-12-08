import { h, input, field } from '../../ui.js';
import { copyButton, card, muted, kids } from './_dev2-common.js';
import { toSymbolic, toOctal, parseMode, toClauses, describe, warnings, applyUmask, PRESETS } from './_dev2-chmod.js';

export async function mount(root) {
  let mode = 0o644;
  let fileName = 'file.txt';
  const boxes = {};
  const BITS = { owner: [0o400, 0o200, 0o100], group: [0o040, 0o020, 0o010], others: [0o004, 0o002, 0o001] };
  const SPECIAL = [[0o4000, 'Setuid'], [0o2000, 'Setgid'], [0o1000, 'Sticky']];

  const mk = (bit, label) => { const c = h('input', { type: 'checkbox', 'aria-label': label, onchange: () => { mode = c.checked ? mode | bit : mode & ~bit; render('boxes'); } }); boxes[bit] = c; return c; };
  const table = h('table', { class: 'd2-perm' },
    h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Read'), h('th', {}, 'Write'), h('th', {}, 'Execute'))),
    h('tbody', {}, Object.entries(BITS).map(([who, bits]) => h('tr', {}, h('td', {}, who[0].toUpperCase() + who.slice(1)),
      bits.map((b, i) => h('td', {}, mk(b, `${who} ${['read', 'write', 'execute'][i]}`)))))));
  const specialRow = h('div', { class: 'd2-row' }, SPECIAL.map(([b, l]) => h('label', { class: 'check' }, mk(b, l), h('span', {}, l))));

  const octalIn = input({ 'aria-label': 'Octal', inputmode: 'numeric', maxlength: 5, style: { fontFamily: 'var(--mono)' }, oninput: () => fromText(octalIn, 'octal') });
  const symIn = input({ 'aria-label': 'Symbolic', style: { fontFamily: 'var(--mono)' }, oninput: () => fromText(symIn, 'sym') });
  const err = h('div', { class: 'dv-err', hidden: true });
  const nameIn = input({ value: fileName, 'aria-label': 'File name', oninput: () => { fileName = nameIn.value || 'file'; render('name'); } });
  const cmdEl = h('div', { class: 'd2-big' });
  const cmdSym = h('div', { class: 'dv-mono' });
  const descEl = h('div', { class: 'dv-list' });
  const warnEl = h('div', { class: 'dv-list' });
  const lsEl = h('div', { class: 'dv-mono' });

  function fromText(el, which) {
    const v = el.value.trim();
    if (!v) { err.hidden = true; return; }
    try {
      const p = parseMode(v, mode);
      mode = p.mode; err.hidden = true; render(which);
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  }
  const q = (s) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`);
  function render(skip) {
    for (const [bit, c] of Object.entries(boxes)) c.checked = (mode & Number(bit)) !== 0;
    if (skip !== 'octal') octalIn.value = toOctal(mode);
    if (skip !== 'sym') symIn.value = toSymbolic(mode, '').slice(0);
    cmdEl.textContent = `chmod ${toOctal(mode)} ${q(fileName)}`;
    cmdSym.textContent = `chmod ${toClauses(mode)} ${q(fileName)}`;
    lsEl.textContent = `${toSymbolic(mode, '-')}  (file)    ${toSymbolic(mode, 'd')}  (directory)`;
    descEl.replaceChildren(...describe(mode).map((l) => h('div', {}, l)));
    warnEl.replaceChildren(...warnings(mode).map((l) => h('div', { class: 'note warn' }, l)));
    renderUmask();
  }

  // umask helper
  let umask = 0o022;
  const umaskIn = input({ value: '022', 'aria-label': 'umask', maxlength: 4, style: { fontFamily: 'var(--mono)', maxWidth: '120px' }, oninput: () => { if (/^[0-7]{1,4}$/.test(umaskIn.value.trim())) { umask = parseInt(umaskIn.value.trim(), 8) & 0o777; renderUmask(); } } });
  const umaskOut = h('dl', { class: 'd2-kv' });
  function renderUmask() {
    const r = applyUmask(umask);
    const need = (~mode) & 0o777;
    umaskOut.replaceChildren(...kids(
      h('dt', {}, 'New files get'), h('dd', {}, `${toOctal(r.file)}  ${toSymbolic(r.file, '-')}`),
      h('dt', {}, 'New directories get'), h('dd', {}, `${toOctal(r.dir)}  ${toSymbolic(r.dir, 'd')}`),
      h('dt', {}, `umask for ${toOctal(mode & 0o777)}`), h('dd', {}, `${need.toString(8).padStart(3, '0')}  (directories; files never get execute by default)`)));
  }

  root.append(h('div', { class: 'd2-stack' },
    h('div', { class: 'dv-split' },
      card(h('h3', {}, 'Permissions'), h('div', { style: { overflowX: 'auto' } }, table), specialRow,
        h('div', { class: 'd2-fields' }, field('Octal', octalIn), field('Symbolic or ls -l', symIn, 'e.g. rwxr-xr-x, -rw-r--r--, u=rwx,g=rx, a+x')), err),
      card(h('h3', {}, 'Command'), field('File or directory name', nameIn),
        h('div', { class: 'd2-row' }, h('div', { class: 'd2-grow' }, cmdEl), copyButton(() => cmdEl.textContent, { class: 'btn btn-secondary btn-sm' })),
        h('div', { class: 'd2-row' }, h('div', { class: 'd2-grow' }, cmdSym), copyButton(() => cmdSym.textContent, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })),
        lsEl, descEl, warnEl)),
    card(h('h3', {}, 'Common permissions'), h('div', { class: 'd2-chips' }, PRESETS.map(([m, label]) => h('button', { type: 'button', class: 'd2-chip', title: label, onclick: () => { mode = m; render(); } }, h('code', {}, toOctal(m)), ` ${label}`)))),
    card(h('h3', {}, 'umask helper'), muted('The umask removes permissions from newly created files (starting from 666) and directories (starting from 777).'),
      field('umask', umaskIn), umaskOut)));
  render();
}
