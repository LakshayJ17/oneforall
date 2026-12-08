// Resume ATS Checker: pure analysis (no DOM). Keyword matching against a job description and
// heuristic format checks. Input is a list of text "units" (lines/paragraphs/bullets) with optional layout hints.

/* ------------------------------------------------------------------ */
/* Word lists                                                          */
/* ------------------------------------------------------------------ */

const STOP_WORDS = `a about above across after again against all almost along already also although always am among an and another any anyone anything are
around as at away be became because become becomes been before being below between both but by can cannot could did do does doing done down during each
either else enough etc even ever every few for from further get gets getting give given go goes going got had has have having he her here hers herself him
himself his how however i if in into is it its itself just keep least less let like likely made make makes making many may me might mine more most much must
my myself near need needs neither never next no none nor not now of off often on once one only onto or other others otherwise our ours ourselves out over
own per perhaps please put quite rather really same see seem seems several shall she should since so some something sometimes still such than that the
their theirs them themselves then there these they this those though through throughout thus to together too toward towards under until up upon us use
used uses using very via want was way we well were what whatever when whenever where whereas wherever whether which while who whoever whole whom whose
why will with within without would yet you your yours yourself yourselves e.g i.e eg ie vs`;

// Words that appear in almost every job advert and say nothing about the skills wanted.
const JD_FILLER = `ability abilities able access achieve achieved additional advantage all-around applicant applicants application applications apply
approach area areas around asset assets attitude availability available background base based basic benefit benefits best better bonus brings build
building candidate candidates career chance closely colleague colleagues come comfortable commitment committed company competitive contribute
contributing culture current customer-focused daily day days deadline deadlines dedicated deep degree demonstrated demonstrable desire desired
detail details develop developing diverse diversity drive driven duties duty dynamic eager effective effectively employee employees employer
employment empower encourage ensure ensuring environment equal equivalent essential etc excellent exceptional excited exciting exp experience
experienced experiences expert expertise exposure extensive familiar familiarity fast fast-paced field find flexible focus focused following full
fun gender global goal goals good great grow growing growth hands hands-on happy help helping high highly hire hiring hours ideal ideally identity
impact include includes including individual individuals industry insurance interest interested join joining key know knowledge large lead level
life like looking love make mission month months motivated multiple must national nice offer offering office opportunity opportunities orientation
origin our paced paid part passion passionate people perks person place plus position positive preferred previous primary prior proficiency
proficient proven quality race range ready related relevant religion remote required requirement requirements responsibilities responsibility
responsible results role roles salary self self-starter sex sexual similar skill skilled skills solid somebody someone sound start status strong
success successful suitable support take team teams thrive time tools top track type understanding unique us value values variety veteran want ways
welcome well-being willing senior junior mid-level principal intern willingness wonderful work worked working world year years`;

export const STOP = new Set([...STOP_WORDS.split(/\s+/), ...JD_FILLER.split(/\s+/)].filter(Boolean));

// Known skills and tools (canonical keys after tokenising). Single words and phrases.
const KNOWN_LIST = `python java javascript typescript c++ c# f# golang rust ruby php swift kotlin scala r sql nosql html css sass bash shell powershell perl matlab
dart elixir haskell lua objectivec solidity vba cobol fortran assembly graphql rest api apis json xml yaml
react angular vue svelte node.js next.js nuxt express django flask fastapi spring springboot .net asp.net rails laravel symfony jquery redux
tailwind bootstrap webpack vite jest cypress selenium playwright pytest junit mocha storybook
tensorflow pytorch keras scikit pandas numpy scipy matplotlib spark pyspark hadoop hive kafka airflow dbt snowflake databricks bigquery redshift
tableau looker excel powerpoint word outlook sharepoint airtable notion confluence jira asana trello figma sketch photoshop illustrator indesign
premiere aftereffects canva framer invision zeplin miro
git github gitlab bitbucket docker kubernetes terraform ansible puppet chef jenkins circleci travis helm prometheus grafana datadog splunk nginx apache
linux unix windows macos ios android aws azure gcp heroku vercel netlify firebase supabase cloudflare lambda ec2 s3 rds dynamodb
postgresql mysql mariadb sqlite oracle mongodb redis elasticsearch cassandra neo4j
salesforce hubspot sap netsuite quickbooks xero zendesk intercom marketo mailchimp hootsuite semrush ahrefs shopify wordpress magento
agile scrum kanban lean devops devsecops mlops ci/cd tdd bdd microservices serverless oop sdlc itil prince2 pmp c
seo sem ppc crm erp kpi kpis okr okrs roi saas b2b b2c ecommerce ux ui ui/ux etl llm llms nlp
security cybersecurity networking tcp/ip dns http https oauth sso iam soc siem
accounting bookkeeping budgeting forecasting auditing payroll compliance taxation underwriting procurement logistics
recruiting onboarding negotiation copywriting editing proofreading photography videography illustration animation
leadership mentoring coaching communication presentation stakeholder analytics statistics
machine learning|deep learning|data analysis|data analytics|data science|data engineering|data visualization|data modeling|data pipelines
computer vision|natural language processing|artificial intelligence|generative artificial intelligence|large language models|prompt engineering|six sigma
project management|product management|program management|stakeholder management|change management|risk management|people management
account management|vendor management|supply chain|inventory management|quality assurance|quality control|test automation|unit testing
integration testing|a/b testing|user research|usability testing|user experience|user interface|interaction design|visual design|design systems
information architecture|wireframing|prototyping|content strategy|content marketing|digital marketing|social media|email marketing
growth marketing|performance marketing|brand management|public relations|market research|lead generation|business development
customer success|customer service|customer support|technical support|sales operations|financial modeling|financial analysis|financial reporting
cost reduction|process improvement|cloud computing|distributed systems|system design|software development|software engineering|web development
mobile development|front end|back end|full stack|object oriented|version control|code review|incident management|site reliability
infrastructure as code|google analytics|google ads|power bi|amazon web services|google cloud|microsoft azure|microsoft office|g suite|google workspace
spring boot|ruby on rails|react native|problem solving|critical thinking|time management|cross functional|attention to detail`;
const KNOWN_RAW = new Set();
// Lines with "|" list phrases; other lines list single words.
for (const line of KNOWN_LIST.split('\n')) {
  if (line.includes('|')) line.split('|').map((x) => x.trim()).filter(Boolean).forEach((p) => KNOWN_RAW.add(p));
  else line.split(/\s+/).filter(Boolean).forEach((w) => KNOWN_RAW.add(w));
}

