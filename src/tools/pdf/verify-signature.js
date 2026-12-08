// Verify digital signatures in a PDF: recompute the signed byte-range digest and check the CMS signature.
import { h, icon, errorMessage, formatBytes } from '../../ui.js';
import { singleFileFlow } from './_pdf2-common.js';
import { card, badge, kv, fmtDate } from './_pdf5-ui.js';
import { verifyPdf } from './_pdf5-sign.js';

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a signed PDF',
    dropHint: 'Checks every digital signature locally in your browser.',
    onFile: async (file, area, { status }) => {
      status.busy('Checking signatures...');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-')) throw new Error('This file does not look like a valid PDF.');
      let sigs;
      try { sigs = await verifyPdf(bytes); } catch (e) { throw new Error(errorMessage(e)); }
      status.clear();
      area.replaceChildren(...report(sigs, bytes.length));
    },
  });
}

function report(sigs, fileSize) {
  if (!sigs.length) {
    return [card(null, h('div', { class: 'p5-empty' }, icon('FileX', 36), h('h3', {}, 'No digital signatures found'),
      h('p', {}, 'This PDF does not contain any cryptographic signature fields. A drawn or typed signature image is not a digital signature and cannot be verified.')))];
  }
  const valid = sigs.filter((s) => s.result.valid).length;
  const last = sigs[sigs.length - 1];
  const changedAfter = !last.coversWholeFile;
  const allOk = valid === sigs.length;
  const summary = h('div', { class: `p5-summary ${allOk && !changedAfter ? 'ok' : allOk ? 'warn' : 'bad'}` },
    icon(allOk && !changedAfter ? 'ShieldCheck' : allOk ? 'ShieldAlert' : 'ShieldX', 30),
    h('div', {},
      h('strong', {}, allOk ? (sigs.length === 1 ? 'The signature is valid' : `All ${sigs.length} signatures are valid`) : `${sigs.length - valid} of ${sigs.length} signature${sigs.length > 1 ? 's are' : ' is'} invalid`),
      h('div', {}, changedAfter
        ? `The file was changed after the last signature (${formatBytes(fileSize - last.signedLength)} added). Those later changes are not covered by any signature.`
        : allOk ? 'The document has not been modified since it was last signed.' : 'The document was modified after signing, or a signature is damaged.')));
  const trust = h('p', { class: 'p5-note' }, icon('Info', 15),
    ' Integrity check only: this tool confirms the signed bytes are unchanged and that the signature matches the embedded certificate. It does not check the certificate against a trust list (AATL/EUTL) or revocation (OCSP/CRL), so it cannot tell you whether the signer\'s identity was vouched for by a certificate authority. Use Adobe Acrobat for that.');
  return [summary, ...sigs.map((s) => sigCard(s, sigs.length)), trust];
}

function sigCard(s, total) {
  const r = s.result;
  const signer = r.signer || {};
  const now = new Date();
  const when = r.signingTime || s.mDate;
  const expiredNow = signer.notAfter && signer.notAfter < now;
  const expiredAtSigning = signer.notAfter && when && signer.notAfter < when;
  const notYetAtSigning = signer.notBefore && when && signer.notBefore > when;
  const badges = h('div', { class: 'p5-row p5-wrap' },
    r.valid ? badge('ok', 'Signature valid') : badge('bad', 'Signature invalid'),
    !s.structureOk ? badge('bad', 'Damaged byte range') : null,
    r.valid ? (s.coversWholeFile ? badge('ok', 'Covers the whole document') : badge('warn', total > 1 && s.revision < total ? 'Later revisions added' : 'Changed after signing')) : null,
    signer.selfSigned ? badge('warn', 'Self-signed certificate') : null,
    expiredAtSigning ? badge('bad', 'Certificate expired when signed') : notYetAtSigning ? badge('bad', 'Certificate not yet valid when signed') : expiredNow ? badge('warn', 'Certificate expired since') : null,
    r.hasTimestamp ? badge('info', 'Timestamped') : null,
  );
  const issuer = signer.selfSigned ? 'Itself (self-signed)' : signer.issuerName || signer.issuer;
  return card(`Signature ${s.revision}${total > 1 ? ` of ${total}` : ''}${s.fieldName ? ` · ${s.fieldName}` : ''}`,
    badges,
    !r.valid && r.reason ? h('p', { class: 'p5-reason' }, r.reason) : null,
    kv([
      ['Signed by', signer.name || s.name || 'Unknown'],
      ['Email', signer.email],
      ['Organization', signer.org],
      ['Issued by', issuer],
      ['Signing time', when ? fmtDate(when) + (r.signingTime ? '' : ' (claimed by the PDF, not signed)') : 'Not recorded'],
      ['Reason', s.reason],
      ['Location', s.location],
      ['Contact', s.contact],
      ['Certificate valid', signer.notBefore ? `${fmtDate(signer.notBefore)} → ${fmtDate(signer.notAfter)}` : ''],
      ['Format', `${s.subFilter || 'unknown'}${r.digestAlg ? ` · ${r.digestAlg}` : ''}`],
      ['Appearance', s.visible ? `Visible on page ${s.page}` : s.page ? `Invisible (page ${s.page})` : 'Invisible'],
      ['Signed bytes', s.signedLength ? `${formatBytes(s.signedLength)}${s.coversWholeFile ? ' (entire file)' : ''}` : ''],
    ]));
}
