// Email Header Analyzer: route (Received chain), SPF / DKIM / DMARC / ARC verdicts and phishing signs from raw headers.
// Everything is parsed locally; no DNS lookups or other network requests.
import { h, button, input, formatBytes } from '../../ui.js';
import { card, debounce, msg, note, kids } from '../text/_email-common.js';
import { analyseHeaders, fmtDelay, isPrivateIp, kindOf, decodeWords } from '../text/_email-headers.js';

const SAMPLE = `Return-Path: <bounce-77@bulk-sender.example>
Received: from mx.example.net (localhost [127.0.0.1])
	by mailstore.example.net with LMTP id kq1x
	for <mark@example.net>; Mon, 09 Dec 2024 14:22:05 +0000
Received: from unknown (HELO account-verify.example) (203.0.113.66)
	by mx.example.net with SMTP; Mon, 09 Dec 2024 14:21:58 +0000
Received: from [10.0.0.5] (unknown [10.0.0.5])
	by relay.bulk-sender.example with ESMTP id 99AB;
	Mon, 09 Dec 2024 14:21:51 +0000
Authentication-Results: mx.example.net;
	spf=fail (domain of bulk-sender.example does not designate 203.0.113.66 as permitted sender) smtp.mailfrom=bounce-77@bulk-sender.example;
	dkim=fail (signature did not verify) header.d=account-verify.example header.s=default;
	dmarc=fail (p=REJECT) header.from=account-verify.example
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=account-verify.example; s=default; h=from:to:subject; bh=AAAA; b=BBBB
From: "security@yourbank.example.com" <alerts@account-verify.example>
Reply-To: <recover.team@mail-box.example.org>
To: mark@example.net
Subject: =?utf-8?Q?Action_required=3A_confirm_your_details?=
Date: Mon, 09 Dec 2024 14:21:49 +0000
MIME-Version: 1.0`;

const AUTH_NAME = { spf: 'SPF', dkim: 'DKIM', dmarc: 'DMARC', arc: 'ARC' };
const fmtTime = (ms) => (Number.isFinite(ms) ? new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }) : 'unknown time');

function authCard(key, a) {
  if (!a) return null;
  const k = kindOf(a.result);
  const extra = kids(
    key === 'spf' && a.domain ? `Domain checked: ${a.domain}` : null,
    key === 'dkim' && a.all && a.all.length ? `Signatures: ${a.all.map((x) => `${x.domain || '?'} (${x.result})`).join(', ')}` : null,
    key === 'dmarc' && a.domain ? `From domain: ${a.domain}${a.policy ? ` · policy: ${a.policy}` : ''}` : null,
    key === 'arc' && a.instances ? `${a.instances} forwarding step${a.instances === 1 ? '' : 's'} recorded${a.sealer ? `, last by ${a.sealer}` : ''}` : null);
  return h('div', { class: 'em-auth', 'data-auth': key, 'data-result': a.result },
    h('div', { class: 'em-auth-head' }, h('span', { class: 'em-auth-name' }, AUTH_NAME[key]), h('span', { class: `em-auth-res ${k}` }, a.result)),
    h('div', { class: 'em-auth-text' }, a.explain || ''),
    extra.map((x) => h('div', { class: 'em-muted', style: { overflowWrap: 'anywhere' } }, x)),
    a.detail ? h('div', { class: 'em-muted', style: { overflowWrap: 'anywhere' } }, a.detail) : null);
}

function hopView(x) {
  const delayCls = !Number.isFinite(x.delay) ? '' : x.delay < -60000 ? ' neg' : x.delay > 300000 ? ' slow' : '';
  const ipNote = x.fromIp ? `${x.fromIp}${isPrivateIp(x.fromIp) ? ' (private network)' : ''}` : '';
  const hostIsIp = x.fromHost && x.fromIp && x.fromHost.replace(/^\[(IPv6:)?|\]$/g, '') === x.fromIp;
  const fromLabel = hostIsIp ? '' : x.fromHost || x.fromRdns || (x.fromIp ? '' : 'unknown');
  return h('div', { class: 'em-hop', 'data-hop': x.n, 'data-delay-ms': Number.isFinite(x.delay) ? x.delay : '', 'data-from': x.fromHost, 'data-by': x.byHost, 'data-ip': x.fromIp },
    h('span', { class: 'em-hop-n' }, x.n),
    h('div', { class: 'em-hop-body' },
      h('div', { class: 'em-hop-title' }, x.fromHost || x.fromIp ? [fromLabel, ipNote && (fromLabel ? `[${ipNote}]` : ipNote)].filter(Boolean).join(' ') : 'Created', ' → ', x.byHost || 'unknown'),
      h('div', { class: 'em-hop-meta' }, kids(fmtTime(x.time), x.protocol && `with ${x.protocol}`, x.tls ? 'encrypted (TLS)' : x.protocol && !/^(HTTP|LMTP|local)$/i.test(x.protocol) ? 'no TLS noted' : null, x.fromRdns && x.fromRdns !== x.fromHost ? `reverse DNS ${x.fromRdns}` : null).join(' · '),
        ' ', h('span', { class: `em-delay${delayCls}`, title: x.n === 1 ? 'Time since the Date header' : 'Time since the previous hop' }, Number.isFinite(x.delay) ? `${x.delay >= 0 ? '+' : ''}${fmtDelay(x.delay)}` : '-')),
      h('details', { class: 'em-details' }, h('summary', {}, 'Raw header'), h('div', { class: 'em-mono', style: { fontSize: '12px' } }, x.raw))));
}