// Different spellings → one key.
const ALIAS = {
  nodejs: 'node.js', node: 'node.js', 'react.js': 'react', reactjs: 'react', 'vue.js': 'vue', vuejs: 'vue', nextjs: 'next.js', 'angular.js': 'angular', angularjs: 'angular',
  apis: 'api', kpis: 'kpi', okrs: 'okr', llms: 'llm', js: 'javascript', ecmascript: 'javascript', es6: 'javascript', ts: 'typescript', go: 'golang', postgres: 'postgresql', psql: 'postgresql', mongo: 'mongodb', k8s: 'kubernetes',
  cicd: 'ci/cd', dotnet: '.net', 'net core': '.net', csharp: 'c#', cpp: 'c++', 'objective c': 'objectivec', 'scikit learn': 'scikit', sklearn: 'scikit', 'ms excel': 'excel',
  'springboot': 'spring boot', 'e commerce': 'ecommerce', 'ui ux': 'ui/ux', 'ux ui': 'ui/ux', 'ux/ui': 'ui/ux', 'front end': 'frontend', 'back end': 'backend', 'full stack': 'fullstack',
  'frontend': 'frontend', 'backend': 'backend', 'fullstack': 'fullstack', 'gsuite': 'g suite', 'powerbi': 'power bi', 'tensor flow': 'tensorflow',
};
// Acronyms that stand for a phrase: the acronym is expanded so either spelling matches.
const EXPAND = {
  ml: 'machine learning', ai: 'artificial intelligence', nlp: 'natural language processing', aws: 'amazon web services', gcp: 'google cloud', qa: 'quality assurance',
  seo: 'search engine optimization', dl: 'deep learning', cv: null, bi: 'business intelligence', cx: 'customer experience', ux: 'user experience',
  ga: 'google analytics', iac: 'infrastructure as code', sre: 'site reliability', ooo: null,
};
['amazon web services', 'search engine optimization', 'business intelligence', 'customer experience', 'frontend', 'backend', 'fullstack'].forEach((k) => KNOWN_RAW.add(k));
const KEEP_SLASH = new Set(['ci/cd', 'tcp/ip', 'ui/ux', 'ux/ui', 'a/b', 'pl/sql', 'i/o', 'b2b/b2c']);
const NO_STEM = new Set(['aws', 'kubernetes', 'analytics', 'windows', 'sales', 'news', 'series', 'status', 'canvas', 'pandas', 'redis', 'jenkins', 'postgres', 'express',
  'sass', 'less', 'css', 'business', 'process', 'access', 'address', 'success', 'class', 'ios', 'js', 'macos', 'physics', 'statistics',
  'economics', 'mathematics', 'logistics', 'ethics', 'graphics', 'electronics', 'robotics', 'genomics', 'aerospace', 'bus', 'gas', 'plus', 'focus', 'campus', 'virus',
  'bonus', 'census', 'thesis', 'spring', 'string', 'during', 'nothing', 'something', 'morning', 'evening', 'everything', 'anything', 'ceiling', 'wedding', 'pudding', 'seed', 'speed', 'need', 'feed', 'embed', 'red', 'bed', 'hundred', 'kindred', 'shed', 'analysis', 'basis', 'diagnosis', 'synthesis', 'emphasis', 'crisis', 'chassis', 'devops', 'mlops', 'devsecops', 'ops', 'hubspot']);

/* ------------------------------------------------------------------ */
/* Tokenising                                                          */
/* ------------------------------------------------------------------ */

