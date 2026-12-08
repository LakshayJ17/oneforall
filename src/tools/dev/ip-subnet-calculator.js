import { h, input, field, segmented, button, select } from '../../ui.js';
import { copyButton, card, muted, kids, textarea, debounce, downloadButton } from './_dev2-common.js';
import * as ip from './_dev2-ip.js';

const cidrOf = (b) => `${ip.fmt(b.v, b.addr)}/${b.prefix}`;

export async function mount(root) {
  const body = h('div', { class: 'd2-stack' });
  let tab = 'info';
  const tabs = segmented([['info', 'Subnet details'], ['split', 'Split into subnets'], ['range', 'Range → CIDR'], ['agg', 'Summarize / aggregate'], ['contains', 'Is IP in subnet?']], tab, (v) => { tab = v; show(); });
  root.append(h('div', { class: 'd2-stack' }, tabs, body));

  const kv = (pairs) => h('dl', { class: 'd2-kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const errEl = () => h('div', { class: 'dv-err', role: 'alert' });

  // ---- info ----
  const infoIn = input({ value: '192.168.1.130/26', placeholder: '192.168.1.10/24, 10.0.0.1 255.255.0.0 or 2001:db8::1/64', 'aria-label': 'IP address or CIDR', style: { fontFamily: 'var(--mono)' } });
  const infoOut = h('div', { class: 'd2-stack' });
  function renderInfo() {
    try {
      const d = ip.describe(ip.parseCidr(infoIn.value));
      const f = (n) => ip.fmt(d.v, n);
      const rows = d.v === 4 ? [
        ['Network (CIDR)', d.cidr], ['Address type', `${d.type} · Class ${d.cls}`], ['Subnet mask', `${ip.fmtV4(d.mask)}  (/${d.prefix})`], ['Wildcard mask', ip.fmtV4(d.wildcard)],
        ['Network address', f(d.network)], ['Broadcast address', d.prefix >= 31 ? '- (none for /31 and /32)' : f(d.broadcast)],
        ['Usable host range', `${f(d.firstHost)} - ${f(d.lastHost)}`], ['Usable hosts', ip.fmtCount(d.hosts)], ['Total addresses', ip.fmtCount(d.size)],
        ['Binary address', d.binary], ['Binary mask', d.maskBinary], ['Integer', d.decimal], ['Hex', d.hex], ['Reverse DNS (PTR)', d.ptr], ['IPv4-mapped IPv6', d.mapped],
      ] : [
        ['Network (CIDR)', d.cidr], ['Address type', d.type], ['Prefix length', `/${d.prefix}`], ['Compressed address', f(d.addr)], ['Expanded address', d.full],
        ['First address', f(d.network)], ['Last address', f(d.last)], ['Total addresses', ip.fmtCount(d.size)],
        d.prefix <= 64 ? ['/64 networks inside', ip.fmtCount(1n << BigInt(64 - d.prefix))] : null, ['Integer', d.decimal], ['Reverse DNS (PTR)', d.ptr],
      ];
      infoOut.replaceChildren(card(kv(rows), h('div', { class: 'd2-row' }, copyButton(() => rows.filter(Boolean).map(([k, v]) => `${k}: ${v}`).join('\n'), { label: 'Copy all', class: 'btn btn-secondary btn-sm' }))));
    } catch (e) { const el = errEl(); el.textContent = e.message; infoOut.replaceChildren(el); }
  }
  infoIn.addEventListener('input', debounce(renderInfo, 120));

  // ---- split ----
  const splitIn = input({ value: '10.0.0.0/22', 'aria-label': 'Network to split', style: { fontFamily: 'var(--mono)' } });
  const splitPrefix = input({ value: '24', type: 'number', min: 0, max: 128, 'aria-label': 'New prefix length', style: { maxWidth: '110px' } });
  const splitHosts = input({ type: 'number', min: 1, placeholder: 'e.g. 50', 'aria-label': 'Hosts needed per subnet', style: { maxWidth: '140px' } });
  const splitOut = h('div', { class: 'd2-stack' });
  let splitText = '';
  function renderSplit() {
    try {
      const base = ip.parseCidr(splitIn.value);
      const np = Number(splitPrefix.value);
      if (!Number.isInteger(np)) throw new Error('Enter the new prefix length.');
      const { count, list } = ip.split(base, np, 2048);
      const rows = list.map((b) => { const d = ip.describe(b); return [d.cidr, b.v === 4 ? `${ip.fmt(4, d.firstHost)} - ${ip.fmt(4, d.lastHost)}` : `${ip.fmt(6, d.network)} - ${ip.fmt(6, d.last)}`, b.v === 4 ? (np >= 31 ? '-' : ip.fmt(4, d.broadcast)) : '', ip.fmtCount(d.hosts)]; });
      splitText = ['Subnet,Range,Broadcast,Hosts', ...rows.map((r) => r.join(','))].join('\n');
      splitOut.replaceChildren(muted(`${ip.fmtCount(count)} subnets of /${np}${count > BigInt(list.length) ? `, showing the first ${list.length}` : ''}.`),
        h('div', { class: 'd2-grid-wrap' }, h('table', { class: 'dv-table d2-grid' }, h('thead', {}, h('tr', {}, ['Subnet', base.v === 4 ? 'Usable range' : 'Range', base.v === 4 ? 'Broadcast' : null, 'Hosts'].filter(Boolean).map((c) => h('th', {}, c)))),
          h('tbody', {}, rows.map((r) => h('tr', {}, r.filter((x, i) => base.v === 4 || i !== 2).map((c) => h('td', {}, c))))))));
    } catch (e) { const el = errEl(); el.textContent = e.message; splitOut.replaceChildren(el); }
  }
  splitHosts.addEventListener('input', () => {
    const n = Number(splitHosts.value);
    if (!(n > 0)) return;
    try {
      const base = ip.parseCidr(splitIn.value); const bits = ip.bitsOf(base.v);
      let hostBits = 0; const need = BigInt(Math.ceil(n)) + (base.v === 4 ? 2n : 0n);
      while ((1n << BigInt(hostBits)) < need) hostBits++;
      splitPrefix.value = String(Math.max(base.prefix, bits - hostBits)); renderSplit();
    } catch { /* shown by renderSplit */ }
  });
  [splitIn, splitPrefix].forEach((el) => el.addEventListener('input', debounce(renderSplit, 120)));

  // ---- range ----
  const rA = input({ value: '192.168.0.10', 'aria-label': 'First address', style: { fontFamily: 'var(--mono)' } });
  const rB = input({ value: '192.168.1.200', 'aria-label': 'Last address', style: { fontFamily: 'var(--mono)' } });
  const rOut = h('div', { class: 'd2-stack' });
  function renderRange() {
    try {
      const a = ip.parseAddr(rA.value); const b = ip.parseAddr(rB.value);
      if (a.v !== b.v) throw new Error('Both addresses must be IPv4 or both IPv6.');
      const list = ip.rangeToCidrs(a.v, a.addr, b.addr).map(cidrOf);
      rOut.replaceChildren(muted(`${ip.fmtCount(b.addr - a.addr + 1n)} addresses covered exactly by ${list.length} block${list.length > 1 ? 's' : ''}:`),
        h('pre', { class: 'dv-out' }, list.join('\n')), h('div', { class: 'd2-row' }, copyButton(() => list.join('\n'), { class: 'btn btn-secondary btn-sm' })));
    } catch (e) { const el = errEl(); el.textContent = e.message; rOut.replaceChildren(el); }
  }
  [rA, rB].forEach((el) => el.addEventListener('input', debounce(renderRange, 120)));

  // ---- aggregate ----
  const aggIn = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'Networks, one per line', placeholder: 'One network per line' });
  aggIn.value = '192.168.0.0/24\n192.168.1.0/24\n192.168.2.0/23\n10.1.0.0/16\n10.1.4.0/24';
  const aggOut = h('div', { class: 'd2-stack' });
  function renderAgg() {
    try {
      const lines = aggIn.value.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
      if (!lines.length) { aggOut.replaceChildren(); return; }
      const blocks = lines.map((l, i) => { try { return ip.parseCidr(l); } catch (e) { throw new Error(`Line ${i + 1}: ${e.message}`); } });
      const merged = ip.aggregate(blocks).map(cidrOf);
      const fam = new Set(blocks.map((b) => b.v));
      const sup = fam.size === 1 ? cidrOf(ip.supernet(blocks)) : null;
      aggOut.replaceChildren(...kids(
        h('div', {}, h('strong', {}, `Exact aggregate (${merged.length} block${merged.length > 1 ? 's' : ''})`), muted('Covers exactly the same addresses with the fewest routes.')),
        h('pre', { class: 'dv-out' }, merged.join('\n')), h('div', { class: 'd2-row' }, copyButton(() => merged.join('\n'), { class: 'btn btn-secondary btn-sm' })),
        sup ? h('div', {}, h('strong', {}, 'Smallest single supernet'), muted('One block containing all of them (may include extra addresses).'), h('div', { class: 'd2-big' }, sup)) : null));
    } catch (e) { const el = errEl(); el.textContent = e.message; aggOut.replaceChildren(el); }
  }
  aggIn.addEventListener('input', debounce(renderAgg, 150));

  // ---- contains ----
  const cNet = input({ value: '10.0.0.0/8', 'aria-label': 'Network', style: { fontFamily: 'var(--mono)' } });
  const cIps = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'Addresses to check, one per line' });
  cIps.value = '10.20.30.40\n11.0.0.1\n10.255.255.255\n10.4.0.0/16';
  const cOut = h('div', { class: 'dv-list' });
  function renderContains() {
    try {
      const net = ip.parseCidr(cNet.value);
      const rows = cIps.value.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
        try { const b = ip.parseCidr(l); const inside = ip.contains(net, b); return h('div', { class: 'd2-row' }, h('span', { class: `dv-badge ${inside ? 'ok' : 'bad'}` }, inside ? 'Inside' : 'Outside'), h('span', { class: 'dv-mono' }, l)); } catch (e) { return h('div', { class: 'd2-row' }, h('span', { class: 'dv-badge warn' }, 'Invalid'), h('span', { class: 'dv-mono' }, l)); }
      });
      cOut.replaceChildren(...rows);
    } catch (e) { const el = errEl(); el.textContent = e.message; cOut.replaceChildren(el); }
  }
  [cNet, cIps].forEach((el) => el.addEventListener('input', debounce(renderContains, 120)));

  const panels = {
    info: () => [card(field('IP address or CIDR block', infoIn, 'IPv4 or IPv6. A mask like 255.255.255.0 works too.'),
      h('div', { class: 'd2-chips' }, ['192.168.1.130/26', '10.0.0.0/8', '172.16.5.4/20', '2001:db8:abcd::1/48', 'fe80::1/64'].map((x) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { infoIn.value = x; renderInfo(); } }, h('code', {}, x))))), infoOut],
    split: () => [card(h('div', { class: 'd2-fields' }, field('Network', splitIn), field('New prefix length', splitPrefix), field('...or hosts per subnet', splitHosts)),
      h('div', { class: 'd2-row' }, downloadButton(() => splitText, 'subnets.csv', 'text/csv', 'Download CSV'))), splitOut],
    range: () => [card(h('div', { class: 'd2-fields' }, field('First address', rA), field('Last address', rB))), rOut],
    agg: () => [card(field('Networks (one per line)', aggIn)), aggOut],
    contains: () => [card(h('div', { class: 'd2-fields' }, field('Network', cNet)), field('Addresses or subnets to check', cIps)), cOut],
  };
  const renders = { info: renderInfo, split: renderSplit, range: renderRange, agg: renderAgg, contains: renderContains };
  function show() { body.replaceChildren(...panels[tab]()); renders[tab](); }
  show();
  void button; void select;
}
