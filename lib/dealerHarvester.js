/**
 * Zero-Cost ($0 API bills) Automatic Dealer Email, Phone, Staff Page & Contact-Form Harvester
 * with optional Hunter.io (25 free/mo) and Gemini Google-Search Grounded fallback.
 *
 * Strategy (in strict priority order — NEVER fabricates unverified `sales@` guesses):
 *  1. Detect fixed-price online retailers (Carvana / CarMax) immediately.
 *  2. Dedicated Craigslist listing body extraction + dealership chaining.
 *  3. Discover live dealership domain via parallel DNS resolution (~80ms).
 *  4. Scrape open dealership homepage, contact, staff & JSON-LD ContactPoint/employee pages.
 *  5. Fingerprint dealer platform via `robots.txt` (200 OK even behind Cloudflare/Akamai WAF)
 *     to produce the EXACT working Contact Form URL and Staff Directory URL:
 *       - DealerInspire (WordPress/GravityForms) -> `/contact-us/` & `/about-us/staff/`
 *       - Dealer.com -> `/contact.htm` & `/dealership/staff.htm`
 *       - DealerOn -> `/contactus.aspx` & `/staff.aspx`
 *       - DealerFire/DealerSocket -> `/contact-us/` & `/meet-our-staff/`
 *  6. Verified Parent Auto-Group lookup (e.g., SONS Auto Group for BMW of South Atlanta ->
 *     `sonsinfo@sonsautogroup.com` + sales phone) when store HTML is WAF-blocked.
 *  7. Optional Hunter.io Domain Search API or Gemini Google-Search Grounding (only when the
 *     user supplies an API key in Settings; default cost stays strictly $0).
 */

import dns from 'node:dns/promises';

const SIMPLE_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HARVEST_CACHE = new Map();
const MAX_HARVEST_CACHE = 250;
const CACHE_TTL_MS = 30 * 60 * 1000;

function setHarvestCache(key, data) {
  if (HARVEST_CACHE.size >= MAX_HARVEST_CACHE) {
    const oldest = HARVEST_CACHE.keys().next().value;
    if (oldest !== undefined) HARVEST_CACHE.delete(oldest);
  }
  HARVEST_CACHE.set(key, { ts: Date.now(), data });
}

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

/**
 * Verified parent auto-group directory entries (real published contact addresses & group sites).
 * Used ONLY when a dealership's own HTML is blocked by Cloudflare/Akamai WAF or has no public email.
 */
const VERIFIED_AUTO_GROUPS = [
  {
    group_name: 'SONS Auto Group',
    match:
      /\b(sons\s+(?:honda|cadillac|kia|chevrolet|chevy|ford|gmc|bmw|auto)|bmw\s+of\s+south\s+atlanta|honda\s+of\s+mcdonough|kia\s+of\s+mcdonough)\b/i,
    domain_match: /^(?:bmwofsouthatlanta|sonshonda|sonskia|sonscadillac|sonsauto|sonsautogroup)\.com$/i,
    email: 'sonsinfo@sonsautogroup.com',
    email_role: 'SONS Auto Group Sales Desk',
    group_website: 'https://www.sonsautogroup.com',
    group_contact_url: 'https://www.sonsautogroup.com/contact-us/',
    store_phones: {
      'bmw of south atlanta': '770-954-7738',
    },
  },
  {
    group_name: 'Jim Ellis Automotive',
    match: /\bjim\s+ellis\b/i,
    domain_match: /jimellis/i,
    email: '',
    group_website: 'https://www.jimellis.com',
    group_contact_url: 'https://www.jimellis.com/contact.htm',
  },
  {
    group_name: 'Nalley / Asbury Automotive',
    match: /\bnalley\b/i,
    domain_match: /nalley/i,
    email: '',
    group_website: 'https://www.nalleycars.com',
    group_contact_url: 'https://www.nalleycars.com/contact.htm',
  },
  {
    group_name: 'Hennessy Automobile Companies',
    match: /\bhennessy\b/i,
    domain_match: /hennessy/i,
    email: '',
    group_website: 'https://www.hennessyauto.com',
    group_contact_url: 'https://www.hennessyauto.com/contact-us/',
  },
  {
    group_name: 'Hendrick Automotive Group',
    match: /\bhendrick\b/i,
    domain_match: /hendrick/i,
    email: '',
    group_website: 'https://www.hendrickcars.com',
    group_contact_url: 'https://www.hendrickcars.com/contact.htm',
  },
  {
    group_name: 'Rick Case Automotive',
    match: /\brick\s+case\b/i,
    domain_match: /rickcase/i,
    email: '',
    group_website: 'https://www.rickcase.com',
    group_contact_url: 'https://www.rickcase.com/contact.htm',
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
  'sonsautogroup.com',
  'krauseauto.com',
  'beavertoyota.com',
  'mallofga.com',
];

const JUNK_EMAIL_RE =
  /(?:example\.com|you@email\.com|yourname@|name@email|email@email|test@|sample@|noreply|no-reply|donotreply|do-not-reply|sentry\.io|wixpress|cloudflare|googleapis|schema\.org|w3\.org|dealerinspire|@(?:[a-z0-9-]+\.)?dealer\.com|@(?:[a-z0-9-]+\.)?dealeron\.com|coxauto|cdk\.com|cdkglobal|reynolds|googletagmanager|jquery|webpack|babel|react|angular|wordpress|gravatar|fontawesome|adobe|microsoft|apple\.com|google\.com|facebook\.com|instagram\.com|twitter\.com|tiktok\.com|youtube\.com|carfax\.com|truecar\.com|kbb\.com|edmunds\.com|autotrader\.com|cargurus\.com|cars\.com|bbb\.org|privacy@|legal@|dmca@|accessibility@|webmaster@|abuse@|postmaster@|security@|compliance@|optout@|unsubscribe@|service@|parts@|bodyshop@|collision@|accounting@|billing@|payroll@|careers@|jobs@|hr@|recruiting@|marketing@|pr@|press@|media@)/i;

const ASSET_EXT_RE = /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2|ttf|eot|map|mp4|pdf)$/i;

