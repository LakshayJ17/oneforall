// Schema.org JSON-LD builders. Field specs drive the form; build() makes the object. Pure, Node-testable.
// req: 'R' = required by Google for the rich result, 'r' = recommended.

const F = (k, label, type = 'text', req = '', extra = {}) => ({ k, label, type, req, ...extra });
const G = (k, label, fields, req = '', extra = {}) => ({ k, label, type: 'group', fields, req, ...extra });

const clean = (o) => {
  if (Array.isArray(o)) { const a = o.map(clean).filter((x) => x !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined) out[k] = c; }
    const keys = Object.keys(out).filter((k) => k !== '@type' && k !== '@context');
    return keys.length ? out : undefined;
  }
  if (typeof o === 'string') { const s = o.trim(); return s === '' ? undefined : s; }
  if (o === null || o === undefined || (typeof o === 'number' && Number.isNaN(o))) return undefined;
  return o;
};
const num = (s) => (s === '' || s == null || Number.isNaN(Number(s)) ? undefined : Number(s));
const lines = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const oneOrMany = (a) => (a.length === 0 ? undefined : a.length === 1 ? a[0] : a);
const person = (name, url) => (name ? { '@type': 'Person', name, url } : undefined);
const org = (name, logo, url) => (name ? { '@type': 'Organization', name, url, logo: logo ? { '@type': 'ImageObject', url: logo } : undefined } : undefined);
const addr = (v, p = '') => ({ '@type': 'PostalAddress', streetAddress: v[`${p}street`], addressLocality: v[`${p}city`], addressRegion: v[`${p}region`], postalCode: v[`${p}postal`], addressCountry: v[`${p}country`] });
const ADDR = (p = '') => [F(`${p}street`, 'Street address', 'text', 'R'), F(`${p}city`, 'City', 'text', 'R'), F(`${p}region`, 'State / region', 'text', 'r'), F(`${p}postal`, 'Postal code', 'text', 'r'), F(`${p}country`, 'Country (2-letter code)', 'text', 'R', { ph: 'US' })];
/** minutes → ISO 8601 duration */
export const isoDuration = (min) => { const m = num(min); if (m === undefined || m <= 0) return undefined; const h = Math.floor(m / 60); const r = Math.round(m % 60); return `PT${h ? `${h}H` : ''}${r || !h ? `${r}M` : ''}`; };
const rating = (value, count, kind = 'ratingCount') => (value && count ? { '@type': 'AggregateRating', ratingValue: num(value), [kind]: num(count) } : undefined);
const AVAIL = [['', '-'], ['InStock', 'In stock'], ['OutOfStock', 'Out of stock'], ['PreOrder', 'Pre-order'], ['BackOrder', 'Back order'], ['Discontinued', 'Discontinued'], ['LimitedAvailability', 'Limited availability'], ['SoldOut', 'Sold out']];

