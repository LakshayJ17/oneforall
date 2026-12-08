// Policy document templates: privacy policy, terms, cookie notice, disclaimer, refund policy.
// build*(answers) → { title, updated, sections:[{ h, blocks:[ string | { list:[string] } ] }] }; renderers below. Pure, Node-testable.

export const DATA_TYPES = [
  ['name', 'Name'], ['email', 'Email address'], ['phone', 'Phone number'], ['address', 'Postal or billing address'], ['payment', 'Payment details'],
  ['account', 'Account login details'], ['content', 'Content people post or upload'], ['location', 'Precise location'], ['usage', 'Device and usage data (IP address, browser, pages viewed)'],
  ['contacts', 'Contacts or address book'], ['media', 'Camera, photos or microphone'], ['sensitive', 'Sensitive data (health, biometric, religion, etc.)'],
];
export const ANALYTICS = ['Google Analytics', 'Firebase Analytics', 'Plausible', 'Matomo', 'Mixpanel', 'Microsoft Clarity', 'Hotjar', 'PostHog'];
export const AD_NETWORKS = ['Google AdSense / Ad Manager', 'Google Ads conversion tracking', 'Meta (Facebook) Pixel', 'TikTok Pixel', 'LinkedIn Insight Tag', 'Amazon Associates', 'Google AdMob'];
export const PROCESSORS = ['Stripe', 'PayPal', 'Razorpay', 'Paddle', 'Square', 'Shopify Payments', 'Apple App Store', 'Google Play'];

export const DEFAULTS = {
  kind: 'website', name: '', url: '', company: '', address: '', country: '', region: '', email: '', effective: '',
  data: ['email', 'usage'], accounts: false, ugc: false, socialLogin: false, newsletter: false, newsletterProvider: '',
  cookies: ['essential'], analytics: [], analyticsOther: '', ads: [], adsOther: '', personalisedAds: false,
  payments: false, processors: [], processorOther: '', sells: false,
  children: 'no', minAge: 13, gdpr: false, ccpa: false, dpo: '', euRep: '', retention: '',
  // terms
  paid: false, subscription: false, trial: false, liabilityCap: 'fees', venue: '', arbitration: false,
  // refund
  refundType: 'physical', refundDays: 30, refundNone: false, refundCondition: 'unused', returnShipping: 'customer', refundMethod: 'original', refundTime: 10, exceptions: '', restocking: 0,
  // disclaimer
  disc: ['general', 'links'], profession: 'none',
};

const fmtDate = (s) => { const d = s ? new Date(`${s}T00:00:00`) : new Date(); return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); };
const list = (a, conj = 'and') => (a.length <= 1 ? a.join('') : a.length === 2 ? `${a[0]} ${conj} ${a[1]}` : `${a.slice(0, -1).join(', ')} ${conj} ${a[a.length - 1]}`);

function ctx(a) {
  const name = a.name.trim() || '[Website or app name]';
  const company = a.company.trim() || name;
  const email = a.email.trim() || '[contact email]';
  const thing = a.kind === 'app' ? 'app' : a.kind === 'both' ? 'website and app' : 'website';
  const Service = a.kind === 'app' ? 'the App' : 'the Service';
  const place = [a.region.trim(), a.country.trim()].filter(Boolean).join(', ') || '[state / country]';
  const names = [...a.analytics, ...(a.analyticsOther.trim() ? a.analyticsOther.split(',').map((s) => s.trim()).filter(Boolean) : [])];
  const ads = [...a.ads, ...(a.adsOther.trim() ? a.adsOther.split(',').map((s) => s.trim()).filter(Boolean) : [])];
  const procs = [...a.processors, ...(a.processorOther.trim() ? a.processorOther.split(',').map((s) => s.trim()).filter(Boolean) : [])];
  const has = (k) => a.data.includes(k);
  return { name, company, email, thing, Service, place, analytics: names, ads, procs, has, url: a.url.trim(), updated: fmtDate(a.effective) };
}
const contactBlock = (a, c) => ({ list: [`Email: ${c.email}`, ...(a.address.trim() ? [`Post: ${c.company}, ${a.address.trim().replace(/\s*\n\s*/g, ', ')}`] : []), ...(c.url ? [`Website: ${c.url}`] : [])] });