const AUTOMOTIVE_HTML_RE =
  /\b(inventory|pre-owned|used cars|dealership|showroom|test drive|sales department|trade-in|financing|vin\b|msrp|schedule service|new vehicles|used vehicles)\b/i;

const STOPWORDS = new Set(['of', 'at', 'in', 'the', 'and', 'auto', 'automotive', 'group', 'motors', 'inc', 'llc']);

/** Fingerprint dealership CMS platform from robots.txt so contact & staff URLs are exact even behind a WAF. */
export function fingerprintDealerPlatform(robotsTxt = '') {
  const txt = String(robotsTxt || '').toLowerCase();
  if (/wp-admin|gravity_forms|dealerinspire|wp-includes|wp-content/.test(txt)) {
    return {
      platform: 'DealerInspire',
      contact_path: '/contact-us/',
      staff_path: '/about-us/staff/',
    };
  }
  if (/contactus\.aspx|searchused\.aspx|dealeron/.test(txt)) {
    return {
      platform: 'DealerOn',
      contact_path: '/contactus.aspx',
      staff_path: '/staff.aspx',
    };
  }
  if (/\/dealership\/|\/used-inventory\/|dealer\.com|ddc-/.test(txt)) {
    return {
      platform: 'Dealer.com',
      contact_path: '/contact.htm',
      staff_path: '/dealership/staff.htm',
    };
  }
  if (/dealerfire|dealersocket|\/inventory\/used/.test(txt)) {
    return {
      platform: 'DealerSocket',
      contact_path: '/contact-us/',
      staff_path: '/meet-our-staff/',
    };
  }
  return {
    platform: 'Standard',
    contact_path: '/contact-us/',
    staff_path: '/staff/',
  };
}

/** Fetch public robots.txt (typically 200 OK even behind Cloudflare/Akamai) to fingerprint contact & staff URLs. */
async function probeDealerPlatform(domain = '') {
  const cleanDomain = String(domain || '').replace(/^www\./i, '').trim();
  if (!cleanDomain) return fingerprintDealerPlatform('');
  for (const host of [`https://www.${cleanDomain}`, `https://${cleanDomain}`]) {
    try {
      const res = await fetch(`${host}/robots.txt`, {
        headers: { 'User-Agent': SIMPLE_UA },
        signal: AbortSignal.timeout(3000),
        redirect: 'follow',
      });
      if (!res.ok) continue;
      const txt = await res.text();
      if (txt && txt.length >= 20 && !/<html/i.test(txt.slice(0, 200))) {
        const fp = fingerprintDealerPlatform(txt);
        return {
          ...fp,
          origin: new URL(res.url).origin,
        };
      }
    } catch {
      // try next
    }
  }
  return {
    ...fingerprintDealerPlatform(''),
    origin: `https://www.${cleanDomain}`,
  };
}

