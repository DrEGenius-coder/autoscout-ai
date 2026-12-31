/**
 * Zero-Cost ($0 API bills) Automatic Dealer Email, Phone & Contact-Page Harvester.
 *
 * Given a dealership name (e.g. "Mall of Georgia Ford", "Town Center Nissan",
 * "Jim Ellis Volkswagen of Kennesaw", "Nalley Volkswagen of Alpharetta"), this module:
 *  1. Detects fixed-price online retailers (Carvana / CarMax) immediately.
 *  2. Generates prioritized candidate dealership domains and checks DNS in parallel (~80ms).
 *  3. Scrapes the verified dealer site's homepage, contact, and staff pages in parallel.
 *  4. Decodes obfuscated/escaped emails, filters out junk/service/vendor addresses,
 *     and ranks emails by sales relevance (Internet Sales / Sales Desk / Sales Manager first).
 *  5. Returns best email, alternative ranked emails, sales phone, official website, and
 *     verified contact-page URL fallback, cached in memory for 30 minutes.
 */

import dns from 'node:dns/promises';

const SIMPLE_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
const HARVEST_CACHE = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000;

const KNOWN_FIXED_PRICE = [
  {
    match: /\bcarvana\b/i,
    website: 'https://www.carvana.com',
    contact_url: 'https://www.carvana.com/help',
    phone: '800-333-4554',
    no_haggle: true,
    note: 'Carvana is fixed-price (no-haggle) — use their checkout or chat instead of emailing.',
  },
  {
    match: /\bcarmax\b/i,
    website: 'https://www.carmax.com',
    contact_url: 'https://www.carmax.com/contact-us',
    phone: '800-519-8388',
    no_haggle: true,
    note: 'CarMax is fixed-price (no-haggle) — use it as price leverage against traditional dealers.',
  },
];

const BRAND_ABBREVS = {
  volkswagen: ['vw', 'volkswagen'],
  chevrolet: ['chevy', 'chevrolet'],
  mercedes: ['mb', 'mercedes'],
  'mercedes-benz': ['mb', 'mercedes', 'mercedesbenz'],
  cadillac: ['cadillac', 'caddy'],
  ford: ['ford'],
  nissan: ['nissan'],
  honda: ['honda'],
  toyota: ['toyota'],
  mazda: ['mazda'],
  subaru: ['subaru'],
  hyundai: ['hyundai'],
  kia: ['kia'],
  bmw: ['bmw'],
  audi: ['audi'],
  lexus: ['lexus'],
  acura: ['acura'],
  porsche: ['porsche'],
  genesis: ['genesis'],
  infiniti: ['infiniti'],
  volvo: ['volvo'],
  jeep: ['jeep', 'cdjr'],
  dodge: ['dodge', 'cdjr', 'dcjr'],
  chrysler: ['chrysler', 'cdjr', 'dcjr'],
  ram: ['ram', 'cdjr'],
  gmc: ['gmc', 'buickgmc'],
  buick: ['buick', 'buickgmc'],
  mini: ['mini'],
  mitsubishi: ['mitsubishi'],
  lincoln: ['lincoln'],
  jaguar: ['jaguar'],
  'land rover': ['landrover'],
};

const KNOWN_DEALER_GROUP_DOMAINS = [
  'asburyauto.com',
  'nalleycars.com',
  'jimellis.com',
  'hendrickauto.com',
  'autonation.com',
  'sonicautomotive.com',
  'penskeautomotive.com',
  'lithia.com',
  'group1auto.com',
  'rickcase.com',
  'hennessyauto.com',
  'edvoyles.com',
  'sonsauto.com',
  'krauseauto.com',
  'beavertoyota.com',
  'mallofga.com',
];

