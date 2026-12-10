// Business document types for the Invoice Generator engine: labels, prefixes and which parts each type shows.
// Pure module (no DOM).

// fam groups types that share layout rules: quote + estimate, packing slip + delivery note.
export const TYPES = {
  invoice: { label: 'Invoice', title: 'Invoice', no: 'Invoice No.', prefix: 'INV', fam: 'invoice' },
  proforma: { label: 'Proforma invoice', title: 'Proforma Invoice', no: 'Proforma No.', prefix: 'PI', fam: 'proforma' },
  quote: { label: 'Quote', title: 'Quote', no: 'Quote No.', prefix: 'QT', fam: 'quote' },
  estimate: { label: 'Estimate', title: 'Estimate', no: 'Estimate No.', prefix: 'EST', fam: 'quote' },
  receipt: { label: 'Receipt', title: 'Receipt', no: 'Receipt No.', prefix: 'RCT', fam: 'receipt' },
  po: { label: 'Purchase order', title: 'Purchase Order', no: 'PO No.', prefix: 'PO', fam: 'po' },
  packing: { label: 'Packing slip', title: 'Packing Slip', no: 'Packing Slip No.', prefix: 'PS', fam: 'packing' },
  delivery: { label: 'Delivery note', title: 'Delivery Note', no: 'Delivery Note No.', prefix: 'DN', fam: 'packing' },
  credit: { label: 'Credit note', title: 'Credit Note', no: 'Credit Note No.', prefix: 'CN', fam: 'credit' },
};
export const typeOf = (kind) => TYPES[kind] || TYPES.invoice;
export const famOf = (kind) => typeOf(kind).fam;
// Prefixes the number is switched from when the type changes (QUO, REC: older versions of this tool).
export const PREFIX_RE = /^(INV|PI|QT|QUO|EST|RCT|REC|PO|PS|DN|CN)(?=[-/])/;
export const renumber = (number, kind) => (PREFIX_RE.test(number || '') ? number.replace(PREFIX_RE, typeOf(kind).prefix) : number);

export const hasPrices = (kind) => famOf(kind) !== 'packing';
export const canHourly = (kind) => ['invoice', 'proforma', 'quote'].includes(famOf(kind));
/** Label of the second date, or '' when the type has none. */
export const dueLabel = (kind) => ({ invoice: 'Due date', proforma: 'Valid until', quote: 'Valid until', po: 'Delivery date' }[famOf(kind)] || '');
/** Heading of the client block ("to" fields). */
export const toLabel = (kind) => ({ invoice: 'Bill to', proforma: 'Bill to', quote: 'Prepared for', receipt: 'Received from', po: 'Vendor', packing: 'Ship to', credit: 'Customer' }[famOf(kind)]);
/** Label of the optional reference field (stored in s.po). */
export const refLabel = (kind) => ({ receipt: 'For invoice / ref.', po: 'Quote / Ref.', packing: 'Order No.' }[famOf(kind)] || 'PO / Ref.');
export const refField = (kind) => ({ receipt: 'Invoice or reference (optional)', po: 'Supplier quote / reference (optional)', packing: 'Order number' }[famOf(kind)] || 'PO / reference (optional)');
export const dueDays = (kind) => ({ invoice: 14, proforma: 30, quote: 30, po: 14 }[famOf(kind)] || 0);
