// Business agreement templates (NDA, service, sales, partnership): the wording and the logic that assembles it.
// Pure module (no DOM) so it can be tested in Node. The UI is in _agreement-ui.js.
//
// build(kind, s) returns a document model:
//   { title, intro: [para], clauses: [{ heading, paras: [para] }], table?, signers: [{ heading, lines }], missing }
// A para is a string, or { text, items: [string] } for a lettered list. Empty form fields become "[Label]" and are
// counted in `missing`, so the user can see what is still to fill in.

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'SAR', 'NZD', 'ZAR', 'JPY', 'CHF', 'HKD', 'MYR', 'IDR', 'PHP', 'NGN', 'KES', 'PKR', 'BDT', 'LKR', 'NPR', 'BRL', 'MXN'];

export function money(n, currency) {
  const v = Number(n) || 0;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(v).replace(/ /g, ' ');
  } catch { return `${currency} ${v.toFixed(2)}`; }
}

/** "2026-12-10" -> "10 December 2026" (or "December 10, 2026" for US style). Anything else is returned as typed. */
export function fmtDate(iso, us = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '').trim();
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString(us ? 'en-US' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

const t = (x) => String(x ?? '').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${Number(n) === 1 ? one : many}`;
const num = (x, d = 0) => { const v = Number(x); return Number.isFinite(v) && v >= 0 ? v : d; };
/** Join names: "A", "A and B", "A, B and C". */
const joinAnd = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

export const blankParty = () => ({ name: '', kind: 'company', reg: '', regNo: '', address: '', signer: '', signerTitle: '', email: '' });

function common() {
  return {
    page: 'a4', style: 'serif', date: '', law: '', venue: '', disputes: 'courts',
    witnesses: false, extra: '',
  };
}

/** Shared context: placeholder tracking and party descriptions. */
function ctx(s) {
  let missing = 0;
  const v = (x, label) => { const y = t(x); if (y) return y; missing++; return `[${label}]`; };
  const us = s.page === 'letter';
  const party = (p, label) => {
    const name = v(p.name, `${label} name`);
    let desc;
    if (p.kind === 'individual') desc = `an individual${t(p.reg) ? ` resident in ${t(p.reg)}` : ''}`;
    else desc = `${p.kind === 'business' ? 'a business' : 'a company'} registered in ${v(p.reg, `${label} country or state of registration`)}${t(p.regNo) ? ` with registration number ${t(p.regNo)}` : ''}`;
    return `${name}, ${desc}, ${p.kind === 'individual' ? 'residing at' : 'with its address at'} ${v(p.address, `${label} address`).replace(/\s*\n\s*/g, ', ')}`;
  };
  return { v, us, party, get missing() { return missing; } };
}

function signer(p, role, c) {
  const name = t(p.name) || `[${role} name]`;
  const lines = p.kind === 'individual'
    ? [name, 'Signature: ______________________________', 'Date: ______________________________']
    : [`For and on behalf of ${name}`, 'Signature: ______________________________', `Name: ${t(p.signer) || '______________________________'}`, `Title: ${t(p.signerTitle) || '______________________________'}`, 'Date: ______________________________'];
  return { heading: role, lines };
}

function lawClause(s, c) {
  const law = c.v(s.law, 'governing law, e.g. India or the State of New York');
  const venue = c.v(s.venue, 'city for disputes');
  const paras = [`This Agreement is governed by and will be interpreted in accordance with the laws of ${law}.`];
  if (s.disputes === 'arbitration') {
    paras.push('If a dispute arises out of or in connection with this Agreement, the parties will first try in good faith to settle it by negotiation between people with authority to settle it.');
    paras.push(`Any dispute that is not settled within 30 days after one party notifies the other of it will be finally resolved by arbitration before a sole arbitrator appointed by agreement of the parties or, failing agreement, under the arbitration law of ${law}. The seat of arbitration is ${venue} and the language of the arbitration is English. The award is final and binding on the parties.`);
    paras.push('Nothing in this clause stops a party from asking a court for urgent interim relief.');
  } else if (s.disputes === 'mediation') {
    paras.push(`If a dispute arises out of or in connection with this Agreement, the parties will first try in good faith to settle it by negotiation and, if that fails within 30 days, by mediation in ${venue} with a mediator they agree on. Mediation costs are shared equally.`);
    paras.push(`If the dispute is not settled within 60 days after the mediator is appointed, the courts of ${venue} have exclusive jurisdiction over it. Nothing in this clause stops a party from asking a court for urgent interim relief.`);
  } else {
    paras.push(`The courts of ${venue} have exclusive jurisdiction over any dispute arising out of or in connection with this Agreement.`);
  }
  return { heading: 'Governing law and disputes', paras };
}

function generalClause({ assignNote = '' } = {}) {
  return {
    heading: 'General',
    paras: [
      'Entire agreement. This Agreement is the entire agreement between the parties about its subject and replaces all earlier discussions, proposals and agreements about it.',
      'Changes. Any change to this Agreement must be in writing and signed by all parties.',
      `Assignment. No party may assign or transfer its rights or obligations under this Agreement without the prior written consent of the other ${assignNote || 'party'}.`,
      'Severability. If any part of this Agreement is found invalid or unenforceable, the rest of it stays in force, and the invalid part is to be read as modified to the minimum extent needed to make it enforceable.',
      'No waiver. A failure or delay in exercising a right is not a waiver of it, and a single exercise of a right does not prevent its further exercise.',
      'Notices. Notices under this Agreement must be in writing and delivered by hand, by courier or by email to the address or email address of the receiving party given in this Agreement, or to another address that party notifies. An email notice is treated as received when sent, unless the sender receives a delivery failure message.',
      'Counterparts and electronic signature. This Agreement may be signed in counterparts and by electronic signature, and each signed counterpart is an original.',
    ],
  };
}

function extraClause(s) {
  const x = t(s.extra);
  return x ? { heading: 'Additional terms', paras: x.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean) } : null;
}

function forceMajeure() {
  return {
    heading: 'Events outside a party\'s control',
    paras: ['A party is not responsible for a delay or failure to perform its obligations (other than an obligation to pay money) caused by events outside its reasonable control, such as natural disasters, epidemics, war, riots, government action, or failures of public utilities or networks. The affected party must notify the other party promptly and take reasonable steps to limit the effect. If the event continues for more than 60 days, either party may end this Agreement by written notice.'],
  };
}

/* ------------------------------------------------------------------ */
/* NDA                                                                 */
/* ------------------------------------------------------------------ */

const nda = {
  title: 'Non-Disclosure Agreement',
  roles: (s) => (s.mutual === 'one-way' ? ['Disclosing Party', 'Receiving Party'] : ['First Party', 'Second Party']),
  blank: () => ({ ...common(), a: blankParty(), b: blankParty(), mutual: 'mutual', purpose: '', termYears: 2, survivalYears: 3, tradeSecrets: true, nonSolicit: false, nonSolicitMonths: 12, returnDays: 14 }),
  sample: () => ({
    ...nda.blank(), date: '2026-12-10', law: 'India', venue: 'Bengaluru',
    a: { name: 'Lumen Health Private Limited', kind: 'company', reg: 'India', regNo: '', address: '12 MG Road, Bengaluru 560001, India', signer: 'Priya Nair', signerTitle: 'Director', email: 'legal@lumenhealth.example' },
    b: { name: 'Northwind Labs LLP', kind: 'business', reg: 'India', regNo: '', address: '45 Linking Road, Mumbai 400050, India', signer: 'Aarav Mehta', signerTitle: 'Designated Partner', email: 'aarav@northwind.example' },
    purpose: 'evaluating a possible partnership to build a patient appointment app',
  }),
  build(s) {
    const c = ctx(s);
    const mutual = s.mutual !== 'one-way';
    const [ra, rb] = nda.roles(s);
    const intro = [
      `This Non-Disclosure Agreement (the "Agreement") is made on ${c.v(fmtDate(s.date, c.us), 'date')} (the "Effective Date") between:`,
      { text: '', items: [`${c.party(s.a, ra)} (the "${ra}"); and`, `${c.party(s.b, rb)} (the "${rb}").`] },
      mutual
        ? `The parties wish to share confidential information with each other for the purpose of ${c.v(s.purpose, 'purpose of sharing information')} (the "Purpose"). In this Agreement, the party disclosing information is the "Discloser" and the party receiving it is the "Recipient", and each party may be both.`
        : `The Disclosing Party wishes to share confidential information with the Receiving Party for the purpose of ${c.v(s.purpose, 'purpose of sharing information')} (the "Purpose"). In this Agreement, the Disclosing Party is the "Discloser" and the Receiving Party is the "Recipient".`,
      'The parties agree as follows:',
    ];
    const termY = num(s.termYears, 2); const surv = num(s.survivalYears, 3); const back = num(s.returnDays, 14);
    const clauses = [
      { heading: 'Confidential Information', paras: [
        '"Confidential Information" means all information, in any form, that the Discloser or anyone on its behalf makes available to the Recipient in connection with the Purpose, whether before or after the Effective Date and whether or not it is marked as confidential. It includes business, financial, technical, product, pricing, customer and supplier information, know-how, software, designs, plans and the existence and content of the discussions between the parties.',
        'Information is not Confidential Information if the Recipient can show that it:',
        { text: '', items: [
          'is or becomes publicly available other than through a breach of this Agreement;',
          'was lawfully known to the Recipient before the Discloser disclosed it, without any duty of confidentiality;',
          'is lawfully received by the Recipient from a third party who is free to disclose it; or',
          'is independently developed by the Recipient without using the Confidential Information.',
        ] },
      ] },
      { heading: 'Obligations of the Recipient', paras: [
        'The Recipient will:',
        { text: '', items: [
          'use the Confidential Information only for the Purpose;',
          'keep the Confidential Information secret and protect it with at least the same care it uses for its own confidential information, and in any case with reasonable care;',
          'disclose it only to its employees, officers, professional advisers and contractors who need to know it for the Purpose and who are bound by duties of confidentiality at least as protective as this Agreement; and',
          'notify the Discloser promptly if it becomes aware of any unauthorised use or disclosure of the Confidential Information.',
        ] },
        'The Recipient is responsible for any act or omission of the people it discloses Confidential Information to as if it were its own.',
      ] },
      { heading: 'Disclosure required by law', paras: [
        'The Recipient may disclose Confidential Information to the extent required by law, regulation, a court or a regulator. Where the law allows, it will give the Discloser prompt written notice so the Discloser can seek to protect the information, and it will disclose only the part that is legally required.',
      ] },
      { heading: 'Return and destruction', paras: [
        `Within ${plural(back, 'day')} after a written request from the Discloser, or after this Agreement ends, the Recipient will return or destroy all Confidential Information in its possession and confirm this in writing. The Recipient may keep copies that it must keep by law or that are held in automatic electronic backups, and those copies remain subject to this Agreement.`,
      ] },
      { heading: 'No licence and no obligation', paras: [
        'All Confidential Information remains the property of the Discloser. Nothing in this Agreement grants the Recipient any licence or other right in the Confidential Information, except the limited right to use it for the Purpose.',
        'Confidential Information is provided "as is", and the Discloser gives no warranty about its accuracy or completeness. Neither party is obliged to enter into any further agreement or transaction.',
      ] },
    ];
    if (s.nonSolicit) {
      const m = num(s.nonSolicitMonths, 12);
      clauses.push({ heading: 'Non-solicitation', paras: [
        `${mutual ? 'Each party agrees' : 'The Receiving Party agrees'} that, while this Agreement is in force and for ${plural(m, 'month')} after it ends, it will not directly or indirectly solicit for employment any employee of the ${mutual ? 'other party' : 'Disclosing Party'} with whom it had contact in connection with the Purpose. General job advertisements not targeted at those employees are not a breach of this clause.`,
      ] });
    }
    clauses.push(
      { heading: 'Term', paras: [
        `This Agreement starts on the Effective Date and covers information disclosed during ${plural(termY, 'year')} from that date, unless a party ends it earlier by giving 30 days' written notice to the other.`,
        `The Recipient's obligations under this Agreement continue for ${plural(surv, 'year')} after this Agreement ends${s.tradeSecrets ? ', and for any Confidential Information that is a trade secret, for as long as it remains a trade secret' : ''}.`,
      ] },
      { heading: 'Remedies', paras: [
        'The Recipient acknowledges that damages alone may not be an adequate remedy for a breach of this Agreement. The Discloser may seek an injunction or other equitable relief to prevent or stop a breach, in addition to any other remedy available to it.',
      ] },
    );
    const x = extraClause(s); if (x) clauses.push(x);
    clauses.push(generalClause(), lawClause(s, c));
    return { title: nda.title, intro, clauses, signers: [signer(s.a, ra, c), signer(s.b, rb, c)], witnesses: !!s.witnesses, missing: c.missing };
  },
};