// ------------------------------------------------------------------ Privacy policy
export function buildPrivacy(a0) {
  const a = { ...DEFAULTS, ...a0 }; const c = ctx(a); const S = [];
  const add = (h, ...blocks) => S.push({ h, blocks: blocks.flat().filter(Boolean) });

  add('', `This Privacy Policy explains what information ${c.company} ("we", "us") collects when you use ${c.name}${c.url ? ` (${c.url})` : ''} (${c.Service}), why we collect it, who we share it with, and the choices you have.`,
    'If you do not agree with this policy, please do not use ' + c.Service + '.');

  // 1. What we collect
  const give = [];
  if (c.has('name')) give.push('Your name');
  if (c.has('email')) give.push('Your email address');
  if (c.has('phone')) give.push('Your phone number');
  if (c.has('address')) give.push('Your postal or billing address');
  if (c.has('account') || a.accounts) give.push('Account details, such as your username and password (passwords are stored in hashed form)');
  if (c.has('payment') || a.payments) give.push(c.procs.length ? `Payment details. Payments are handled by ${list(c.procs)}; we do not see or store your full card number` : 'Payment details needed to complete a purchase');
  if (c.has('content') || a.ugc) give.push('Content you post, upload or send to us, such as messages, comments, files and support requests');
  if (c.has('contacts')) give.push('Your contacts, only if you choose to give us access to them');
  if (c.has('media')) give.push('Photos, camera or microphone input, only when you use a feature that needs them and give permission');
  if (c.has('sensitive')) give.push('Sensitive information that you choose to give us. We ask for your explicit consent before collecting it');
  if (a.socialLogin) give.push('Basic profile information from a third-party account (such as Google, Apple or Facebook) if you choose to sign in with it');
  const auto = [];
  if (c.has('usage')) auto.push('Device and usage data: IP address, browser or device type, operating system, language, pages or screens viewed, the time and length of visits, and the page that referred you');
  if (c.has('location')) auto.push('Precise location from your device, only with your permission. You can turn this off in your device settings at any time');
  else if (c.has('usage')) auto.push('Approximate location (country or city) worked out from your IP address');
  if (a.cookies.some((k) => k !== 'essential') || a.cookies.includes('essential')) auto.push('Information from cookies and similar technologies, as described in the "Cookies" section below');
  if (!give.length && !auto.length) add('1. Information we collect', `We do not collect personal information through ${c.Service}.`);
  else add('1. Information we collect',
    give.length ? ['Information you give us:', { list: give }] : [],
    auto.length ? ['Information collected automatically:', { list: auto }] : []);

  // 2. How we use it
  const uses = ['To provide, maintain and improve ' + c.Service];
  if (a.accounts || c.has('account')) uses.push('To create and manage your account');
  if (a.payments || c.has('payment')) uses.push('To process payments, send receipts and prevent fraud');
  uses.push('To answer your questions and provide support');
  if (a.newsletter) uses.push('To send you newsletters or marketing emails, where you have agreed to receive them. You can unsubscribe at any time using the link in each email');
  if (c.analytics.length) uses.push('To understand how ' + c.Service + ' is used so that we can improve it');
  if (c.ads.length) uses.push(a.personalisedAds ? 'To show advertising, including advertising based on your interests' : 'To show advertising and measure how well it performs');
  uses.push('To keep ' + c.Service + ' secure and to detect and prevent abuse', 'To comply with the law and enforce our terms');
  add('2. How we use your information', { list: uses });

  // 3. Legal bases (GDPR)
  if (a.gdpr) add('3. Legal bases for processing (EEA, UK and Switzerland)', 'If you are in the European Economic Area, the United Kingdom or Switzerland, we rely on the following legal bases:', { list: [
    'Contract: to provide the service you asked for.',
    'Consent: for example for marketing emails and for non-essential cookies. You can withdraw consent at any time.',
    'Legitimate interests: to keep our service secure, prevent fraud and improve it, where these interests are not overridden by your rights.',
    'Legal obligation: where the law requires us to keep or disclose information.'] });

  // Sharing
  const n = () => S.filter((s) => s.h).length + 1;
  const share = ['Service providers who host our systems, send our emails or provide customer support, under contracts that limit how they may use your information'];
  if (c.procs.length || a.payments) share.push(`Payment processors${c.procs.length ? ` (${list(c.procs)})` : ''}, to take payments`);
  if (c.analytics.length) share.push(`Analytics providers (${list(c.analytics)})`);
  if (c.ads.length) share.push(`Advertising partners (${list(c.ads)})`);
  if (a.newsletter && a.newsletterProvider.trim()) share.push(`Our email provider (${a.newsletterProvider.trim()})`);
  share.push('Authorities or other parties when the law requires it, or when needed to protect our rights, our users or the public', 'A buyer or successor if our business is merged, sold or reorganised. We will tell you before your information becomes subject to a different privacy policy');
  add(`${n()}. Who we share information with`, a.sells ? 'We share information with the following:' : 'We do not sell your personal information. We share it only with:', { list: share },
    a.ugc ? 'Anything you post in public areas of ' + c.Service + ' can be seen by other people.' : '');

  // Cookies
  const ck = [];
  if (a.cookies.includes('essential')) ck.push('Essential: needed for ' + c.Service + ' to work, for example to keep you signed in or remember what is in your basket.');
  if (a.cookies.includes('preferences')) ck.push('Preferences: remember choices such as language or theme.');
  if (a.cookies.includes('analytics') || c.analytics.length) ck.push(`Analytics: help us count visits and see how ${c.Service} is used${c.analytics.length ? ` (${list(c.analytics)})` : ''}.`);
  if (a.cookies.includes('advertising') || c.ads.length) ck.push(`Advertising: used to show and measure adverts${c.ads.length ? ` (${list(c.ads)})` : ''}.`);
  if (ck.length) add(`${n()}. Cookies and similar technologies`, a.kind === 'app' ? 'We and our partners use device identifiers, local storage and similar technologies:' : 'Cookies are small files stored on your device. We use the following kinds:', { list: ck },
    `You can block or delete cookies in your browser settings${a.kind !== 'website' ? ' or reset your advertising identifier in your device settings' : ''}. If you block essential cookies, parts of ${c.Service} may not work.`,
    a.gdpr ? 'Where the law requires it, we ask for your consent before using non-essential cookies, and you can change your choice at any time.' : '',
    a.ads.some((x) => /Google/.test(x)) ? 'Google uses cookies to serve ads based on your visits to this and other sites. You can opt out of personalised advertising at https://adssettings.google.com.' : '');
  else add(`${n()}. Cookies`, `${c.Service[0].toUpperCase() + c.Service.slice(1)} does not use cookies or similar tracking technologies.`);

  // Retention
  add(`${n()}. How long we keep information`, a.retention.trim() || `We keep personal information only for as long as we need it for the purposes described above${a.accounts ? ', which normally means for as long as your account is open' : ''}, and then for as long as the law requires (for example, for tax and accounting records). After that we delete or anonymise it.`);

  // Security
  add(`${n()}. Security`, 'We use reasonable technical and organisational measures to protect your information, such as encryption in transit and access controls. No method of storage or transmission is completely secure, so we cannot guarantee absolute security.');

  // Transfers
  add(`${n()}. International transfers`, `Your information may be processed in countries other than the one you live in, including countries whose data-protection laws differ from yours.${a.gdpr ? ' When we transfer personal data out of the EEA, the UK or Switzerland, we rely on an adequacy decision or on approved safeguards such as the European Commission\'s Standard Contractual Clauses.' : ''}`);

  // Rights
  const rights = ['Ask for a copy of the personal information we hold about you', 'Ask us to correct information that is wrong or incomplete', 'Ask us to delete your information'];
  if (a.newsletter) rights.push('Unsubscribe from marketing emails at any time');
  add(`${n()}. Your choices and rights`, 'Depending on where you live, you can:', { list: rights }, `To use any of these rights, contact us at ${c.email}. We will reply within the time the law allows, normally within one month. We may need to check your identity first.`);
  if (a.gdpr) add(`${n()}. Additional rights in the EEA, UK and Switzerland`, 'Under the GDPR and UK GDPR you also have the right to:', { list: [
    'Object to processing that is based on our legitimate interests, and to direct marketing at any time',
    'Ask us to restrict how we use your information',
    'Receive your information in a portable format, or have it sent to another provider',
    'Withdraw consent at any time, without affecting what we did before you withdrew it',
    'Complain to your local data-protection authority'] },
  `${c.company} is the controller of your personal data.${a.dpo.trim() ? ` Our data protection officer can be reached at ${a.dpo.trim()}.` : ''}${a.euRep.trim() ? ` Our representative in the EU is ${a.euRep.trim()}.` : ''}`);
  if (a.ccpa) add(`${n()}. Additional rights for California residents`, 'If you live in California, the CCPA (as amended by the CPRA) gives you the right to:', { list: [
    'Know what personal information we collect, use, disclose and (if applicable) sell or share, and to receive a copy',
    'Delete personal information we collected from you, with some exceptions',
    'Correct inaccurate personal information',
    a.sells || a.personalisedAds ? 'Opt out of the sale of your personal information, or of sharing it for cross-context behavioural advertising' : 'Opt out of the sale or sharing of personal information. We do not sell or share personal information as those terms are defined in the law',
    'Limit the use of sensitive personal information to what is needed to provide the service',
    'Not be treated unfairly for using any of these rights'] },
  `In the past 12 months we have collected the categories of information listed in section 1, from you and from your device, for the purposes listed in section 2. To make a request, email ${c.email}. You may use an authorised agent; we will ask for proof that they act for you.${a.sells || a.personalisedAds ? ' We also honour opt-out preference signals such as Global Privacy Control.' : ''}`);

  // Children
  const age = Number(a.minAge) || 13;
  add(`${n()}. Children`, a.children === 'yes'
    ? `${c.Service[0].toUpperCase() + c.Service.slice(1)} may be used by children. We do not knowingly collect personal information from a child under ${age} without verifiable consent from a parent or guardian, and we collect only what is reasonably needed. Parents can review or delete their child's information, or withdraw consent, by contacting us at ${c.email}.`
    : `${c.Service[0].toUpperCase() + c.Service.slice(1)} is not intended for children under ${age}, and we do not knowingly collect personal information from them. If you believe a child has given us personal information, contact us at ${c.email} and we will delete it.`);

  add(`${n()}. Links to other sites`, `${c.Service[0].toUpperCase() + c.Service.slice(1)} may link to websites or services we do not control. This policy does not cover them; please read their privacy policies.`);
  add(`${n()}. Changes to this policy`, 'We may update this policy from time to time. We will post the new version here and change the "last updated" date. If the changes are significant, we will give you more prominent notice.');
  add(`${n()}. Contact us`, 'If you have questions about this policy or about your information, contact us:', contactBlock(a, c));
  return { title: `Privacy Policy`, subtitle: c.name, updated: c.updated, sections: S };
}

