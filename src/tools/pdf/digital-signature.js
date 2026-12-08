// Digital signature (PAdES / PKCS#7) - cryptographically sign a PDF with a .p12/.pfx certificate or a new
// self-signed certificate. Signing is an incremental update, so earlier signatures stay valid.
import { h, icon, button, field, segmented, checkbox, input, select, results, download, baseName, errorMessage } from '../../ui.js';
import { openPdfjs, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow } from './_pdf2-common.js';
import { card, badge, kv, fmtDate, pagePreview, drawPad, imageFileToEmbeddable, dragPointer } from './_pdf5-ui.js';
import { loadP12, createSelfSigned } from './_pdf5-crypto.js';
import { signPdf, findSignatures, displayDate } from './_pdf5-sign.js';

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF to sign',
    dropHint: 'Signed in your browser with your certificate. The file and key never leave your device.',
    onFile: (file, area, { reset, status }) => signFlow(file, area, reset, status),
  });
}

async function signFlow(file, area, reset, status) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await openPdfjs(bytes);
  const existing = await findSignatures(bytes).catch(() => []);

  const st = {
    identity: null,
    certMode: 'upload',
    reason: '', location: '', contact: '',
    visible: true,
    showName: true, showDate: true, showReason: true, showLocation: false,
    imageMode: 'none', image: null,
    border: true,
    subFilter: 'ETSI.CAdES.detached',
    page: 0,
    rect: null, // visible points, bottom-left origin
  };

  /* ---------------- Preview + draggable box ---------------- */
  let pageSize = { w: 612, h: 792 };
  const boxText = h('div', { class: 'p5-sigbox-text' });
  const boxImg = h('img', { class: 'p5-sigbox-img', alt: '' });
  const handle = h('div', { class: 'p2-sig-handle', title: 'Resize' });
  const box = h('div', { class: 'p2-sig p5-sigbox' }, boxImg, boxText, handle);

  const preview = pagePreview(pdf, {
    onRender(stage, idx, scale, size) {
      pageSize = size;
      if (!st.rect || st.page !== idx) {
        const w = Math.min(220, size.w * 0.4);
        const hh = Math.min(70, size.h * 0.15);
        st.rect = st.rect && st.page !== idx ? clampRect({ ...st.rect }, size) : { x: size.w - w - 36, y: 36, w, h: hh };
      }
      st.page = idx;
      if (st.visible) stage.append(box);
      placeBox();
    },
  });

  function clampRect(r, size = pageSize) {
    r.w = Math.max(40, Math.min(size.w, r.w));
    r.h = Math.max(16, Math.min(size.h, r.h));
    r.x = Math.max(0, Math.min(size.w - r.w, r.x));
    r.y = Math.max(0, Math.min(size.h - r.h, r.y));
    return r;
  }
  function placeBox() {
    if (!st.rect) return;
    const s = preview.scale;
    Object.assign(box.style, { left: `${st.rect.x * s}px`, top: `${(pageSize.h - st.rect.y - st.rect.h) * s}px`, width: `${st.rect.w * s}px`, height: `${st.rect.h * s}px` });
    box.classList.toggle('p5-noborder', !st.border);
    const lines = appearanceLines(new Date());
    boxText.replaceChildren(...lines.map((l) => h('div', {}, l)));
    boxText.style.fontSize = `${Math.max(6, Math.min(12, (st.rect.h - 6) / (Math.max(1, lines.length) * 1.25)) * s)}px`;
    boxImg.hidden = !st.image || st.imageMode === 'none';
    if (st.image && st.imageMode !== 'none') boxImg.src = st.image.url;
    box.classList.toggle('p5-hasimg', !boxImg.hidden && lines.length > 0);
  }
  box.addEventListener('pointerdown', (e) => {
    if (e.target === handle) return;
    e.preventDefault();
    const s = preview.scale;
    const r0 = { ...st.rect };
    dragPointer(e, (dx, dy) => { st.rect = clampRect({ ...r0, x: r0.x + dx / s, y: r0.y - dy / s }); placeBox(); });
  });
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const s = preview.scale;
    const r0 = { ...st.rect };
    dragPointer(e, (dx, dy) => {
      const w = Math.max(40, Math.min(pageSize.w - r0.x, r0.w + dx / s));
      const hh = Math.max(16, Math.min(r0.y + r0.h, r0.h + dy / s));
      st.rect = { x: r0.x, y: r0.y + r0.h - hh, w, h: hh };
      placeBox();
    });
  });

  function signerName() { return (st.identity && st.identity.info.name) || 'Your name'; }
  function appearanceLines(date) {
    return [
      st.showName ? `Digitally signed by ${signerName()}` : null,
      st.showDate ? `Date: ${displayDate(date)}` : null,
      st.showReason && st.reason ? `Reason: ${st.reason}` : null,
      st.showLocation && st.location ? `Location: ${st.location}` : null,
    ].filter(Boolean);
  }

  /* ---------------- Certificate panel ---------------- */
  const certSummary = h('div', { class: 'p5-certsum' });
  function showIdentity() {
    const i = st.identity && st.identity.info;
    if (!i) { certSummary.replaceChildren(); return; }
    const now = new Date();
    const expired = i.notAfter && i.notAfter < now;
    const notYet = i.notBefore && i.notBefore > now;
    certSummary.replaceChildren(
      h('div', { class: 'p5-row' }, icon('BadgeCheck', 18), h('strong', {}, i.name || i.subject),
        expired ? badge('bad', 'Expired') : notYet ? badge('warn', 'Not yet valid') : badge('ok', 'Ready'),
        i.selfSigned ? badge('warn', 'Self-signed') : null),
      kv([['Email', i.email], ['Organization', i.org], ['Issued by', i.selfSigned ? 'Itself (self-signed)' : i.issuerName || i.issuer], ['Valid', `${fmtDate(i.notBefore)} → ${fmtDate(i.notAfter)}`], ['Key', `${i.keyType} ${i.keyBits || ''}`.trim()]]));
    placeBox();
    updateSignBtn();
  }

  // Upload
  let p12File = null;
  const p12Name = h('span', { class: 'p5-muted' }, 'No file chosen');
  const p12Input = h('input', { type: 'file', accept: '.p12,.pfx,application/x-pkcs12', hidden: true, onchange: (e) => { p12File = e.target.files[0] || null; p12Name.textContent = p12File ? p12File.name : 'No file chosen'; e.target.value = ''; } });
  const p12Pw = input({ type: 'password', placeholder: 'Certificate password', autocomplete: 'off' });
  const uploadPane = h('div', { class: 'p5-stack' },
    h('div', { class: 'p5-row' }, button('Choose .p12 / .pfx', () => p12Input.click(), { variant: 'secondary', iconName: 'KeyRound' }), p12Name, p12Input),
    field('Password', p12Pw),
    button('Load certificate', async (e) => {
      if (!p12File) { status.error('Choose your .p12 or .pfx certificate file first.'); return; }
      const b = e.currentTarget; b.disabled = true;
      try {
        status.busy('Opening certificate...');
        st.identity = await loadP12(new Uint8Array(await p12File.arrayBuffer()), p12Pw.value);
        status.clear();
        showIdentity();
      } catch (err) { status.error(errorMessage(err)); } finally { b.disabled = false; }
    }, { variant: 'secondary', iconName: 'Unlock' }));

  // Create self-signed
  const cName = input({ placeholder: 'Full name', autocomplete: 'name' });
  const cEmail = input({ type: 'email', placeholder: 'name@example.com', autocomplete: 'email' });
  const cOrg = input({ placeholder: 'Optional' });
  const cCountry = input({ placeholder: 'e.g. US', maxlength: 2 });
  const cYears = select([['1', '1 year'], ['2', '2 years'], ['3', '3 years'], ['5', '5 years'], ['10', '10 years']], '3');
  const cPw = input({ type: 'password', placeholder: 'Protects the .p12 file', autocomplete: 'new-password' });
  const createPane = h('div', { class: 'p5-stack' },
    h('p', { class: 'p5-note' }, 'Creates a personal certificate in your browser. PDF readers will show the signature as valid but the signer as "unknown/untrusted", because no certificate authority vouches for it. Keep the downloaded .p12 to sign future documents with the same identity.'),
    field('Name', cName), field('Email', cEmail),
    h('div', { class: 'p5-grid2' }, field('Organization', cOrg), field('Country', cCountry)),
    h('div', { class: 'p5-grid2' }, field('Valid for', cYears), field('Password', cPw)),
    button('Create certificate', async (e) => {
      const name = cName.value.trim();
      if (!name) { status.error('Enter a name for the certificate.'); return; }
      if (cCountry.value.trim() && !/^[A-Za-z]{2}$/.test(cCountry.value.trim())) { status.error('Country must be a two-letter code such as US, IN or DE.'); return; }
      const b = e.currentTarget; b.disabled = true;
      try {
        status.busy('Generating a 2048-bit RSA key...');
        const { p12, identity } = await createSelfSigned({ name, email: cEmail.value.trim(), org: cOrg.value.trim(), country: cCountry.value.trim().toUpperCase(), years: +cYears.value, password: cPw.value });
        st.identity = identity;
        lastP12 = { p12, name };
        status.success('Certificate created. Download the .p12 to reuse it later.');
        showIdentity();
        dlP12.hidden = false;
      } catch (err) { status.error(errorMessage(err)); } finally { b.disabled = false; }
    }, { variant: 'secondary', iconName: 'BadgePlus' }));
  let lastP12 = null;
  const dlP12 = button('Download certificate (.p12)', () => lastP12 && download(new Blob([lastP12.p12], { type: 'application/x-pkcs12' }), `${lastP12.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'certificate'}.p12`), { variant: 'ghost', iconName: 'Download', hidden: true });

  const certBody = h('div', {}, uploadPane);
  const certCard = card('1 · Certificate',
    segmented([['upload', 'Use my .p12 / .pfx'], ['create', 'Create a new one']], st.certMode, (v) => { st.certMode = v; certBody.replaceChildren(v === 'upload' ? uploadPane : createPane); }),
    certBody, certSummary, dlP12);

  /* ---------------- Details ---------------- */
  const reasonIn = input({ placeholder: 'e.g. I approve this document', oninput: (e) => { st.reason = e.target.value; placeBox(); } });
  const locIn = input({ placeholder: 'e.g. Berlin, Germany', oninput: (e) => { st.location = e.target.value; placeBox(); } });
  const contactIn = input({ placeholder: 'Optional', oninput: (e) => { st.contact = e.target.value; } });
  const detailsCard = card('2 · Details', field('Reason', reasonIn), field('Location', locIn), field('Contact info', contactIn));

  /* ---------------- Appearance ---------------- */
  const pad = drawPad();
  const imgName = h('span', { class: 'p5-muted' }, '');
  const imgInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { st.image = await imageFileToEmbeddable(f); imgName.textContent = f.name; placeBox(); } catch (err) { status.error(errorMessage(err)); }
  } });
  const drawPane = h('div', { class: 'p5-stack' }, pad.el, h('div', { class: 'p5-row' },
    button('Use drawing', async () => { const png = await pad.toPng(); if (!png) { status.error('Draw your signature in the box first.'); return; } st.image = { ...png, type: 'png' }; placeBox(); }, { variant: 'secondary', iconName: 'Check' }),
    button('Clear', () => { pad.clear(); }, { variant: 'ghost', iconName: 'Eraser' })));
  const uploadImgPane = h('div', { class: 'p5-row' }, button('Choose image', () => imgInput.click(), { variant: 'secondary', iconName: 'ImagePlus' }), imgName, imgInput);
  const imgBody = h('div', {});
  const visOpts = h('div', { class: 'p5-stack' },
    h('p', { class: 'p5-note' }, 'Drag the box on the page preview to position it; drag the corner to resize. Use the arrows to pick another page.'),
    h('div', { class: 'p5-checks' },
      checkbox('Signer name', st.showName, (v) => { st.showName = v; placeBox(); }),
      checkbox('Date', st.showDate, (v) => { st.showDate = v; placeBox(); }),
      checkbox('Reason', st.showReason, (v) => { st.showReason = v; placeBox(); }),
      checkbox('Location', st.showLocation, (v) => { st.showLocation = v; placeBox(); }),
      checkbox('Border', st.border, (v) => { st.border = v; placeBox(); })),
    field('Signature image', segmented([['none', 'None'], ['draw', 'Draw'], ['upload', 'Upload']], st.imageMode, (v) => {
      st.imageMode = v;
      st.image = null;
      imgName.textContent = '';
      imgBody.replaceChildren(...(v === 'draw' ? [drawPane] : v === 'upload' ? [uploadImgPane] : []));
      placeBox();
    })),
    imgBody);
  const appearanceCard = card('3 · Appearance',
    segmented([['visible', 'Visible on page'], ['invisible', 'Invisible']], 'visible', (v) => {
      st.visible = v === 'visible';
      visOpts.hidden = !st.visible;
      if (st.visible) preview.refresh(); else box.remove();
    }),
    visOpts);

  /* ---------------- Advanced + sign ---------------- */
  const advCard = card('4 · Format',
    field('Signature format', select([['ETSI.CAdES.detached', 'PAdES baseline (ETSI.CAdES.detached), recommended'], ['adbe.pkcs7.detached', 'Adobe PKCS#7 detached (legacy readers)']], st.subFilter, (v) => { st.subFilter = v; }),
      'Both use SHA-256 and are accepted by Adobe Acrobat, Foxit and poppler.'));

  const signBtn = button('Sign PDF', doSign, { iconName: 'PenTool' });
  function updateSignBtn() { signBtn.disabled = !st.identity; signBtn.title = st.identity ? '' : 'Load or create a certificate first'; }
  updateSignBtn();

  const existingNote = existing.length
    ? h('div', { class: 'p5-note p5-note-info' }, icon('Info', 16), ` This PDF already has ${existing.length} signature${existing.length > 1 ? 's' : ''}. Your signature is appended as an incremental update, so ${existing.length > 1 ? 'they stay' : 'it stays'} valid.`)
    : null;

  async function doSign() {
    if (!st.identity) { status.error('Load or create a certificate first.'); return; }
    const i = st.identity.info;
    if (i.notAfter && i.notAfter < new Date()) { status.error('This certificate has expired. Signatures made with it will show as invalid in most readers.'); return; }
    signBtn.disabled = true;
    try {
      if (st.visible && st.imageMode === 'draw' && !st.image && pad.hasInk()) { const png = await pad.toPng(); if (png) st.image = { ...png, type: 'png' }; }
      const date = new Date();
      const visible = st.visible ? {
        pageIndex: st.page,
        rect: { ...st.rect },
        lines: appearanceLines(date),
        image: st.imageMode !== 'none' && st.image ? st.image.bytes : null,
        imageType: st.image ? st.image.type : undefined,
        border: st.border,
      } : false;
      if (visible && !visible.lines.length && !visible.image) { status.error('The visible signature is empty. Tick at least one line or add an image, or choose "Invisible".'); signBtn.disabled = false; return; }
      const out = await signPdf(bytes, { identity: st.identity, subFilter: st.subFilter, reason: st.reason.trim(), location: st.location.trim(), contact: st.contact.trim(), visible, date }, (m) => status.busy(m));
      status.success(`Signed by ${i.name || i.subject} on ${fmtDate(date)}.`);
      const res = results([{ blob: pdfBlob(out), name: `${baseName(file.name)}-signed.pdf`, note: 'digitally signed' }], { onReset: reset, title: 'Your signed PDF is ready' });
      res.append(h('p', { class: 'p5-note' }, 'Tip: don\'t edit the signed file. Any change after signing will be reported as tampering. Open it in Adobe Acrobat or the Verify Signature tool to check it.'));
      area.replaceChildren(res);
    } catch (err) {
      console.error(err);
      status.error(errorMessage(err));
      signBtn.disabled = false;
    }
  }

  const side = h('div', { class: 'p2-side' }, existingNote, certCard, detailsCard, appearanceCard, advCard, signBtn);
  area.replaceChildren(h('div', { class: 'p2-layout' }, preview.el, side));
  await preview.show(0);
  return () => { pad.destroy(); pdf.destroy(); };
}
