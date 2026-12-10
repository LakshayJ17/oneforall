// "Load example" content for each business document type (Indian businesses, GST). Pure module.
import { typeOf, famOf } from './_doc-types.mjs';

const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const STUDIO = { fromName: 'Northwind Studio LLP', fromDetails: '45 Linking Road, Bandra West\nMumbai 400050, Maharashtra\naccounts@northwind.example | +91 98200 12345', fromTax: '27AAKFN1234M1Z2' };
const LUMEN = { toName: 'Lumen Health Private Limited', toDetails: '12 MG Road, Bengaluru 560001, Karnataka\nAttn: Priya Nair, Director', toTax: '29AABCL5678Q1Z9' };
const DECCAN = { fromName: 'Deccan Furniture Works', fromDetails: '21 FC Road, Shivajinagar\nPune 411004, Maharashtra\nsales@deccanfurniture.example | +91 98220 45678', fromTax: '27AAHFD4321K1Z7' };
const BANK = 'Bank: HDFC Bank, Bandra West branch\nA/c name: Northwind Studio LLP | A/c no.: 50200012345678 | IFSC: HDFC0000240\nUPI: northwind@hdfcbank';
const GST = { currency: 'INR', taxMode: 'gst', words: true };

/** Example state for a document type (merged over blank(kind) by the caller). */
export function example(kind) {
  const t = typeOf(kind);
  const num = (n) => `${t.prefix}-2026-${n}`;
  switch (famOf(kind)) {
    case 'invoice': return { ...STUDIO, ...LUMEN, ...GST, gstSplit: 'inter', number: num('041'), date: iso(), due: iso(15), po: 'LH/PO/2026/118',
      items: [{ desc: 'Website redesign: patient portal (fixed fee)', qty: 1, rate: 85000, disc: 0, tax: 18 }, { desc: 'Monthly maintenance and hosting (Oct to Dec 2026)', qty: 3, rate: 12000, disc: 0, tax: 18 }],
      paid: 25000, notes: 'Thank you for your business. Advance of Rs 25,000 received on 2 November 2026.', terms: `Payment due within 15 days.\n${BANK}` };
    case 'proforma': return { ...STUDIO, ...LUMEN, ...GST, gstSplit: 'inter', number: num('007'), date: iso(), due: iso(30), po: 'LH/RFQ/2026/22',
      items: [{ desc: 'Mobile app design: 24 screens, iOS and Android', qty: 1, rate: 140000, disc: 0, tax: 18 }, { desc: 'Clickable prototype and usability test (5 users)', qty: 1, rate: 35000, disc: 0, tax: 18 }],
      notes: 'This is a proforma invoice, not a tax invoice. A tax invoice will be issued when payment is received.', terms: `50% advance to start the work, balance on delivery.\n${BANK}` };
    case 'quote': return { ...STUDIO, ...LUMEN, ...GST, gstSplit: 'inter', number: num('019'), date: iso(), due: iso(30), hourly: true,
      items: [{ desc: 'UX research: stakeholder and patient interviews', qty: 12.5, rate: 2000, disc: 0, tax: 18 }, { desc: 'Design sprint workshop (2 days, 2 designers)', qty: 32, rate: 2000, disc: 0, tax: 18 }, { desc: 'Report and recommendations', qty: 6, rate: 2000, disc: 0, tax: 18 }],
      notes: 'Hours are estimates. We bill actual hours at the rates above and tell you before going more than 10% over.', terms: 'Valid for 30 days. 30% advance on acceptance.' };
    case 'receipt': return { ...DECCAN, ...GST, gstSplit: 'intra', toName: 'Aarav Mehta', toDetails: '7 Hill View, Baner\nPune 411045', number: num('0312'), date: iso(), payDate: iso(), payMethod: 'UPI', payRef: 'UPI 6034 8812 7741',
      items: [{ desc: 'Teak dining chair, cushioned seat', qty: 4, rate: 6500, disc: 0, tax: 18 }, { desc: 'Teak dining table, 6 seater (1800 x 900 mm)', qty: 1, rate: 28000, disc: 5, tax: 18 }],
      received: 0, notes: 'Thank you for shopping with us. Delivery within 7 working days.', terms: 'Goods once sold are exchangeable within 7 days with this receipt.' };
    case 'po': return { fromName: 'Lumen Health Private Limited', fromDetails: '12 MG Road, Bengaluru 560001, Karnataka\npurchase@lumenhealth.example | +91 80 4123 9876', fromTax: '29AABCL5678Q1Z9',
      toName: 'Deccan Furniture Works', toDetails: '21 FC Road, Shivajinagar\nPune 411004, Maharashtra', toTax: '27AAHFD4321K1Z7',
      shipName: 'Lumen Health Clinic, Whitefield', shipDetails: 'Plot 8, ITPL Main Road, Whitefield\nBengaluru 560066\nReceiving: Mr Suresh K, +91 98450 11223',
      ...GST, gstSplit: 'inter', number: num('118'), date: iso(), due: iso(14), payTerms: 'Net 30', po: 'DFW/Q/2026/88',
      items: [{ desc: 'Ergonomic office chair, mesh back, black', qty: 20, rate: 8500, disc: 0, tax: 18 }, { desc: 'Height adjustable standing desk, 1400 x 700 mm', qty: 10, rate: 21000, disc: 0, tax: 18 }],
      shipping: 6000, notes: 'Please quote the PO number on your invoice and delivery note.', terms: 'Deliver between 10 am and 5 pm on working days. Goods are subject to inspection on receipt. Payment 30 days from receipt of goods and a valid tax invoice.' };
    case 'packing': return { ...DECCAN, toName: 'Lumen Health Clinic, Whitefield', toDetails: 'Plot 8, ITPL Main Road, Whitefield\nBengaluru 560066\nAttn: Suresh K, +91 98450 11223', toTax: '',
      currency: 'INR', taxMode: 'gst', number: num('0451'), date: iso(), po: 'PO-2026-118', shipMethod: 'Blue Dart Surface', tracking: 'BD 7741 2290 11', packages: '40 cartons', weight: '612 kg',
      items: [{ desc: 'Ergonomic office chair, mesh back, black (boxed)', qty: 20, rate: 0, disc: 0, tax: 0 }, { desc: 'Standing desk frame, 1400 mm', qty: 10, rate: 0, disc: 0, tax: 0 }, { desc: 'Desk top, 1400 x 700 mm, oak finish', qty: 10, rate: 0, disc: 0, tax: 0 }],
      notes: 'Please check all cartons on arrival and note any damage on the courier copy.', terms: '' };
    case 'credit': return { ...STUDIO, ...LUMEN, ...GST, gstSplit: 'inter', number: num('004'), date: iso(), origNo: 'INV-2026-041', origDate: iso(-20),
      reason: 'Maintenance for December 2026 was cancelled at the client\'s request, so that month is credited.',
      items: [{ desc: 'Monthly maintenance and hosting (Dec 2026), cancelled', qty: 1, rate: 12000, disc: 0, tax: 18 }],
      notes: 'This credit will be adjusted against your next invoice.', terms: '' };
    default: return {};
  }
}