// ------------------------------------------------------------------ Terms of service
export function buildTerms(a0) {
  const a = { ...DEFAULTS, ...a0 }; const c = ctx(a); const S = [];
  const add = (h, ...blocks) => S.push({ h, blocks: blocks.flat().filter(Boolean) });
  const n = () => S.filter((s) => s.h).length + 1;
  const age = Math.max(Number(a.minAge) || 13, a.children === 'yes' ? 0 : 13);
  add('', `These Terms of Service ("Terms") are an agreement between you and ${c.company} ("we", "us") about your use of ${c.name}${c.url ? ` (${c.url})` : ''} (${c.Service}). By using ${c.Service} you agree to these Terms. If you do not agree, do not use it.`);
  add(`${n()}. Who can use ${c.Service}`, a.children === 'yes' ? `If you are under the age of majority where you live, you may use ${c.Service} only with the permission of a parent or guardian, who agrees to these Terms on your behalf.` : `You must be at least ${age} years old to use ${c.Service}. If you are under the age of majority where you live, you need the permission of a parent or guardian.`,
    'If you use ' + c.Service + ' on behalf of an organisation, you confirm that you are allowed to accept these Terms for it.');
  if (a.accounts) add(`${n()}. Your account`, 'You are responsible for the information you give when creating an account, for keeping your password secret, and for everything that happens under your account. Tell us straight away if you think someone else has used it.');
  if (a.paid || a.payments) add(`${n()}. Payments`, { list: [
    'Prices are shown before you buy and may change, but not for an order you have already placed.',
    `Payment is taken by our payment provider${c.procs.length ? ` (${list(c.procs)})` : ''}. You agree to give accurate payment details.`,
    'Prices may not include taxes, which are added where they apply.',
    ...(a.subscription ? ['Subscriptions renew automatically at the end of each billing period at the then-current price until you cancel. You can cancel at any time, and the cancellation takes effect at the end of the period you have paid for.'] : []),
    ...(a.trial ? ['If you start a free trial, you will be charged when it ends unless you cancel before then.'] : []),
    'Refunds are handled as described in our refund policy, and as the law requires.'] });
  add(`${n()}. Acceptable use`, 'You agree not to:', { list: [
    'Break the law or infringe anyone else\'s rights',
    'Upload or send anything unlawful, harmful, harassing, defamatory, obscene or fraudulent',
    'Send spam or unsolicited advertising',
    'Try to gain unauthorised access to ' + c.Service + ', other accounts, or our systems',
    'Interfere with or overload ' + c.Service + ', or spread malware',
    'Copy, scrape, reverse engineer or resell ' + c.Service + ' except where the law allows it or we agree in writing',
    'Pretend to be someone else or misrepresent your connection with any person or organisation'] });
  if (a.ugc) add(`${n()}. Your content`, `You keep ownership of the content you post or upload. You give us a worldwide, non-exclusive, royalty-free licence to host, store, reproduce and display that content only as needed to run and improve ${c.Service}. The licence ends when you delete the content, except for copies kept in routine backups for a limited time.`,
    'You confirm that you have the rights needed to post your content and that it does not break these Terms. We may remove content that we reasonably believe breaks them.',
    `If you believe content on ${c.Service} infringes your copyright, send a notice to ${c.email} identifying the work, the infringing material and your contact details.`);
  add(`${n()}. Our intellectual property`, `${c.Service[0].toUpperCase() + c.Service.slice(1)}, including its software, design, text, graphics and logos, belongs to ${c.company} or its licensors and is protected by law. We give you a limited, personal, non-transferable, revocable licence to use it as these Terms allow. Nothing else is granted.`);
  add(`${n()}. Third-party services and links`, c.Service[0].toUpperCase() + c.Service.slice(1) + ' may contain links to, or features from, third parties. We are not responsible for them, and your use of them is covered by their own terms.');
  add(`${n()}. Ending or suspending access`, `You can stop using ${c.Service} at any time${a.accounts ? ' and may delete your account' : ''}. We may suspend or end your access if you break these Terms, if we must do so by law, or if we stop offering ${c.Service}. Where reasonable, we will tell you first. Sections that by their nature should continue (such as ownership, disclaimers and limits of liability) continue after access ends.`);
  add(`${n()}. Disclaimers`, `${c.Service[0].toUpperCase() + c.Service.slice(1)} is provided "as is" and "as available". To the fullest extent the law allows, we make no warranties, express or implied, including warranties of merchantability, fitness for a particular purpose and non-infringement. We do not promise that ${c.Service} will be uninterrupted, error-free or secure.`);
  add(`${n()}. Limit of liability`, `To the fullest extent the law allows, ${c.company} is not liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, revenue, data or goodwill. ${a.liabilityCap === 'fees' ? `Our total liability for any claim about ${c.Service} is limited to the amount you paid us in the 12 months before the claim, or US$100 if you paid nothing.` : `Our total liability for any claim about ${c.Service} is limited to US$100.`}`,
    'Nothing in these Terms limits liability that cannot be limited by law, such as liability for fraud or for death or personal injury caused by negligence. If you are a consumer, you keep any rights the law of your country gives you that cannot be waived.');
  add(`${n()}. Indemnity`, `If someone brings a claim against us because you broke these Terms or the law, you agree to cover our reasonable losses and costs, to the extent the law allows.`);
  add(`${n()}. Governing law and disputes`, `These Terms are governed by the laws of ${c.place}, without regard to its conflict-of-law rules.${a.arbitration ? ` Any dispute that we cannot settle informally will be resolved by binding arbitration on an individual basis, not as a class action, except that either of us may go to a small-claims court. You may opt out of arbitration within 30 days of first accepting these Terms by emailing ${c.email}.` : ` The courts of ${a.venue.trim() || c.place} have jurisdiction over any dispute, unless the law where you live gives you the right to use your local courts.`}`,
    'Before starting any formal proceedings, please contact us so we can try to resolve the problem.');
  add(`${n()}. Changes to these Terms`, `We may change these Terms. We will post the new version here and update the date above. If a change is significant, we will give you reasonable notice. If you keep using ${c.Service} after the change takes effect, you accept the new Terms.`);
  add(`${n()}. General`, 'If part of these Terms is found to be unenforceable, the rest stays in force. If we do not enforce a term, that is not a waiver. You may not transfer your rights under these Terms without our consent; we may transfer ours as part of a merger or sale. These Terms, together with our privacy policy, are the whole agreement between us about ' + c.Service + '.');
  add(`${n()}. Contact`, 'Questions about these Terms:', contactBlock(a, c));
  return { title: 'Terms of Service', subtitle: c.name, updated: c.updated, sections: S };
}