export async function mount(root) {
  const ta = h('textarea', { class: 'textarea tx-ta', spellcheck: 'false', placeholder: 'Paste the full headers here (in Gmail: ⋮ → Show original; in Outlook: File → Properties → Internet headers), or open / drop an .eml file.', 'aria-label': 'Email headers', oninput: () => later() });
  const info = h('div', { class: 'tx-stats' });
  const out = h('div', { class: 'em' });
  const fileIn = h('input', { type: 'file', accept: '.eml,.txt,.msg,message/rfc822,text/plain', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); } });

  async function openFile(f) {
    if (/\.msg$/i.test(f.name)) { info.textContent = 'Outlook .msg files keep headers in a different format. Open the message in Outlook, then File → Properties → Internet headers, and paste them here.'; return; }
    const buf = new Uint8Array(await f.slice(0, 4 * 1024 * 1024).arrayBuffer());
    let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
    // Only the header block is needed.
    const end = text.search(/\r?\n\r?\n/);
    ta.value = end > 0 ? text.slice(0, end) : text;
    info.textContent = `${f.name} · ${formatBytes(f.size)}`;
    run();
  }

  function run() {
    const text = ta.value;
    if (!text.trim()) { out.replaceChildren(); return; }
    const r = analyseHeaders(text);
    if (r.empty) { out.replaceChildren(card(msg('warn', 'No headers found', 'Headers look like "Name: value" lines, for example "From: ..." and "Received: ...".'))); return; }
    const s = r.summary;
    const fails = r.flags.filter((f) => f.kind === 'fail').length; const warns = r.flags.filter((f) => f.kind === 'warn').length;
    const verdict = fails ? `${fails} serious warning sign${fails === 1 ? '' : 's'}${warns ? ` and ${warns} more to check` : ''}` : warns ? `${warns} thing${warns === 1 ? '' : 's'} worth checking` : 'No warning signs';
    const dl = h('dl', { class: 'em-kv' });
    const row = (k, v, extra) => { if (v) dl.append(h('dt', {}, k), h('dd', { 'data-key': k }, v, extra || null)); };
    row('From', s.from); row('Sender', s.sender); row('Reply-To', s.replyTo); row('Return-Path', s.returnPath); row('To', s.to); row('Cc', s.cc); row('Delivered to', s.deliveredTo);
    row('Subject', s.subject); row('Date', s.date, Number.isFinite(r.dateMs) ? h('span', { class: 'em-muted' }, ` (${fmtTime(r.dateMs)})`) : null); row('Message-ID', s.messageId); row('Mail program', s.mailer); row('Originating IP', s.originatingIp);

    const hopsEl = r.hops.length ? h('div', { class: 'em-hops' }, r.hops.map(hopView)) : h('p', { class: 'em-note' }, 'No Received headers: the route cannot be traced. Paste the complete headers, not just From/To/Subject.');
    const totalTxt = Number.isFinite(r.total) ? `Total: ${fmtDelay(r.total)} ${r.totalFrom === 'date' ? 'from the Date header to final delivery' : 'from the first to the last server'} across ${r.hops.length} hop${r.hops.length === 1 ? '' : 's'}.` : '';

    const sigs = r.dkimSigs.length ? h('div', { class: 'em-table-wrap' }, h('table', { class: 'em-table' },
      h('thead', {}, h('tr', {}, ['Domain (d=)', 'Selector (s=)', 'Algorithm (a=)', 'Canonicalisation (c=)', 'Signed', 'Signed headers (h=)'].map((x) => h('th', {}, x)))),
      h('tbody', {}, r.dkimSigs.map((g) => h('tr', { 'data-dkim': g.d || '' }, h('td', { class: 'mono' }, g.d || '-'), h('td', { class: 'mono' }, g.s || '-'), h('td', { class: 'mono' }, g.a || '-'), h('td', { class: 'mono' }, g.c || 'simple/simple'),
        h('td', {}, g.t && /^\d+$/.test(g.t) ? fmtTime(+g.t * 1000) : '-'), h('td', { class: 'mono wrap' }, (g.h || '').split(':').join(', '))))))) : null;

    const search = input({ type: 'search', placeholder: 'Filter headers...', 'aria-label': 'Filter headers', style: { maxWidth: '320px' } });
    const tbody = h('tbody');
    const count = h('span', { class: 'em-muted' });
    const fill = () => {
      const q = search.value.trim().toLowerCase();
      const rows = r.headers.filter((x) => !q || x.name.toLowerCase().includes(q) || x.value.toLowerCase().includes(q));
      count.textContent = `${rows.length} of ${r.headers.length}`;
      tbody.replaceChildren(...rows.map((x) => { const dec = decodeWords(x.value); return h('tr', { 'data-name': x.name }, h('td', { class: 'mono em-hname' }, x.name), h('td', { class: 'mono wrap' }, x.value, dec !== x.value ? h('div', { class: 'em-muted', style: { fontFamily: 'var(--font)' } }, `Decoded: ${dec}`) : null)); }));
    };
    search.addEventListener('input', fill); fill();

    out.replaceChildren(...kids(
      card(h('div', { class: 'dv-head' }, h('h3', {}, 'Verdict'), h('span', { class: `dv-badge ${fails ? 'bad' : warns ? 'warn' : 'ok'}`, 'data-out': 'verdict' }, verdict)),
        h('div', { class: 'em-msgs', 'data-out': 'flags' }, r.flags.map((f) => { const m = msg(f.kind, f.title, f.detail); m.dataset.flag = f.title; return m; }))),
      card(h('h3', { class: 'em-h' }, 'Authentication'), h('div', { class: 'em-badges' }, ['spf', 'dkim', 'dmarc', 'arc'].map((k) => authCard(k, r.auth[k]))),
        r.auth.compauth ? h('div', { class: 'em-muted' }, `Microsoft composite authentication: ${r.auth.compauth.result}${r.auth.compauth.reason ? ` (reason ${r.auth.compauth.reason})` : ''}`) : null,
        note(r.auth.spf.source ? `Results as recorded by the receiving server (${r.auth.spf.source || r.auth.dmarc.source}). This tool reads them; it does not repeat the DNS checks.` : 'This tool reads the verdicts that mail servers wrote into the headers; it does not repeat the DNS checks.')),
      card(h('h3', { class: 'em-h' }, 'Summary'), dl),
      card(h('h3', { class: 'em-h' }, `Route (${r.hops.length} hop${r.hops.length === 1 ? '' : 's'})`), totalTxt ? h('div', { class: 'em-note', 'data-out': 'total', 'data-total-ms': r.total }, totalTxt) : null, hopsEl,
        r.hops.length ? note('Oldest hop first. Each server adds its own Received line, so only the hops added by servers you trust (usually your provider\'s, at the end) are reliable; earlier ones can be forged.') : null),
      sigs ? card(h('h3', { class: 'em-h' }, `DKIM signatures (${r.dkimSigs.length})`), sigs) : null,
      card(h('div', { class: 'dv-head' }, h('h3', {}, 'All headers'), count), search, h('div', { class: 'em-table-wrap' }, h('table', { class: 'em-table em-stack' }, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Value'))), tbody)))));
  }
  const later = debounce(run, 200);

  root.append(h('div', { class: 'em' },
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Headers'),
      h('span', {}, button('Open .eml', () => fileIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), fileIn),
      button('Sample', () => { ta.value = SAMPLE; info.textContent = ''; run(); }, { variant: 'ghost', iconName: 'Sparkles' }),
      button('Clear', () => { ta.value = ''; info.textContent = ''; run(); }, { variant: 'ghost', iconName: 'Eraser' })),
    ta, info, note('Headers are analysed on your device. Nothing is uploaded and no DNS lookups are made.')),
    out));
  ta.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); ta.classList.add('drag'); } });
  ta.addEventListener('dragleave', () => ta.classList.remove('drag'));
  ta.addEventListener('drop', (e) => { ta.classList.remove('drag'); const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); openFile(f); } });
}