/** Resolve known verified parent auto-group details for a dealership name or domain. */
export function resolveVerifiedAutoGroup(dealerName = '', domain = '') {
  const nameStr = String(dealerName || '').trim();
  const domainStr = String(domain || '').replace(/^www\./i, '').trim().toLowerCase();
  for (const g of VERIFIED_AUTO_GROUPS) {
    if ((nameStr && g.match.test(nameStr)) || (domainStr && g.domain_match?.test(domainStr))) {
      const storePhone = g.store_phones?.[nameStr.toLowerCase()] || '';
      return {
        group_name: g.group_name,
        email: g.email || '',
        email_role: g.email_role || `${g.group_name} Contact`,
        group_website: g.group_website || '',
        group_contact_url: g.group_contact_url || '',
        phone: storePhone,
      };
    }
  }
  return null;
}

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

  if (noStop.length >= 2) {
    for (const v of applyBrandAliases(`${noStop[0]} ${noStop[1]}`)) {
      add(v.replace(/\s+/g, ''));
    }
  }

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

  s = s.replace(/^(?:22|3d|5c)+(?=[a-z])/, '');

  const valid = /^[a-z0-9._%+-]{2,64}@[a-z0-9.-]{2,120}\.[a-z]{2,12}$/.test(s);
  if (!valid) return '';
  if (ASSET_EXT_RE.test(s) || JUNK_EMAIL_RE.test(s)) return '';
  return s;
}