// ------------------------------------------------------------------ Cookie notice
export function buildCookies(a0) {
  const a = { ...DEFAULTS, ...a0 }; const c = ctx(a); const S = [];
  const add = (h, ...blocks) => S.push({ h, blocks: blocks.flat().filter(Boolean) });
  add('', `This notice explains how ${c.company} uses cookies and similar technologies on ${c.name}${c.url ? ` (${c.url})` : ''}.`);
  add('1. What cookies are', 'Cookies are small text files that a website stores on your device. They let the site remember you between pages and visits. Similar technologies, such as local storage and pixels, work in much the same way, and this notice covers them too.');
  const kinds = [];
  if (a.cookies.includes('essential')) kinds.push('Essential cookies. Needed for the site to work: signing in, security, remembering your basket or your cookie choice. They cannot be switched off.');
  if (a.cookies.includes('preferences')) kinds.push('Preference cookies. Remember settings such as language, region or theme.');
  if (a.cookies.includes('analytics') || c.analytics.length) kinds.push(`Analytics cookies. Tell us how many people visit and how they use the site, so we can improve it.${c.analytics.length ? ` Provided by ${list(c.analytics)}.` : ''}`);
  if (a.cookies.includes('advertising') || c.ads.length) kinds.push(`Advertising cookies. Used to show adverts${a.personalisedAds ? ' that match your interests' : ''}, limit how often you see them and measure results.${c.ads.length ? ` Provided by ${list(c.ads)}.` : ''}`);
  if (!kinds.length) add('2. Cookies we use', 'We do not use cookies.');
  else add('2. Cookies we use', { list: kinds }, c.analytics.length || c.ads.length ? 'Cookies set by the providers named above are "third-party" cookies: those companies can also read them and use the information under their own privacy policies.' : '');
  add('3. Your choices', { list: [
    ...(a.gdpr ? ['When you first visit, we ask for your consent before setting any non-essential cookies. You can change your mind at any time using the cookie settings link on the site.'] : []),
    'You can block or delete cookies in your browser settings. Each browser explains how in its help pages.',
    ...(c.ads.some((x) => /Google/.test(x)) ? ['You can turn off personalised Google ads at https://adssettings.google.com.'] : []),
    ...(c.analytics.includes('Google Analytics') ? ['You can opt out of Google Analytics with the browser add-on at https://tools.google.com/dlpage/gaoptout.'] : []),
    'If you block essential cookies, some parts of the site may stop working.'] });
  add('4. Changes', 'We may update this notice when the cookies we use change. The date at the top shows the latest version.');
  add('5. Contact', `Questions about cookies: ${c.email}.`);
  return { title: 'Cookie Notice', subtitle: c.name, updated: c.updated, sections: S };
}