export const SCHEMAS = {
  Article: {
    label: 'Article / Blog post / News',
    fields: [
      F('subtype', 'Type', 'select', '', { options: [['Article', 'Article'], ['BlogPosting', 'Blog post'], ['NewsArticle', 'News article']] }),
      F('headline', 'Headline', 'text', 'r', { max: 110 }), F('description', 'Description', 'textarea'),
      F('image', 'Image URLs (one per line)', 'textarea', 'r', { ph: 'https://example.com/photo-16x9.jpg' }),
      F('authorName', 'Author name', 'text', 'r'), F('authorUrl', 'Author page URL', 'url', 'r'),
      F('publisher', 'Publisher name'), F('publisherLogo', 'Publisher logo URL', 'url'),
      F('datePublished', 'Published', 'datetime-local', 'r'), F('dateModified', 'Last modified', 'datetime-local', 'r'),
      F('url', 'Article URL', 'url'),
    ],
    build: (v) => ({ '@type': v.subtype || 'Article', headline: v.headline, description: v.description, image: oneOrMany(lines(v.image)),
      author: v.authorName ? person(v.authorName, v.authorUrl) : undefined, publisher: org(v.publisher, v.publisherLogo),
      datePublished: dt(v.datePublished, v), dateModified: dt(v.dateModified, v), mainEntityOfPage: v.url ? { '@type': 'WebPage', '@id': v.url } : undefined }),
  },
  Product: {
    label: 'Product',
    note: 'Google needs a name plus at least one of: offer (price), review, or aggregate rating.',
    fields: [
      F('name', 'Product name', 'text', 'R'), F('description', 'Description', 'textarea', 'r'), F('image', 'Image URLs (one per line)', 'textarea', 'r'),
      F('brand', 'Brand', 'text', 'r'), F('sku', 'SKU', 'text', 'r'), F('gtin', 'GTIN / EAN / UPC', 'text', 'r'), F('mpn', 'MPN'),
      F('price', 'Price', 'number', 'R', { step: 'any' }), F('currency', 'Currency (ISO 4217)', 'text', 'R', { ph: 'USD' }),
      F('availability', 'Availability', 'select', 'r', { options: AVAIL }), F('url', 'Product page URL', 'url', 'r'),
      F('priceValidUntil', 'Price valid until', 'date'), F('condition', 'Condition', 'select', '', { options: [['', '-'], ['NewCondition', 'New'], ['UsedCondition', 'Used'], ['RefurbishedCondition', 'Refurbished']] }),
      F('ratingValue', 'Average rating', 'number', 'r', { step: 'any' }), F('reviewCount', 'Number of reviews', 'number', 'r'),
      G('reviews', 'Reviews', [F('author', 'Reviewer', 'text', 'R'), F('rating', 'Rating (1-5)', 'number', 'R', { step: 'any' }), F('body', 'Review text', 'textarea'), F('date', 'Date', 'date')]),
    ],
    build: (v) => ({ '@type': 'Product', name: v.name, description: v.description, image: oneOrMany(lines(v.image)), brand: v.brand ? { '@type': 'Brand', name: v.brand } : undefined,
      sku: v.sku, mpn: v.mpn, ...gtinProp(v.gtin),
      offers: v.price !== '' && v.price != null ? { '@type': 'Offer', url: v.url, price: num(v.price), priceCurrency: (v.currency || '').toUpperCase(), availability: v.availability ? `https://schema.org/${v.availability}` : undefined, priceValidUntil: v.priceValidUntil, itemCondition: v.condition ? `https://schema.org/${v.condition}` : undefined } : undefined,
      aggregateRating: rating(v.ratingValue, v.reviewCount, 'reviewCount'),
      review: (v.reviews || []).filter((r) => r.author && r.rating).map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.author }, datePublished: r.date, reviewBody: r.body, reviewRating: { '@type': 'Rating', ratingValue: num(r.rating), bestRating: 5 } })) }),
    check: (v) => (v.name && (v.price === '' || v.price == null) && !(v.ratingValue && v.reviewCount) && !(v.reviews || []).some((r) => r.author && r.rating) ? ['Add a price, a review or an aggregate rating: a product with only a name is not eligible for rich results.'] : []),
  },
  FAQPage: {
    label: 'FAQ page',
    fields: [G('items', 'Questions', [F('q', 'Question', 'text', 'R'), F('a', 'Answer (plain text or simple HTML)', 'textarea', 'R')], 'R', { min: 1 })],
    build: (v) => ({ '@type': 'FAQPage', mainEntity: (v.items || []).filter((i) => i.q && i.a).map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }),
  },
  HowTo: {
    label: 'How-to',
    note: 'Google no longer shows How-to rich results, but the markup is still valid schema.org and used by other consumers.',
    fields: [F('name', 'Title', 'text', 'R'), F('description', 'Description', 'textarea'), F('image', 'Image URL', 'url'), F('totalMin', 'Total time (minutes)', 'number'),
      F('cost', 'Estimated cost', 'number', '', { step: 'any' }), F('currency', 'Currency', 'text', '', { ph: 'USD' }),
      F('supplies', 'Supplies (one per line)', 'textarea'), F('tools', 'Tools (one per line)', 'textarea'),
      G('steps', 'Steps', [F('name', 'Step title'), F('text', 'Instructions', 'textarea', 'R'), F('image', 'Image URL', 'url'), F('url', 'Link to step', 'url')], 'R', { min: 1 })],
    build: (v) => ({ '@type': 'HowTo', name: v.name, description: v.description, image: v.image, totalTime: isoDuration(v.totalMin),
      estimatedCost: v.cost !== '' && v.cost != null ? { '@type': 'MonetaryAmount', currency: (v.currency || 'USD').toUpperCase(), value: num(v.cost) } : undefined,
      supply: lines(v.supplies).map((n) => ({ '@type': 'HowToSupply', name: n })), tool: lines(v.tools).map((n) => ({ '@type': 'HowToTool', name: n })),
      step: (v.steps || []).filter((s) => s.text).map((s) => ({ '@type': 'HowToStep', name: s.name, text: s.text, image: s.image, url: s.url })) }),
  },
  LocalBusiness: {
    label: 'Local business',
    fields: [F('subtype', 'Business type', 'select', '', { options: ['LocalBusiness', 'Restaurant', 'Store', 'Dentist', 'Physician', 'LegalService', 'RealEstateAgent', 'AutoRepair', 'BeautySalon', 'HairSalon', 'HealthClub', 'Hotel', 'CafeOrCoffeeShop', 'Bakery', 'BarOrPub', 'Plumber', 'Electrician', 'AccountingService', 'TravelAgency', 'VeterinaryCare', 'ProfessionalService'].map((x) => [x, x.replace(/([a-z])([A-Z])/g, '$1 $2')]) }),
      F('name', 'Business name', 'text', 'R'), F('image', 'Photo URLs (one per line)', 'textarea', 'r'), F('url', 'Website', 'url', 'r'), F('telephone', 'Phone', 'tel', 'r'), F('priceRange', 'Price range', 'text', 'r', { ph: '$$' }),
      ...ADDR(), F('lat', 'Latitude', 'number', 'r', { step: 'any' }), F('lng', 'Longitude', 'number', 'r', { step: 'any' }),
      G('hours', 'Opening hours', [F('days', 'Days', 'days', 'R'), F('opens', 'Opens', 'time', 'R'), F('closes', 'Closes', 'time', 'R')], 'r'),
      F('cuisine', 'Cuisine (restaurants)'), F('ratingValue', 'Average rating', 'number', '', { step: 'any' }), F('reviewCount', 'Number of reviews', 'number'),
      F('sameAs', 'Social profile URLs (one per line)', 'textarea')],
    build: (v) => ({ '@type': v.subtype || 'LocalBusiness', name: v.name, image: oneOrMany(lines(v.image)), url: v.url, telephone: v.telephone, priceRange: v.priceRange, address: clean(addr(v)),
      geo: v.lat !== '' && v.lat != null && v.lng !== '' && v.lng != null ? { '@type': 'GeoCoordinates', latitude: num(v.lat), longitude: num(v.lng) } : undefined,
      openingHoursSpecification: (v.hours || []).filter((h) => (h.days || []).length && h.opens && h.closes).map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
      servesCuisine: v.cuisine, aggregateRating: rating(v.ratingValue, v.reviewCount, 'reviewCount'), sameAs: oneOrMany(lines(v.sameAs)) }),
  },
  Organization: {
    label: 'Organization',
    fields: [F('name', 'Name', 'text', 'r'), F('legalName', 'Legal name'), F('url', 'Website', 'url', 'r'), F('logo', 'Logo URL', 'url', 'r'), F('description', 'Description', 'textarea', 'r'),
      F('email', 'Email', 'email'), F('telephone', 'Phone', 'tel'), ...ADDR().map((f) => ({ ...f, req: '' })), F('foundingDate', 'Founded', 'date'),
      F('contactType', 'Contact point type', 'text', '', { ph: 'customer service' }), F('contactPhone', 'Contact point phone', 'tel'),
      F('sameAs', 'Social profile URLs (one per line)', 'textarea', 'r')],
    build: (v) => ({ '@type': 'Organization', name: v.name, legalName: v.legalName, url: v.url, logo: v.logo, description: v.description, email: v.email, telephone: v.telephone, address: clean(addr(v)), foundingDate: v.foundingDate,
      contactPoint: v.contactPhone ? { '@type': 'ContactPoint', telephone: v.contactPhone, contactType: v.contactType || 'customer service' } : undefined, sameAs: oneOrMany(lines(v.sameAs)) }),
  },
  Person: {
    label: 'Person',
    fields: [F('name', 'Full name', 'text', 'R'), F('jobTitle', 'Job title'), F('worksFor', 'Works for'), F('url', 'Website', 'url'), F('image', 'Photo URL', 'url'), F('email', 'Email', 'email'), F('telephone', 'Phone', 'tel'),
      F('description', 'Short bio', 'textarea'), F('birthDate', 'Birth date', 'date'), F('alumniOf', 'Education (one per line)', 'textarea'), F('knowsAbout', 'Expertise (one per line)', 'textarea'), F('sameAs', 'Social profile URLs (one per line)', 'textarea')],
    build: (v) => ({ '@type': 'Person', name: v.name, jobTitle: v.jobTitle, worksFor: v.worksFor ? { '@type': 'Organization', name: v.worksFor } : undefined, url: v.url, image: v.image, email: v.email, telephone: v.telephone, description: v.description, birthDate: v.birthDate,
      alumniOf: oneOrMany(lines(v.alumniOf).map((n) => ({ '@type': 'EducationalOrganization', name: n }))), knowsAbout: oneOrMany(lines(v.knowsAbout)), sameAs: oneOrMany(lines(v.sameAs)) }),
  },
  Event: {
    label: 'Event',
    fields: [F('name', 'Event name', 'text', 'R'), F('startDate', 'Starts', 'datetime-local', 'R'), F('endDate', 'Ends', 'datetime-local', 'r'),
      F('mode', 'Attendance', 'select', 'r', { options: [['OfflineEventAttendanceMode', 'In person'], ['OnlineEventAttendanceMode', 'Online'], ['MixedEventAttendanceMode', 'In person + online']] }),
      F('status', 'Status', 'select', 'r', { options: [['EventScheduled', 'Scheduled'], ['EventCancelled', 'Cancelled'], ['EventPostponed', 'Postponed'], ['EventRescheduled', 'Rescheduled'], ['EventMovedOnline', 'Moved online']] }),
      F('venue', 'Venue name', 'text', 'R'), ...ADDR(), F('onlineUrl', 'Online event URL', 'url'),
      F('description', 'Description', 'textarea', 'r'), F('image', 'Image URLs (one per line)', 'textarea', 'r'),
      F('price', 'Ticket price', 'number', 'r', { step: 'any' }), F('currency', 'Currency', 'text', 'r', { ph: 'USD' }), F('ticketUrl', 'Ticket URL', 'url', 'r'), F('availability', 'Tickets', 'select', 'r', { options: AVAIL }), F('validFrom', 'On sale from', 'datetime-local', 'r'),
      F('organizer', 'Organizer', 'text', 'r'), F('organizerUrl', 'Organizer URL', 'url', 'r'), F('performer', 'Performer', 'text', 'r')],
    build: (v) => {
      const online = v.mode === 'OnlineEventAttendanceMode'; const mixed = v.mode === 'MixedEventAttendanceMode';
      const place = { '@type': 'Place', name: v.venue, address: clean(addr(v)) };
      const virt = v.onlineUrl ? { '@type': 'VirtualLocation', url: v.onlineUrl } : undefined;
      return { '@type': 'Event', name: v.name, startDate: dt(v.startDate, v), endDate: dt(v.endDate, v), eventAttendanceMode: `https://schema.org/${v.mode || 'OfflineEventAttendanceMode'}`, eventStatus: `https://schema.org/${v.status || 'EventScheduled'}`,
        location: online ? virt : mixed ? [clean(place), virt].filter(Boolean) : place, description: v.description, image: oneOrMany(lines(v.image)),
        offers: v.price !== '' && v.price != null ? { '@type': 'Offer', url: v.ticketUrl, price: num(v.price), priceCurrency: (v.currency || '').toUpperCase(), availability: v.availability ? `https://schema.org/${v.availability}` : undefined, validFrom: dt(v.validFrom, v) } : undefined,
        organizer: v.organizer ? { '@type': 'Organization', name: v.organizer, url: v.organizerUrl } : undefined, performer: v.performer ? { '@type': 'PerformingGroup', name: v.performer } : undefined };
    },
    requiredWhen: (v) => (v.mode === 'OnlineEventAttendanceMode' ? { skip: ['venue', 'street', 'city', 'country'], add: ['onlineUrl'] } : null),
  },
  Recipe: {
    label: 'Recipe',
    fields: [F('name', 'Recipe name', 'text', 'R'), F('image', 'Image URLs (one per line)', 'textarea', 'R'), F('description', 'Description', 'textarea', 'r'), F('authorName', 'Author', 'text', 'r'), F('datePublished', 'Published', 'date', 'r'),
      F('prepMin', 'Prep time (minutes)', 'number', 'r'), F('cookMin', 'Cook time (minutes)', 'number', 'r'), F('yield', 'Servings', 'text', 'r', { ph: '4 servings' }),
      F('category', 'Category', 'text', 'r', { ph: 'Dessert' }), F('cuisine', 'Cuisine', 'text', 'r', { ph: 'Italian' }), F('keywords', 'Keywords (comma separated)', 'text', 'r'), F('calories', 'Calories per serving', 'number', 'r'),
      F('ingredients', 'Ingredients (one per line)', 'textarea', 'r'), F('instructions', 'Steps (one per line)', 'textarea', 'r'),
      F('ratingValue', 'Average rating', 'number', 'r', { step: 'any' }), F('ratingCount', 'Number of ratings', 'number', 'r'), F('video', 'Video URL', 'url')],
    build: (v) => {
      const prep = num(v.prepMin) || 0; const cook = num(v.cookMin) || 0;
      return { '@type': 'Recipe', name: v.name, image: oneOrMany(lines(v.image)), description: v.description, author: person(v.authorName), datePublished: v.datePublished,
        prepTime: isoDuration(v.prepMin), cookTime: isoDuration(v.cookMin), totalTime: prep + cook > 0 && v.prepMin !== '' && v.cookMin !== '' ? isoDuration(prep + cook) : undefined,
        recipeYield: v.yield, recipeCategory: v.category, recipeCuisine: v.cuisine, keywords: v.keywords,
        nutrition: v.calories !== '' && v.calories != null ? { '@type': 'NutritionInformation', calories: `${num(v.calories)} calories` } : undefined,
        recipeIngredient: lines(v.ingredients), recipeInstructions: lines(v.instructions).map((t) => ({ '@type': 'HowToStep', text: t })),
        aggregateRating: rating(v.ratingValue, v.ratingCount), video: v.video ? { '@type': 'VideoObject', contentUrl: v.video, name: v.name } : undefined };
    },
  },
  BreadcrumbList: {
    label: 'Breadcrumbs',
    fields: [G('items', 'Trail (in order)', [F('name', 'Name', 'text', 'R'), F('url', 'URL (optional for the last item)', 'url', 'R')], 'R', { min: 2 })],
    build: (v) => ({ '@type': 'BreadcrumbList', itemListElement: (v.items || []).filter((i) => i.name).map((i, n) => ({ '@type': 'ListItem', position: n + 1, name: i.name, item: i.url })) }),
    check: (v) => { const it = (v.items || []).filter((i) => i.name); return it.slice(0, -1).some((i) => !i.url) ? ['Every breadcrumb except the last one needs a URL.'] : []; },
    groupOptional: { items: ['url'] },
  },
  VideoObject: {
    label: 'Video',
    fields: [F('name', 'Title', 'text', 'R'), F('description', 'Description', 'textarea', 'r'), F('thumbnail', 'Thumbnail URLs (one per line)', 'textarea', 'R'), F('uploadDate', 'Upload date', 'datetime-local', 'R'),
      F('durationMin', 'Duration (minutes)', 'number', 'r'), F('durationSec', 'Duration (seconds)', 'number', 'r'), F('contentUrl', 'Video file URL', 'url', 'r'), F('embedUrl', 'Embed / player URL', 'url', 'r'), F('views', 'View count', 'number')],
    build: (v) => { const s = (num(v.durationMin) || 0) * 60 + (num(v.durationSec) || 0); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const sec = s % 60;
      return { '@type': 'VideoObject', name: v.name, description: v.description, thumbnailUrl: oneOrMany(lines(v.thumbnail)), uploadDate: dt(v.uploadDate, v), duration: s > 0 ? `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${sec || (!h && !m) ? `${sec}S` : ''}` : undefined,
        contentUrl: v.contentUrl, embedUrl: v.embedUrl, interactionStatistic: v.views !== '' && v.views != null ? { '@type': 'InteractionCounter', interactionType: { '@type': 'WatchAction' }, userInteractionCount: num(v.views) } : undefined }; },
    check: (v) => (v.name && !v.contentUrl && !v.embedUrl ? ['Add a video file URL or an embed URL so the video can be found.'] : []),
  },
  JobPosting: {
    label: 'Job posting',
    fields: [F('title', 'Job title', 'text', 'R'), F('description', 'Full description (HTML allowed)', 'textarea', 'R'), F('datePosted', 'Date posted', 'date', 'R'), F('validThrough', 'Apply until', 'datetime-local', 'r'),
      F('company', 'Company name', 'text', 'R'), F('companyUrl', 'Company website', 'url'), F('companyLogo', 'Company logo URL', 'url'),
      F('remote', 'Fully remote', 'checkbox'), ...ADDR(), F('remoteCountry', 'Remote: country applicants must be in', 'text', '', { ph: 'USA' }),
      F('employmentType', 'Employment type', 'select', 'r', { options: [['', '-'], ['FULL_TIME', 'Full time'], ['PART_TIME', 'Part time'], ['CONTRACTOR', 'Contractor'], ['TEMPORARY', 'Temporary'], ['INTERN', 'Intern'], ['VOLUNTEER', 'Volunteer'], ['PER_DIEM', 'Per diem'], ['OTHER', 'Other']] }),
      F('salaryMin', 'Salary from', 'number', 'r', { step: 'any' }), F('salaryMax', 'Salary to', 'number', '', { step: 'any' }), F('currency', 'Currency', 'text', 'r', { ph: 'USD' }),
      F('salaryUnit', 'Per', 'select', 'r', { options: [['YEAR', 'Year'], ['MONTH', 'Month'], ['WEEK', 'Week'], ['DAY', 'Day'], ['HOUR', 'Hour']] }), F('jobId', 'Job ID', 'text', 'r'), F('directApply', 'Candidates can apply directly on this page', 'checkbox')],
    build: (v) => {
      const min = num(v.salaryMin); const max = num(v.salaryMax);
      return { '@type': 'JobPosting', title: v.title, description: v.description, datePosted: v.datePosted, validThrough: dt(v.validThrough, v), employmentType: v.employmentType,
        hiringOrganization: v.company ? { '@type': 'Organization', name: v.company, sameAs: v.companyUrl, logo: v.companyLogo } : undefined,
        jobLocation: v.remote ? undefined : { '@type': 'Place', address: clean(addr(v)) },
        jobLocationType: v.remote ? 'TELECOMMUTE' : undefined, applicantLocationRequirements: v.remote && v.remoteCountry ? { '@type': 'Country', name: v.remoteCountry } : undefined,
        baseSalary: min !== undefined ? { '@type': 'MonetaryAmount', currency: (v.currency || 'USD').toUpperCase(), value: { '@type': 'QuantitativeValue', ...(max !== undefined && max !== min ? { minValue: min, maxValue: max } : { value: min }), unitText: v.salaryUnit || 'YEAR' } } : undefined,
        identifier: v.jobId ? { '@type': 'PropertyValue', name: v.company, value: v.jobId } : undefined, directApply: v.directApply ? true : undefined };
    },
    requiredWhen: (v) => (v.remote ? { skip: ['street', 'city', 'country'], add: ['remoteCountry'] } : null),
  },
  SoftwareApplication: {
    label: 'Software / App',
    note: 'Google needs a name, an offer (use price 0 for free apps) and a rating or review.',
    fields: [F('subtype', 'Type', 'select', '', { options: [['SoftwareApplication', 'Software application'], ['MobileApplication', 'Mobile app'], ['WebApplication', 'Web app'], ['VideoGame', 'Video game']] }),
      F('name', 'App name', 'text', 'R'), F('description', 'Description', 'textarea'), F('os', 'Operating system', 'text', 'r', { ph: 'Windows, macOS, Android, iOS' }),
      F('category', 'Category', 'select', 'r', { options: [['', '-'], ...['GameApplication', 'SocialNetworkingApplication', 'TravelApplication', 'ShoppingApplication', 'SportsApplication', 'LifestyleApplication', 'BusinessApplication', 'DesignApplication', 'DeveloperApplication', 'DriverApplication', 'EducationalApplication', 'HealthApplication', 'FinanceApplication', 'SecurityApplication', 'BrowserApplication', 'CommunicationApplication', 'DesktopEnhancementApplication', 'EntertainmentApplication', 'MultimediaApplication', 'HomeApplication', 'UtilitiesApplication', 'ReferenceApplication'].map((x) => [x, x.replace(/Application$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')])] }),
      F('price', 'Price (0 = free)', 'number', 'R', { step: 'any' }), F('currency', 'Currency', 'text', 'R', { ph: 'USD' }),
      F('ratingValue', 'Average rating', 'number', 'R', { step: 'any' }), F('ratingCount', 'Number of ratings', 'number', 'R'),
      F('url', 'App page URL', 'url'), F('image', 'Screenshot URL', 'url'), F('version', 'Version'), F('downloadUrl', 'Download URL', 'url')],
    build: (v) => ({ '@type': v.subtype || 'SoftwareApplication', name: v.name, description: v.description, operatingSystem: v.os, applicationCategory: v.category, url: v.url, screenshot: v.image, softwareVersion: v.version, downloadUrl: v.downloadUrl,
      offers: v.price !== '' && v.price != null ? { '@type': 'Offer', price: num(v.price), priceCurrency: (v.currency || 'USD').toUpperCase() } : undefined, aggregateRating: rating(v.ratingValue, v.ratingCount) }),
  },
};

function gtinProp(g) {
  const s = String(g || '').replace(/[\s-]/g, '');
  if (!s) return {};
  if (/^\d{8}$/.test(s)) return { gtin8: s };
  if (/^\d{12}$/.test(s)) return { gtin12: s };
  if (/^\d{13}$/.test(s)) return { gtin13: s };
  if (/^\d{14}$/.test(s)) return { gtin14: s };
  return { gtin: s };
}

/** datetime-local value → ISO 8601 with the UTC offset chosen in v.__tz (e.g. "+05:30"); dates pass through. */
function dt(s, v) {
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?/.exec(s);
  if (!m) return s;
  return `${m[1]}${m[2] || ':00'}${(v && v.__tz) || '+00:00'}`;
}

/** Build the JSON-LD object for a type. */
export function buildSchema(type, values) {
  const def = SCHEMAS[type];
  if (!def) throw new Error(`Unknown type ${type}`);
  const body = clean(def.build(values)) || { '@type': type };
  return { '@context': 'https://schema.org', ...body };
}

/** Missing required / recommended fields + type-specific problems. */
export function validate(type, values) {
  const def = SCHEMAS[type];
  const missing = []; const recommended = []; const problems = [];
  const rw = def.requiredWhen ? def.requiredWhen(values) : null;
  const empty = (x) => x === undefined || x === null || x === '' || (Array.isArray(x) && !x.length) || x === false;
  for (const f of def.fields) {
    let req = f.req;
    if (rw && rw.skip.includes(f.k)) req = '';
    if (rw && rw.add.includes(f.k)) req = 'R';
    if (f.type === 'group') {
      const rows = (values[f.k] || []);
      const opt = (def.groupOptional && def.groupOptional[f.k]) || [];
      const full = rows.filter((r) => f.fields.filter((x) => x.req === 'R' && !opt.includes(x.k)).every((x) => !empty(r[x.k])));
      if (req === 'R' && full.length < (f.min || 1)) missing.push(`${f.label} (at least ${f.min || 1})`);
      else if (req === 'r' && !full.length) recommended.push(f.label);
      rows.forEach((r, i) => { const any = f.fields.some((x) => !empty(r[x.k])); if (any) f.fields.filter((x) => x.req === 'R' && !opt.includes(x.k) && empty(r[x.k])).forEach((x) => problems.push(`${f.label} #${i + 1}: "${x.label}" is empty.`)); });
      continue;
    }
    if (!empty(values[f.k])) {
      const val = String(values[f.k]);
      if (f.type === 'url' && !/^https?:\/\/\S+$/i.test(val.trim())) problems.push(`${f.label}: should be a full URL starting with https://`);
      if (f.max && val.length > f.max) problems.push(`${f.label}: ${val.length} characters (keep it under ${f.max}).`);
      continue;
    }
    if (req === 'R') missing.push(f.label); else if (req === 'r') recommended.push(f.label);
  }
  for (const k of ['ratingValue']) if (!empty(values[k]) && (Number(values[k]) < 0 || Number(values[k]) > 5)) problems.push('Average rating should be between 0 and 5.');
  if (!empty(values.currency) && !/^[A-Za-z]{3}$/.test(String(values.currency).trim())) problems.push('Currency should be a 3-letter ISO 4217 code such as USD, EUR or INR.');
  for (const k of ['country']) if (!empty(values[k]) && !/^[A-Za-z]{2}$/.test(String(values[k]).trim()) && String(values[k]).trim().length < 4) problems.push('Country should be a 2-letter ISO code (US, GB, IN...) or the full country name.');
  if (def.check) problems.push(...def.check(values));
  return { missing, recommended, problems };
}

/** Script tag ready to paste. "</" is escaped so the JSON can never close the script element early. */
export function toScript(obj) {
  return `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2).replace(/<\//g, '<\\/')}\n</script>`;
}