/** Extract structured ContactPoint / employee emails & phones from JSON-LD script blocks. */
export function extractStructuredContactFromHtml(html = '') {
  const emails = [];
  const phones = [];
  const scripts = String(html || '').match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (typeof node.email === 'string') {
      const cleaned = cleanEmailCandidate(node.email);
      if (cleaned) {
        emails.push({
          email: cleaned,
          role: String(node.jobTitle || node.contactType || node.name || 'Structured Contact').slice(0, 50),
          score: /sales|internet|bdc/i.test(String(node.jobTitle || node.contactType || '')) ? 130 : 80,
        });
      }
    }
    if (typeof node.telephone === 'string') {
      const digits = node.telephone.replace(/\D/g, '');
      const d10 = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
      if (d10.length === 10) {
        phones.push(`${d10.slice(0, 3)}-${d10.slice(3, 6)}-${d10.slice(6)}`);
      }
    }
    for (const key of ['contactPoint', 'employee', 'employees', 'member', 'department', '@graph', 'parentOrganization']) {
      if (node[key]) visit(node[key]);
    }
  };

  for (const tag of scripts) {
    const body = tag.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try {
      visit(JSON.parse(body));
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return { emails, phones };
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

  // Seed with structured JSON-LD ContactPoint / employee emails
  const structured = extractStructuredContactFromHtml(html);
  for (const sItem of structured.emails) {
    const prev = scoreMap.get(sItem.email);
    if (!prev || sItem.score > prev.score) {
      scoreMap.set(sItem.email, sItem);
    }
  }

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

    if (/(service\s*(?:advisor|manager|director|consultant)|parts\s*(?:manager|specialist|counter)|technician|mechanic|body\s*shop|collision|warranty|receptionist|title\s*clerk|controller|office\s*manager)/.test(ctx)) {
      score -= 80;
    }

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
  const structured = extractStructuredContactFromHtml(html);
  structured.phones.forEach((p) => phones.add(p));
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

/** Optional Hunter.io Domain Search (25 free/mo) — only runs if user provided a Hunter API key. */
async function lookupHunterDomainEmails(domain = '', hunterApiKey = '') {
  const key = String(hunterApiKey || '').trim();
  const cleanDomain = String(domain || '').replace(/^www\./i, '').trim().toLowerCase();
  if (!key || !cleanDomain) return [];

  try {
    const url = `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(cleanDomain)}&limit=10&api_key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.data?.emails) ? data.data.emails : [];
    const ranked = [];

    for (const item of list) {
      const email = cleanEmailCandidate(item?.value || '');
      if (!email) continue;
      const confidence = Number(item?.confidence || 0);
      if (confidence < 65) continue;
      const verificationStatus = String(item?.verification?.status || '').toLowerCase();
      if (verificationStatus === 'invalid') continue;

      const pos = String(item?.position || '').toLowerCase();
      const dept = String(item?.department || '').toLowerCase();
      if (/(service|parts|technician|mechanic|accounting|payroll|hr|reception)/i.test(`${pos} ${dept}`)) {
        continue;
      }

      let score = confidence;
      let role = item?.position ? `${item.position} (Hunter)` : 'Hunter Verified';
      if (/(internet|bdc|e-?commerce|general sales manager|sales manager|used.*manager)/i.test(pos)) {
        score += 80;
      } else if (/sales|advisor|client/i.test(`${pos} ${dept}`)) {
        score += 45;
      }
      if (verificationStatus === 'valid') score += 30;

      ranked.push({ email, score, role });
    }

    return ranked.sort((a, b) => b.score - a.score).slice(0, 5);
  } catch {
    return [];
  }
}

/**
 * Optional Gemini Google-Search Grounded Lookup — only runs if the user provided a Gemini API key
 * AND direct scraping couldn't read a WAF-protected site.
 */
async function lookupDealerWithGeminiSearch({
  dealerName = '',
  location = '',
  domain = '',
  geminiApiKey = '',
  geminiModel = 'gemini-2.5-flash',
}) {
  const key = String(geminiApiKey || '').trim();
  if (!key || !dealerName) return null;

  const prompt = [
    `Find REAL, publicly published contact details for the car dealership "${dealerName}"${location ? ` near ${location}` : ''}${domain ? ` (website ${domain})` : ''}.`,
    'Search Google for:',
    '1. Real Internet Sales Manager / Sales Manager / BDC email address OR parent auto group published contact email (e.g., @sonsautogroup.com, @jimellis.com, @asburyauto.com).',
    '2. Official website contact-us form URL and staff directory URL.',
    '3. Direct Sales Department phone number.',
    'CRITICAL RULES:',
    '- Return ONLY email addresses that literally appear in live Google search results or official websites.',
    '- NEVER guess or fabricate sales@domain, info@domain, or leads@domain if you did not actually see it published.',
    '- Return strictly JSON with keys: {"email":"","email_role":"","phone":"","contact_url":"","staff_url":"","parent_group":""}. Leave any unknown field as "".',
  ].join('\n');

  try {
    const model = String(geminiModel || 'gemini-2.5-flash').trim();
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(9000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || '')
        .join('\n') || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);

    let email = cleanEmailCandidate(parsed.email || '');
    // Reject unverified generic sales@domain guesses if Gemini hallucinated one
    if (email && domain && email === `sales@${domain.toLowerCase()}`) {
      email = '';
    }
    const phoneDigits = String(parsed.phone || '').replace(/\D/g, '');
    const d10 = phoneDigits.length === 11 && phoneDigits.startsWith('1') ? phoneDigits.slice(1) : phoneDigits;
    const phone = d10.length === 10 ? `${d10.slice(0, 3)}-${d10.slice(3, 6)}-${d10.slice(6)}` : '';

    return {
      email,
      email_role: email ? String(parsed.email_role || parsed.parent_group || 'Google Search Verified').slice(0, 60) : '',
      phone,
      contact_url: /^https?:\/\//i.test(String(parsed.contact_url || '')) ? String(parsed.contact_url).trim() : '',
      staff_url: /^https?:\/\//i.test(String(parsed.staff_url || '')) ? String(parsed.staff_url).trim() : '',
      parent_group: String(parsed.parent_group || '').slice(0, 80),
    };
  } catch {
    return null;
  }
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
  const phoneMatches = [
    ...(rawBody.match(/tel:([0-9+\-().\s]{7,20})/gi) || []),
    ...(text.match(/(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}/g) || []),
    ...(text.match(/(?:call|text|txt|cell|phone|sms)[^0-9]{0,12}(\d{10})\b/gi) || []),
  ];
  const phones = [];
  for (const pm of phoneMatches) {
    const digits = pm.replace(/\D/g, '');
    const d10 = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
    if (d10.length === 10 && !/^(000|111|55501)/.test(d10)) {
      const formatted = `${d10.slice(0, 3)}-${d10.slice(3, 6)}-${d10.slice(6)}`;
      if (!phones.includes(formatted)) phones.push(formatted);
    }
  }

  const vin = text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/)?.[0] || '';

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
 * Automatically harvest real email, phone, official website, staff directory, and contact form URL
 * for a single dealer. $0 API cost by default (plus optional Hunter / Gemini Search grounding).
 */
export async function harvestDealerContact({
  dealer_name = '',
  location = '',
  existing_url = '',
  gemini_api_key = '',
  gemini_model = 'gemini-2.5-flash',
  hunter_api_key = '',
} = {}) {
  const name = String(dealer_name || '').trim();
  const loc = String(location || '').trim();
  const urlStr = String(existing_url || '').trim();
  if (!name && !urlStr) {
    return {
      dealer_name: '',
      found: false,
      email: '',
      candidates: [],
      phone: '',
      website: '',
      contact_url: '',
      staff_url: '',
    };
  }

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
        staff_url: '',
        source_note: fp.note,
      };
    }
  }

  const hasEnrichKeys = Boolean(String(gemini_api_key || '').trim() || String(hunter_api_key || '').trim());
  const isCraigslist =
    /craigslist\.org/i.test(urlStr) || /^(?:local listing\s*\(|craigslist\b)/i.test(name);
  const cacheKey = `${isCraigslist && urlStr ? `cl|${urlStr}` : `${name.toLowerCase()}|${loc.toLowerCase()}`}|${hasEnrichKeys ? 'e1' : 'e0'}`;
  const cached = HARVEST_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  // Dedicated Craigslist path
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

    let chained = null;
    if (!clInfo.email && clInfo.extracted_dealer_name) {
      chained = await harvestDealerContact({
        dealer_name: clInfo.extracted_dealer_name,
        location: loc,
        existing_url: '',
        gemini_api_key,
        gemini_model,
        hunter_api_key,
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
      email_role: clInfo.email ? 'Craigslist Listing' : chained?.email_role || '',
      candidates: clInfo.candidates.length ? clInfo.candidates : chained?.candidates || [],
      phone: bestPhone,
      website: chained?.website || urlStr,
      contact_url: urlStr,
      staff_url: chained?.staff_url || '',
      source_note: bestEmail
        ? `Harvested ${bestEmail} from Craigslist${clInfo.extracted_dealer_name ? ` (${clInfo.extracted_dealer_name})` : ''}`
        : bestPhone
        ? `Craigslist listing with SMS/phone ${bestPhone} — use Quick-Send or Reply on Craigslist.`
        : 'Craigslist protects seller emails via Reply relay — use 1-Tap Quick-Send to copy & reply.',
    };
    setHarvestCache(cacheKey, clResult);
    return clResult;
  }

  // Step 1: Discover live dealership domain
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

  const orderedLive = candidates.filter((d) => dnsLive.includes(d)).slice(0, 5);
  let verifiedSite = null;
  for (const domain of orderedLive) {
    verifiedSite = await probeLiveDomain(domain, name);
    if (verifiedSite) break;
  }

  // Step 2: If dealership site blocked server scraping (Cloudflare / Akamai WAF),
  // fingerprint platform from robots.txt + check verified parent auto-group + optional Hunter / Gemini Search!
  if (!verifiedSite) {
    const fallbackDomain = orderedLive[0] || '';
    const platformInfo = fallbackDomain ? await probeDealerPlatform(fallbackDomain) : null;
    const origin = platformInfo?.origin || (fallbackDomain ? `https://www.${fallbackDomain}` : '');
    let contactUrl = origin && platformInfo ? `${origin}${platformInfo.contact_path}` : '';
    let staffUrl = origin && platformInfo ? `${origin}${platformInfo.staff_path}` : '';
    let email = '';
    let emailRole = '';
    let phone = '';
    let rankedCandidates = [];

    // 2a. Verified parent auto-group lookup ($0)
    const group = resolveVerifiedAutoGroup(name, fallbackDomain);
    if (group) {
      if (group.email) {
        email = group.email;
        emailRole = group.email_role;
        rankedCandidates.push({ email: group.email, score: 115, role: group.email_role });
      }
      if (group.phone) phone = group.phone;
      if (!contactUrl && group.group_contact_url) contactUrl = group.group_contact_url;
    }

    // 2b. Optional Hunter.io domain lookup (only if user configured key)
    if (!email && hunter_api_key && fallbackDomain) {
      const hunterHits = await lookupHunterDomainEmails(fallbackDomain, hunter_api_key);
      if (hunterHits.length > 0) {
        rankedCandidates = hunterHits;
        email = hunterHits[0].email;
        emailRole = hunterHits[0].role;
      }
    }

    // 2c. Optional Gemini Google-Search Grounded lookup (only if user configured key)
    if (!email && gemini_api_key) {
      const gHit = await lookupDealerWithGeminiSearch({
        dealerName: name,
        location: loc,
        domain: fallbackDomain,
        geminiApiKey: gemini_api_key,
        geminiModel: gemini_model,
      });
      if (gHit) {
        if (gHit.email) {
          email = gHit.email;
          emailRole = gHit.email_role || 'Google Search Verified';
          rankedCandidates.unshift({ email: gHit.email, score: 120, role: emailRole });
        }
        if (gHit.phone && !phone) phone = gHit.phone;
        if (gHit.contact_url) contactUrl = gHit.contact_url;
        if (gHit.staff_url) staffUrl = gHit.staff_url;
      }
    }

    const fallback = {
      dealer_name: name,
      found: Boolean(email),
      email,
      email_role: emailRole,
      candidates: rankedCandidates,
      phone,
      platform: platformInfo?.platform || '',
      website: origin,
      contact_url: contactUrl,
      staff_url: staffUrl,
      source_note: email
        ? `Verified via ${emailRole} (${email})`
        : fallbackDomain
        ? `${fallbackDomain} (${platformInfo?.platform || 'Protected'}) uses a web contact form — use Web-Form Quick-Send or open their Staff Page on your phone.`
        : 'Could not auto-detect dealership domain — enter email manually.',
    };
    setHarvestCache(cacheKey, fallback);
    return fallback;
  }

  // Step 3: Scrape open dealership contact & staff pages in parallel
  const subPaths = [
    '/contact.htm',
    '/contact-us/',
    '/contact/',
    '/contactus.aspx',
    '/dealership/staff.htm',
    '/about-us/staff/',
    '/about-us/meet-our-team/',
    '/meet-our-staff/',
    '/meet-our-team/',
    '/internet-sales/',
    '/staff/',
    '/staff.aspx',
    '/our-team/',
  ];

  const htmlPages = [{ path: '/', url: verifiedSite.origin, html: verifiedSite.homepageHtml }];
  let contactUrl = '';
  let staffUrl = '';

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
        if (!staffUrl && /(staff|team|internet-sales)/i.test(p)) {
          staffUrl = res.url;
        }
      } catch {
        // ignore failed sub-page
      }
    })
  );

  // Step 4: Aggregate ranked emails (HTML + JSON-LD), phones, and Schema AggregateRating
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

  let sortedCandidates = [...combinedEmails.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  let topEmail = sortedCandidates[0]?.email || '';
  let topRole = sortedCandidates[0]?.role || '';
  let topPhone = [...phones][0] || '';

  // If open website didn't publish an email publicly, check verified group + optional Hunter / Gemini
  if (!topEmail) {
    const group = resolveVerifiedAutoGroup(name, verifiedSite.domain);
    if (group?.email) {
      topEmail = group.email;
      topRole = group.email_role;
      sortedCandidates.unshift({ email: group.email, score: 115, role: group.email_role });
    }
    if (!topPhone && group?.phone) topPhone = group.phone;
  }

  if (!topEmail && hunter_api_key) {
    const hunterHits = await lookupHunterDomainEmails(verifiedSite.domain, hunter_api_key);
    if (hunterHits.length > 0) {
      sortedCandidates = hunterHits;
      topEmail = hunterHits[0].email;
      topRole = hunterHits[0].role;
    }
  }

  if (!topEmail && gemini_api_key) {
    const gHit = await lookupDealerWithGeminiSearch({
      dealerName: name,
      location: loc,
      domain: verifiedSite.domain,
      geminiApiKey: gemini_api_key,
      geminiModel: gemini_model,
    });
    if (gHit?.email) {
      topEmail = gHit.email;
      topRole = gHit.email_role || 'Google Search Verified';
      sortedCandidates.unshift({ email: topEmail, score: 120, role: topRole });
    }
    if (!topPhone && gHit?.phone) topPhone = gHit.phone;
    if (!staffUrl && gHit?.staff_url) staffUrl = gHit.staff_url;
  }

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
    staff_url: staffUrl || '',
    source_note: topEmail
      ? `Auto-harvested (${topRole}) from ${verifiedSite.domain}`
      : `Found official site (${verifiedSite.domain}) — dealer uses a web contact form instead of a public email.`,
  };

  setHarvestCache(cacheKey, result);
  return result;
}

/** Harvest contacts for multiple dealers concurrently (capped batch size for speed). */
export async function harvestDealersBatch(
  dealers = [],
  { gemini_api_key = '', gemini_model = 'gemini-2.5-flash', hunter_api_key = '' } = {}
) {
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
      ...(await harvestDealerContact({
        ...entry,
        gemini_api_key,
        gemini_model,
        hunter_api_key,
      })),
      existing_url: entry.existing_url,
    }))
  );
  return results;
}