const JUNK_EMAIL_RE =
  /(?:example\.com|you@email\.com|yourname@|name@email|email@email|test@|sample@|noreply|no-reply|donotreply|do-not-reply|sentry\.io|wixpress|cloudflare|googleapis|schema\.org|w3\.org|dealerinspire|dealer\.com|dealeron|coxauto|cdk\.com|cdkglobal|reynolds|googletagmanager|jquery|webpack|babel|react|angular|wordpress|gravatar|fontawesome|adobe|microsoft|apple\.com|google\.com|facebook\.com|instagram\.com|twitter\.com|tiktok\.com|youtube\.com|carfax\.com|truecar\.com|kbb\.com|edmunds\.com|autotrader\.com|cargurus\.com|cars\.com|bbb\.org|privacy@|legal@|dmca@|accessibility@|webmaster@|abuse@|postmaster@|security@|compliance@|optout@|unsubscribe@|service@|parts@|bodyshop@|collision@|accounting@|billing@|payroll@|careers@|jobs@|hr@|recruiting@|marketing@|pr@|press@|media@)/i;

const ASSET_EXT_RE = /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2|ttf|eot|map|mp4|pdf)$/i;

const AUTOMOTIVE_HTML_RE =
  /\b(inventory|pre-owned|used cars|dealership|showroom|test drive|sales department|trade-in|financing|vin\b|msrp|schedule service|new vehicles|used vehicles)\b/i;

const STOPWORDS = new Set(['of', 'at', 'in', 'the', 'and', 'auto', 'automotive', 'group', 'motors', 'inc', 'llc']);

