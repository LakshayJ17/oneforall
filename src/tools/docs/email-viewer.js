// Email Viewer: open .eml and Outlook .msg, read them safely (remote images blocked), save attachments,
// convert to PDF / HTML / text, one file or a batch.
import { h, button, select, dropzone, results, createStatus, errorMessage, uniqueNamer } from '../../ui.js';
import { baseOf, safeName, yieldUI, put } from './_files-common.js';
import { parseMailFile, mailView, mailExports } from './_files-mail.js';

const ACCEPT = '.eml,.msg,.mht,.mhtml,.txt,message/rfc822,application/vnd.ms-outlook';
const KIND = { pdf: 'PDF', html: 'HTML', txt: 'Text', eml: 'EML' };

export async function mount(root) {
  const status = createStatus();
  const main = h('div', { class: 'fx-wrap' });
  const out = h('div', {});
  let items = []; // { file, mail, error }
  let cur = 0; let stack = []; let batchTo = 'pdf';

  const add = async (files) => {
    status.busy(`Reading ${files.length} file${files.length === 1 ? '' : 's'}...`);
    const bad = [];
    for (const [i, file] of files.entries()) {
      try { items.push({ file, mail: await parseMailFile(file) }); } catch (e) { bad.push(`${file.name}: ${errorMessage(e)}`); }
      if (i % 5 === 4) { status.progress((i + 1) / files.length, `Reading ${i + 1} of ${files.length}...`); await yieldUI(); }
    }
    if (bad.length) status.error(bad.slice(0, 4).join(' ') + (bad.length > 4 ? ` ...and ${bad.length - 4} more.` : '')); else status.clear();
    if (items.length) { if (items.length === files.length - bad.length) cur = 0; stack = []; render(); }
  };
  const reset = () => { items = []; cur = 0; stack = []; out.replaceChildren(); status.clear(); render(); };
  const dz = dropzone({ accept: ACCEPT, multiple: true, label: 'Drop .eml or .msg emails', hint: 'Open saved e-mails from Outlook, Thunderbird, Apple Mail or Gmail. Several files can be converted in one go.', onFiles: add });

  const exportOne = async (mail, name, kinds) => {
    try {
      status.busy('Converting...');
      const res = await mailExports(mail, safeName(baseOf(name), 'message'), kinds, { onProgress: (f) => status.progress(f, 'Building PDF...') });
      status.clear();
      put(out, results(res, { title: 'Your file is ready' }));
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { status.error(errorMessage(e)); }
  };
  const saveAtts = (mail, name) => {
    const uniq = uniqueNamer(); const list = [];
    const walk = (m, pre) => { for (const a of m.attachments) { if (a.bytes && !(a.inline && a.cid)) list.push({ name: uniq(pre + safeName(a.name, 'attachment')), blob: new Blob([a.bytes], { type: a.type }) }); if (a.parsed) walk(a.parsed, `${pre}${safeName(baseOf(a.name), 'message')} - `); } };
    walk(mail, '');
    if (!list.length) { status.info('This message has no attachments to save.'); return; }
    status.clear();
    put(out, results(list, { title: `${list.length} attachment${list.length === 1 ? '' : 's'}`, zipName: `${safeName(baseOf(name), 'message')}-attachments.zip` }));
  };
  const batch = async () => {
    try {
      const uniq = uniqueNamer(); const res = [];
      for (const [i, it] of items.entries()) {
        status.progress(i / items.length, `Converting ${i + 1} of ${items.length}...`);
        res.push(...(await mailExports(it.mail, uniq(safeName(baseOf(it.file.name), 'message')), [batchTo])));
        await yieldUI();
      }
      status.clear();
      put(out, results(res, { title: `${res.length} files ready`, zipName: `emails-${batchTo}.zip` }));
    } catch (e) { status.error(errorMessage(e)); }
  };

  function render() {
    if (!items.length) { put(main, dz); return; }
    const it = items[cur]; const top = stack.length ? stack[stack.length - 1] : { mail: it.mail, name: it.file.name };
    const open = (mail, name) => { stack.push({ mail, name }); out.replaceChildren(); render(); };
    const nAtt = top.mail.attachments.filter((a) => !(a.inline && a.cid)).length;
    put(main, 
      h('div', { class: 'fx-panel fx-row' },
        items.length > 1 ? h('div', { class: 'fx-grow' }, select(items.map((x, i) => [String(i), `${i + 1}. ${x.mail.subject || x.file.name}`]), String(cur), (v) => { cur = +v; stack = []; out.replaceChildren(); render(); })) : h('strong', { class: 'fx-grow', style: { overflowWrap: 'anywhere' } }, it.file.name),
        dropzone({ accept: ACCEPT, multiple: true, compact: true, label: 'Add files', onFiles: add }),
        button('Start over', reset, { variant: 'ghost', iconName: 'RotateCcw' })),
      h('div', { class: 'fx-panel' },
        stack.length ? h('div', { class: 'fx-row', style: { marginBottom: '10px' } }, button(`Back to ${stack.length > 1 ? stack[stack.length - 2].name : it.file.name}`, () => { stack.pop(); out.replaceChildren(); render(); }, { variant: 'ghost', iconName: 'ArrowLeft' }), h('span', { class: 'small muted' }, `Attached message: ${top.name}`)) : null,
        mailView(top.mail, { onOpen: open })),
      h('div', { class: 'fx-panel' },
        h('h3', {}, 'Save this message as'),
        h('div', { class: 'fx-row' },
          button('PDF', () => exportOne(top.mail, top.name, ['pdf']), { variant: 'primary', iconName: 'FileText' }),
          button('HTML', () => exportOne(top.mail, top.name, ['html']), { variant: 'secondary', iconName: 'FileCode' }),
          button('Text', () => exportOne(top.mail, top.name, ['txt']), { variant: 'secondary', iconName: 'FileType' }),
          top.mail.source === 'msg' ? button('EML', () => exportOne(top.mail, top.name, ['eml']), { variant: 'secondary', iconName: 'Mail' }) : null,
          nAtt ? button(`Attachments (${nAtt})`, () => saveAtts(top.mail, top.name), { variant: 'secondary', iconName: 'Paperclip' }) : null),
        items.length > 1 ? h('div', { class: 'fx-row', style: { marginTop: '14px' } }, h('span', {}, `Convert all ${items.length} messages to`), select(Object.entries(KIND), batchTo, (v) => { batchTo = v; }), button('Convert all', batch, { variant: 'primary', iconName: 'Zap' })) : null,
        h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'The PDF uses a clean reading layout: the header block, the message text and its inline images. Remote images are never downloaded.')));
  }
  render();
  root.append(main, status.el, out);
}