// ------------------------------------------------------------------ Disclaimer
export const DISCLAIMERS = [['general', 'General information only'], ['professional', 'Not professional advice'], ['links', 'External links'], ['affiliate', 'Affiliate links'], ['ads', 'Advertising and sponsorship'], ['testimonials', 'Testimonials and results'], ['errors', 'Errors and omissions'], ['fairuse', 'Fair use of copyrighted material'], ['views', 'Views expressed']];
export const PROFESSIONS = [['none', 'General'], ['medical', 'Medical / health'], ['legal', 'Legal'], ['financial', 'Financial / investment'], ['fitness', 'Fitness / nutrition'], ['tax', 'Tax / accounting']];
export function buildDisclaimer(a0) {
  const a = { ...DEFAULTS, ...a0 }; const c = ctx(a); const S = [];
  const add = (h, ...blocks) => S.push({ h, blocks: blocks.flat().filter(Boolean) });
  const on = (k) => a.disc.includes(k);
  const pro = { medical: ['medical', 'a doctor or other qualified health professional'], legal: ['legal', 'a qualified lawyer'], financial: ['financial or investment', 'a licensed financial adviser'], fitness: ['medical, fitness or nutrition', 'a doctor before starting any diet or exercise programme'], tax: ['tax or accounting', 'a qualified accountant or tax adviser'], none: ['professional', 'a suitably qualified professional'] }[a.profession] || ['professional', 'a suitably qualified professional'];
  if (on('general')) add('General information', `The information on ${c.name}${c.url ? ` (${c.url})` : ''} is provided by ${c.company} for general information only. We try to keep it accurate and up to date, but we make no promises, express or implied, about its completeness, accuracy or reliability. You rely on it at your own risk.`);
  if (on('professional')) add(`Not ${pro[0]} advice`, `Nothing on ${c.name} is ${pro[0]} advice, and it is not a substitute for advice from ${pro[1]}. Do not act, or delay acting, on the basis of what you read here without taking advice that fits your own situation.`,
    a.profession === 'medical' || a.profession === 'fitness' ? 'If you think you have a medical emergency, call your doctor or the emergency services immediately.' : '',
    a.profession === 'financial' ? 'Investments can go down as well as up. Past performance does not guarantee future results.' : '');
  if (on('links')) add('External links', `${c.name} may link to websites we do not run. We do not control or endorse their content and are not responsible for it or for any loss that comes from using them.`);
  if (on('affiliate')) add('Affiliate links', `Some links on ${c.name} are affiliate links. If you buy through them we may earn a commission, at no extra cost to you. We only recommend products we believe are useful, and commissions do not change our opinions.${a.ads.includes('Amazon Associates') ? ' As an Amazon Associate we earn from qualifying purchases.' : ''}`);
  if (on('ads')) add('Advertising and sponsorship', `${c.name} may show adverts and sponsored content. Sponsored content is labelled. An advert appearing here is not an endorsement by us.`);
  if (on('testimonials')) add('Testimonials and results', 'Testimonials describe individual experiences. They are not a guarantee that you will get the same results, which depend on many things outside our control.');
  if (on('errors')) add('Errors and omissions', `${c.name} may contain mistakes or out-of-date information. We may change or remove content at any time without notice, and we are not obliged to update it.`);
  if (on('fairuse')) add('Fair use', `${c.name} may include copyrighted material whose use has not been specifically authorised by the owner. We use it for purposes such as comment, criticism, news reporting, teaching and research, which we believe is "fair use" or "fair dealing" under copyright law. If you own material shown here and want it removed, contact ${c.email}.`);
  if (on('views')) add('Views expressed', `Views expressed on ${c.name} belong to the authors and do not necessarily reflect the views of ${c.company} or of any organisation the authors are connected with.`);
  add('Limit of liability', `To the fullest extent the law allows, ${c.company} is not liable for any loss or damage, including indirect or consequential loss, arising from the use of ${c.name}. Nothing here limits liability that cannot be limited by law.`);
  add('Contact', `Questions about this disclaimer: ${c.email}.`);
  return { title: 'Disclaimer', subtitle: c.name, updated: c.updated, sections: S };
}