function stem(w) {
  if (!/^[a-z]+$/.test(w) || w.length <= 3 || NO_STEM.has(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  // Light verb endings so "designed"/"designing" match "design"; doubled consonants are undone ("shipping" → "ship").
  if ((w.endsWith('ing') && w.length > 5) || (w.endsWith('ed') && w.length > 5)) {
    let r = w.slice(0, w.endsWith('ing') ? -3 : -2);
    if (/([bdgmnprt])\1$/.test(r)) r = r.slice(0, -1);
    return r;
  }
  if (/(ches|shes|xes|sses|zes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !/(ss|us|is|ys)$/.test(w)) return w.slice(0, -1);
  return w;
}
const keyOf = (w) => { const a = ALIAS[w]; if (a) return a; const s = stem(w); return ALIAS[s] || s; };
// Canonical form of every known skill, so "distributed systems" matches the stemmed key "distributed system".
const KNOWN = new Set([...KNOWN_RAW].map((p) => { const k = p.split(' ').map(keyOf).join(' '); return ALIAS[k] || k; }));

const RAW = /\.?[\p{L}\p{N}]+(?:[.\/'’\-][\p{L}\p{N}]+)*[+#]*/gu;
const isUpperish = (s) => /^\p{Lu}/u.test(s);

/**
 * Text → tokens [{ k (canonical key), s, e (offsets), surface, cap (capitalised mid-sentence or has symbols/digits), brk (punctuation before it) }].
 * Stop words are kept but flagged (stop: true) so phrases never span them.
 */
export function tokenize(text) {
  const out = [];
  let m; let last = 0;
  RAW.lastIndex = 0;
  while ((m = RAW.exec(text))) {
    let raw = m[0]; const start = m.index;
    const between = text.slice(last, start);
    const brk = out.length === 0 || /[^\s]/.test(between.replace(/[\-–—]/g, '')) || /\n/.test(between);
    const sentenceStart = out.length === 0 || /[.!?:;•|\n]/.test(between);
    last = start + raw.length;
    raw = raw.replace(/['’]s$/i, '');
    if (raw.startsWith('.') && !/^\.(net)$/i.test(raw)) raw = raw.slice(1);
    const pieces = [];
    const lower = raw.toLowerCase();
    if (lower.includes('/') && !KEEP_SLASH.has(lower)) {
      let off = 0;
      for (const p of raw.split('/')) { pieces.push({ t: p, o: off }); off += p.length + 1; }
    } else pieces.push({ t: raw, o: 0 });
    let first = true;
    for (const pc of pieces) {
      const lowerPc = pc.t.toLowerCase();
      let parts;
      if (lowerPc.includes('-')) {
        const ps = pc.t.split('-');
        const joined = ps.join('').toLowerCase();
        if (ps.some((p) => p.length <= 2) || KNOWN.has(joined) || ALIAS[joined]) parts = [{ t: ps.join(''), o: pc.o }];
        else { let off = pc.o; parts = ps.map((p) => { const r = { t: p, o: off }; off += p.length + 1; return r; }); }
      } else parts = [{ t: pc.t, o: pc.o }];
      for (const p of parts) {
        const surface = p.t; let low = surface.toLowerCase().replace(/[’']/g, '');
        if (!low || /^\d+([.,]\d+)?$/.test(low)) { first = false; continue; }
        if (low.length === 1) {
          // Single letters only count as the languages C and R when written in capitals.
          if (!(surface === 'C' || surface === 'R')) { first = false; continue; }
        }
        if (low === 'go' && surface !== 'Go') low = 'go-verb';
        if (low === 'go' && sentenceStart && first) low = 'go-verb';
        const s = start + p.o; const e = s + surface.length;
        const k = low === 'go-verb' ? 'go-verb' : keyOf(low);
        const sym = /[+#.\/]|\d/.test(low) && /\p{L}/u.test(low);
        const cap = sym || (isUpperish(surface) && !(sentenceStart && first)) || (surface.length > 1 && surface === surface.toUpperCase() && /\p{L}/u.test(surface));
        const stop = k === 'go-verb' || STOP.has(k) || (STOP.has(low) && !ALIAS[low]);
        const exp = EXPAND[low];
        if (exp) {
          const ks = exp.split(' ');
          ks.forEach((kk, i) => out.push({ k: keyOf(kk), s, e, surface, cap: true, stop: false, brk: (brk && first && i === 0), expanded: true, first: i === 0, abbr: low }));
        } else if (exp === null) {
          out.push({ k, s, e, surface, cap, stop: true, brk: brk && first });
        } else out.push({ k, s, e, surface, cap, stop, brk: brk && first });
        first = false;
      }
    }
  }
  // Known phrases that contain a stop word ("infrastructure as code") become one token.
  for (let i = 0; i < out.length; i++) {
    for (const ph of MERGE) {
      if (i + ph.length > out.length || out[i].k !== ph[0]) continue;
      if (ph.every((w, j) => out[i + j].k === w && (j === 0 || !out[i + j].brk))) {
        const last = out[i + ph.length - 1];
        out.splice(i, ph.length, { k: ph.join(' '), s: out[i].s, e: last.e, surface: text.slice(out[i].s, last.e), cap: out[i].cap, stop: false, brk: out[i].brk });
        break;
      }
    }
  }
  return out;
}
const MERGE = ['infrastructure as code', 'ruby on rails', 'attention to detail', 'test driven development', 'quality of service', 'go to market', 'point of sale', 'software as a service', 'proof of concept']
  .map((p) => p.split(' ').map((w) => keyOf(w)));
MERGE.forEach((p) => KNOWN.add(p.join(' ')));

/** Phrases (n = 1..3) built from runs of consecutive non-stop tokens that are not split by punctuation. */
function grams(tokens, maxN = 3) {
  const res = []; // { key, n, s, e, tokens }
  let run = [];
  const flush = () => {
    for (let i = 0; i < run.length; i++) {
      for (let n = 1; n <= maxN && i + n <= run.length; n++) {
        const slice = run.slice(i, i + n);
        // An expanded acronym must stay whole ("machine learning" from "ML" is one unit).
        if (slice[0].expanded && !slice[0].first) continue;
        const lastT = slice[n - 1]; const nextT = run[i + n];
        if (lastT.expanded && nextT && nextT.expanded && !nextT.first && nextT.s === lastT.s) continue;
        let key = slice.map((t) => t.k).join(' ');
        key = ALIAS[key] || key;
        res.push({ key, n: key.split(' ').length, s: slice[0].s, e: lastT.e, t: slice });
      }
    }
    run = [];
  };
  for (const t of tokens) {
    if (t.brk) flush();
    if (t.stop) { flush(); continue; }
    run.push(t);
  }
  flush();
  return res;
}

/* ------------------------------------------------------------------ */
/* Keyword extraction and matching                                     */
/* ------------------------------------------------------------------ */

/**
 * Pick the important terms in a job description.
 * Returns [{ key, label, count, weight, known, n }], most important first.
 */
export function extractKeywords(jd, { max = 36 } = {}) {
  const toks = tokenize(jd);
  const gs = grams(toks);
  const by = new Map();
  for (const g of gs) {
    let e = by.get(g.key);
    if (!e) { e = { key: g.key, n: g.n, count: 0, surfaces: new Map(), cap: 0 }; by.set(g.key, e); }
    e.count++;
    const surf = g.t[0].expanded ? g.t[0].surface : jd.slice(g.s, g.e).replace(/\s+/g, ' ');
    e.surfaces.set(surf, (e.surfaces.get(surf) || 0) + 1);
    if (g.t.every((t) => t.cap)) e.cap++;
  }
  const knownUnigram = (k) => KNOWN.has(k);
  const cands = [];
  for (const e of by.values()) {
    const known = KNOWN.has(e.key);
    if (e.n === 1) {
      if (e.key.length < 2) continue;
      if (!known && e.key.length < 3) continue;
    } else {
      // A phrase must be a known skill, or repeat and not just wrap a known single skill ("python development").
      const parts = e.key.split(' ');
      const acronyms = e.surfaces.size && [...e.surfaces.keys()].every((x) => /^[\p{Lu}\d]{2,}(\s+[\p{Lu}\d]{2,})+$/u.test(x));
      if (!known && !acronyms && (e.count < 2 || parts.some(knownUnigram))) continue;
    }
    const capShare = e.cap / e.count;
    const weight = e.count * (known ? 2 : 1) * (capShare >= 0.5 ? 1.5 : 1) * (e.n > 1 ? 1.2 : 1);
    cands.push({ ...e, known, weight });
  }
  // Drop words and pairs that only ever occur inside a chosen longer phrase.
  cands.sort((a, b) => b.n - a.n || b.weight - a.weight);
  const kept = [];
  for (const c of cands) {
    if (c.n < 3) {
      const inside = kept.filter((p) => p.n > c.n && ` ${p.key} `.includes(` ${c.key} `)).reduce((s, p) => s + p.count, 0);
      if (inside && c.count - inside <= 0 && !(c.n === 1 && c.known)) continue;
    }
    kept.push(c);
  }
  kept.sort((a, b) => b.weight - a.weight || b.count - a.count || a.key.localeCompare(b.key));
  // With a long advert, ignore one-off generic words: keep them only if there is room.
  const strong = kept.filter((c) => c.known || c.count > 1 || c.cap / c.count >= 0.5);
  const weak = kept.filter((c) => !strong.includes(c));
  const chosen = [...strong, ...weak].slice(0, max);
  return chosen.map((c) => ({ key: c.key, n: c.n, count: c.count, weight: Math.round(c.weight * 100) / 100, known: c.known, label: bestSurface(c.surfaces) }))
    .sort((a, b) => b.weight - a.weight || b.count - a.count);
}
function bestSurface(map) {
  let best = ''; let n = -1;
  for (const [s, c] of map) if (c > n || (c === n && /\p{Lu}/u.test(s) && !/\p{Lu}/u.test(best))) { best = s; n = c; }
  return best;
}

/** Count occurrences of each keyword in the resume. */
export function matchKeywords(keywords, resumeText) {
  const gs = grams(tokenize(resumeText));
  const counts = new Map();
  for (const g of gs) counts.set(g.key, (counts.get(g.key) || 0) + 1);
  const total = keywords.reduce((s, k) => s + k.weight, 0) || 1;
  const matched = []; const missing = [];
  let got = 0;
  for (const k of keywords) {
    const c = counts.get(k.key) || 0;
    if (c) { matched.push({ ...k, found: c }); got += k.weight; } else missing.push(k);
  }
  return { score: Math.round((got / total) * 100), matched, missing, total: keywords.length };
}

/* ------------------------------------------------------------------ */
/* Structure helpers                                                   */
/* ------------------------------------------------------------------ */

export const SECTIONS = {
  summary: ['summary', 'professional summary', 'profile', 'professional profile', 'about', 'about me', 'objective', 'career objective', 'personal statement', 'overview', 'career summary', 'executive summary'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'work history', 'career history', 'relevant experience', 'internships', 'internship', 'experience and internships'],
  education: ['education', 'academic background', 'academics', 'qualifications', 'academic qualifications', 'education and training', 'educational background'],
  skills: ['skills', 'technical skills', 'key skills', 'core skills', 'core competencies', 'competencies', 'skills and tools', 'tools', 'technologies', 'expertise', 'areas of expertise', 'skills summary'],
  projects: ['projects', 'personal projects', 'selected projects', 'key projects', 'academic projects', 'side projects', 'portfolio'],
};
const OTHER_HEADINGS = ['certifications', 'certificates', 'awards', 'honors', 'honours', 'achievements', 'languages', 'interests', 'hobbies', 'volunteering', 'volunteer experience',
  'publications', 'references', 'activities', 'leadership', 'additional information', 'courses', 'training', 'memberships', 'affiliations', 'contact', 'links', 'additional'];
const SECTION_NAMES = { summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills', projects: 'Projects' };

const normHead = (t) => t.toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
/** Is this unit a section heading? Returns the section kind ('experience', ..., 'other') or ''. */
export function headingKind(text) {
  const raw = text.trim();
  if (!raw || raw.length > 42) return '';
  const t = normHead(raw);
  if (!t || t.split(' ').length > 5) return '';
  for (const [kind, names] of Object.entries(SECTIONS)) if (names.includes(t)) return kind;
  if (OTHER_HEADINGS.includes(t)) return 'other';
  // "Work Experience & Internships", "Skills & Tools"
  for (const [kind, names] of Object.entries(SECTIONS)) if (names.some((n) => t.startsWith(`${n} `)) && t.split(' ').length <= 4 && /^[\p{Lu}\s&/]+$/u.test(raw)) return kind;
  if (/^[\p{Lu}][\p{Lu}\s&/]{2,}$/u.test(raw) && raw.split(/\s+/).length <= 4 && !/\d/.test(raw)) return 'other';
  return '';
}

const BULLET_RE = /^\s*(?:[•●▪◦○■□►▸‣⁃∙·\-–—*✓✔➢➤→»]|\d{1,2}[.)])\s*/;
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE_ANY = new RegExp(`\\b(?:(?:${MONTHS})\\.?\\s*\\d{2,4}|\\d{1,2}[/.\\-]\\d{4}|\\d{4}[/.\\-]\\d{1,2}|(?:19|20)\\d{2})\\b`, 'i');

const ACTION_VERBS = new Set(`accelerated accomplished achieved acquired acted adapted added addressed administered advanced advised advocated aligned allocated analysed analyzed
answered anticipated applied appointed appraised approved arranged assembled assessed assigned assisted attained audited authored automated balanced
boosted briefed budgeted built calculated campaigned captured catalogued centralised centralized chaired championed changed clarified closed coached
coded collaborated collected combined commissioned communicated compiled completed composed computed conceived conceptualised conceptualized condensed
conducted configured consolidated constructed consulted contracted contributed controlled converted convinced coordinated corrected counselled counseled
crafted created cultivated curated customised customized cut debugged decreased defined delegated delivered demonstrated deployed designed detected
determined developed devised diagnosed directed discovered dispatched documented doubled drafted drove earned edited educated eliminated enabled
encouraged engineered enhanced established estimated evaluated examined exceeded executed expanded expedited experimented explained explored extended
extracted fabricated facilitated finalised finalized fixed forecasted forged formalised formalized formed formulated fostered founded gained gathered
generated grew guided halved handled headed helped hired identified illustrated implemented improved increased influenced informed initiated innovated
inspected installed instituted instructed integrated interpreted interviewed introduced invented investigated launched led leveraged lifted lowered
maintained managed mapped marketed maximised maximized measured mediated mentored merged migrated minimised minimized modelled modeled moderated
modernised modernized monitored motivated navigated negotiated onboarded opened operated optimised optimized orchestrated organised organized originated
outperformed overhauled oversaw owned partnered performed persuaded piloted pioneered planned prepared presented prioritised prioritized processed produced
programmed projected promoted proposed prototyped proved provided published purchased qualified quantified raised ran rebuilt recommended reconciled
recorded recruited redesigned reduced re-engineered refactored refined regulated rehabilitated reinforced remodelled remodeled renegotiated reorganised
reorganized replaced reported represented researched resolved restored restructured retained revamped reviewed revised revitalised revitalized saved
scaled scheduled scoped screened secured selected served set shaped shipped simplified sold solved spearheaded specified sped sponsored stabilised
stabilized standardised standardized started steered streamlined strengthened structured succeeded supervised supported surpassed surveyed sustained
synthesised synthesized systematised systematized tailored targeted taught tested tightened trained transformed translated tripled troubleshot
uncovered unified upgraded validated verified visualised visualized won wrote`.split(/\s+/));
// Present-tense forms are also fine for a current role.
for (const v of [...ACTION_VERBS]) {
  const base = v.endsWith('ied') ? `${v.slice(0, -3)}y` : v.endsWith('ed') ? v.slice(0, -2) : null;
  if (base) { ACTION_VERBS.add(base); ACTION_VERBS.add(`${base}e`); ACTION_VERBS.add(`${base}s`); ACTION_VERBS.add(`${base}es`); }
}
['lead', 'leads', 'build', 'builds', 'run', 'runs', 'write', 'writes', 'drive', 'drives', 'grow', 'grows', 'own', 'owns', 'sell', 'sells', 'teach', 'teaches', 'win', 'oversee', 'oversees', 'make', 'makes'].forEach((v) => ACTION_VERBS.add(v));

const WEAK_PHRASES = ['responsible for', 'responsibilities included', 'duties included', 'duties include', 'helped with', 'helped to', 'assisted with', 'assisted in', 'worked on', 'involved in',
  'tasked with', 'in charge of', 'participated in', 'was part of', 'familiar with', 'exposure to', 'team player', 'hard worker', 'hard-working', 'go-getter', 'detail-oriented',
  'results-driven', 'think outside the box', 'various tasks', 'etc.'];

/* ------------------------------------------------------------------ */
/* Full analysis                                                       */
/* ------------------------------------------------------------------ */

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quote = (s, n = 70) => { const t = s.trim().replace(/\s+/g, ' '); return `"${t.length > n ? `${t.slice(0, n - 3)}...` : t}"`; };

/**
 * doc = {
 *   units: [{ text, marker?, indent? }]  lines/paragraphs in reading order
 *   kind: 'pdf' | 'docx' | 'text', fileName?, pages?,
 *   pdf?: { textChars, pages, images, multiColumn, garbled, scanned }
 *   docx?: { tables, images, headerContact }
 * }
 * Returns { checks: [{ id, group, level: 'pass'|'warn'|'fail'|'info', title, why, fix }], stats, bullets, sectionsFound }
 */
export function analyze(doc) {
  const checks = [];
  const add = (id, group, level, title, why, fix = '') => checks.push({ id, group, level, title, why, fix });
  const text = doc.units.map((u) => u.text).join('\n');
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’+#.\-]*/gu) || []).length;

  /* ---------- File ---------- */
  if (doc.kind === 'pdf' && doc.pdf) {
    const p = doc.pdf;
    if (p.scanned || p.textChars < 40 * p.pages) {
      add('pdf-text', 'File', 'fail', 'No readable text in this PDF',
        p.images ? 'The pages are images (a scan or a photo), so an ATS sees an empty document.' : 'Text could not be extracted; it may be drawn as shapes or outlines.',
        'Export the resume from Word, Google Docs or this site\'s Resume Builder as a text PDF. If you only have a scan, run it through OCR PDF first.');
    } else if (p.garbled > 0.05) {
      add('pdf-text', 'File', 'warn', 'Some text may come out garbled', `${pct(p.garbled * 1000, 1000)}% of the extracted characters are unreadable symbols, usually from a font with custom encoding.`, 'Re-export with a standard font (Arial, Calibri, Georgia, Inter...) and check that copying text out of the PDF gives normal words.');
    } else add('pdf-text', 'File', 'pass', 'Text can be extracted', p.pages === 1 ? 'The page contains real, selectable text.' : `All ${p.pages} pages contain real, selectable text.`);
    if (!(p.scanned || p.textChars < 40 * p.pages)) {
      if (p.multiColumn) add('columns', 'File', 'warn', 'Looks like a multi-column layout', `Text on ${plural(p.multiColumn, 'page')} starts at two or more different horizontal positions, typical of sidebars and two-column templates. Many ATS read straight across the page and mix the columns.`, 'Use a single-column layout; put skills and contact details in normal sections instead of a sidebar.');
      else add('columns', 'File', 'pass', 'Single-column layout', 'Text reads top to bottom in one column, which parsers handle best.');
    }
    if (p.images) add('images', 'File', (p.scanned || p.textChars < 40 * p.pages) ? 'fail' : 'info', `${plural(p.images, 'image')} found`, 'An ATS ignores images, icons and photos, and any text inside them.', 'Make sure no important information (contact details, skills, logos with company names) exists only as an image. Many countries advise leaving the photo out.');
  }
  if (doc.kind === 'docx' && doc.docx) {
    const d = doc.docx;
    if (d.tables) add('tables', 'File', 'warn', `${plural(d.tables, 'table')} used for layout`, 'Some ATS read table cells out of order or skip them.', 'Replace layout tables with plain paragraphs and tab stops.');
    else add('tables', 'File', 'pass', 'No tables', 'Plain paragraphs are read reliably.');
    if (d.headerContact) add('header', 'File', 'warn', 'Contact details are in the page header', 'Some ATS skip Word headers and footers, so your email or phone may be lost.', 'Move your name and contact details into the main body of the document.');
    if (d.images) add('images', 'File', 'info', `${plural(d.images, 'image')} found`, 'An ATS ignores images and any text inside them.', 'Keep all important text as real text.');
  }
  if (doc.kind === 'pdf' && doc.pdf && (doc.pdf.scanned || doc.pdf.textChars < 40 * doc.pdf.pages)) {
    return { checks, stats: { words, pages: doc.pdf.pages, bullets: 0 }, sectionsFound: [], bullets: [] };
  }

  /* ---------- Contact ---------- */
  const email = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  // Phone: 9-15 digits with spaces, dots, dashes or brackets; not a date range like "2019 - 06/2022".
  const phone = text.match(/(?:\+?\(?\d[\d ().-]{7,}\d)/g)?.find((p) => { const d = p.replace(/\D/g, ''); return d.length >= 9 && d.length <= 15 && !/\b(19|20)\d{2}\s*[-–]\s*(0?[1-9]|1[0-2]|(19|20)\d{2})\b/.test(p); });
  const linkedin = /linkedin\.com\/(in|pub)\/[\w%-]+/i.test(text);
  const github = /(github|gitlab|bitbucket)\.(com|io|org)\/[\w-]+/i.test(text);
  const site = /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|net|org|io|dev|me|design|co|app|site|page|xyz|portfolio|info|in|uk)(?:\/[\w\-./]*)?\b/i.test(text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '').replace(/(linkedin|github|gitlab|bitbucket)\.(com|io|org)\S*/gi, ''))
    || /(behance|dribbble)\.net|medium\.com|kaggle\.com/i.test(text);
  add('email', 'Contact', email ? 'pass' : 'fail', email ? 'Email address found' : 'No email address', email ? email[0] : 'Recruiters and the ATS need a way to contact you.', email ? '' : 'Add a professional email address near your name.');
  add('phone', 'Contact', phone ? 'pass' : 'warn', phone ? 'Phone number found' : 'No phone number', phone ? phone.trim() : 'Most application systems expect a phone number.', phone ? '' : 'Add a phone number with the country code, e.g. +44 20 7946 0958.');
  const links = [linkedin && 'LinkedIn', github && 'GitHub/GitLab', site && 'website'].filter(Boolean);
  add('links', 'Contact', links.length ? 'pass' : 'warn', links.length ? `Profile links: ${links.join(', ')}` : 'No LinkedIn or portfolio link', links.length ? 'Recruiters often check these.' : 'A LinkedIn profile (and GitHub or a portfolio for technical and creative roles) helps recruiters verify your experience.', links.length ? '' : 'Add your LinkedIn URL, e.g. linkedin.com/in/your-name, written out as text.');

  /* ---------- Sections ---------- */
  let section = '';
  const found = new Set();
  const units = doc.units.map((u) => {
    const hk = headingKind(u.text);
    if (hk) { section = hk; if (hk !== 'other') found.add(hk); return { ...u, heading: hk, section: hk }; }
    return { ...u, section };
  });
  const core = ['experience', 'education', 'skills'];
  const missingCore = core.filter((k) => !found.has(k));
  const foundNames = [...found].map((k) => SECTION_NAMES[k]);
  const optionalMissing = ['summary', 'projects'].filter((k) => !found.has(k)).map((k) => SECTION_NAMES[k]);
  add('sections', 'Structure', missingCore.length === 0 ? 'pass' : missingCore.length === 1 ? 'warn' : 'fail',
    missingCore.length ? `Missing section heading${missingCore.length > 1 ? 's' : ''}: ${missingCore.map((k) => SECTION_NAMES[k]).join(', ')}` : 'Standard section headings found',
    `${foundNames.length ? `Found: ${foundNames.join(', ')}.` : 'No standard headings were recognised.'}${!missingCore.length && optionalMissing.length ? ` Optional: a ${optionalMissing.join(' or ')} section can also help.` : ''}`,
    missingCore.length ? 'ATS look for standard headings. Use plain names like "Experience", "Education" and "Skills" on their own line.' : '');

  /* ---------- Length ---------- */
  const pages = doc.pages || doc.pdf?.pages || 0;
  let lenLevel = 'pass'; let lenWhy = `${words.toLocaleString('en')} words${pages ? ` on ${plural(pages, 'page')}` : ''}.`; let lenFix = '';
  if (words < 200) { lenLevel = 'fail'; lenFix = 'This is very short. Add your experience with concrete achievements, your education and skills.'; }
  else if (words < 350) { lenLevel = 'warn'; lenFix = 'A bit short. Most effective resumes have 400-800 words; add achievements and results.'; }
  else if (words > 1200) { lenLevel = 'warn'; lenFix = 'Long. Unless you are in academia or very senior, cut to the most relevant 10-15 years and aim for 1-2 pages.'; }
  if (pages > 2 && lenLevel === 'pass') { lenLevel = 'warn'; lenFix = 'More than two pages. Recruiters spend seconds on a first read; trim older or less relevant roles.'; }
  add('length', 'Structure', lenLevel, lenLevel === 'pass' ? 'Good length' : words < 350 ? 'Resume is short' : 'Resume is long', lenWhy, lenFix);

  /* ---------- Bullets ---------- */
  let bullets = units.filter((u) => !u.heading && (u.marker || BULLET_RE.test(u.text))).map((u) => ({ ...u, text: u.text.replace(BULLET_RE, '').trim() })).filter((u) => u.text.split(/\s+/).length >= 3);
  let inferred = false;
  if (bullets.length < 3) {
    const cand = units.filter((u) => !u.heading && (u.section === 'experience' || u.section === 'projects') && !DATE_ANY.test(u.text) && u.text.split(/\s+/).length >= 6 && (u.indent || u.text.split(/\s+/).length >= 8));
    if (cand.length > bullets.length) { bullets = cand.map((u) => ({ ...u, text: u.text.trim() })); inferred = true; }
  }
  const nB = bullets.length;
  if (!nB) {
    add('bullets', 'Content', 'warn', 'No bullet points found', 'Achievements written as bullet points are easier for recruiters to scan.', 'Under each job, list 3-6 achievements as bullet points.');
  } else {
    const firstWord = (t) => (t.match(/^[^\p{L}]*([\p{L}][\p{L}'’\-]*)/u)?.[1] || '').toLowerCase();
    const metric = /\d|%|[$€£₹¥]|\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|dozens?|hundreds?|thousands?|millions?|billions?|double[ds]?|tripled?|half|halved)\b/i;
    const withNum = bullets.filter((b) => metric.test(b.text));
    const share = pct(withNum.length, nB);
    const noNum = bullets.filter((b) => !metric.test(b.text));
    add('metrics', 'Content', share >= 50 ? 'pass' : share >= 25 ? 'warn' : 'fail', `${share}% of bullet points include numbers`,
      `${withNum.length} of ${plural(nB, 'bullet')}${inferred ? ' (lines under Experience/Projects; no bullet markers found)' : ''} mention a number, percentage or amount.`,
      share >= 50 ? '' : `Quantify results: how much, how many, how fast. E.g. ${noNum[0] ? quote(noNum[0].text, 50) : 'a bullet'} → add the size, % change or time saved.`);
    const verbs = bullets.filter((b) => ACTION_VERBS.has(firstWord(b.text)));
    const vShare = pct(verbs.length, nB);
    const notVerb = bullets.filter((b) => !ACTION_VERBS.has(firstWord(b.text)));
    add('verbs', 'Content', vShare >= 70 ? 'pass' : vShare >= 40 ? 'warn' : 'fail', `${vShare}% of bullet points start with an action verb`,
      `${verbs.length} of ${plural(nB, 'bullet')} begin with a verb such as "Led", "Built" or "Reduced".`,
      vShare >= 70 ? '' : `Start each bullet with a strong verb. E.g. rewrite ${quote(notVerb[0]?.text || '', 50)}.`);
    const long = bullets.filter((b) => b.text.split(/\s+/).length > 35);
    add('long', 'Content', long.length ? 'warn' : 'pass', long.length ? `${plural(long.length, 'bullet')} longer than 35 words` : 'Bullet points are a good length',
      long.length ? `Longest: ${long.map((b) => b.text.split(/\s+/).length).sort((a, b) => b - a)[0]} words. Long bullets get skimmed.` : 'Every bullet is 35 words or fewer.',
      long.length ? 'Keep each bullet to one or two lines: action, what you did, result.' : '');
  }

  /* ---------- Weak phrases & pronouns ---------- */
  const lowText = text.toLowerCase();
  const weak = [];
  for (const p of WEAK_PHRASES) {
    const re = new RegExp(`(^|[^\\p{L}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[- ]')}(?=$|[^\\p{L}])`, 'giu');
    const n = (lowText.match(re) || []).length;
    if (n) weak.push({ p, n });
  }
  const weakN = weak.reduce((s, w) => s + w.n, 0);
  add('weak', 'Content', weakN === 0 ? 'pass' : weakN <= 2 ? 'warn' : 'fail', weakN ? `${plural(weakN, 'weak phrase')} found` : 'No weak phrases',
    weakN ? weak.map((w) => `"${w.p}"${w.n > 1 ? ` ×${w.n}` : ''}`).join(', ') : 'No "responsible for", "helped with" or similar filler.',
    weakN ? 'Say what you achieved, not what you were assigned: "Responsible for hiring" → "Hired 12 engineers in 6 months".' : '');
  const pron = [...text.matchAll(/(?<![\p{L}'’])(I|me|my|mine|myself|we|our|us)(?![\p{L}'’])/giu)].filter((m) => (m[1].toLowerCase() === 'i' ? m[1] === 'I' : m[1].toLowerCase() === 'us' ? m[1] === 'us' : true)).filter((m) => !(m[1] === 'US' || m[1] === 'Us'));
  add('pronouns', 'Content', pron.length === 0 ? 'pass' : pron.length <= 3 ? 'warn' : 'fail', pron.length ? `${plural(pron.length, 'first-person pronoun')} (I, me, my, we...)` : 'No first-person pronouns',
    pron.length ? `Found: ${[...new Set(pron.map((m) => m[1]))].join(', ')}.` : 'Resumes are conventionally written without "I" and "my".',
    pron.length ? 'Drop the pronoun and start with the verb: "I managed a team of 5" → "Managed a team of 5".' : '');

  /* ---------- Dates ---------- */
  const styles = new Map();
  const note = (style, ex) => { if (!styles.has(style)) styles.set(style, []); styles.get(style).push(ex); };
  const reMonth = new RegExp(`\\b(${MONTHS})(\\.?)\\s*('?\\d{2,4})\\b`, 'gi');
  for (const m of text.matchAll(reMonth)) {
    const mon = m[1].toLowerCase();
    if (!/\d{4}$/.test(m[3])) { note("Mon 'YY", m[0]); continue; }
    if (mon === 'may') { note('May', m[0]); continue; }
    if (mon === 'june' || mon === 'july') { note('Month YYYY', m[0]); continue; }
    note(m[1].length <= 4 && !['june', 'july'].includes(mon) ? 'Mon YYYY' : 'Month YYYY', m[0]);
  }
  for (const m of text.matchAll(/\b(0?[1-9]|1[0-2])\/((?:19|20)\d{2})\b/g)) note('MM/YYYY', m[0]);
  for (const m of text.matchAll(/\b((?:19|20)\d{2})-(0[1-9]|1[0-2])\b/g)) note('YYYY-MM', m[0]);
  for (const m of text.matchAll(/\b(0?[1-9]|1[0-2])\.((?:19|20)\d{2})\b/g)) note('MM.YYYY', m[0]);
  if (styles.has('May')) { const ex = styles.get('May'); styles.delete('May'); if (!styles.size) note('Mon YYYY', ex[0]); }
  const st = [...styles.keys()];
  const yearsOnly = (text.match(/\b(19|20)\d{2}\b/g) || []).length;
  if (st.length <= 1) add('dates', 'Structure', yearsOnly || st.length ? 'pass' : 'warn', st.length ? `Dates use one format (${st[0]})` : yearsOnly ? 'Dates found' : 'No dates found',
    st.length ? `e.g. ${styles.get(st[0])[0]}` : yearsOnly ? 'Years are given for your roles or studies.' : 'An ATS uses dates to work out how long you held each role.', yearsOnly || st.length ? '' : 'Add start and end dates (e.g. "Mar 2021 - Present") to every job and degree.');
  else add('dates', 'Structure', 'warn', `Dates use ${st.length} different formats`, st.map((s) => `${s} (${styles.get(s)[0]})`).join(', '), 'Pick one format, e.g. "Mar 2021 - Present", and use it everywhere.');

  /* ---------- File name ---------- */
  if (doc.fileName) {
    const base = doc.fileName.replace(/\.[^.]+$/, '');
    const nameLine = units.slice(0, 6).find((u) => !u.heading && /^[\p{L}][\p{L}'’.\-]*(\s+[\p{L}][\p{L}'’.\-]*){1,3}$/u.test(u.text.trim()) && u.text.length <= 40);
    const nameParts = nameLine ? nameLine.text.toLowerCase().split(/\s+/).filter((x) => x.length > 1) : [];
    const lowBase = base.toLowerCase();
    const hasName = nameParts.some((p) => lowBase.includes(p));
    const bad = /(final|draft|copy|v\d|version|untitled|document\d*|\(\d\)|new|temp|scan|img_|dsc_|\d{6,})/i.test(base);
    const ok = hasName && !bad && /(resume|cv|résumé)/i.test(base);
    add('filename', 'File', ok ? 'pass' : 'warn', ok ? 'Clear file name' : 'File name could be clearer', `"${doc.fileName}"`,
      ok ? '' : `Recruiters download hundreds of files. Use your name and "Resume", e.g. ${nameParts.length ? nameParts.map((p) => p[0].toUpperCase() + p.slice(1)).join('-') : 'Firstname-Lastname'}-Resume.${(doc.fileName.split('.').pop() || 'pdf').toLowerCase()}${bad ? ', and drop words like "final" or version numbers' : ''}.`);
  }

  return { checks, stats: { words, pages, bullets: nB, inferredBullets: inferred }, sectionsFound: [...found], bullets: bullets.map((b) => b.text) };
}

/** Group text-only lines into units (pasted text / txt / md). Joins wrapped lines that start in lower case. */
export function unitsFromText(text) {
  const out = [];
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.replace(/\t/g, ' ').replace(/\s+$/, '');
    // Markdown: headings and list markers
    const mdHead = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
    if (mdHead) line = mdHead[1];
    line = line.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
    if (!line.trim()) { out.push(null); continue; }
    const marker = BULLET_RE.test(line) && !/^\s*\d{4}/.test(line);
    const prev = out[out.length - 1];
    if (prev && !marker && /^\s*[\p{Ll}]/u.test(line) && !/[.!?:]$/.test(prev.text)) { prev.text += ` ${line.trim()}`; continue; }
    out.push({ text: marker ? `• ${line.replace(BULLET_RE, '').trim()}` : line.trim(), marker, indent: /^\s{2,}/.test(raw) });
  }
  return out.filter(Boolean);
}

export const _test = { stem, keyOf, grams, KNOWN, headingKind, ACTION_VERBS };
