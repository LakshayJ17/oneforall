// Word and domain lists for the email tools. Kept in code, no network.

/** Phrases that spam filters and readers associate with spam (matched as whole words, case-insensitive). */
export const SPAM_TERMS = [
  // money
  'free', 'free gift', 'free money', 'free access', 'free trial', 'free offer', 'free cash', 'free quote', 'free bonus', 'cash', 'cash bonus', 'cash prize', 'fast cash',
  'extra cash', 'extra income', 'earn money', 'earn cash', 'earn $', 'make money', 'money back', 'money-back guarantee', 'double your money', 'double your income',
  'billion', 'million dollars', 'millionaire', 'big bucks', 'income', 'investment', 'no investment', 'profit', 'profits', 'credit', 'credit card offers', 'debt', 'eliminate debt',
  'consolidate debt', 'lowest price', 'lowest rate', 'best price', 'cheap', 'cheapest', 'bargain', 'discount', 'save big', 'save up to', 'half price', 'price slashed', 'clearance',
  'pure profit', 'financial freedom', 'get paid', 'refinance', 'mortgage', 'loan', 'loans', 'pre-approved', 'pre approved', 'no fees', 'no hidden costs', 'no hidden fees', 'no credit check',
  '$$$', '€€€', '£££', '100% free', '100% satisfied', '50% off', '75% off', '90% off', 'percent off', 'all natural',
  // urgency / pressure
  'urgent', 'act now', 'act immediately', 'apply now', 'call now', 'buy now', 'order now', 'click here', 'click below', 'click now', 'do it today', "don't delete", "don't hesitate",
  'expires today', 'final notice', 'immediately', 'instant', 'last chance', 'limited time', 'limited time offer', 'now only', 'offer expires', 'once in a lifetime', 'only today',
  'take action now', 'time limited', 'while supplies last', 'what are you waiting for', 'urgent response', 'respond now', 'hurry up', 'get it now', 'sign up free today',
  // too good to be true
  'guarantee', 'guaranteed', '100% guaranteed', 'risk-free', 'risk free', 'no risk', 'no catch', 'no strings attached', 'no obligation', 'no questions asked', 'miracle', 'amazing',
  'incredible deal', 'unbelievable', 'unlimited', 'winner', 'winning', 'you have won', "you've won", 'you are a winner', 'congratulations you', 'prize', 'prizes', 'jackpot', 'lottery',
  'giveaway', 'bonus', 'special promotion', 'exclusive deal', 'best deal', 'big savings', 'satisfaction guaranteed', 'trial', 'certified', 'promise you',
  // shady / deceptive
  'dear friend', 'dear winner', 'hello dear', 'not spam', 'this is not spam', 'not junk', 'unsubscribe', 'remove me', 'opt in', 'verify your account', 'confirm your account',
  'account suspended', 'password', 'social security', 'bank account', 'wire transfer', 'western union', 'nigerian', 'inheritance', 'beneficiary', 'claim now', 'claim your',
  'act fast', 'secret', 'hidden', 'cancel at any time', 'stop snoring', 'lose weight', 'weight loss', 'viagra', 'pharmacy', 'casino', 'bitcoin', 'crypto', 'forex', 'work from home',
  'be your own boss', 'meet singles', 'hot singles', 'xxx', 'adult', 'f r e e', 'investment opportunity', 'online degree', 'hidden charges', 'cards accepted', 'compare rates',
];

/** Urgency words: fine in moderation, a warning when overused. */
export const URGENCY_TERMS = ['urgent', 'now', 'today', 'tonight', 'hurry', 'last chance', 'final hours', 'final call', 'ends today', 'ends tonight', 'ends soon', 'expires', 'expiring',
  'deadline', 'limited time', 'act fast', 'act now', "don't miss", 'dont miss', 'only hours left', 'hours left', 'last day', 'final day', 'before it\'s gone', 'running out', 'immediately', 'asap'];

/** ~45 popular mailbox providers, used to catch domain typos. */
export const PROVIDERS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.co.in', 'yahoo.fr', 'yahoo.de', 'ymail.com', 'rocketmail.com', 'hotmail.com', 'hotmail.co.uk',
  'hotmail.fr', 'hotmail.it', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'gmx.com', 'gmx.de', 'gmx.net',
  'web.de', 'mail.com', 'zoho.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'comcast.net', 'verizon.net', 'att.net', 'sbcglobal.net', 'cox.net', 'bellsouth.net', 'charter.net',
  'qq.com', '163.com', 'rediffmail.com', 'fastmail.com', 'btinternet.com', 'orange.fr', 'free.fr', 'libero.it', 't-online.de', 'shaw.ca', 'rogers.com', 'tutanota.com', 'hey.com'];

/** Common misspellings of top-level domains. */
export const TLD_TYPOS = { con: 'com', cmo: 'com', cpm: 'com', xom: 'com', vom: 'com', comm: 'com', coom: 'com', ocm: 'com', cim: 'com', clm: 'com', copm: 'com', ccom: 'com', comn: 'com',
  nte: 'net', ent: 'net', nett: 'net', nrt: 'net', ogr: 'org', rog: 'org', orgg: 'org', prg: 'org' };

/** Local parts that usually reach a team or a robot rather than a person. */
export const ROLE_ACCOUNTS = ['abuse', 'accounting', 'accounts', 'admin', 'administrator', 'all', 'billing', 'bookings', 'careers', 'community', 'compliance', 'contact', 'contactus',
  'customercare', 'customerservice', 'customersupport', 'dev', 'devnull', 'donotreply', 'enquiries', 'enquiry', 'everyone', 'feedback', 'finance', 'help', 'helpdesk', 'hello',
  'hostmaster', 'hr', 'info', 'information', 'inquiries', 'inquiry', 'it', 'jobs', 'legal', 'list', 'mail', 'mailerdaemon', 'marketing', 'media', 'newsletter', 'noc', 'noreply',
  'notifications', 'office', 'orders', 'partners', 'postmaster', 'press', 'privacy', 'recruiting', 'recruitment', 'reception', 'root', 'sales', 'security', 'service', 'staff',
  'subscribe', 'support', 'sysadmin', 'team', 'tech', 'unsubscribe', 'webmaster', 'welcome', 'www'];