// ------------------------------------------------------------------ Refund policy
export function buildRefund(a0) {
  const a = { ...DEFAULTS, ...a0 }; const c = ctx(a); const S = [];
  const add = (h, ...blocks) => S.push({ h, blocks: blocks.flat().filter(Boolean) });
  const days = Number(a.refundDays) || 0; const t = a.refundType;
  const what = { physical: 'physical products', digital: 'digital products', services: 'services', subscription: 'subscriptions' }[t];
  add('', `This policy explains when ${c.company} gives refunds for ${what} bought through ${c.name}${c.url ? ` (${c.url})` : ''}.`);
  if (a.refundNone) {
    add('1. No refunds', `All sales are final. We do not offer refunds${t === 'physical' ? ', returns or exchanges' : ''}, except where the product or service is faulty or not as described, or where the law gives you the right to one.`);
  } else if (t === 'physical') {
    add('1. Returns', `You may return an item within ${days} days of receiving it.`, 'To be accepted, the item must be:', { list: [
      a.refundCondition === 'unused' ? 'Unused and in the condition you received it' : 'In reasonable condition',
      'In its original packaging, with tags and accessories', 'Accompanied by the receipt or order number'] });
    add('2. How to return an item', `Email ${c.email} with your order number and the reason for the return. We will send you return instructions. Please do not send anything back without contacting us first.`,
      a.returnShipping === 'customer' ? 'You pay the cost of return shipping, unless the item is faulty or we sent the wrong one. We recommend a tracked service; we cannot refund items that do not reach us.' : 'We provide a prepaid return label at no cost to you.',
      Number(a.restocking) > 0 ? `A restocking fee of ${Number(a.restocking)}% is deducted from refunds for items that are not faulty.` : '');
  } else if (t === 'digital') {
    add('1. Refunds', `Because digital products are delivered immediately and cannot be returned, we offer refunds within ${days} days of purchase where the product does not work as described and we cannot fix the problem, or where you have not yet downloaded or accessed it.`);
  } else if (t === 'services') {
    add('1. Refunds', `You may cancel and ask for a refund within ${days} days of purchase. If work has already started, we refund the part of the price that covers work not yet done.`);
  } else {
    add('1. Cancelling a subscription', 'You can cancel at any time from your account settings or by emailing us. Your subscription stays active until the end of the period you have paid for, and you are not charged again.');
    add('2. Refunds', `If you ask within ${days} days of your first payment${a.trial ? ' after any free trial' : ''}, we refund that payment in full. Renewal payments are refundable within ${Math.min(days, 14) || 14} days of the renewal date if you have not used the service in that time. We do not give partial refunds for unused time after that.`);
  }
  const n = () => S.filter((s) => s.h).length + 1;
  if (!a.refundNone && a.exceptions.trim()) add(`${n()}. What cannot be refunded`, { list: a.exceptions.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) });
  else if (!a.refundNone && t === 'physical') add(`${n()}. What cannot be returned`, { list: ['Gift cards', 'Personalised or made-to-order items', 'Perishable goods', 'Items marked as final sale', 'Personal-care items that have been opened, for hygiene reasons'] });
  add(`${n()}. Faulty, damaged or wrong items`, t === 'physical'
    ? `If an item arrives damaged or faulty, or is not what you ordered, contact ${c.email} as soon as you can, with a photo if possible. We will replace it or refund you in full, including shipping, at no cost to you.`
    : `If what you bought is faulty or not as described, contact ${c.email}. We will fix the problem or refund you.`);
  if (!a.refundNone) add(`${n()}. How refunds are paid`, `Once we approve a refund${t === 'physical' ? ' and receive the item' : ''}, we pay it ${a.refundMethod === 'credit' ? 'as store credit' : 'to your original payment method'} within ${Number(a.refundTime) || 10} business days. Your bank or card provider may take longer to show it.`);
  add(`${n()}. Your legal rights`, 'This policy is in addition to your legal rights. In some places, including the EU and the UK, consumers buying online may cancel most orders within 14 days, and goods must be as described and of satisfactory quality. Nothing in this policy reduces those rights.');
  add(`${n()}. Contact`, 'Questions about refunds:', contactBlock(a, c));
  return { title: t === 'physical' ? 'Return & Refund Policy' : 'Refund Policy', subtitle: c.name, updated: c.updated, sections: S };
}