/** Generate prioritized candidate dealership .com domains from a dealer name + optional city. */
export function generateDealerDomainCandidates(dealerName = '', location = '') {
  const cleaned = String(dealerName || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const words = cleaned.replace(/-/g, ' ').split(' ').filter(Boolean);
  const noStop = words.filter((w) => !STOPWORDS.has(w));
  const locCity = String(location || '')
    .split(',')[0]
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  const cands = new Set();
  const add = (slug) => {
    const s = String(slug || '').replace(/[^a-z0-9]/g, '');
    if (s.length >= 4 && s.length <= 44) cands.add(`${s}.com`);
  };

  // Direct full-name variants
  add(words.join(''));
  add(noStop.join(''));

  const joinedNoStop = noStop.join(' ');
  const applyBrandAliases = (phrase) => {
    const out = [phrase];
    if (/\bvolkswagen\b/.test(phrase)) out.push(phrase.replace(/\bvolkswagen\b/g, 'vw'));
    if (/\bchevrolet\b/.test(phrase)) out.push(phrase.replace(/\bchevrolet\b/g, 'chevy'));
    if (/\bmercedes\s*benz\b/.test(phrase)) {
      out.push(phrase.replace(/\bmercedes\s*benz\b/g, 'mb'));
      out.push(phrase.replace(/\bmercedes\s*benz\b/g, 'mercedes'));
    }
    if (/\b(dodge chrysler jeep ram|chrysler dodge jeep ram)\b/.test(phrase)) {
      out.push(phrase.replace(/\b(dodge chrysler jeep ram|chrysler dodge jeep ram)\b/g, 'cdjr'));
      out.push(phrase.replace(/\b(dodge chrysler jeep ram|chrysler dodge jeep ram)\b/g, 'dcjr'));
      out.push(phrase.replace(/\b(dodge chrysler jeep ram|chrysler dodge jeep ram)\b/g, 'dodge'));
    }
    return out;
  };

  for (const variant of applyBrandAliases(joinedNoStop)) {
    add(variant.replace(/\s+/g, ''));
  }

  // Handle "X of City" patterns (e.g., "Jim Ellis Volkswagen of Kennesaw", "Nalley Volkswagen of Alpharetta")
  const ofIdx = words.indexOf('of');
  if (ofIdx >= 2) {
    const prefixWords = words.slice(0, ofIdx);
    const citySlug = words.slice(ofIdx + 1).join('');
    for (const v of applyBrandAliases(prefixWords.join(' '))) {
      add(v.replace(/\s+/g, ''));
      add(v.replace(/\s+/g, '') + citySlug);
    }
    for (const w of prefixWords) {
      if (BRAND_ABBREVS[w]) {
        for (const ab of BRAND_ABBREVS[w]) {
          add(ab + citySlug);
          add(`${ab}of${citySlug}`);
          add(prefixWords[0] + ab);
          add(prefixWords[0] + ab + citySlug);
          if (prefixWords.length >= 2 && prefixWords[1] !== w) {
            add(prefixWords[0] + prefixWords[1] + ab);
            add(prefixWords[0] + prefixWords[1] + ab + citySlug);
          }
        }
      }
    }
  }

  // First 2 words (catches "Hennessy Mazda Southlake" -> "hennessymazda.com", "Nalley VW" -> "nalleyvw.com")
  if (noStop.length >= 2) {
    for (const v of applyBrandAliases(`${noStop[0]} ${noStop[1]}`)) {
      add(v.replace(/\s+/g, ''));
    }
  }

  // Brand + location city (e.g., "mazdasouthlake.com", "vwatlanta.com")
  for (const w of noStop) {
    if (BRAND_ABBREVS[w]) {
      const trailing = noStop[noStop.length - 1];
      for (const ab of BRAND_ABBREVS[w]) {
        if (trailing && trailing !== w) {
          add(ab + trailing);
          add(`${ab}of${trailing}`);
        }
        if (locCity && locCity !== w) {
          add(ab + locCity);
          add(`${ab}of${locCity}`);
        }
      }
    }
  }

  return [...cands].slice(0, 20);
}

/** Decode HTML/JSON/URL-escaped email strings and strip stray punctuation/prefixes. */
export function cleanEmailCandidate(raw = '') {
  let s = String(raw || '').trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    // keep original
  }
  s = s
    .replace(/^mailto:/i, '')
    .replace(/\\u0040|&#64;|&#x40;/gi, '@')
    .replace(/^[^a-zA-Z0-9]+/, '')
    .replace(/[^a-zA-Z0-9]+$/, '')
    .toLowerCase();

  // Strip stray leading escape chars like "22" or "3d" left over from unescaped quotes/equals
  s = s.replace(/^(?:22|3d|5c)+(?=[a-z])/, '');

  const valid = /^[a-z0-9._%+-]{2,64}@[a-z0-9.-]{2,120}\.[a-z]{2,12}$/.test(s);
  if (!valid) return '';
  if (ASSET_EXT_RE.test(s) || JUNK_EMAIL_RE.test(s)) return '';
  return s;
}

/** Extract and rank sales-relevant emails from raw HTML along with context role hints. */
export function extractRankedEmailsFromHtml(html = '', dealerDomain = '') {
  const decoded = String(html || '')
    .replace(/\\u0040|&#64;|&#x40;/gi, '@')
    .replace(/%40/gi, '@')
    .replace(/%5c%22|\\"|&quot;|&#34;/gi, ' ');

  const domainRoot = String(dealerDomain || '')
    .replace(/^www\./i, '')
    .toLowerCase();
  const re = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const scoreMap = new Map();

  let match;
  while ((match = re.exec(decoded)) !== null) {
    const email = cleanEmailCandidate(match[0]);
    if (!email) continue;

    const start = Math.max(0, match.index - 220);
    const end = Math.min(decoded.length, match.index + match[0].length + 220);
    const ctx = decoded.slice(start, end).toLowerCase();

    const [localPart, emailDomain] = email.split('@');
    let score = 10;
    let role = 'Dealership Contact';

    // Highest priority: dedicated sales / internet sales / leads inbox
    if (/^(sales|internetsales|internet|leads|bdc|usedsales|preowned|usedcars|ecommerce|onlineteam|buy|offers?)$/.test(localPart)) {
      score += 110;
      role = localPart.includes('internet') || localPart === 'bdc' ? 'Internet Sales' : 'Sales Desk';
    } else if (/(sales|internet|leads|bdc|used|preowned)/.test(localPart)) {
      score += 75;
      role = 'Internet / Sales';
    } else if (/^(info|contact|hello|customerservice|concierge|inquiries|gm|manager)$/.test(localPart)) {
      score += 45;
      role = 'Dealership Desk';
    }

    // Surrounding staff card context clues
    if (/(internet\s*(?:sales|manager|director)|bdc\s*(?:manager|director)|e-?commerce)/.test(ctx)) {
      score += 85;
      role = 'Internet Sales Manager';
    } else if (/(general\s*sales\s*manager|used\s*(?:car|vehicle)\s*(?:sales\s*)?manager|pre-?owned\s*(?:sales\s*)?manager|sales\s*manager)/.test(ctx)) {
      score += 75;
      role = 'Sales Manager';
    } else if (/(general\s*manager)/.test(ctx)) {
      score += 55;
      role = 'General Manager';
    } else if (/(sales\s*(?:consultant|advisor|specialist|rep)|client\s*advisor|brand\s*specialist)/.test(ctx)) {
      score += 40;
      role = 'Sales Advisor';
    }

    // Penalize non-sales staff cards (service advisors, parts managers, finance-only, reception)
    if (/(service\s*(?:advisor|manager|director|consultant)|parts\s*(?:manager|specialist|counter)|technician|mechanic|body\s*shop|collision|warranty|receptionist|title\s*clerk|controller|office\s*manager)/.test(ctx)) {
      score -= 80;
    }

    // Domain affinity bonus
    if (domainRoot && (emailDomain === domainRoot || emailDomain.endsWith(`.${domainRoot}`))) {
      score += 35;
    } else if (KNOWN_DEALER_GROUP_DOMAINS.some((g) => emailDomain === g || emailDomain.endsWith(`.${g}`))) {
      score += 25;
    }

    const prev = scoreMap.get(email);
    if (!prev || score > prev.score) {
      scoreMap.set(email, { email, score, role });
    }
  }

  return [...scoreMap.values()]
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

function extractPhonesFromHtml(html = '') {
  const phones = new Set();
  const matches = String(html || '').match(/tel:([0-9+\-().\s]{7,20})/gi) || [];
  for (const m of matches) {
    const clean = m.replace(/^tel:/i, '').replace(/^\+1/, '').trim();
    const digits = clean.replace(/\D/g, '');
    if (digits.length === 10 || (digits.length === 11 && digits.startsWith('1'))) {
      const d10 = digits.length === 11 ? digits.slice(1) : digits;
      phones.add(`${d10.slice(0, 3)}-${d10.slice(3, 6)}-${d10.slice(6)}`);
    }
  }
  return [...phones].slice(0, 3);
}

/** Verify a candidate domain actually resolves in DNS and serves a real dealership page. */
async function probeLiveDomain(domain, dealerName) {
  try {
    await dns.resolve4(domain);
  } catch {
    return null;
  }

  const tokens = String(dealerName || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

  for (const host of [`https://www.${domain}`, `https://${domain}`]) {
    try {
      const res = await fetch(host, {
        headers: { 'User-Agent': SIMPLE_UA },
        signal: AbortSignal.timeout(4500),
        redirect: 'follow',
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.length < 800) continue;
      const lower = html.toLowerCase();
      const titleMatch = lower.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
      const hasDealerToken = tokens.some((t) => titleMatch.includes(t) || lower.slice(0, 20000).includes(t));
      const isAuto = AUTOMOTIVE_HTML_RE.test(lower);
      if (hasDealerToken && isAuto) {
        const finalUrl = new URL(res.url);
        return {
          domain: finalUrl.hostname.replace(/^www\./i, ''),
          origin: finalUrl.origin,
          homepageHtml: html,
        };
      }
    } catch {
      // try next
    }
  }
  return null;
}

/** Extract direct emails, phone/SMS numbers, VIN, and embedded dealership name from a Craigslist listing HTML page. */
export function extractCraigslistContactFromHtml(html = '') {
  const bodyMatch = String(html || '').match(/<section[^>]*id=["']postingbody["'][^>]*>([\s\S]*?)<\/section>/i);
  const rawBody = bodyMatch ? bodyMatch[1] : String(html || '');
  const text = rawBody
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  const rankedEmails = extractRankedEmailsFromHtml(rawBody, '');
  const phoneMatches = text.match(/(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g) || [];
  const phones = [];
  for (const pm of phoneMatches) {
    const digits = pm.replace(/\D/g, '');
    const d10 = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
    if (d10.length === 10) {
      const formatted = `${d10.slice(0, 3)}-${d10.slice(3, 6)}-${d10.slice(6)}`;
      if (!phones.includes(formatted)) phones.push(formatted);
    }
  }

  const vin = text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/)?.[0] || '';

  // Detect embedded dealership names (e.g., "Nissan of Cumming", "Mall of Georgia Ford", "Summit Auto Sales")
  const dealerNameMatch =
    text.match(
      /\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2}\s+(?:of\s+[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?|Auto\s+Sales|Motors|Automotive|Ford|Toyota|Honda|Nissan|Mazda|Volkswagen|Subaru|Kia|Hyundai|Chevrolet|BMW|Audi|Lexus|Acura|Jeep|Dodge|GMC|Buick))\b/
    ) || null;
  const extractedDealer =
    dealerNameMatch && !/^(This|That|Clean|Great|Nice|Call|Text|Price|Year|Model|Stock|Miles|Used|New)\b/i.test(dealerNameMatch[1])
      ? dealerNameMatch[1].trim()
      : '';

  return {
    email: rankedEmails[0]?.email || '',
    candidates: rankedEmails,
    phone: phones[0] || '',
    vin,
    extracted_dealer_name: extractedDealer,
  };
}

/**
 * Automatically harvest email, phone, official website, and contact page for a single dealer
 * (including Craigslist posting bodies & dealer chaining). $0 API cost, cached for 30 minutes.
 */
export async function harvestDealerContact({ dealer_name = '', location = '', existing_url = '' } = {}) {
  const name = String(dealer_name || '').trim();
  const loc = String(location || '').trim();
  const urlStr = String(existing_url || '').trim();
  if (!name && !urlStr) {
    return { dealer_name: '', found: false, email: '', candidates: [], phone: '', website: '', contact_url: '' };
  }

  // Check fixed-price online retailers immediately
  for (const fp of KNOWN_FIXED_PRICE) {
    if (fp.match.test(name)) {
      return {
        dealer_name: name,
        found: false,
        no_haggle: true,
        email: '',
        candidates: [],
        phone: fp.phone,
        website: fp.website,
        contact_url: fp.contact_url,
        source_note: fp.note,
      };
    }
  }

  const isCraigslist = /craigslist\.org/i.test(urlStr) || /^local listing\s*\(/i.test(name);
  const cacheKey = isCraigslist && urlStr ? `cl|${urlStr}` : `${name.toLowerCase()}|${loc.toLowerCase()}`;
  const cached = HARVEST_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  // Dedicated Craigslist path: scrape posting body for phone/SMS, direct email, or embedded dealer name
  if (isCraigslist && urlStr) {
    let clInfo = { email: '', candidates: [], phone: '', vin: '', extracted_dealer_name: '' };
    try {
      const res = await fetch(urlStr, {
        headers: { 'User-Agent': SIMPLE_UA },
        signal: AbortSignal.timeout(5500),
        redirect: 'follow',
      });
      if (res.ok) {
        const html = await res.text();
        clInfo = extractCraigslistContactFromHtml(html);
      }
    } catch {
      // keep listing URL for Web-Form Quick-Send
    }

    // If a dealership posted the Craigslist ad and didn't include a direct email, chain into dealership harvesting!
    let chained = null;
    if (!clInfo.email && clInfo.extracted_dealer_name) {
      chained = await harvestDealerContact({
        dealer_name: clInfo.extracted_dealer_name,
        location: loc,
        existing_url: '',
      });
    }

    const bestEmail = clInfo.email || chained?.email || '';
    const bestPhone = clInfo.phone || chained?.phone || '';
    const clResult = {
      dealer_name: name,
      extracted_dealer_name: clInfo.extracted_dealer_name || '',
      channel_hint: 'craigslist',
      found: Boolean(bestEmail),
      email: bestEmail,
      suggested_email: chained?.suggested_email || '',
      email_role: clInfo.email ? 'Craigslist Listing' : chained?.email_role || '',
      candidates: clInfo.candidates.length ? clInfo.candidates : chained?.candidates || [],
      phone: bestPhone,
      website: chained?.website || urlStr,
      contact_url: urlStr,
      source_note: bestEmail
        ? `Harvested ${bestEmail} from Craigslist${clInfo.extracted_dealer_name ? ` (${clInfo.extracted_dealer_name})` : ''}`
        : bestPhone
        ? `Craigslist listing with SMS/phone ${bestPhone} — use Quick-Send or Reply on Craigslist.`
        : 'Craigslist protects seller emails via Reply relay — use 1-Tap Quick-Send to copy & reply.',
    };
    HARVEST_CACHE.set(cacheKey, { ts: Date.now(), data: clResult });
    return clResult;
  }

  // Step 1: Discover verified dealership domain
  const candidates = generateDealerDomainCandidates(name, loc);
  if (urlStr) {
    try {
      const h = new URL(urlStr).hostname.replace(/^www\./i, '').toLowerCase();
      if (h && !/(truecar|carvana|craigslist|cars\.com|autotrader|cargurus|edmunds|kbb|carfax)/i.test(h)) {
        candidates.unshift(h);
      }
    } catch {
      // ignore invalid URL
    }
  }

  // Resolve DNS in parallel first to narrow to live domains quickly
  const dnsLive = [];
  await Promise.all(
    candidates.map(async (domain) => {
      try {
        await dns.resolve4(domain);
        dnsLive.push(domain);
      } catch {
        // non-existent domain
      }
    })
  );

  // Preserve priority order from candidates
  const orderedLive = candidates.filter((d) => dnsLive.includes(d)).slice(0, 5);
  let verifiedSite = null;
  for (const domain of orderedLive) {
    verifiedSite = await probeLiveDomain(domain, name);
    if (verifiedSite) break;
  }

  if (!verifiedSite) {
    // Fallback for Akamai/WAF-protected Dealer.com sites: if an exact full-name domain resolves in DNS
    // and has active MX records, surface its official website + MX-verified sales@ suggestion!
    const fallbackDomain = orderedLive[0] || '';
    let hasMx = false;
    if (fallbackDomain) {
      try {
        const mx = await dns.resolveMx(fallbackDomain);
        hasMx = Array.isArray(mx) && mx.length > 0;
      } catch {
        hasMx = false;
      }
    }

    const fallback = {
      dealer_name: name,
      found: false,
      email: '',
      suggested_email: hasMx ? `sales@${fallbackDomain}` : '',
      candidates: [],
      phone: '',
      website: fallbackDomain ? `https://www.${fallbackDomain}` : '',
      contact_url: fallbackDomain ? `https://www.${fallbackDomain}/contact.htm` : '',
      source_note: fallbackDomain
        ? hasMx
          ? `Site (${fallbackDomain}) blocks automated scraping — tap suggested sales@${fallbackDomain} or open their contact page.`
          : `Found ${fallbackDomain} — use their contact page to submit your offer.`
        : 'Could not auto-detect dealership domain — enter email manually.',
    };
    HARVEST_CACHE.set(cacheKey, { ts: Date.now(), data: fallback });
    return fallback;
  }

  // Step 2: Scrape contact & staff pages in parallel
  const subPaths = [
    '/contact.htm',
    '/contact-us/',
    '/contact/',
    '/dealership/staff.htm',
    '/about-us/staff/',
    '/meet-our-staff/',
    '/staff/',
    '/our-team/',
  ];

  const htmlPages = [{ path: '/', url: verifiedSite.origin, html: verifiedSite.homepageHtml }];
  let contactUrl = '';

  await Promise.all(
    subPaths.map(async (p) => {
      try {
        const res = await fetch(`${verifiedSite.origin}${p}`, {
          headers: { 'User-Agent': SIMPLE_UA },
          signal: AbortSignal.timeout(4500),
          redirect: 'follow',
        });
        if (!res.ok) return;
        const html = await res.text();
        if (html.length < 500) return;
        htmlPages.push({ path: p, url: res.url, html });
        if (!contactUrl && /contact/i.test(p)) {
          contactUrl = res.url;
        }
      } catch {
        // ignore failed sub-page
      }
    })
  );

  // Step 3: Aggregate ranked emails, phones, and Schema AggregateRating across all pages
  const combinedEmails = new Map();
  const phones = new Set();
  let dealerRating = null;
  let dealerReviewCount = 0;

  for (const page of htmlPages) {
    const ranked = extractRankedEmailsFromHtml(page.html, verifiedSite.domain);
    for (const item of ranked) {
      const prev = combinedEmails.get(item.email);
      if (!prev || item.score > prev.score) {
        combinedEmails.set(item.email, item);
      }
    }
    for (const ph of extractPhonesFromHtml(page.html)) {
      phones.add(ph);
    }
    if (dealerRating === null) {
      const rvMatch = page.html.match(/"ratingValue"\s*:\s*"?([0-5](?:\.\d+)?)"?/i);
      const rcMatch = page.html.match(/"(?:reviewCount|ratingCount)"\s*:\s*"?(\d{1,6})"?/i);
      if (rvMatch) {
        const rv = Number(rvMatch[1]);
        if (rv >= 1 && rv <= 5) {
          dealerRating = rv;
          dealerReviewCount = rcMatch ? Number(rcMatch[1]) : 0;
        }
      }
    }
  }

  const sortedCandidates = [...combinedEmails.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const topEmail = sortedCandidates[0]?.email || '';
  const topRole = sortedCandidates[0]?.role || '';
  const topPhone = [...phones][0] || '';

  const result = {
    dealer_name: name,
    found: Boolean(topEmail),
    email: topEmail,
    email_role: topRole,
    candidates: sortedCandidates,
    phone: topPhone,
    dealer_rating: dealerRating,
    dealer_review_count: dealerReviewCount,
    website: verifiedSite.origin,
    contact_url: contactUrl || verifiedSite.origin,
    source_note: topEmail
      ? `Auto-harvested (${topRole}) from ${verifiedSite.domain}`
      : `Found official site (${verifiedSite.domain}) — dealer uses a web contact form instead of a public email.`,
  };

  HARVEST_CACHE.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}

/** Harvest contacts for multiple dealers concurrently (capped batch size for speed). */
export async function harvestDealersBatch(dealers = []) {
  const uniqueMap = new Map();
  for (const d of dealers.slice(0, 12)) {
    const name = String(d?.dealer_name || '').trim();
    const existingUrl = String(d?.existing_url || d?.listing_url || '').trim();
    if (!name && !existingUrl) continue;
    const isCl = /craigslist\.org/i.test(existingUrl);
    const key = isCl ? `cl|${existingUrl}` : name.toLowerCase();
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, {
        dealer_name: name,
        location: d.location || '',
        existing_url: existingUrl,
      });
    }
  }

  const entries = [...uniqueMap.values()];
  const results = await Promise.all(
    entries.map(async (entry) => ({
      ...(await harvestDealerContact(entry)),
      existing_url: entry.existing_url,
    }))
  );
  return results;
}