/** Well-known disposable / throwaway email domains. */
export const DISPOSABLE = ['0-mail.com', '10minutemail.com', '10minutemail.net', '10minutemail.co.uk', '10minmail.com', '20minutemail.com', '30minutemail.com', '33mail.com', '1secmail.com',
  '1secmail.net', '1secmail.org', 'anonbox.net', 'anonymbox.com', 'armyspy.com', 'binkmail.com', 'bobmail.info', 'boximail.com', 'burnermail.io', 'byom.de', 'chacuo.net',
  'cuvox.de', 'dayrep.com', 'deadaddress.com', 'despam.it', 'devnullmail.com', 'discard.email', 'discardmail.com', 'discardmail.de', 'dispostable.com', 'dodgit.com', 'dropmail.me',
  'e4ward.com', 'einrot.com', 'emailfake.com', 'emailondeck.com', 'emailsensei.com', 'emailtemporanea.com', 'emailtemporanea.net', 'emailtemporar.ro', 'emailthe.net', 'emailwarden.com',
  'emailx.at.hm', 'emltmp.com', 'emz.net', 'fakeinbox.com', 'fakemail.net', 'fakemailgenerator.com', 'fastacura.com', 'filzmail.com', 'fleckens.hu', 'getairmail.com', 'getnada.com',
  'getonemail.com', 'gishpuppy.com', 'grr.la', 'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info', 'guerrillamail.net', 'guerrillamail.org',
  'guerrillamailblock.com', 'gustr.com', 'harakirimail.com', 'hidemail.de', 'hmamail.com', 'hulapla.de', 'ieatspam.eu', 'ieatspam.info', 'imgof.com', 'incognitomail.com',
  'incognitomail.org', 'inboxbear.com', 'inboxkitten.com', 'instant-mail.de', 'jetable.com', 'jetable.fr.nf', 'jetable.net', 'jetable.org', 'jourrapide.com', 'kasmail.com',
  'killmail.com', 'kurzepost.de', 'lhsdv.com', 'lroid.com', 'mail-temp.com', 'mail.tm', 'mail1a.de', 'mail7.io', 'mailcatch.com', 'maildrop.cc', 'mailexpire.com', 'mailforspam.com',
  'mailfreeonline.com', 'mailimate.com', 'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator2.com', 'mailmetrash.com', 'mailmoat.com', 'mailnesia.com', 'mailnull.com',
  'mailpoof.com', 'mailsac.com', 'mailshell.com', 'mailtemp.info', 'mailtothis.com', 'mailzilla.com', 'meltmail.com', 'mintemail.com', 'moakt.com', 'mohmal.com', 'mt2015.com',
  'mytemp.email', 'mytrashmail.com', 'nada.email', 'neomailbox.com', 'no-spam.ws', 'nobulk.com', 'noclickemail.com', 'nomail.xl.cx', 'nospam.ze.tc', 'nowmymail.com', 'objectmail.com',
  'one-time.email', 'onewaymail.com', 'owlymail.com', 'pokemail.net', 'proxymail.eu', 'putthisinyourspamdatabase.com', 'quickinbox.com', 'rcpt.at', 'rhyta.com', 'rmqkr.net',
  'safetymail.info', 'sharklasers.com', 'shieldemail.com', 'shitmail.me', 'smellfear.com', 'snakemail.com', 'sneakemail.com', 'sofort-mail.de', 'spam4.me', 'spamavert.com',
  'spambob.com', 'spambog.com', 'spambox.us', 'spamcero.com', 'spamex.com', 'spamfree24.org', 'spamgourmet.com', 'spamherelots.com', 'spamhole.com', 'spaml.com', 'spammotel.com',
  'spamspot.com', 'spamthis.co.uk', 'spamthisplease.com', 'superrito.com', 'supermailer.jp', 'teleworm.us', 'temp-mail.io', 'temp-mail.org', 'temp-mail.ru', 'tempail.com',
  'tempemail.com', 'tempemail.net', 'tempinbox.com', 'tempmail.com', 'tempmail.de', 'tempmail.dev', 'tempmail.net', 'tempmail.plus', 'tempmailaddress.com', 'tempmailo.com',
  'tempr.email', 'tempsky.com', 'temporarily.de', 'temporaryemail.net', 'temporaryinbox.com', 'thankyou2010.com', 'thisisnotmyrealemail.com', 'throam.com', 'throwam.com',
  'throwawayemailaddress.com', 'throwawaymail.com', 'tmail.ws', 'tmailinator.com', 'tmpmail.net', 'tmpmail.org', 'trash-mail.com', 'trash-mail.de', 'trash2009.com', 'trashmail.at',
  'trashmail.com', 'trashmail.de', 'trashmail.me', 'trashmail.net', 'trashmail.org', 'trashmail.ws', 'trashmailer.com', 'trashymail.com', 'trbvm.com', 'tyldd.com', 'uggsrock.com',
  'wegwerfemail.de', 'wegwerfmail.de', 'wegwerfmail.net', 'wegwerfmail.org', 'wh4f.org', 'yepmail.net', 'yopmail.com', 'yopmail.fr', 'yopmail.net', 'zetmail.com', 'zippymail.info', 'zoemail.org'];