export const DOCS = { privacy: ['Privacy policy', buildPrivacy], terms: ['Terms of service', buildTerms], cookies: ['Cookie notice', buildCookies], disclaimer: ['Disclaimer', buildDisclaimer], refund: ['Refund policy', buildRefund] };

// ------------------------------------------------------------------ Renderers
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<)]+[^\s<).,])/g, '<a href="$1">$1</a>').replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '<a href="mailto:$1">$1</a>');

export function toHtml(doc, { fragment = true } = {}) {
  let s = `<h1>${esc(doc.title)}</h1>\n<p><strong>${esc(doc.subtitle)}</strong><br>Last updated: ${esc(doc.updated)}</p>\n`;
  for (const sec of doc.sections) {
    if (sec.h) s += `<h2>${esc(sec.h)}</h2>\n`;
    for (const b of sec.blocks) s += typeof b === 'string' ? `<p>${linkify(b)}</p>\n` : `<ul>\n${b.list.map((x) => `  <li>${linkify(x)}</li>`).join('\n')}\n</ul>\n`;
  }
  if (fragment) return s;
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(doc.title)} — ${esc(doc.subtitle)}</title>\n<style>body{font:16px/1.65 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#1a1a1a}h1{font-size:30px}h2{font-size:19px;margin-top:32px}a{color:#1a56db}</style>\n</head>\n<body>\n${s}</body>\n</html>\n`;
}
/** Escape characters Markdown would treat as markup (HTML tags, emphasis, links) in user-supplied text. */
const mdEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/[<>*_`[\]]/g, (c) => `\\${c}`);
export function toMarkdown(doc) {
  let s = `# ${mdEsc(doc.title)}\n\n**${mdEsc(doc.subtitle)}**  \nLast updated: ${doc.updated}\n\n`;
  for (const sec of doc.sections) {
    if (sec.h) s += `## ${mdEsc(sec.h)}\n\n`;
    for (const b of sec.blocks) s += typeof b === 'string' ? `${mdEsc(b)}\n\n` : `${b.list.map((x) => `- ${mdEsc(x)}`).join('\n')}\n\n`;
  }
  return s.trim() + '\n';
}
export function toText(doc) {
  let s = `${doc.title.toUpperCase()}\n${doc.subtitle}\nLast updated: ${doc.updated}\n\n`;
  for (const sec of doc.sections) {
    if (sec.h) s += `${sec.h.toUpperCase()}\n\n`;
    for (const b of sec.blocks) s += typeof b === 'string' ? `${b}\n\n` : `${b.list.map((x) => `  • ${x}`).join('\n')}\n\n`;
  }
  return s.trim() + '\n';
}
export const wordCount = (doc) => toText(doc).split(/\s+/).filter(Boolean).length;