/* ------------------------------------------------------------------ */
/* Service agreement                                                   */
/* ------------------------------------------------------------------ */

const service = {
  title: 'Service Agreement',
  roles: () => ['Client', 'Service Provider'],
  blank: () => ({
    ...common(), a: blankParty(), b: blankParty(),
    services: '', deliverables: '', start: '', endType: 'completion', end: '',
    currency: 'INR', feeModel: 'fixed', fee: 0, deposit: 50, schedule: 'deposit', hourCap: 0,
    invoiceDays: 15, taxExtra: true, lateFee: false, lateRate: 1.5, expenses: true,
    ip: 'client', confidentiality: true, noticeDays: 30, liabilityCap: true, nonSolicit: false,
  }),
  sample: () => ({
    ...service.blank(), date: '2026-12-10', start: '2026-12-15', law: 'India', venue: 'Bengaluru', fee: 250000,
    a: { name: 'Lumen Health Private Limited', kind: 'company', reg: 'India', regNo: '', address: '12 MG Road, Bengaluru 560001, India', signer: 'Priya Nair', signerTitle: 'Director', email: 'legal@lumenhealth.example' },
    b: { name: 'Aarav Mehta', kind: 'individual', reg: 'India', regNo: '', address: '7 Hill View, Pune 411001, India', signer: '', signerTitle: '', email: 'aarav@example.com' },
    services: 'Design of the Lumen patient app (iOS and Android)\nUser research with up to 8 patients\nA clickable prototype and final screen designs',
    deliverables: 'Research summary\nClickable prototype\nFinal designs and design files',
  }),
  build(s) {
    const c = ctx(s);
    const cur = s.currency || 'INR';
    const fee = num(s.fee);
    const intro = [
      `This Service Agreement (the "Agreement") is made on ${c.v(fmtDate(s.date, c.us), 'date')} between:`,
      { text: '', items: [`${c.party(s.a, 'Client')} (the "Client"); and`, `${c.party(s.b, 'Service Provider')} (the "Service Provider").`] },
      'The Client wishes to engage the Service Provider to provide the services described below, and the Service Provider agrees to provide them on the terms of this Agreement.',
    ];
    const lines = (x) => t(x).split('\n').map((l) => l.replace(/^[-*\s]+/, '').trim()).filter(Boolean);
    const svc = lines(s.services); const del = lines(s.deliverables);
    const start = c.v(fmtDate(s.start, c.us), 'start date');
    const termText = s.endType === 'date' ? `until ${c.v(fmtDate(s.end, c.us), 'end date')}, unless ended earlier under this Agreement`
      : s.endType === 'ongoing' ? 'and continues until either party ends it under this Agreement'
        : 'and continues until the Services are completed and paid for, unless ended earlier under this Agreement';
    const feeParas = [];
    if (s.feeModel === 'hourly') {
      feeParas.push(`The Client will pay the Service Provider ${c.v(fee ? money(fee, cur) : '', 'hourly rate')} per hour for time spent providing the Services. The Service Provider will keep accurate time records and share them with each invoice.${num(s.hourCap) ? ` The Service Provider will not bill more than ${plural(num(s.hourCap), 'hour')} in any calendar month without the Client's prior written approval.` : ''}`);
      feeParas.push('The Service Provider will invoice monthly in arrears.');
    } else if (s.feeModel === 'monthly') {
      feeParas.push(`The Client will pay the Service Provider a fixed fee of ${c.v(fee ? money(fee, cur) : '', 'monthly fee')} per month. The Service Provider will invoice at the start of each month, and the fee for any part month is calculated pro rata.`);
    } else {
      feeParas.push(`The Client will pay the Service Provider a fixed fee of ${c.v(fee ? money(fee, cur) : '', 'total fee')} for the Services.`);
      if (s.schedule === 'deposit') {
        const dep = Math.min(100, num(s.deposit, 50));
        feeParas.push(`The Service Provider will invoice ${dep}% of the fee (${money(fee * dep / 100, cur)}) on signing of this Agreement and the remaining ${100 - dep}% (${money(fee * (100 - dep) / 100, cur)}) on completion of the Services.`);
      } else if (s.schedule === 'advance') {
        feeParas.push('The Service Provider will invoice the full fee on signing of this Agreement.');
      } else {
        feeParas.push('The Service Provider will invoice the full fee on completion of the Services.');
      }
    }
    feeParas.push(`The Client will pay each invoice within ${plural(num(s.invoiceDays, 15), 'day')} after receiving it, by bank transfer or another method the parties agree.`);
    feeParas.push(s.taxExtra
      ? 'All fees are exclusive of applicable taxes such as GST, VAT or sales tax, which the Client will pay in addition where they apply. If the law requires the Client to withhold tax from a payment, the Client will provide proof of the withholding.'
      : 'All fees are inclusive of any applicable taxes such as GST, VAT or sales tax.');
    if (s.lateFee) feeParas.push(`If an invoice is not paid when due, the Service Provider may charge interest on the overdue amount at ${num(s.lateRate, 1.5)}% per month from the due date until payment, and may suspend the Services after giving 7 days' written notice.`);
    feeParas.push(s.expenses
      ? 'The Client will reimburse reasonable expenses that the Service Provider incurs in providing the Services, if the Client approved them in writing in advance and they are supported by receipts.'
      : 'The fees cover all costs and expenses of the Service Provider unless the Client agrees otherwise in writing.');

    const clauses = [
      { heading: 'Services', paras: [
        svc.length ? { text: 'The Service Provider will provide the following services (the "Services"):', items: svc } : `The Service Provider will provide the following services (the "Services"): ${c.v('', 'description of services')}.`,
        ...(del.length ? [{ text: 'The Service Provider will deliver the following (the "Deliverables"):', items: del }] : []),
        'The Service Provider will perform the Services with reasonable skill, care and diligence, in a professional manner, and in compliance with applicable laws.',
      ] },
      { heading: 'Term', paras: [`This Agreement starts on ${start} ${termText}.`] },
      { heading: 'Fees and payment', paras: feeParas },
      { heading: 'Client responsibilities', paras: [
        'The Client will provide the information, materials, access and decisions that the Service Provider reasonably needs to perform the Services, in good time. If the Client is late in doing so, any affected deadlines are extended by a reasonable period.',
        'Either party may ask for changes to the Services. A change takes effect only when both parties agree it in writing, including any change to the fees or timeline.',
      ] },
      { heading: 'Independent contractor', paras: [
        'The Service Provider is an independent contractor and not an employee, partner or agent of the Client. The Service Provider decides how to perform the Services, is responsible for its own staff, equipment, taxes and social security contributions, and has no authority to bind the Client.',
      ] },
      { heading: 'Intellectual property', paras: s.ip === 'provider' ? [
        'The Service Provider owns all intellectual property rights in the Deliverables and other work product created under this Agreement.',
        'On full payment of the fees, the Service Provider grants the Client a non-exclusive, perpetual, worldwide, royalty-free licence to use, copy and modify the Deliverables for the Client\'s own business purposes.',
      ] : [
        'On full payment of the fees, the Service Provider assigns to the Client all intellectual property rights in the Deliverables created specifically for the Client under this Agreement, and will sign any documents reasonably needed to confirm this.',
        'The Service Provider keeps ownership of its pre-existing materials, tools and know-how. To the extent they are included in the Deliverables, the Service Provider grants the Client a non-exclusive, perpetual, worldwide, royalty-free licence to use them as part of the Deliverables.',
        'The Service Provider may show the Deliverables in its portfolio after they are public, unless the Client objects in writing.',
      ] },
    ];
    if (s.confidentiality) clauses.push({ heading: 'Confidentiality', paras: [
      'Each party will keep confidential all non-public information about the other party\'s business that it receives in connection with this Agreement, use it only to perform this Agreement, and disclose it only to people who need to know it and are bound by similar duties, or where required by law. This clause continues for 3 years after this Agreement ends.',
    ] });
    if (s.liabilityCap) clauses.push({ heading: 'Limitation of liability', paras: [
      'Neither party is liable for any indirect or consequential loss, or for loss of profit, revenue, data or goodwill, arising out of or in connection with this Agreement.',
      'Each party\'s total liability arising out of or in connection with this Agreement is limited to the total fees paid and payable under this Agreement in the 12 months before the event giving rise to the claim.',
      'Nothing in this Agreement limits liability for fraud, for death or personal injury caused by negligence, for a breach of confidentiality, for the Client\'s duty to pay the fees, or for any other liability that cannot be limited by law.',
    ] });
    clauses.push({ heading: 'Termination', paras: [
      `Either party may end this Agreement for any reason by giving ${plural(num(s.noticeDays, 30), 'day')}' written notice to the other.`,
      'Either party may end this Agreement immediately by written notice if the other party materially breaches it and, where the breach can be remedied, does not remedy it within 14 days after receiving written notice of the breach, or if the other party becomes insolvent or stops carrying on business.',
      'When this Agreement ends, the Client will pay for Services performed and approved expenses incurred up to the date it ends, and the Service Provider will deliver the work in progress that has been paid for. Clauses that by their nature should continue after this Agreement ends will continue.',
    ] });
    if (s.nonSolicit) clauses.push({ heading: 'Non-solicitation', paras: [
      'While this Agreement is in force and for 12 months after it ends, neither party will directly or indirectly solicit for employment any employee of the other party who was involved in the Services. General job advertisements not targeted at those employees are not a breach of this clause.',
    ] });
    clauses.push(forceMajeure());
    const x = extraClause(s); if (x) clauses.push(x);
    clauses.push(generalClause(), lawClause(s, c));
    return { title: service.title, intro, clauses, signers: [signer(s.a, 'Client', c), signer(s.b, 'Service Provider', c)], witnesses: !!s.witnesses, missing: c.missing };
  },
};

/* ------------------------------------------------------------------ */
/* Sales agreement (sale of goods)                                     */
/* ------------------------------------------------------------------ */

export function salesTotals(s) {
  const items = (s.items || []).map((it) => ({ desc: t(it.desc), qty: num(it.qty), price: num(it.price) }));
  const sub = items.reduce((a, it) => a + it.qty * it.price, 0);
  const delivery = num(s.deliveryCharge);
  return { items, sub, delivery, total: sub + delivery };
}

const sales = {
  title: 'Sales Agreement',
  roles: () => ['Seller', 'Buyer'],
  blank: () => ({
    ...common(), a: blankParty(), b: blankParty(),
    currency: 'INR', items: [{ desc: '', qty: 1, price: 0 }], deliveryCharge: 0, taxIncluded: false,
    payment: 'deposit', deposit: 30, creditDays: 30, payMethod: 'bank transfer',
    deliveryBy: 'seller', deliveryDate: '', deliveryPlace: '', inspectDays: 7,
    title: 'payment', warranty: 'months', warrantyMonths: 12, liabilityCap: true,
  }),
  sample: () => ({
    ...sales.blank(), date: '2026-12-10', law: 'India', venue: 'Pune', deliveryDate: '2026-12-24', deliveryPlace: '7 Hill View, Pune 411001, India',
    a: { name: 'Deccan Furniture Works', kind: 'business', reg: 'India', regNo: '', address: '21 FC Road, Pune 411004, India', signer: 'Rohan Kulkarni', signerTitle: 'Proprietor', email: 'sales@deccanfurniture.example' },
    b: { name: 'Lumen Health Private Limited', kind: 'company', reg: 'India', regNo: '', address: '12 MG Road, Bengaluru 560001, India', signer: 'Priya Nair', signerTitle: 'Director', email: 'legal@lumenhealth.example' },
    items: [{ desc: 'Ergonomic office chair, model EC-200, black', qty: 20, price: 8500 }, { desc: 'Standing desk, 140 x 70 cm, oak top', qty: 10, price: 22000 }],
    deliveryCharge: 6000,
  }),
  build(s) {
    const c = ctx(s);
    const cur = s.currency || 'INR';
    const tot = salesTotals(s);
    const intro = [
      `This Sales Agreement (the "Agreement") is made on ${c.v(fmtDate(s.date, c.us), 'date')} between:`,
      { text: '', items: [`${c.party(s.a, 'Seller')} (the "Seller"); and`, `${c.party(s.b, 'Buyer')} (the "Buyer").`] },
      'The Seller agrees to sell, and the Buyer agrees to buy, the goods described below on the terms of this Agreement.',
    ];
    const rows = tot.items.filter((it) => it.desc || it.qty || it.price);
    if (!rows.length || rows.some((it) => !it.desc)) c.v('', 'description of goods');
    const table = {
      head: ['Description', 'Quantity', 'Unit price', 'Amount'],
      rows: rows.map((it) => [it.desc || '[Description]', String(it.qty), money(it.price, cur), money(it.qty * it.price, cur)]),
      foot: [...(tot.delivery ? [['Delivery', money(tot.delivery, cur)]] : []), ['Total price', money(tot.total, cur)]],
    };
    const payParas = [];
    const dep = Math.min(100, num(s.deposit, 30));
    if (s.payment === 'advance') payParas.push(`The Buyer will pay the Total Price in full before delivery, within 7 days after signing this Agreement.`);
    else if (s.payment === 'deposit') payParas.push(`The Buyer will pay a deposit of ${dep}% of the Total Price (${money(tot.total * dep / 100, cur)}) within 7 days after signing this Agreement, and the balance (${money(tot.total * (100 - dep) / 100, cur)}) on or before delivery.`);
    else if (s.payment === 'delivery') payParas.push('The Buyer will pay the Total Price in full on delivery.');
    else payParas.push(`The Buyer will pay the Total Price within ${plural(num(s.creditDays, 30), 'day')} after delivery and receipt of the Seller's invoice.`);
    payParas.push(`Payment will be made by ${t(s.payMethod) || 'bank transfer'} to the account the Seller specifies in writing.`);
    payParas.push('The Seller may delay delivery while any amount due before delivery remains unpaid, and may charge interest on any overdue amount at 1% per month until payment.');
    const delDate = c.v(fmtDate(s.deliveryDate, c.us), 'delivery date');
    const delPlace = c.v(s.deliveryPlace, 'delivery address').replace(/\s*\n\s*/g, ', ');
    const clauses = [
      { heading: 'Goods and price', paras: [
        'The Seller will sell the goods listed in the table below (the "Goods") at the prices shown. The total amount payable for the Goods, including delivery, is the "Total Price".',
        { table: true },
        s.taxIncluded ? 'The prices include all applicable taxes such as GST, VAT or sales tax.' : 'The prices exclude applicable taxes such as GST, VAT or sales tax, which the Buyer will pay in addition where they apply. The Seller will issue a valid tax invoice.',
      ] },
      { heading: 'Payment', paras: payParas },
      { heading: 'Delivery', paras: [
        s.deliveryBy === 'buyer'
          ? `The Buyer will collect the Goods from ${delPlace} on or about ${delDate}, at the Buyer's cost. The Seller will tell the Buyer when the Goods are ready for collection.`
          : `The Seller will deliver the Goods to ${delPlace} on or about ${delDate}${tot.delivery ? ' for the delivery charge shown above' : ' at the Seller\'s cost'}. The Seller will notify the Buyer of any expected delay and the new delivery date.`,
        'The Buyer will make sure that someone authorised to receive the Goods is available at the agreed time and place, and will sign a delivery note on receipt.',
        'If delivery is delayed by more than 30 days for reasons within the Seller\'s control, the Buyer may cancel this Agreement by written notice and receive a refund of any amount paid for the undelivered Goods.',
      ] },
      { heading: 'Inspection and acceptance', paras: [
        `The Buyer will inspect the Goods within ${plural(num(s.inspectDays, 7), 'day')} after delivery. If any Goods are damaged, defective or do not match this Agreement, the Buyer must notify the Seller in writing within that period, with details and photos where possible.`,
        'For Goods properly rejected, the Seller will, at its choice and cost, repair or replace them within a reasonable time or refund the price paid for them. Goods not rejected within the inspection period are treated as accepted, except for hidden defects that could not reasonably have been found on inspection.',
      ] },
      { heading: 'Ownership and risk', paras: [
        s.title === 'delivery' ? 'Ownership of the Goods passes to the Buyer on delivery.' : 'Ownership of the Goods passes to the Buyer only when the Seller has received the Total Price in full. Until then, the Buyer will keep the Goods in good condition and identifiable as the Seller\'s property.',
        'Risk of loss of or damage to the Goods passes to the Buyer on delivery.',
      ] },
      { heading: 'Warranty', paras: s.warranty === 'none' ? [
        'The Seller confirms that it has the right to sell the Goods and that they are free from any charge or claim by a third party. Apart from that, and to the extent permitted by law, the Goods are sold "as is", without any other warranty.',
      ] : [
        'The Seller confirms that it has the right to sell the Goods and that they are free from any charge or claim by a third party.',
        `The Seller warrants that for ${plural(num(s.warrantyMonths, 12), 'month')} after delivery the Goods will match their description in this Agreement and be free from material defects in materials and workmanship. If they are not, the Seller will repair or replace the affected Goods or refund their price, at its choice. This warranty does not cover normal wear and tear, misuse, accidents, or repairs or changes made by anyone other than the Seller.`,
      ] },
    ];
    if (s.liabilityCap) clauses.push({ heading: 'Limitation of liability', paras: [
      'Neither party is liable for any indirect or consequential loss, or for loss of profit, revenue or business, arising out of or in connection with this Agreement.',
      'The Seller\'s total liability arising out of or in connection with this Agreement is limited to the Total Price. Nothing in this Agreement limits liability for fraud, for death or personal injury caused by negligence, or for any other liability that cannot be limited by law.',
    ] });
    clauses.push({ heading: 'Termination', paras: [
      'Either party may end this Agreement by written notice if the other party materially breaches it and, where the breach can be remedied, does not remedy it within 14 days after receiving written notice of the breach, or if the other party becomes insolvent. Ending this Agreement does not affect rights that have already arisen.',
    ] });
    clauses.push(forceMajeure());
    const x = extraClause(s); if (x) clauses.push(x);
    clauses.push(generalClause(), lawClause(s, c));
    return { title: sales.title, intro, clauses, table, signers: [signer(s.a, 'Seller', c), signer(s.b, 'Buyer', c)], witnesses: !!s.witnesses, missing: c.missing };
  },
};

/* ------------------------------------------------------------------ */
/* Partnership agreement                                               */
/* ------------------------------------------------------------------ */

export const blankPartner = () => ({ name: '', address: '', capital: 0, share: 50 });

export function shareTotal(s) {
  return Math.round((s.partners || []).reduce((a, p) => a + num(p.share), 0) * 100) / 100;
}

const partnership = {
  title: 'Partnership Agreement',
  roles: () => ['Partner'],
  blank: () => ({
    ...common(), firm: '', business: '', place: '', start: '', duration: 'will', end: '', currency: 'INR',
    partners: [blankPartner(), blankPartner()], decisions: 'majority', spendLimit: 100000, bank: 'any',
    remuneration: false, fyEnd: '31 March', withdrawalDays: 90, payoutMonths: 12, nonCompete: true,
  }),
  sample: () => ({
    ...partnership.blank(), date: '2026-12-10', start: '2027-01-01', law: 'India', venue: 'Bengaluru',
    firm: 'Mehta & Nair Design Studio', business: 'providing product design and research services to businesses', place: '12 MG Road, Bengaluru 560001, India',
    partners: [{ name: 'Aarav Mehta', address: '7 Hill View, Pune 411001, India', capital: 300000, share: 50 }, { name: 'Priya Nair', address: '22 Lake Road, Bengaluru 560034, India', capital: 300000, share: 50 }],
  }),
  build(s) {
    const c = ctx(s);
    const cur = s.currency || 'INR';
    const ps = (s.partners || []).length ? s.partners : [blankPartner()];
    const names = ps.map((p, i) => c.v(p.name, `Partner ${i + 1} name`));
    const firm = c.v(s.firm, 'partnership name');
    const intro = [
      `This Partnership Agreement (the "Agreement") is made on ${c.v(fmtDate(s.date, c.us), 'date')} between the following people (each a "Partner" and together the "Partners"):`,
      { text: '', items: ps.map((p, i) => `${names[i]}, an individual residing at ${c.v(p.address, `Partner ${i + 1} address`).replace(/\s*\n\s*/g, ', ')}${i < ps.length - 2 ? ';' : i === ps.length - 2 ? '; and' : '.'}`) },
      'The Partners wish to carry on business together in partnership and agree as follows:',
    ];
    const total = shareTotal(s);
    const startD = c.v(fmtDate(s.start, c.us), 'start date');
    const limit = num(s.spendLimit);
    const decide = s.decisions === 'shares' ? 'by Partners holding more than half of the profit shares' : s.decisions === 'unanimous' ? 'by all the Partners' : 'by a majority of the Partners in number';
    const bankText = s.bank === 'all' ? 'all the Partners' : s.bank === 'two' ? 'any two Partners' : 'any one Partner';
    const clauses = [
      { heading: 'Name, business and place of business', paras: [
        `The Partners will carry on business in partnership under the name ${firm} (the "Firm").`,
        `The business of the Firm is ${c.v(s.business, 'nature of the business')}, and any other business the Partners agree on in writing.`,
        `The principal place of business of the Firm is ${c.v(s.place, 'principal place of business').replace(/\s*\n\s*/g, ', ')}, or any other place the Partners agree on.`,
      ] },
      { heading: 'Start and duration', paras: [
        s.duration === 'fixed'
          ? `The partnership starts on ${startD} and continues until ${c.v(fmtDate(s.end, c.us), 'end date')}, unless it is dissolved earlier under this Agreement.`
          : `The partnership starts on ${startD} and continues until it is dissolved under this Agreement.`,
      ] },
      { heading: 'Capital', paras: [
        { text: 'Each Partner will contribute the following capital to the Firm:', items: ps.map((p, i) => `${names[i]}: ${money(num(p.capital), cur)}`) },
        'A separate capital account will be kept for each Partner. No interest is paid on capital unless the Partners agree otherwise in writing. Further capital may be required only with the agreement of all Partners.',
      ] },
      { heading: 'Profits and losses', paras: [
        { text: 'The net profits of the Firm will be shared, and any losses borne, by the Partners in the following proportions:', items: ps.map((p, i) => `${names[i]}: ${num(p.share)}%`) },
        'Profits are calculated after each financial year, once the accounts are prepared. Each Partner may draw on account of their expected share of profits amounts that the Partners agree from time to time.',
        s.remuneration ? 'A Partner may receive a salary or other remuneration for work done for the Firm only if all Partners agree it in writing, and it is treated as an expense of the Firm.' : 'No Partner is entitled to a salary or other remuneration for work done for the Firm, other than their share of profits, unless all Partners agree otherwise in writing.',
      ] },
      { heading: 'Management and decisions', paras: [
        `Every Partner may take part in the management of the business. Ordinary decisions are made ${decide}.`,
        { text: 'The following decisions need the written agreement of all Partners:', items: [
          'admitting a new partner or changing any Partner\'s share of profits;',
          'changing the nature of the business or the name of the Firm;',
          `borrowing money, giving a guarantee, or entering into any single commitment of more than ${money(limit, cur)} on behalf of the Firm;`,
          'selling, leasing or charging any major asset of the Firm; and',
          'dissolving the Firm.',
        ] },
      ] },
      { heading: 'Duties of the Partners', paras: [
        'Each Partner will devote the time and attention to the business that the Partners agree is needed, act in good faith towards the Firm and the other Partners, and give full information about anything affecting the Firm.',
        'No Partner may use the Firm\'s name, property or information for personal benefit.',
        ...(s.nonCompete ? ['While a Partner, no Partner will carry on or be involved in any business that competes with the Firm, without the written consent of all other Partners.'] : []),
      ] },
      { heading: 'Bank account and accounts', paras: [
        `The Firm will keep its bank account in the name of the Firm. Cheques and payments must be signed or approved by ${bankText}.`,
        `Proper books of account will be kept at the principal place of business, and every Partner may inspect and copy them at any time. The financial year of the Firm ends on ${t(s.fyEnd) || '31 March'} each year, and accounts will be prepared within 3 months after each financial year ends.`,
      ] },
      { heading: 'New partners', paras: [
        'A new partner may be admitted only with the written agreement of all Partners, and must agree in writing to be bound by this Agreement.',
      ] },
      { heading: 'Withdrawal, death or incapacity of a Partner', paras: [
        `A Partner may withdraw from the partnership by giving at least ${plural(num(s.withdrawalDays, 90), 'day')}' written notice to the other Partners.`,
        'If a Partner withdraws, dies or becomes permanently unable to take part in the business, the remaining Partners may continue the business of the Firm. In that case, the Firm will pay the departing Partner (or their legal representative) the balance of their capital account and their share of profits up to the date of leaving, less any amounts they owe the Firm, valued as the Partners agree or, failing agreement, as determined by an independent accountant chosen by the Partners.',
        `That amount will be paid within ${plural(num(s.payoutMonths, 12), 'month')} after the date of leaving, in instalments if the remaining Partners choose.`,
      ] },
      { heading: 'Dissolution', paras: [
        'The partnership will be dissolved if all Partners agree, if the remaining Partners do not continue the business after a Partner leaves, or as required by law.',
        'On dissolution, the assets of the Firm will be used first to pay the debts and liabilities of the Firm, then to repay each Partner\'s capital, and any remainder will be shared between the Partners in their profit-sharing proportions. Any shortfall will be borne by the Partners in the same proportions.',
      ] },
    ];
    const x = extraClause(s); if (x) clauses.push(x);
    clauses.push(generalClause({ assignNote: 'Partners' }), lawClause(s, c));
    const signers = ps.map((p, i) => ({ heading: `Partner ${i + 1}`, lines: [names[i], 'Signature: ______________________________', 'Date: ______________________________'] }));
    return { title: partnership.title, intro, clauses, signers, witnesses: !!s.witnesses, missing: c.missing, warnings: total !== 100 ? [`Profit shares add up to ${total}%, not 100%.`] : [] };
  },
};

export const AGREEMENTS = { nda, service, sales, partnership };

/** Build the document model for a kind. */
export function build(kind, s) {
  const k = AGREEMENTS[kind];
  const m = k.build(s);
  m.clauses = m.clauses.filter(Boolean);
  m.warnings = m.warnings || [];
  return m;
}

/** Plain-text version (used for "Copy text" and tests). */
export function toText(m) {
  const out = [m.title.toUpperCase(), ''];
  const para = (p, indent = '') => {
    if (typeof p === 'string') return [`${indent}${p}`];
    if (p.table) return m.table ? [...m.table.rows.map((r) => `${indent}${r.join(' | ')}`), ...m.table.foot.map((f) => `${indent}${f.join(': ')}`)] : [];
    return [...(p.text ? [`${indent}${p.text}`] : []), ...p.items.map((it, i) => `${indent}  (${String.fromCharCode(97 + i)}) ${it}`)];
  };
  for (const p of m.intro) out.push(...para(p), '');
  m.clauses.forEach((cl, i) => {
    out.push(`${i + 1}. ${cl.heading}`);
    const numbered = cl.paras.filter((p) => !p.table).length > 1;
    let n = 0;
    for (const p of cl.paras) {
      if (p.table) { out.push(...para(p, '    ')); continue; }
      const lines = para(p);
      if (numbered && (typeof p === 'string' || p.text)) { n++; lines[0] = `${i + 1}.${n} ${lines[0]}`; }
      out.push(...lines);
    }
    out.push('');
  });
  out.push('Signed by the parties on the dates shown below.', '');
  for (const sg of m.signers) out.push(sg.heading.toUpperCase(), ...sg.lines, '');
  if (m.witnesses) out.push('WITNESSES', '1. Name: ____________________  Signature: ____________________', '2. Name: ____________________  Signature: ____________________', '');
  return out.join('\n');
}
